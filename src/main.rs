use axum::{
    Json, Router,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard},
};

mod authoring;
mod chat;
mod decks;
mod insights;
mod library;
mod model;
mod review;
mod storage;

#[derive(Clone)]
struct App {
    db: Arc<Mutex<Connection>>,
    path: PathBuf,
    demo: bool,
    model: Arc<Mutex<model::Model>>,
    library: Arc<tokio::sync::Mutex<library::Library>>,
    chat: Arc<Mutex<chat::Chat>>,
}
impl App {
    fn open(path: PathBuf, demo: bool) -> Result<Self> {
        let model = model::Model::from_env()?;
        let library = library::Library::new()?;
        let mut db = open(&path)?;
        review::interrupt_pending(&mut db)?;
        if demo {
            let tx = db.transaction()?;
            seed(&tx)?;
            tx.commit()?;
        }
        Ok(Self {
            db: Arc::new(Mutex::new(db)),
            path,
            demo,
            model: Arc::new(Mutex::new(model)),
            library: Arc::new(tokio::sync::Mutex::new(library)),
            chat: Default::default(),
        })
    }
    fn db(&self) -> Result<MutexGuard<'_, Connection>> {
        self.db.lock().map_err(|_| Error::internal())
    }
    fn model(&self) -> Result<model::Model> {
        self.model
            .lock()
            .map(|m| m.clone())
            .map_err(|_| Error::internal())
    }
}
#[derive(Debug)]
struct Error(StatusCode, &'static str, String);
type Result<T> = std::result::Result<T, Error>;
type Reply = Result<(StatusCode, Json<Value>)>;
fn ok(body: Value) -> Reply {
    Ok((StatusCode::OK, Json(body)))
}
fn created(body: Value) -> Reply {
    Ok((StatusCode::CREATED, Json(body)))
}
impl Error {
    fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self(status, code, message.into())
    }
    fn bad(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, "invalid_request", message)
    }
    fn missing(message: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_FOUND, "not_found", message)
    }
    fn conflict(message: impl Into<String>) -> Self {
        Self::new(StatusCode::CONFLICT, "conflict", message)
    }
    fn internal() -> Self {
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            "Local operation failed",
        )
    }
}
impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (
            self.0,
            Json(json!({"error":{"code":self.1,"message":self.2}})),
        )
            .into_response()
    }
}
impl From<rusqlite::Error> for Error {
    fn from(error: rusqlite::Error) -> Self {
        match error {
            rusqlite::Error::QueryReturnedNoRows => Self::missing("Record not found"),
            _ => Self::internal(),
        }
    }
}
impl From<serde_json::Error> for Error {
    fn from(_: serde_json::Error) -> Self {
        Self::bad("Invalid JSON")
    }
}
impl From<std::io::Error> for Error {
    fn from(_: std::io::Error) -> Self {
        Self::internal()
    }
}
fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}
fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}
fn required<'a>(body: &'a Value, key: &str) -> Result<&'a str> {
    body[key]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| Error::bad(format!("{key} is required")))
}
fn active(db: &Connection, deck: &str) -> Result<()> {
    db.query_row(
        "SELECT 1 FROM decks WHERE id=? AND archived IS NULL",
        [deck],
        |_| Ok(()),
    )?;
    Ok(())
}
fn event(
    db: &Connection,
    deck: &str,
    kind: &str,
    aggregate: &str,
    payload: &Value,
    at: &str,
) -> Result<String> {
    let key = id();
    let data = payload.to_string();
    let hash = format!("{:x}", Sha256::digest(&data));
    db.execute(
        "INSERT INTO events(id,deck,kind,aggregate_id,payload,hash,occurred) VALUES(?,?,?,?,?,?,?)",
        params![key, deck, kind, aggregate, data, hash, at],
    )?;
    Ok(key)
}
use axum::{
    extract::{Request, State},
    http::{HeaderValue, Method, header},
    middleware::{self, Next},
    routing::{get, post},
};
use std::{
    env,
    net::{IpAddr, SocketAddr},
    path::Path,
};
use tower_http::cors::CorsLayer;

