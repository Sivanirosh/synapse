use super::*;

use axum::{
    extract::State,
    routing::{get, post},
};
use rusqlite::backup::{Backup, StepResult};
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::Path,
};

pub fn routes() -> Router<App> {
    Router::new()
        .route(
            "/settings/storage",
            get(|State(app): State<App>| run(app, Operation::Health)),
        )
        .route(
            "/settings/storage/backup",
            post(|State(app): State<App>, Json(input)| run(app, Operation::Backup(input))),
        )
        .route(
            "/settings/storage/restore",
            post(|State(app): State<App>, Json(input)| run(app, Operation::Restore(input))),
        )
        .route(
            "/settings/storage/reset",
            post(|State(app): State<App>, Json(input)| run(app, Operation::Reset(input))),
        )
}

enum Operation {
    Health,
    Backup(Value),
    Restore(Value),
    Reset(Value),
}

async fn run(app: App, op: Operation) -> Reply {
    tokio::task::spawn_blocking(move || storage(&app, op))
        .await
        .map_err(|_| Error::internal())?
        .map_err(|err| {
            if err.1 == "internal_error" {
                Error::new(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "database_busy",
                    "Storage operation failed.",
                )
            } else {
                err
            }
        })
}

fn storage(app: &App, op: Operation) -> Reply {
    let runtime = runtime(app)?;
    let mut db = app.db()?;
    if runtime["databaseMode"] != "persistent" {
        let message = "Backup, restore, and reset require a persistent database.";
        if !matches!(op, Operation::Health) {
            return Err(Error::new(
                StatusCode::CONFLICT,
                "storage_unavailable",
                message,
            ));
        }
        return ok(json!({"storage":{"runtime":runtime,"health":{
            "status":"unavailable", "checkedAt":now(), "databaseMode":runtime["databaseMode"],
            "dataPresent":has_data(&db)?, "writable":false, "sqliteIntegrity":"not_checked",
            "errorCode":"storage_unavailable", "errorMessage":message
        }}}));
    }
    let path = std::path::absolute(&app.path)?;
    let parent = path.parent().ok_or_else(Error::internal)?;
    let default_dir = parent.join("backups");
    let mut result = json!({});
    match op {
        Operation::Health => (),
        Operation::Backup(body) => {
            let dir = match body.get("backupDirectory") {
                Some(_) => std::path::absolute(required(&body, "backupDirectory")?)?,
                None if body.is_object() => default_dir.join(format!("synapse-backup-{}", id())),
                _ => return Err(Error::bad("Expected a backup request")),
            };
            return created(json!({"backup":backup(&db,&path,&dir)?}));
        }
        Operation::Restore(body) => {
            if has_data(&db)? && !(body["overwrite"] == true && body["confirmation"] == "RESTORE") {
                return Err(Error::new(
                    StatusCode::CONFLICT,
                    "restore_would_overwrite",
                    "Confirm overwrite to replace local data.",
                ));
            }
            let dir = std::path::absolute(required(&body, "backupDirectory")?)?;
            verify(&db)?;
            let mut chat = app.chat.lock().map_err(|_| Error::internal())?;
            result["backup"] = restore(&mut db, &dir)?;
            *chat = Default::default();
        }
        Operation::Reset(body) => {
            let mut chat = app.chat.lock().map_err(|_| Error::internal())?;
            reset(&mut db, &body)?;
            *chat = Default::default();
            result["ok"] = json!(true);
        }
    }
    let healthy = integrity(&db).unwrap_or(false);
    let status = if healthy { "ok" } else { "error" };
    let mut health = json!({
        "status":status, "checkedAt":now(), "databaseMode":"persistent", "databasePath":path,
        "dataDirectory":parent, "defaultBackupDirectory":default_dir, "dataPresent":has_data(&db).unwrap_or(true),
        "writable":!db.is_readonly(rusqlite::MAIN_DB)?, "sqliteIntegrity":status
    });
    if let Ok(metadata) = fs::metadata(&path) {
        health["databaseSizeBytes"] = json!(metadata.len());
    }
    if !healthy {
        health["errorCode"] = json!("database_busy");
        health["errorMessage"] = json!("SQLite integrity check failed.");
    }
    result["storage"] = json!({"runtime":runtime,"health":health});
    ok(result)
}

