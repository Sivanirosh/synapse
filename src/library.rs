use super::*;
use axum::{
    extract::{DefaultBodyLimit, Multipart, Path, State},
    routing::{delete, get, patch, post},
};
use serde::{Deserialize, Serialize};
use std::{
    env, fs, io,
    process::Stdio,
    time::{Duration, Instant},
};
use tempfile::NamedTempFile;
use tokio::{
    io::AsyncWriteExt,
    process::{Child, Command},
    time::{sleep, timeout},
};

const MAX_BYTES: u64 = 256 * 1024 * 1024 * 1024;
const REGISTRY: &str = "local-models.json";

pub fn routes() -> Router<App> {
    Router::new()
        .route("/settings/local-models", get(list))
        .route(
            "/settings/local-models/import",
            post(import).layer(DefaultBodyLimit::max(
                usize::try_from(MAX_BYTES + 65536).unwrap_or(usize::MAX),
            )),
        )
        .route("/settings/local-models/scan", post(scan))
        .route("/settings/local-models/open-folder", post(folder))
        .route("/settings/local-models/{id}/select", patch(select))
        .route("/settings/local-models/{id}", delete(remove))
        .route("/local-model/runtime", get(status))
        .route("/local-model/runtime/start", post(start))
        .route("/local-model/runtime/restart", post(restart))
        .route("/local-model/runtime/stop", post(stop))
        .route("/local-model/runtime/check", post(check))
}

pub struct Library {
    dir: PathBuf,
    child: Option<Child>,
    runtime: Value,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Registry {
    #[serde(skip_serializing_if = "Option::is_none")]
    selected_model_id: Option<String>,
    models: Vec<Profile>,
}
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Profile {
    model_id: String,
    filename: String,
    size_bytes: u64,
    imported_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    sha256: Option<String>,
}

fn storage(e: io::Error) -> Error {
    match e.kind() {
        io::ErrorKind::PermissionDenied => Error::new(
            StatusCode::FORBIDDEN,
            "permission_denied",
            "Model folder access denied",
        ),
        io::ErrorKind::StorageFull => Error::new(
            StatusCode::INSUFFICIENT_STORAGE,
            "insufficient_storage",
            "Not enough space for this model",
        ),
        io::ErrorKind::AlreadyExists => duplicate(),
        _ => Error::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "model_storage_unavailable",
            "Cannot access model storage",
        ),
    }
}
fn duplicate() -> Error {
    Error::new(
        StatusCode::CONFLICT,
        "model_duplicate",
        "The model name is already in use",
    )
}
fn missing() -> Error {
    Error::new(
        StatusCode::NOT_FOUND,
        "model_not_found",
        "Local model not found",
    )
}
fn invalid() -> Error {
    Error::new(
        StatusCode::BAD_REQUEST,
        "invalid_model_file",
        "Choose one nonempty .gguf file",
    )
}
fn too_large() -> Error {
    Error::new(
        StatusCode::PAYLOAD_TOO_LARGE,
        "model_file_too_large",
        "Model exceeds 256 GiB",
    )
}
fn stem(filename: &str) -> Result<&str> {
    let (stem, ext) = filename.rsplit_once('.').ok_or_else(invalid)?;
    if !ext.eq_ignore_ascii_case("gguf")
        || stem.trim().is_empty()
        || filename.contains(['/', '\\', ':'])
        || filename.chars().any(char::is_control)
    {
        return Err(invalid());
    }
    Ok(stem)
}
fn slug(name: &str) -> String {
    let id = name
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-")
        .to_ascii_lowercase();
    if id.is_empty() {
        "local-model".into()
    } else {
        id
    }
}

