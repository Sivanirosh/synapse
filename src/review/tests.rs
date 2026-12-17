use super::*;
use axum::{
    body::{Body, to_bytes},
    http::Request,
};
use tower::ServiceExt;

const START: &str = "/contexts/d/review/sessions";

fn fixture() -> (tempfile::TempDir, App) {
    let root = tempfile::tempdir().unwrap();
    let app = App::open(root.path().join("review.sqlite"), false).unwrap();
    let db = app.db().unwrap();
    db.execute_batch(
        "INSERT INTO decks(id,name,language,created,updated) VALUES('d','Deck','en','','')",
    )
    .unwrap();
    let at = "2026-01-01T00:00:00.000Z";
    for card in ["z", "a"] {
        db.execute(
            "INSERT INTO cards VALUES(?1,'d',?1,'math','Addition','Four',?2,?3,'[]',?4,?5)",
            params![
                card,
                json!({"expected":"Four","acceptedVariants":["4"]}),
                json!({"primary":"recall","promptText":"2+2?","alternates":[]}),
                at,
                initial(card, at)
            ],
        )
        .unwrap();
    }
    drop(db);
    (root, app)
}

async fn request(app: &App, path: &str, body: Value, status: u16) -> Value {
    let req = Request::builder()
        .method(if body.is_null() { "GET" } else { "POST" })
        .uri(path)
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .unwrap();
    let res = routes().with_state(app.clone()).oneshot(req).await.unwrap();
    let code = res.status();
    let bytes = to_bytes(res.into_body(), 65536).await.unwrap();
    assert_eq!(code, status, "{bytes:?}");
    serde_json::from_slice(&bytes).unwrap()
}