fn has_data(db: &Connection) -> Result<bool> {
    Ok(db.query_row("SELECT EXISTS(SELECT 1 FROM decks)", [], |row| row.get(0))?)
}

fn integrity(db: &Connection) -> rusqlite::Result<bool> {
    Ok(
        db.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))? == "ok"
            && !db.prepare("PRAGMA foreign_key_check")?.exists([])?,
    )
}

fn invalid() -> Error {
    Error::new(
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_backup",
        "Invalid Synapse backup.",
    )
}
fn unsupported() -> Error {
    Error::new(
        StatusCode::UNPROCESSABLE_ENTITY,
        "schema_version_unsupported",
        "Unsupported Synapse backup schema.",
    )
}
fn file_error(err: io::Error) -> Error {
    match err.kind() {
        io::ErrorKind::PermissionDenied => Error::new(
            StatusCode::FORBIDDEN,
            "permission_denied",
            "Filesystem permission denied.",
        ),
        io::ErrorKind::AlreadyExists => Error::conflict("Choose a new backup directory."),
        io::ErrorKind::NotFound => invalid(),
        _ => Error::internal(),
    }
}

fn schema(db: &Connection) -> rusqlite::Result<Vec<String>> {
    db.prepare("SELECT json_array(type,name,tbl_name,sql) FROM sqlite_schema ORDER BY type,name")?
        .query_map([], |r| r.get(0))?
        .collect()
}

fn verify(db: &Connection) -> Result<()> {
    let template = open(Path::new(":memory:"))?;
    for pragma in ["PRAGMA application_id", "PRAGMA user_version"] {
        let value = |c: &Connection| c.query_row(pragma, [], |r| r.get::<_, i64>(0));
        if value(db).map_err(|_| invalid())? != value(&template)? {
            return Err(unsupported());
        }
    }
    if schema(db).map_err(|_| invalid())? != schema(&template)?
        || !integrity(db).map_err(|_| invalid())?
    {
        return Err(invalid());
    }
    Ok(())
}

fn snapshot(from: &Connection, to: &mut Connection) -> Result<()> {
    if Backup::new(from, to)?.step(-1)? != StepResult::Done {
        return Err(Error::internal());
    }
    Ok(())
}

fn hash(path: &Path) -> Result<String> {
    let mut digest = Sha256::new();
    io::copy(&mut File::open(path)?, &mut digest)?;
    Ok(format!("{:x}", digest.finalize()))
}

fn details(dir: &Path, manifest: Value) -> Value {
    json!({"directory":dir,"manifestPath":dir.join("manifest.json"),"databasePath":dir.join("synapse.sqlite"),"manifest":manifest})
}

fn backup(db: &Connection, path: &Path, dir: &Path) -> Result<Value> {
    fs::create_dir_all(
        dir.parent()
            .ok_or_else(|| Error::bad("Invalid backup directory"))?,
    )
    .map_err(file_error)?;
    fs::create_dir(dir).map_err(file_error)?;
    let temp = tempfile::NamedTempFile::new_in(dir).map_err(file_error)?;
    {
        let mut copy = Connection::open(temp.path())?;
        snapshot(db, &mut copy)?;
        copy.execute_batch("PRAGMA journal_mode=DELETE;")?;
        verify(&copy)?;
    }
    let time = now();
    let manifest = json!({
        "format":"synapse.sqlite-backup","schemaVersion":1,"appVersion":env!("CARGO_PKG_VERSION"),"createdAt":time,
        "database":{"mode":"persistent","sourcePath":path,"fileName":"synapse.sqlite","sizeBytes":temp.as_file().metadata()?.len(),"sha256":hash(temp.path())?},
        "integrity":{"algorithm":"sha256","sqliteIntegrity":"ok","checkedAt":time},
        "rebuildable":{"semanticMemoryIndex":true,"statisticsProjections":true}
    });
    temp.persist_noclobber(dir.join("synapse.sqlite"))
        .map_err(|e| file_error(e.error))?;
    let mut file = File::create_new(dir.join("manifest.json")).map_err(file_error)?;
    file.write_all(manifest.to_string().as_bytes())?;
    file.sync_all()?;
    Ok(details(dir, manifest))
}