impl Library {
    pub fn new() -> Result<Self> {
        let var = |name: &str| {
            env::var_os(name)
                .filter(|v| !v.is_empty())
                .map(PathBuf::from)
        };
        let dir = match var("SYNAPSE_MODEL_DIRECTORY") {
            Some(path) => path,
            None => var("XDG_DATA_HOME")
                .or_else(|| var("HOME").map(|p| p.join(".local/share")))
                .ok_or_else(Error::internal)?
                .join("synapse/models"),
        };
        Ok(Self {
            dir: std::path::absolute(dir)?,
            child: None,
            runtime: json!({"status":"stopped","managed":false,"runtime":"llama.cpp","port":8081,"baseUrl":"http://127.0.0.1:8081","checkedAt":now()}),
        })
    }
    fn directory(&self) -> Result<PathBuf> {
        fs::create_dir_all(&self.dir).map_err(storage)?;
        self.dir.canonicalize().map_err(storage)
    }
    fn registry(&self) -> Result<Registry> {
        let path = self.directory()?.join(REGISTRY);
        let data = match fs::symlink_metadata(&path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Registry::default()),
            Err(e) => return Err(storage(e)),
            Ok(m) if !m.is_file() || m.len() > 16 * 1024 * 1024 => {
                return Err(storage(io::ErrorKind::InvalidData.into()));
            }
            Ok(_) => fs::read(path).map_err(storage)?,
        };
        let registry: Registry = serde_json::from_slice(&data)
            .map_err(|_| storage(io::ErrorKind::InvalidData.into()))?;
        for p in &registry.models {
            stem(&p.filename)?;
            if p.model_id != slug(&p.model_id) {
                return Err(invalid());
            }
        }
        Ok(registry)
    }
    fn save(&self, r: &Registry) -> Result<()> {
        let file = NamedTempFile::new_in(&self.dir).map_err(storage)?;
        let data = serde_json::to_vec(r)?;
        if data.len() > 16 * 1024 * 1024 {
            return Err(storage(io::ErrorKind::InvalidData.into()));
        }
        io::Write::write_all(&mut file.as_file(), &data).map_err(storage)?;
        file.as_file().sync_all().map_err(storage)?;
        file.persist(self.dir.join(REGISTRY))
            .map_err(|e| storage(e.error))?;
        Ok(())
    }
    fn present(&self, p: &Profile) -> bool {
        self.dir
            .join(&p.filename)
            .symlink_metadata()
            .is_ok_and(|m| m.is_file() && (1..=MAX_BYTES).contains(&m.len()))
    }
    fn view(&self, r: &Registry) -> Value {
        let mut data = json!(r);
        data["modelDirectory"] = json!(self.dir);
        for (i, p) in r.models.iter().enumerate() {
            let item = &mut data["models"][i];
            item["path"] = json!(self.dir.join(&p.filename));
            item["displayName"] = json!(p.filename.rsplit_once('.').map(|v| v.0));
            item["runtime"] = json!("llama.cpp");
            item["selected"] = json!(r.selected_model_id.as_ref() == Some(&p.model_id));
            item["filePresent"] = json!(self.present(p));
        }
        data
    }
    fn commit(&self, app: &App, r: &Registry, activate: Option<&str>) -> Result<Value> {
        let mut model = app.model.lock().map_err(|_| Error::internal())?;
        let mut next = model.clone();
        if let Some(id) = activate {
            next.select(id, None)?;
        }
        self.save(r)?;
        *model = next;
        Ok(json!({"localModels":self.view(r),"modelConnection":model.config()}))
    }
}