#[tokio::test]
async fn starts_once_and_commits_only_one_outcome_per_card() {
    let (_root, app) = fixture();
    let first = request(&app, START, json!({}), 201).await;
    assert_eq!(first["dueTotal"], 2);
    assert_eq!(first["card"]["facetId"], "z");
    let session = &first["session"];
    assert_eq!(
        request(&app, START, json!({}), 201).await["session"],
        *session
    );
    let path = format!("/review/sessions/{}", session["id"].as_str().unwrap());
    let prompt = &session["promptInstanceId"];
    let memory = format!("{path}/memory-outcome");
    request(
        &app,
        &memory,
        json!({"promptInstanceId":"wrong","rating":"Good"}),
        409,
    )
    .await;
    request(
        &app,
        &memory,
        json!({"promptInstanceId":prompt,"rating":"Bad prompt"}),
        400,
    )
    .await;
    request(
        &app,
        &memory,
        json!({"promptInstanceId":prompt,"rating":{"Good":null}}),
        400,
    )
    .await;
    let input = json!({"promptInstanceId":prompt,"rating":"Good"});
    let result = request(&app, &memory, input.clone(), 200).await;
    let state = &result["result"]["nextSchedulerState"];
    assert_eq!(state["reps"], 1);
    assert_eq!(state["state"], "Learning");
    assert_eq!(state["stabilityFast"].as_f64().unwrap() as f32, 3.13768);
    assert_eq!(
        state["due"],
        iso(state["lastReview"]
            .as_str()
            .unwrap()
            .parse::<DateTime<Utc>>()
            .unwrap()
            + Duration::minutes(10))
    );
    request(&app, &memory, input, 409).await;
    let second = request(&app, START, json!({}), 201).await;
    assert_eq!(second["dueTotal"], 1);
    let session = &second["session"];
    let path = format!("/review/sessions/{}", session["id"].as_str().unwrap());
    let prompt = &session["promptInstanceId"];
    request(
        &app,
        &format!("{path}/calibration-outcome"),
        json!({"promptInstanceId":prompt,"outcome":"Bad prompt"}),
        200,
    )
    .await;
    request(
        &app,
        &format!("{path}/memory-outcome"),
        json!({"promptInstanceId":prompt,"rating":"Easy"}),
        409,
    )
    .await;
    let empty = request(&app, START, json!({}), 409).await;
    assert!(
        empty["error"]["message"]
            .as_str()
            .unwrap()
            .contains("No due")
    );
    let db = app.db().unwrap();
    let unchanged: Value = db
        .query_row("SELECT scheduler FROM cards WHERE id='a'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(unchanged, second["card"]["fsrs"]);
    let stored: Value = db
        .query_row(
            "SELECT payload FROM events WHERE kind='memory' AND aggregate_id='z'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(stored["scheduler"], *state);
}

async fn set_model(app: &App, config: Value) {
    let response = model::routes()
        .with_state(app.clone())
        .oneshot(
            Request::patch("/model-connection")
                .header("content-type", "application/json")
                .body(Body::from(config.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert!(response.status().is_success());
}

async fn wait_for_job(app: &App, job: &Value) -> Value {
    let path = format!(
        "/feedback-jobs/{}",
        job["feedbackJob"]["id"].as_str().unwrap()
    );
    tokio::time::timeout(std::time::Duration::from_secs(3), async {
        loop {
            let snapshot = request(app, &path, Value::Null, 200).await;
            if snapshot["feedbackJob"]["status"] != "pending" {
                return snapshot;
            }
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap()
}

#[tokio::test]
async fn interrupted_feedback_preserves_the_answer_and_unlocks_manual_rating() {
    let (root, app) = fixture();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    set_model(
        &app,
        json!({"source":"local","runtime":"llama.cpp","baseUrl":base,"apiKey":""}),
    )
    .await;
    let start = request(&app, START, json!({}), 201).await;
    let session = &start["session"];
    let path = format!("/review/sessions/{}", session["id"].as_str().unwrap());
    let prompt = &session["promptInstanceId"];
    let response = request(
        &app,
        &format!("{path}/learner-response"),
        json!({"promptInstanceId":prompt,"response":{"kind":"text","text":"4"}}),
        201,
    )
    .await;
    let answer = &response["result"]["learnerResponse"];
    request(
        &app,
        &format!("{path}/feedback-jobs"),
        json!({"learnerResponseId":answer["id"]}),
        202,
    )
    .await;
    drop(app);
    let reopened = App::open(root.path().join("review.sqlite"), false).unwrap();
    let resumed = request(&reopened, START, json!({}), 201).await;
    assert_eq!(resumed["learnerResponse"], *answer);
    assert_eq!(resumed["feedbackJob"]["status"], "failed");
    assert_eq!(resumed["feedbackJob"]["errorCode"], "feedback_interrupted");
    request(
        &reopened,
        &format!("{path}/memory-outcome"),
        json!({"promptInstanceId":prompt,"rating":"Good"}),
        200,
    )
    .await;
}

#[tokio::test]
async fn invalid_model_verdict_leaves_manual_rating_available() {
    let (_root, app) = fixture();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let provider=Router::new().route("/v1/chat/completions",post(|Json(body):Json<Value>|async move {
        assert!(body["messages"][0]["content"].as_str().unwrap().contains("Feedback Verdict"));
        let invalid=json!({"correctness":"correct","feedbackText":"Yes","missingPieces":[],"sourceAnchorIds":[],"misconceptionTags":[],"suggestedMemoryOutcome":{"Good":null}});
        Json(json!({"choices":[{"message":{"content":invalid.to_string()}}]}))
    }));
    tokio::spawn(async move { axum::serve(listener, provider).await.unwrap() });
    set_model(
        &app,
        json!({"source":"local","runtime":"llama.cpp","baseUrl":base,"apiKey":""}),
    )
    .await;
    let start = request(&app, START, json!({}), 201).await;
    let path = format!(
        "/review/sessions/{}",
        start["session"]["id"].as_str().unwrap()
    );
    let prompt = &start["session"]["promptInstanceId"];
    let response = request(
        &app,
        &format!("{path}/learner-response"),
        json!({"promptInstanceId":prompt,"response":{"kind":"text","text":"4"}}),
        201,
    )
    .await;
    let job = request(
        &app,
        &format!("{path}/feedback-jobs"),
        json!({"learnerResponseId":response["result"]["learnerResponse"]["id"]}),
        202,
    )
    .await;
    let snapshot = wait_for_job(&app, &job).await;
    assert_eq!(
        snapshot["feedbackJob"]["errorCode"],
        "invalid_feedback_verdict"
    );
    assert!(snapshot.get("verdict").is_none());
    request(
        &app,
        &format!("{path}/memory-outcome"),
        json!({"promptInstanceId":prompt,"rating":"Easy"}),
        200,
    )
    .await;
}

#[tokio::test]
async fn choice_response_matches_the_exact_option_id() {
    let (_root, app) = fixture();
    let policy = json!({"primary":"choice","promptText":"2+2?","alternates":[],"choice":{"options":[
        {"id":" A ","text":"Four","isCorrect":true},
        {"id":"B","text":"Five","isCorrect":false,"rationale":"Counts one extra."}
    ]}});
    app.db()
        .unwrap()
        .execute("UPDATE cards SET policy=? WHERE id='z'", [policy])
        .unwrap();
    let start = request(&app, START, json!({}), 201).await;
    let session = &start["session"];
    let path = format!(
        "/review/sessions/{}/learner-response",
        session["id"].as_str().unwrap()
    );
    let answer = |id: &Value| {
        json!({"promptInstanceId":session["promptInstanceId"],
        "response":{"kind":"choice","selectedOptionId":id}})
    };
    request(&app, &path, answer(&json!("A")), 400).await;
    let selected = &start["card"]["promptInstance"]["choices"][0]["id"];
    let result = request(&app, &path, answer(selected), 201).await;
    assert_eq!(
        result["result"]["deterministicFeedback"]["correctness"],
        "correct"
    );
}

#[tokio::test]
async fn verdict_after_manual_rating_cannot_reschedule_the_card() {
    let (_root, app) = fixture();
    set_model(&app, json!({"source":"local","runtime":"deterministic"})).await;
    let start = request(&app, START, json!({}), 201).await;
    let session = &start["session"];
    let path = format!("/review/sessions/{}", session["id"].as_str().unwrap());
    let prompt = &session["promptInstanceId"];
    let answer = format!("{path}/learner-response");
    request(
        &app,
        &answer,
        json!({"promptInstanceId":prompt,"response":{"kind":"choice","selectedOptionId":"other"}}),
        400,
    )
    .await;
    let input = json!({"promptInstanceId":prompt,"response":{"kind":"text","text":"4"}});
    let result = request(&app, &answer, input.clone(), 201).await;
    assert_eq!(
        result["result"]["deterministicFeedback"]["correctness"],
        "correct"
    );
    request(&app, &answer, input, 409).await;
    let response_id = &result["result"]["learnerResponse"]["id"];
    let jobs = format!("{path}/feedback-jobs");
    request(&app, &jobs, json!({"learnerResponseId":"other"}), 409).await;
    let job = request(&app, &jobs, json!({"learnerResponseId":response_id}), 202).await;
    assert_eq!(job["feedbackJob"]["status"], "pending");
    request(
        &app,
        &format!("{path}/memory-outcome"),
        json!({"promptInstanceId":prompt,"rating":"Hard"}),
        200,
    )
    .await;
    let snapshot = wait_for_job(&app, &job).await;
    assert_eq!(snapshot["feedbackJob"]["status"], "completed");
    assert_eq!(
        snapshot["verdict"]["id"],
        snapshot["feedbackJob"]["verdictId"]
    );
    assert_eq!(snapshot["verdict"]["learnerResponseId"], *response_id);
    assert_eq!(snapshot["verdict"]["suggestedMemoryOutcome"], "Good");
    let state: Value = app
        .db()
        .unwrap()
        .query_row("SELECT scheduler FROM cards WHERE id='z'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(state["rating"], "Hard");
    assert_eq!(state["reps"], 1);
}

#[test]
fn ratification_makes_a_new_card_due_immediately() {
    let state = initial("card", "2026-01-01T13:00:00+01:00");
    assert_eq!(state["retrievalFacetId"], "card");
    assert_eq!(state["state"], "New");
    assert_eq!(state["due"], "2026-01-01T12:00:00.000Z");
    assert_eq!(state["reps"], 0);
    assert_eq!(state["lapses"], 0);
    assert!(state["stability"].is_null());
}