fn restore(db: &mut Connection, dir: &Path) -> Result<Value> {
    let file = |name: &str| -> Result<File> {
        let path = dir.join(name);
        if !path.symlink_metadata().map_err(file_error)?.is_file() {
            return Err(invalid());
        }
        File::open(path).map_err(file_error)
    };
    let manifest_file = file("manifest.json")?;
    if manifest_file.metadata()?.len() > 65536 {
        return Err(invalid());
    }
    let manifest: Value = serde_json::from_reader(io::BufReader::new(manifest_file.take(65536)))
        .map_err(|_| invalid())?;
    if manifest["format"] != "synapse.sqlite-backup" {
        return Err(invalid());
    }
    if manifest["schemaVersion"] != 1 {
        return Err(unsupported());
    }
    let data = &manifest["database"];
    let mut src = file("synapse.sqlite")?;
    let size = src.metadata()?.len();
    if data["fileName"] != "synapse.sqlite"
        || data["mode"] != "persistent"
        || data["sizeBytes"] != size
        || !data["sourcePath"].is_string()
        || !manifest["appVersion"].is_string()
        || !manifest["createdAt"].is_string()
        || !manifest["integrity"]["checkedAt"].is_string()
        || manifest["rebuildable"]["semanticMemoryIndex"] != true
        || manifest["rebuildable"]["statisticsProjections"] != true
        || manifest["integrity"]["algorithm"] != "sha256"
        || manifest["integrity"]["sqliteIntegrity"] != "ok"
    {
        return Err(invalid());
    }
    // Verify and restore the same private copy, without any adjacent SQLite journals.
    let temp = tempfile::tempdir()?;
    let mut staged = tempfile::NamedTempFile::new_in(temp.path())?;
    if io::copy(&mut src, &mut staged)? != size || data["sha256"] != hash(staged.path())? {
        return Err(invalid());
    }
    let mut copy =
        Connection::open_with_flags(staged.path(), rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|_| invalid())?;
    copy.execute_batch("PRAGMA trusted_schema=OFF;")
        .map_err(|_| invalid())?;
    verify(&copy)?;
    review::interrupt_pending(&mut copy)?;
    snapshot(&copy, db)?;
    Ok(details(dir, manifest))
}