async fn list(State(app): State<App>) -> Reply {
    let lib = app.library.lock().await;
    ok(json!({"localModels":lib.view(&lib.registry()?)}))
}
async fn scan(State(app): State<App>) -> Reply {
    let lib = app.library.lock().await;
    let mut r = lib.registry()?;
    let before = r.models.len();
    let mut entries = fs::read_dir(&lib.dir)
        .map_err(storage)?
        .collect::<io::Result<Vec<_>>>()
        .map_err(storage)?;
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let Ok(filename) = entry.file_name().into_string() else {
            continue;
        };
        let Ok(name) = stem(&filename) else { continue };
        if !entry.file_type().map_err(storage)?.is_file()
            || r.models.iter().any(|p| p.filename == filename)
        {
            continue;
        }
        let size_bytes = entry.metadata().map_err(storage)?.len();
        if !(1..=MAX_BYTES).contains(&size_bytes) {
            continue;
        }
        let base = slug(name);
        let mut model_id = base.clone();
        let mut suffix = 2;
        while r.models.iter().any(|p| p.model_id == model_id) {
            model_id = format!("{base}-{suffix}");
            suffix += 1;
        }
        r.models.push(Profile {
            model_id,
            filename,
            size_bytes,
            imported_at: now(),
            sha256: None,
        });
    }
    let present = |p: &&Profile| lib.present(p);
    let previous = r.selected_model_id.take();
    r.selected_model_id = r
        .models
        .iter()
        .find(|p| Some(&p.model_id) == previous.as_ref() && present(p))
        .or_else(|| r.models[before..].iter().find(present))
        .or_else(|| r.models.iter().find(present))
        .map(|p| p.model_id.clone());
    let activate = r
        .selected_model_id
        .as_deref()
        .filter(|id| Some(*id) != previous.as_deref());
    let mut data = lib.commit(&app, &r, activate)?;
    data["registeredCount"] = json!(r.models.len() - before);
    data["missingCount"] = json!(r.models.len() - r.models.iter().filter(present).count());
    ok(data)
}
async fn select(State(app): State<App>, Path(id): Path<String>) -> Reply {
    let lib = app.library.lock().await;
    let mut r = lib.registry()?;
    if !r.models.iter().any(|p| p.model_id == id && lib.present(p)) {
        return Err(missing());
    }
    r.selected_model_id = Some(id);
    ok(lib.commit(&app, &r, r.selected_model_id.as_deref())?)
}
async fn remove(State(app): State<App>, Path(id): Path<String>, Json(body): Json<Value>) -> Reply {
    let mut lib = app.library.lock().await;
    let mut r = lib.registry()?;
    let index = r
        .models
        .iter()
        .position(|p| p.model_id == id)
        .ok_or_else(missing)?;
    lib.refresh()?;
    if lib.child.is_some() && lib.runtime["modelId"] == id {
        return Err(Error::new(
            StatusCode::CONFLICT,
            "model_in_use",
            "Stop llama.cpp before removing this model",
        ));
    }
    let delete = body["deleteFile"]
        .as_bool()
        .ok_or_else(|| Error::bad("Expected deleteFile"))?;
    if delete && body["confirmation"] != "DELETE LOCAL MODEL FILE" {
        return Err(Error::new(
            StatusCode::BAD_REQUEST,
            "model_delete_confirmation_required",
            "Type DELETE LOCAL MODEL FILE to confirm",
        ));
    }
    let profile = r.models.remove(index);
    let old = r.selected_model_id.clone();
    if old.as_ref() == Some(&id) {
        r.selected_model_id = None;
    }
    lib.save(&r)?;
    if delete
        && let Err(e) = fs::remove_file(lib.dir.join(&profile.filename))
        && e.kind() != io::ErrorKind::NotFound
    {
        r.models.insert(index, profile);
        r.selected_model_id = old;
        lib.save(&r)?;
        return Err(storage(e));
    }
    let mut model = app.model.lock().map_err(|_| Error::internal())?;
    model.removed(&id);
    ok(json!({"localModels":lib.view(&r),"modelConnection":model.config()}))
}
async fn folder(State(app): State<App>) -> Reply {
    let dir = app.library.lock().await.directory()?;
    let unsupported = || {
        Error::new(
            StatusCode::NOT_IMPLEMENTED,
            "open_folder_unsupported",
            "Cannot open the model folder",
        )
    };
    if !cfg!(target_os = "linux") {
        return Err(unsupported());
    }
    let result = Command::new("xdg-open")
        .arg(&dir)
        .env_remove("SYNAPSE_MODEL_API_KEY")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
        .map_err(|_| unsupported())?;
    if !result.success() {
        return Err(unsupported());
    }
    ok(json!({"opened":true,"modelDirectory":dir}))
}