fn open(path: &Path) -> Result<Connection> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut db = Connection::open_with_flags(
        path,
        rusqlite::OpenFlags::SQLITE_OPEN_CREATE | rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE,
    )?;
    db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;")?;
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let app: i64 = tx.query_row("PRAGMA application_id", [], |r| r.get(0))?;
    let version: i64 = tx.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if app == 0
        && version == 0
        && !tx.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_schema)", [], |r| {
            r.get::<_, bool>(0)
        })?
    {
        tx.execute_batch(include_str!("schema.sql"))?;
    } else if (app, version) != (1398361665, 1) {
        return Err(Error::bad(
            "Unsupported database. Set SYNAPSE_DB to a fresh path. Existing files are not migrated.",
        ));
    }
    tx.commit()?;
    Ok(db)
}

fn seed(db: &Connection) -> Result<()> {
    if db.query_row("SELECT EXISTS(SELECT 1 FROM decks WHERE demo=1)", [], |r| {
        r.get::<_, bool>(0)
    })? {
        return Ok(());
    }
    let deck = id();
    let source = id();
    let at = now();
    let name = if db.query_row(
        "SELECT EXISTS(SELECT 1 FROM decks WHERE name='Bayes revision' COLLATE NOCASE AND archived IS NULL)",
        [], |r| r.get::<_,bool>(0),
    )? {
        format!("Bayes revision (demo {deck})")
    } else {
        "Bayes revision".into()
    };
    db.execute(
        "INSERT INTO decks(id,name,language,created,updated,demo) VALUES(?,?,'en',?,?,1)",
        params![deck, name, at, at],
    )?;
    let recall = "Posterior is proportional to likelihood times prior.";
    let cloze = "P(A | B) = P(A and B) / P(B), with P(B) > 0.";
    let choice = "Events A and B are independent when P(A and B) = P(A) * P(B).";
    let text = format!("{recall} {cloze} {choice}");
    let chunks = json!([{"id":id(),"sourceId":source,"sequence":0,"headingPath":["Bayes theorem"],"text":text}]);
    db.execute("INSERT INTO sources VALUES(?,?, 'Lecture 4 - Conditional probability',?,'text/markdown',?,?)",params![source,deck,format!("# Bayes theorem\n\n{text}"),chunks,at])?;
    event(
        db,
        &deck,
        "source_promoted",
        &source,
        &json!({"sourceId":source}),
        &at,
    )?;
    for (label, expected, policy) in [
        (
            "Bayes theorem",
            recall,
            json!({"primary":"recall","alternates":[],"promptText":"Write the answer from memory.","recall":{"promptText":"Write the answer from memory."}}),
        ),
        (
            "Conditional probability",
            cloze,
            json!({"primary":"cloze","alternates":["recall"],"promptText":"Fill the missing span.","cloze":{"text":cloze,"spans":[{"id":"blank_1","start":0,"end":8,"answer":"P(A | B)"}]}}),
        ),
        (
            "Independence",
            choice,
            json!({"primary":"choice","alternates":["recall"],"promptText":"Choose the best answer.","choice":{"options":[{"id":"correct","text":choice,"isCorrect":true},{"id":"distractor","text":"One event guarantees the other.","isCorrect":false}]}}),
        ),
    ] {
        let card = id();
        let anchors = json!([source]);
        db.execute(
            "INSERT INTO cards VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            params![
                card,
                deck,
                id(),
                id(),
                label,
                expected,
                json!({"expected":expected,"sourceAnchorIds":anchors}),
                policy,
                anchors,
                at,
                review::initial(&card, &at)
            ],
        )?;
        event(
            db,
            &deck,
            "ratified",
            &card,
            &json!({"retrievalFacetId":card}),
            &at,
        )?;
    }
    Ok(())
}
fn runtime(app: &App) -> Result<Value> {
    let config = app.model()?.config();
    let mut result = json!({"databaseMode":"memory-test","demoMode":app.demo,"modelSource":config["source"],"modelRuntime":config["runtime"]});
    if app.path != Path::new(":memory:") {
        result["databaseMode"] = json!("persistent");
        result["databasePath"] = json!(app.path);
    }
    Ok(result)
}
async fn health(State(app): State<App>) -> Reply {
    ok(json!({"app":"synapse","status":"ok","runtime":runtime(&app)?}))
}
async fn reset(State(app): State<App>) -> Reply {
    if app.path != Path::new(":memory:") || !app.model()?.deterministic() {
        return Err(Error::missing("Test reset unavailable"));
    }
    let mut db = open(&app.path)?;
    if app.demo {
        let tx = db.transaction()?;
        seed(&tx)?;
        tx.commit()?;
    }
    *app.db()? = db;
    *app.chat.lock().map_err(|_| Error::internal())? = chat::Chat::default();
    ok(json!({"ok":true}))
}
fn router(app: App, address: SocketAddr, origin: HeaderValue) -> Router {
    let api = Router::new()
        .route("/health", get(health))
        .route("/test/reset", post(reset))
        .merge(decks::routes())
        .merge(authoring::routes())
        .merge(review::routes())
        .merge(chat::routes())
        .merge(insights::routes())
        .merge(model::routes())
        .merge(library::routes())
        .merge(storage::routes());
    let host = HeaderValue::from_str(&address.to_string()).unwrap();
    let cors = CorsLayer::new()
        .allow_origin(origin.clone())
        .allow_headers([header::CONTENT_TYPE])
        .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE]);
    Router::new()
        .nest("/api", api)
        .with_state(app)
        .layer(cors)
        .layer(middleware::from_fn(move |req: Request, next: Next| {
            let allowed = req.headers().get(header::HOST) == Some(&host)
                && req
                    .headers()
                    .get_all(header::ORIGIN)
                    .iter()
                    .all(|value| value == origin);
            async move {
                if allowed {
                    next.run(req).await
                } else {
                    Error::new(
                        StatusCode::FORBIDDEN,
                        "origin_denied",
                        "Untrusted host or browser origin",
                    )
                    .into_response()
                }
            }
        }))
}
fn address(prefix: &str, default: u16) -> Result<SocketAddr> {
    let host = env::var(format!("SYNAPSE_{prefix}_HOST")).unwrap_or_else(|_| "127.0.0.1".into());
    let ip = if host == "localhost" {
        IpAddr::from([127, 0, 0, 1])
    } else {
        host.parse()
            .map_err(|_| Error::bad("Expected a loopback IP address"))?
    };
    if !ip.is_loopback() {
        return Err(Error::bad("Synapse requires a loopback address"));
    }
    let port = env::var(format!("SYNAPSE_{prefix}_PORT"))
        .unwrap_or_else(|_| default.to_string())
        .parse()
        .map_err(|_| Error::bad("Invalid port"))?;
    Ok(SocketAddr::new(ip, port))
}
async fn serve() -> Result<()> {
    let listener = tokio::net::TcpListener::bind(address("API", 4184)?)
        .await
        .map_err(|e| Error::bad(format!("Cannot bind local API: {e}")))?;
    let bound = listener.local_addr()?;
    let origin = HeaderValue::from_str(&format!("http://{}", address("WEB", 4173)?))
        .map_err(|_| Error::bad("Invalid web address"))?;
    let path =
        PathBuf::from(env::var_os("SYNAPSE_DB").unwrap_or_else(|| ".synapse/study.sqlite".into()));
    if path.as_os_str().is_empty() {
        return Err(Error::bad("SYNAPSE_DB must not be empty"));
    }
    let demo = matches!(env::var("SYNAPSE_DEMO_DATA").as_deref(), Ok("1" | "true"));
    let routes = router(App::open(path, demo)?, bound, origin);
    println!("Synapse local API listening on http://{bound}/api");
    axum::serve(listener, routes)
        .with_graceful_shutdown(shutdown())
        .await?;
    Ok(())
}
async fn shutdown() {
    #[cfg(unix)]
    if let Ok(mut term) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
    {
        tokio::select! { _=term.recv()=>(), _=tokio::signal::ctrl_c()=>() }
        return;
    }
    let _ = tokio::signal::ctrl_c().await;
}
#[tokio::main]
async fn main() -> std::process::ExitCode {
    if let Err(error) = serve().await {
        eprintln!("Synapse: {}", error.2);
        return std::process::ExitCode::FAILURE;
    }
    std::process::ExitCode::SUCCESS
}