fn reset(db: &mut Connection, body: &Value) -> Result<()> {
    let confirmation = match body["mode"].as_str() {
        Some("demo") => "RESET DEMO DATA",
        Some("all") => "RESET ALL LOCAL DATA",
        _ => return Err(Error::bad("Expected demo or all")),
    };
    if body["confirmation"] != confirmation {
        return Err(Error::new(
            StatusCode::BAD_REQUEST,
            "destructive_confirmation_required",
            format!("Type {confirmation} to confirm this reset."),
        ));
    }
    let tx = db.transaction()?;
    verify(&tx)?;
    if body["mode"] == "demo" {
        tx.execute("DELETE FROM decks WHERE demo=1", [])?;
        seed(&tx)?;
    } else {
        tx.execute_batch("DELETE FROM decks; DELETE FROM sqlite_sequence WHERE name='events';")?;
    }
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{Body, to_bytes},
        http::Request,
    };
    use tower::ServiceExt;

    async fn request(app: &App, path: &str, body: Value, status: u16) -> Value {
        let response = routes()
            .with_state(app.clone())
            .oneshot(
                Request::builder()
                    .uri(format!("/settings/storage{path}"))
                    .method(if path.is_empty() { "GET" } else { "POST" })
                    .header("content-type", "application/json")
                    .body(Body::from(body.to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        let code = response.status();
        let bytes = to_bytes(response.into_body(), 65536).await.unwrap();
        assert_eq!(code, status, "{bytes:?}");
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn backup_and_restore_preserve_personal_decks() {
        let root = tempfile::tempdir().unwrap();
        let app = App::open(root.path().join("live.sqlite"), false).unwrap();
        app.db().unwrap().execute_batch("PRAGMA journal_mode=WAL; INSERT INTO decks VALUES ('personal','Mine','en',NULL,'a','b',NULL,0)").unwrap();
        let info = request(&app, "", Value::Null, 200).await;
        assert_eq!(info["storage"]["health"]["dataPresent"], true);
        let backup = request(&app, "/backup", json!({}), 201).await;
        let input = json!({"backupDirectory":backup["backup"]["directory"]});
        request(&app, "/backup", input.clone(), 409).await;
        let denied = request(&app, "/restore", input.clone(), 409).await;
        assert_eq!(denied["error"]["code"], "restore_would_overwrite");
        request(
            &app,
            "/reset",
            json!({"mode":"all","confirmation":"RESET ALL LOCAL DATA"}),
            200,
        )
        .await;
        request(&app, "/restore", input, 200).await;
        active(&app.db().unwrap(), "personal").unwrap();
        request(
            &app,
            "/reset",
            json!({"mode":"all","confirmation":"RESET DEMO DATA"}),
            400,
        )
        .await;
        request(
            &app,
            "/reset",
            json!({"mode":"demo","confirmation":"RESET DEMO DATA"}),
            200,
        )
        .await;
        active(&app.db().unwrap(), "personal").unwrap();
        assert_eq!(
            app.db()
                .unwrap()
                .query_row("SELECT count(*) FROM decks WHERE demo=1", [], |r| r
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }

    #[tokio::test]
    async fn restore_rejects_tampering_even_with_a_recomputed_hash() {
        let root = tempfile::tempdir().unwrap();
        let app = App::open(root.path().join("live.sqlite"), false).unwrap();
        let backup = request(&app, "/backup", json!({}), 201).await;
        let backup = &backup["backup"];
        let db = Path::new(backup["databasePath"].as_str().unwrap());
        let manifest = backup["manifestPath"].as_str().unwrap();
        let mut metadata = backup["manifest"].clone();
        let input = json!({"backupDirectory":backup["directory"],"overwrite":true,"confirmation":"RESTORE"});
        app.db()
            .unwrap()
            .execute_batch("INSERT INTO decks VALUES ('keep','Mine','en',NULL,'a','b',NULL,0)")
            .unwrap();
        Connection::open(db)
            .unwrap()
            .execute_batch("PRAGMA user_version=2")
            .unwrap();
        let denied = request(&app, "/restore", input.clone(), 422).await;
        assert_eq!(denied["error"]["code"], "invalid_backup");
        for sql in [
            "PRAGMA application_id=0; PRAGMA user_version=1",
            "PRAGMA application_id=1398361665; PRAGMA user_version=9",
            "PRAGMA user_version=1; DROP INDEX active_session",
        ] {
            Connection::open(db).unwrap().execute_batch(sql).unwrap();
            metadata["database"]["sha256"] =
                json!(format!("{:x}", Sha256::digest(fs::read(db).unwrap())));
            fs::write(manifest, metadata.to_string()).unwrap();
            request(&app, "/restore", input.clone(), 422).await;
            active(&app.db().unwrap(), "keep").unwrap();
        }
    }
}