async fn import(State(app): State<App>, mut form: Multipart) -> Reply {
    let dir = app.library.lock().await.directory()?;
    let mut temp = None;
    let mut stamp = None;
    let mut size_bytes = 0;
    let mut hash = Sha256::new();
    let malformed = |e: axum::extract::multipart::MultipartError| {
        if e.status() == StatusCode::PAYLOAD_TOO_LARGE {
            too_large()
        } else {
            invalid()
        }
    };
    while let Some(mut field) = form.next_field().await.map_err(malformed)? {
        match field.name() {
            Some("importedAt") if stamp.is_none() => {
                let mut bytes = Vec::new();
                while let Some(chunk) = field.chunk().await.map_err(malformed)? {
                    if bytes.len() + chunk.len() > 128 {
                        return Err(invalid());
                    }
                    bytes.extend_from_slice(&chunk);
                }
                let date = chrono::DateTime::parse_from_rfc3339(&String::from_utf8_lossy(&bytes))
                    .map_err(|_| invalid())?;
                stamp = Some(
                    date.to_utc()
                        .to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
                );
            }
            Some("file") if temp.is_none() => {
                let name = stem(field.file_name().ok_or_else(invalid)?)?;
                let safe: String = name
                    .trim()
                    .chars()
                    .take(180)
                    .map(|c| {
                        if c.is_ascii_alphanumeric() || "._ -".contains(c) {
                            c
                        } else {
                            '_'
                        }
                    })
                    .collect();
                let file = NamedTempFile::new_in(&dir).map_err(storage)?;
                let mut output = tokio::fs::File::from_std(file.reopen().map_err(storage)?);
                while let Some(chunk) = field.chunk().await.map_err(malformed)? {
                    size_bytes += chunk.len() as u64;
                    if size_bytes > MAX_BYTES {
                        return Err(too_large());
                    }
                    hash.update(&chunk);
                    output.write_all(&chunk).await.map_err(storage)?;
                }
                if size_bytes == 0 {
                    return Err(invalid());
                }
                output.flush().await.map_err(storage)?;
                output.sync_all().await.map_err(storage)?;
                temp = Some((file, safe));
            }
            _ => return Err(invalid()),
        }
    }
    let (file, name) = temp.ok_or_else(invalid)?;
    let filename = format!("{name}.gguf");
    let model_id = slug(&name);
    let lib = app.library.lock().await;
    let mut r = lib.registry()?;
    if r.models
        .iter()
        .any(|p| p.model_id == model_id || p.filename == filename)
    {
        return Err(duplicate());
    }
    let path = dir.join(&filename);
    file.persist_noclobber(&path)
        .map_err(|e| storage(e.error))?;
    r.selected_model_id = Some(model_id.clone());
    r.models.push(Profile {
        model_id,
        filename,
        size_bytes,
        imported_at: stamp.unwrap_or_else(now),
        sha256: Some(format!("{:x}", hash.finalize())),
    });
    match lib.commit(&app, &r, r.selected_model_id.as_deref()) {
        Ok(data) => created(data),
        Err(e) => {
            fs::remove_file(path).map_err(storage)?;
            Err(e)
        }
    }
}

fn failed() -> Error {
    Error::new(
        StatusCode::SERVICE_UNAVAILABLE,
        "llama_server_start_failed",
        "llama-server failed to start or exited unexpectedly",
    )
}

impl Library {
    fn report(&self) -> Reply {
        ok(json!({"runtime":self.runtime}))
    }
    fn state(&mut self, status: &str, error: Option<&Error>) {
        self.runtime["status"] = json!(status);
        self.runtime["checkedAt"] = json!(now());
        self.runtime["managed"] = json!(self.child.is_some());
        if let Some(fields) = self.runtime.as_object_mut() {
            fields.remove("errorCode");
            fields.remove("errorMessage");
            if self.child.is_none() {
                fields.remove("pid");
                fields.remove("latencyMs");
            }
        }
        if let Some(e) = error {
            self.runtime["errorCode"] = json!(e.1);
            self.runtime["errorMessage"] = json!(e.2);
        }
    }
    fn refresh(&mut self) -> Result<()> {
        if let Some(child) = &mut self.child
            && child.try_wait()?.is_some()
        {
            self.child = None;
            self.state("error", Some(&failed()));
        }
        Ok(())
    }
    async fn terminate(&mut self) -> Result<()> {
        if let Some(child) = &mut self.child {
            child.kill().await?;
        }
        self.child = None;
        self.state("stopped", None);
        Ok(())
    }
}

