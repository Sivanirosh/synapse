use reqwest::{Client, StatusCode};
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader},
    path::Path,
    process::{Child, Command, Stdio},
};

struct Server {
    child: Child,
    api: String,
}
impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
fn command(path: &Path) -> Command {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_synapse"));
    cmd.env_clear()
        .env("HOME", path.parent().unwrap())
        .env("SYNAPSE_DB", path)
        .env("SYNAPSE_MODEL_RUNTIME", "deterministic")
        .env("SYNAPSE_API_PORT", "0");
    cmd
}
fn start(path: &Path, demo: bool) -> Server {
    let mut child = command(path)
        .env("SYNAPSE_DEMO_DATA", if demo { "1" } else { "0" })
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut line = String::new();
    BufReader::new(child.stdout.take().unwrap())
        .read_line(&mut line)
        .unwrap();
    let api = line
        .trim()
        .strip_prefix("Synapse local API listening on ")
        .unwrap()
        .to_owned();
    Server { child, api }
}
async fn get(url: &str) -> Value {
    reqwest::get(url)
        .await
        .unwrap()
        .error_for_status()
        .unwrap()
        .json()
        .await
        .unwrap()
}

#[tokio::test]
async fn only_the_configured_browser_origin_can_mutate_the_decks() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("study.sqlite");
    let server = start(&path, false);
    let client = Client::new();
    let create = |origin: &str| {
        client
            .post(format!("{}/study-contexts", server.api))
            .header("Origin", origin)
            .json(&json!({"name":"  German  ","studyLanguage":"de"}))
            .send()
    };
    assert_eq!(
        create("https://untrusted.example").await.unwrap().status(),
        StatusCode::FORBIDDEN
    );
    let origin = "http://127.0.0.1:4173";
    let response = create(origin).await.unwrap();
    assert_eq!(response.status(), StatusCode::CREATED);
    assert_eq!(response.headers()["access-control-allow-origin"], origin);
    let deck = response.json::<Value>().await.unwrap()["deck"].clone();
    assert_eq!(deck["name"], "German");
    assert_eq!(deck["cardCount"], 0);
    assert!(create(origin).await.unwrap().status().is_client_error());
    let key = deck["id"].as_str().unwrap();
    client
        .patch(format!("{}/contexts/{key}/language", server.api))
        .json(&json!({"studyLanguage":"fr"}))
        .send()
        .await
        .unwrap()
        .error_for_status()
        .unwrap();
    drop(server);
    let server = start(&path, false);
    let dashboard = get(&format!("{}/dashboard", server.api)).await;
    assert_eq!(dashboard["contexts"][0]["studyLanguage"], "fr");
    client
        .post(format!("{}/study-contexts/{key}/archive", server.api))
        .send()
        .await
        .unwrap()
        .error_for_status()
        .unwrap();
    assert_eq!(
        get(&format!("{}/dashboard", server.api)).await["contexts"],
        json!([])
    );
}

#[tokio::test]
async fn deck_search_matches_card_text_not_json_punctuation() {
    let dir = tempfile::tempdir().unwrap();
    let server = start(&dir.path().join("study.sqlite"), true);
    let dashboard = get(&format!("{}/dashboard", server.api)).await;
    let deck = dashboard["primaryContextId"].as_str().unwrap();
    let url = format!("{}/decks/{deck}/review-cards", server.api);
    let mut counts = Vec::new();
    for query in ["%22", "%5B", "Bayes"] {
        let result = get(&format!("{url}?q={query}")).await;
        counts.push(result["cards"].as_array().unwrap().len());
    }
    assert_eq!(counts, [0, 0, 1]);
}

#[tokio::test]
async fn two_tabs_share_a_prompt_and_commit_only_one_outcome() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("study.sqlite");
    let server = start(&path, true);
    let client = Client::new();
    let dashboard = format!("{}/dashboard", server.api);
    let deck = get(&dashboard).await["primaryContextId"]
        .as_str()
        .unwrap()
        .to_owned();
    let sessions = format!("{}/contexts/{deck}/review/sessions", server.api);
    let open = || async {
        client
            .post(&sessions)
            .json(&json!({}))
            .send()
            .await
            .unwrap()
            .error_for_status()
            .unwrap()
            .json::<Value>()
            .await
            .unwrap()
    };
    let (a, b) = tokio::join!(open(), open());
    assert_eq!(a["session"], b["session"]);
    let session = a["session"]["id"].as_str().unwrap();
    let outcome = |kind: &str, body: Value| {
        client
            .post(format!(
                "{}/review/sessions/{session}/{kind}-outcome",
                server.api
            ))
            .json(&body)
            .send()
    };
    let prompt = &a["session"]["promptInstanceId"];
    let (first, second) = tokio::join!(
        outcome("memory", json!({"promptInstanceId":prompt,"rating":"Good"})),
        outcome(
            "calibration",
            json!({"promptInstanceId":prompt,"outcome":"Bad prompt"})
        )
    );
    let mut codes = [first.unwrap().status(), second.unwrap().status()];
    codes.sort();
    assert_eq!(codes, [StatusCode::OK, StatusCode::CONFLICT]);
    let next = open().await;
    assert_ne!(
        next["session"]["retrievalFacetId"],
        a["session"]["retrievalFacetId"]
    );
    let session = next["session"]["id"].as_str().unwrap();
    client.post(format!("{}/review/sessions/{session}/calibration-outcome",server.api))
        .json(&json!({"promptInstanceId":next["session"]["promptInstanceId"],"outcome":"Outside scope"}))
        .send().await.unwrap().error_for_status().unwrap();
    assert_eq!(get(&dashboard).await["dueTotal"], 1);
    let stats = get(&format!("{}/contexts/{deck}/insights", server.api)).await;
    assert_eq!(stats["statistics"]["dueCount"], 1);
    assert_eq!(
        stats["statistics"]["calibrationRate"]["totalReviewOutcomes"],
        2
    );
    let due = get(&format!("{}/decks/{deck}/review-cards?due=due", server.api)).await;
    assert_eq!(due["cards"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn invalid_library_configuration_does_not_seed_demo_data() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("study.sqlite");
    drop(start(&path, false));
    let result = command(&path)
        .env_remove("HOME")
        .env("SYNAPSE_DEMO_DATA", "1")
        .output()
        .unwrap();
    assert!(!result.status.success());

    let server = start(&path, false);
    assert_eq!(
        get(&format!("{}/dashboard", server.api)).await["contexts"],
        json!([])
    );
}

#[test]
fn refuses_foreign_database_without_changing_it() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("other.sqlite");
    rusqlite::Connection::open(&path)
        .unwrap()
        .execute_batch("CREATE TABLE other(id INTEGER);")
        .unwrap();
    let before = std::fs::read(&path).unwrap();
    let result = command(&path).output().unwrap();
    assert!(!result.status.success());
    assert_eq!(std::fs::read(path).unwrap(), before);
}