async fn healthy(client: &reqwest::Client, port: u16) -> bool {
    let Ok(mut response) = client
        .get(format!("http://127.0.0.1:{port}/health"))
        .timeout(Duration::from_secs(3))
        .send()
        .await
    else {
        return false;
    };
    if !response.status().is_success() {
        return false;
    }
    let mut bytes = Vec::new();
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) if bytes.len() + chunk.len() <= 65536 => {
                bytes.extend_from_slice(&chunk)
            }
            Ok(None) => {
                return serde_json::from_slice::<Value>(&bytes)
                    .is_ok_and(|data| data["status"] == "ok");
            }
            _ => return false,
        }
    }
}
async fn status(State(app): State<App>) -> Reply {
    let mut lib = app.library.lock().await;
    lib.refresh()?;
    lib.report()
}
async fn stop(State(app): State<App>) -> Reply {
    let mut lib = app.library.lock().await;
    lib.terminate().await?;
    lib.report()
}
async fn check(State(app): State<App>) -> Reply {
    let mut lib = app.library.lock().await;
    lib.refresh()?;
    if lib.child.is_some() {
        let started = Instant::now();
        let port = lib.runtime["port"].as_u64().ok_or_else(Error::internal)? as u16;
        if healthy(&model::client()?, port).await {
            lib.state("running", None);
        } else {
            lib.state(
                "error",
                Some(&Error::new(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "model_unavailable",
                    "llama.cpp failed the health check",
                )),
            );
        }
        lib.runtime["latencyMs"] = json!(started.elapsed().as_millis());
        lib.refresh()?;
    }
    lib.report()
}
async fn start(State(app): State<App>, body: Option<Json<Value>>) -> Reply {
    launch(app, body, false).await
}
async fn restart(State(app): State<App>, body: Option<Json<Value>>) -> Reply {
    launch(app, body, true).await
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Start {
    model_id: Option<String>,
    port: Option<u16>,
    context_size: Option<u32>,
}
async fn launch(app: App, body: Option<Json<Value>>, restart: bool) -> Reply {
    let input: Start = body
        .map(|Json(v)| serde_json::from_value(v))
        .transpose()?
        .unwrap_or_default();
    let port = input.port.unwrap_or(8081);
    let context = input.context_size.unwrap_or(8192);
    if port < 1024 || !(512..=262144).contains(&context) {
        return Err(Error::bad("Invalid port or context size"));
    }
    let mut lib = app.library.lock().await;
    let r = lib.registry()?;
    let id = input.model_id.or(r.selected_model_id).ok_or_else(|| {
        Error::new(
            StatusCode::CONFLICT,
            "model_not_selected",
            "Select a GGUF model first",
        )
    })?;
    let profile = r
        .models
        .iter()
        .find(|p| p.model_id == id)
        .ok_or_else(missing)?;
    if !lib.present(profile) {
        return Err(Error::new(
            StatusCode::NOT_FOUND,
            "model_file_missing",
            "The selected GGUF file is missing",
        ));
    }
    let path = lib.dir.join(&profile.filename);
    let client = model::client()?;
    lib.refresh()?;
    if !restart
        && lib.child.is_some()
        && lib.runtime["modelId"] == id
        && lib.runtime["port"] == port
        && lib.runtime["contextSize"] == context
        && healthy(&client, port).await
    {
        lib.state("running", None);
        app.model
            .lock()
            .map_err(|_| Error::internal())?
            .select(&id, Some(port))?;
        return lib.report();
    }
    if lib.child.is_some() && lib.runtime["port"] == port {
        lib.terminate().await?;
    }
    let listener = tokio::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, port))
        .await
        .map_err(|e| match e.kind() {
            io::ErrorKind::AddrInUse => Error::new(
                StatusCode::CONFLICT,
                "port_in_use",
                "The selected port is in use",
            ),
            _ => failed(),
        })?;
    let bin = env::var_os("SYNAPSE_LLAMA_SERVER_BIN")
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| "llama-server".into());
    let unavailable = || {
        Error::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "llama_server_missing",
            "Install llama-server or set SYNAPSE_LLAMA_SERVER_BIN to an absolute path",
        )
    };
    if !bin.is_absolute() && bin != std::path::Path::new("llama-server") {
        return Err(unavailable());
    }
    lib.terminate().await?;
    drop(listener);
    let mut child = Command::new(bin)
        .arg("-m")
        .arg(&path)
        .args([
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
            "--alias",
            &id,
            "--ctx-size",
            &context.to_string(),
        ])
        .env_remove("SYNAPSE_MODEL_API_KEY")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| match e.kind() {
            io::ErrorKind::NotFound => unavailable(),
            io::ErrorKind::PermissionDenied => storage(e),
            _ => failed(),
        })?;
    let ready = timeout(Duration::from_secs(120), async {
        loop {
            tokio::select! {
                _=child.wait()=>return Err(failed()),
                ok=healthy(&client,port)=>if ok && child.try_wait()?.is_none(){return Ok(());},
            }
            sleep(Duration::from_millis(250)).await;
        }
    })
    .await
    .unwrap_or_else(|_| {
        Err(Error::new(
            StatusCode::GATEWAY_TIMEOUT,
            "model_start_timeout",
            "llama.cpp did not become ready within 120 seconds",
        ))
    });
    if let Err(e) = ready {
        let _ = child.kill().await;
        lib.state("error", Some(&e));
        return Err(e);
    }
    app.model
        .lock()
        .map_err(|_| Error::internal())?
        .select(&id, Some(port))?;
    lib.runtime = json!({"status":"running","managed":true,"runtime":"llama.cpp","modelId":id,"modelPath":path,"baseUrl":format!("http://127.0.0.1:{port}"),"port":port,"contextSize":context,"pid":child.id(),"checkedAt":now()});
    lib.child = Some(child);
    lib.report()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;

    #[tokio::test]
    async fn an_occupied_port_never_becomes_a_managed_model() {
        let dir = tempfile::tempdir().unwrap();
        let app = App::open(dir.path().join("test.sqlite"), false).unwrap();
        app.library.lock().await.dir = dir.path().to_owned();
        fs::write(dir.path().join("tiny.gguf"), b"tiny").unwrap();
        assert_eq!(scan(State(app.clone())).await.unwrap().0, StatusCode::OK);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        assert_eq!(
            start(State(app.clone()), Some(Json(json!({"port":port}))))
                .await
                .unwrap_err()
                .1,
            "port_in_use"
        );
        assert_eq!(
            status(State(app)).await.unwrap().1.0["runtime"]["managed"],
            false
        );
    }

    #[tokio::test]
    async fn rescanning_an_unchanged_selection_preserves_the_active_connection() {
        let dir = tempfile::tempdir().unwrap();
        let app = App::open(dir.path().join("test.sqlite"), false).unwrap();
        app.library.lock().await.dir = dir.path().to_owned();
        fs::write(dir.path().join("tiny.gguf"), b"tiny").unwrap();
        let api = routes().merge(model::routes()).with_state(app);
        let send = async |request: Request<Body>| {
            let response = api.clone().oneshot(request).await.unwrap();
            assert_eq!(response.status(), StatusCode::OK);
            let bytes = axum::body::to_bytes(response.into_body(), 65536)
                .await
                .unwrap();
            serde_json::from_slice::<Value>(&bytes).unwrap()
        };
        let scan = || {
            Request::post("/settings/local-models/scan")
                .body(Body::empty())
                .unwrap()
        };
        assert_eq!(send(scan()).await["modelConnection"]["model"], "tiny");
        let patch = Request::patch("/model-connection")
            .header("content-type", "application/json")
            .body(Body::from(
                json!({
                    "source":"api", "runtime":"openai-compatible", "providerName":"stub",
                    "baseUrl":"http://127.0.0.1:9000/v1", "model":"test", "apiKey":"dummy"
                })
                .to_string(),
            ))
            .unwrap();
        let configured = send(patch).await;
        assert_eq!(configured["modelConnection"]["apiKeyConfigured"], true);
        let result = send(scan()).await;
        assert_eq!(result["modelConnection"], configured["modelConnection"]);
        let get = Request::get("/model-connection")
            .body(Body::empty())
            .unwrap();
        assert_eq!(send(get).await, configured);
    }

    #[tokio::test]
    async fn import_selects_and_hashes_without_overwriting_or_unconfirmed_deletion() {
        let dir = tempfile::tempdir().unwrap();
        let app = App::open(dir.path().join("test.sqlite"), false).unwrap();
        app.library.lock().await.dir = dir.path().to_owned();
        let api = routes().with_state(app.clone());
        let upload = |filename: &str| {
            Request::post("/settings/local-models/import").header("content-type","multipart/form-data; boundary=test").body(Body::from(format!("--test\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n\r\nabc\r\n--test--\r\n"))).unwrap()
        };
        assert_eq!(
            api.clone()
                .oneshot(upload("../tiny.gguf"))
                .await
                .unwrap()
                .status(),
            400
        );
        let response = api
            .clone()
            .oneshot(upload("Tiny Model.gguf"))
            .await
            .unwrap();
        assert_eq!(response.status(), 201);
        let bytes = axum::body::to_bytes(response.into_body(), 65536)
            .await
            .unwrap();
        let result: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(result["modelConnection"]["model"], "tiny-model");
        assert_eq!(
            result["localModels"]["models"][0]["sha256"],
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            api.oneshot(upload("Tiny Model.gguf"))
                .await
                .unwrap()
                .status(),
            409
        );
        let remove = |delete| {
            remove(
                State(app.clone()),
                Path("tiny-model".into()),
                Json(json!({"deleteFile":delete})),
            )
        };
        assert_eq!(
            remove(true).await.unwrap_err().1,
            "model_delete_confirmation_required"
        );
        assert_eq!(remove(false).await.unwrap().0, StatusCode::OK);
        let path = dir.path().join("Tiny Model.gguf");
        assert_eq!(fs::read(&path).unwrap(), b"abc");
        assert_eq!(
            scan(State(app.clone())).await.unwrap().1.0["registeredCount"],
            1
        );
        fs::remove_file(path).unwrap();
        assert_eq!(scan(State(app)).await.unwrap().1.0["missingCount"], 1);
    }
}
