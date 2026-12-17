use super::*;
use axum::{
    extract::{Path, Query, State},
    routing::{get, patch, post},
};
use rusqlite::OptionalExtension;
use std::collections::HashSet;
mod draft;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/contexts/{deck}/sources", post(add_source))
        .route("/contexts/{deck}/authoring-workspace", get(workspace))
        .route("/authoring/workspace", get(workspace_query))
        .route(
            "/authoring/skill-assets",
            get(|| async { ok(json!({"skillAssets":assets()})) }),
        )
        .route("/contexts/{deck}/authoring/preview", post(preview))
        .route("/contexts/{deck}/authoring/runs", post(start))
        .route("/authoring/runs/{run}", get(get_run))
        .route("/authoring/runs/{run}/candidates", get(list_candidates))
        .route("/authoring/candidates/{candidate}", patch(edit))
        .route(
            "/authoring/candidates/{candidate}/ratification",
            post(queue),
        )
        .route("/authoring/candidates/{candidate}/queue", post(queue))
        .route("/authoring/candidates/{candidate}/discard", post(discard))
        .route("/ratification/candidates/{candidate}/ratify", post(ratify))
}

fn conflict(code: &'static str, message: &str) -> Error {
    Error::new(StatusCode::CONFLICT, code, message)
}

fn timestamp(body: &Value, key: &str) -> Result<String> {
    if body.get(key).is_none() {
        return Ok(now());
    }
    chrono::DateTime::parse_from_rfc3339(required(body, key)?)
        .map(|date| {
            date.to_utc()
                .to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
        })
        .map_err(|_| Error::bad(format!("Invalid {key}")))
}

fn chunks(
    source: &str,
    text: &str,
    markdown: bool,
    fingerprint: &str,
    at: &str,
) -> Result<Vec<Value>> {
    let mut result = Vec::new();
    let mut headings: Vec<(usize, &str)> = Vec::new();
    let mut paragraph = Vec::new();
    let (mut offset, mut start, mut end) = (0, 0, 0);
    for line in text.lines().chain([""]) {
        let level = line.bytes().take_while(|b| *b == b'#').count();
        let rest = &line[level..];
        let heading = markdown
            && (1..=6).contains(&level)
            && rest.starts_with(char::is_whitespace)
            && !rest.trim().is_empty();
        let len = line.encode_utf16().count();
        if heading || line.trim().is_empty() {
            if !paragraph.is_empty() {
                let body = paragraph.join("\n");
                if body.encode_utf16().count() > 4000 {
                    return Err(conflict(
                        "chunk_too_large",
                        "Source chunk exceeds 4000 characters",
                    ));
                }
                let path: Vec<_> = headings.iter().map(|(_, title)| *title).collect();
                let sequence = result.len();
                let hash = Sha256::digest(format!("{fingerprint}\0{sequence}\0{body}"));
                result.push(json!({"id":id(),"sourceId":source,"sequence":sequence,"headingPath":path,"text":body,
                    "startOffset":start,"endOffset":end,"fingerprint":format!("{hash:x}"),"createdAt":at}));
                paragraph.clear();
            }
            if heading {
                headings.retain(|(depth, _)| *depth < level);
                headings.push((level, rest.trim().trim_end_matches('#').trim()));
            }
        } else {
            if paragraph.is_empty() {
                start = offset;
            }
            paragraph.push(line.trim());
            end = offset + len;
        }
        offset += len + 1;
    }
    if result.is_empty() {
        return Err(conflict("source_required", "Source must contain text"));
    }
    Ok(result)
}

fn source_item(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(
        json!({"id":row.get::<_,String>(0)?,"studyContextId":row.get::<_,String>(1)?,"title":row.get::<_,String>(2)?,
        "contentType":row.get::<_,String>(3)?,"chunkCount":row.get::<_,usize>(4)?,"updatedAt":row.get::<_,String>(5)?,
        "sourceLanguage":row.get::<_,String>(6)?,"status":"normalized","classification":"Authority Set"}),
    )
}
const SOURCES: &str = "SELECT s.id,s.deck,s.title,s.kind,json_array_length(s.chunks),s.created,d.language FROM sources s JOIN decks d ON s.deck=d.id WHERE s.deck=?";

fn ingest(db: &Connection, deck: &str, body: &Value) -> Result<Value> {
    active(db, deck)?;
    let kind = match body.get("contentType") {
        None => "text/markdown",
        Some(v) => v
            .as_str()
            .filter(|k| matches!(*k, "text/plain" | "text/markdown"))
            .ok_or_else(|| {
                conflict("unsupported_source_type", "Expected plain text or Markdown")
            })?,
    };
    let title = body["title"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Untitled source");
    let text = required(body, "body")?
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    let fingerprint = format!("{:x}", Sha256::digest(format!("{kind}\0{text}")));
    let source = id();
    let at = now();
    let parts = chunks(&source, &text, kind == "text/markdown", &fingerprint, &at)?;
    let tx = db.unchecked_transaction()?;
    tx.execute(
        "INSERT INTO sources(id,deck,title,body,kind,chunks,created) VALUES(?,?,?,?,?,?,?)",
        params![source, deck, title, text, kind, json!(parts), at],
    )?;
    event(
        &tx,
        deck,
        "source_promoted",
        &source,
        &json!({"sourceId":source,"classification":"authority_set","fingerprint":fingerprint}),
        &at,
    )?;
    let item = tx.query_row(
        &format!("{SOURCES} AND s.id=?"),
        [deck, &source],
        source_item,
    )?;
    tx.commit()?;
    Ok(item)
}

async fn add_source(
    State(app): State<App>,
    Path(deck): Path<String>,
    Json(body): Json<Value>,
) -> Reply {
    match ingest(&*app.db()?, &deck, &body) {
        Ok(item) => created(json!({"source":item,"errors":[]})),
        Err(Error(StatusCode::CONFLICT, code, message)) => Ok((
            StatusCode::CONFLICT,
            Json(json!({"errors":[{"code":code,"message":message}]})),
        )),
        Err(error) => Err(error),
    }
}

fn assets() -> Vec<Value> {
    [
        ("recall","Recall","Ask a direct retrieval question. Include recall.promptText in the policy."),
        ("cloze","Cloze","Include cloze.text and cloze.spans [{id,start,end,answer}] in the policy. Use exact UTF-16 ranges with exclusive ends."),
        ("choice","Choice","Include choice.options [{id,text,isCorrect,rationale}] in the policy. Use one correct option and explain each distractor.")
    ].into_iter().map(|(kind,title,instruction)|json!({"id":format!("builtin.{kind}-from-source"),"promptKind":kind,"version":"2026-05-31.1",
        "title":format!("{title} from Source"),"description":format!("Generate a {kind} prompt from a cited Source section."),"instruction":instruction,
        "outputSchemaName":format!("{title}FromSourceCandidate"),"developerEditable":true})).collect()
}

fn language(db: &Connection, deck: &str) -> Result<Value> {
    let lang: String = db.query_row(
        "SELECT language FROM decks WHERE id=? AND archived IS NULL",
        [deck],
        |row| row.get(0),
    )?;
    Ok(json!({"sourceLanguage":lang,"outputLanguage":lang}))
}

fn selected_chunks(db: &Connection, deck: &str, ids: &Value) -> Result<Vec<Value>> {
    let invalid = || {
        conflict(
            "source_required",
            "Select normalized sources from this Deck",
        )
    };
    let mut seen = HashSet::new();
    let mut parts = Vec::new();
    let mut query=db.prepare("SELECT chunks FROM sources WHERE deck=? AND id=? AND kind IN ('text/plain','text/markdown')")?;
    for source in ids.as_array().ok_or_else(invalid)? {
        let key = source
            .as_str()
            .filter(|s| seen.insert(*s))
            .ok_or_else(invalid)?;
        let data: String = query
            .query_row([deck, key], |r| r.get(0))
            .optional()?
            .ok_or_else(invalid)?;
        let items: Vec<Value> = serde_json::from_str(&data)?;
        if items.is_empty()
            || items.iter().any(|c| {
                c["sourceId"] != key || required(c, "text").is_err() || required(c, "id").is_err()
            })
        {
            return Err(invalid());
        }
        parts.extend(items);
    }
    if parts.is_empty() {
        return Err(invalid());
    }
    Ok(parts)
}

struct Recipe {
    run: Value,
    skills: Vec<Value>,
    chunks: Vec<Value>,
}
impl Recipe {
    fn prepare(db: &Connection, deck: &str, body: &Value) -> Result<Self> {
        active(db, deck)?;
        let policy = &body["languagePolicy"];
        if required(policy, "sourceLanguage").is_err()
            || required(policy, "outputLanguage").is_err()
            || policy
                .get("allowBilingual")
                .is_some_and(|v| !v.is_boolean())
        {
            return Err(conflict(
                "authoring_language_policy_required",
                "Specify source and output language",
            ));
        }
        let chunks = selected_chunks(db, deck, &body["sourceIds"])?;
        let invalid = || {
            conflict(
                "skill_asset_not_found",
                "Select at least one distinct Authoring skill",
            )
        };
        let mut available = assets();
        let mut skills = Vec::new();
        for key in body["skillAssetIds"]
            .as_array()
            .filter(|a| !a.is_empty())
            .ok_or_else(invalid)?
        {
            let index = available
                .iter()
                .position(|s| s["id"] == *key)
                .ok_or_else(invalid)?;
            skills.push(available.remove(index));
        }
        let refs: Vec<_> = skills
            .iter()
            .map(|s| json!({"id":s["id"],"version":s["version"]}))
            .collect();
        let run = json!({"id":id(),"studyContextId":deck,"sourceIds":body["sourceIds"],"languagePolicy":policy,
            "skillAssetRefs":refs,"requestedAt":timestamp(body,"requestedAt")?,"status":"previewed"});
        Ok(Self {
            run,
            skills,
            chunks,
        })
    }

    fn save(&mut self, db: &Connection, candidates: &[Value]) -> Result<()> {
        let tx = db.unchecked_transaction()?;
        let deck = required(&self.run, "studyContextId")?.to_owned();
        active(db, &deck)?;
        if selected_chunks(db, &deck, &self.run["sourceIds"])? != self.chunks {
            return Err(Error::conflict("Source changed during generation"));
        }
        let at = now();
        if !candidates.is_empty() {
            self.run["status"] = json!(if candidates.iter().any(|c| c["status"] == "rejected") {
                "completed_with_rejections"
            } else {
                "completed"
            });
            self.run["completedAt"] = json!(at);
        }
        let key = required(&self.run, "id")?;
        db.execute(
            "INSERT INTO runs(id,deck,data,created) VALUES(?,?,?,?)",
            params![key, deck, self.run, at],
        )?;
        for candidate in candidates {
            db.execute(
                "INSERT INTO candidates(id,run,data) VALUES(?,?,?)",
                params![required(candidate, "id")?, key, candidate],
            )?;
        }
        if !candidates.is_empty() {
            let rejected: Vec<_> = candidates
                .iter()
                .filter(|c| c["status"] == "rejected")
                .map(|c| &c["id"])
                .collect();
            event(
                db,
                &deck,
                "authoring_run_completed",
                key,
                &json!({"runId":key,"sourceIds":self.run["sourceIds"],"skillAssetRefs":self.run["skillAssetRefs"],"queuedCandidateIds":[],"rejectedCandidateIds":rejected}),
                &at,
            )?;
        }
        tx.commit()?;
        Ok(())
    }
}

fn preview_data(run: &Value, skills: &[Value], count: usize) -> Value {
    json!({"studyContextId":run["studyContextId"],"sourceIds":run["sourceIds"],"languagePolicy":run["languagePolicy"],"skillAssets":skills,"sourceChunkCount":count})
}
async fn preview(
    State(app): State<App>,
    Path(deck): Path<String>,
    Json(body): Json<Value>,
) -> Reply {
    let db = app.db()?;
    let mut recipe = Recipe::prepare(&db, &deck, &body)?;
    recipe.save(&db, &[])?;
    ok(json!({"preview":preview_data(&recipe.run,&recipe.skills,recipe.chunks.len())}))
}

async fn start(State(app): State<App>, Path(deck): Path<String>, Json(body): Json<Value>) -> Reply {
    let mut recipe = Recipe::prepare(&*app.db()?, &deck, &body)?;
    let model = app.model()?;
    recipe.run["generationTraceId"] = json!(id());
    let mut candidates = Vec::new();
    for (i, asset) in recipe.skills.iter().enumerate() {
        let count = recipe.chunks.len();
        let index = if model.deterministic() {
            0
        } else if count <= recipe.skills.len() {
            i % count
        } else {
            i * count / recipe.skills.len()
        };
        let kind = required(asset, "promptKind")?;
        let chunk = &recipe.chunks[index];
        let data = if model.deterministic() {
            draft::example(kind, chunk)?
        } else {
            let payload = json!({"promptKind":kind,"skillAsset":asset,"languagePolicy":recipe.run["languagePolicy"],
                "sourceChunk":chunk,"allowedSourceAnchorIds":[chunk["sourceId"]]});
            model
                .complete(draft::SYSTEM, &payload)
                .await
                .ok()
                .and_then(|text| serde_json::from_str::<Value>(&text).ok())
                .map(|v| v["candidate"].clone())
                .unwrap_or_default()
        };
        candidates.push(draft::candidate(
            &recipe.run,
            data,
            kind,
            std::slice::from_ref(chunk),
        ));
    }
    recipe.save(&*app.db()?, &candidates)?;
    created(json!({"result":run_result(&recipe.run,&candidates)}))
}

pub fn propose(
    db: &Connection,
    deck: &str,
    label: &str,
    expected: &str,
    anchors: &[String],
) -> Result<Value> {
    let mut recipe = Recipe::prepare(
        db,
        deck,
        &json!({"languagePolicy":language(db,deck)?,"sourceIds":anchors,"skillAssetIds":["builtin.recall-from-source"]}),
    )?;
    let data = draft::proposal(&recipe.chunks, label, expected, anchors)?;
    let draft = draft::candidate(&recipe.run, data, "recall", &recipe.chunks);
    if draft["status"] != "valid" {
        return Err(Error::conflict("Invalid grounded proposal"));
    }
    recipe.save(db, std::slice::from_ref(&draft))?;
    Ok(draft)
}

fn run_result(run: &Value, candidates: &[Value]) -> Value {
    let concepts: Vec<_> = candidates
        .iter()
        .filter_map(|c| c.get("conceptId"))
        .collect();
    json!({"run":run,"candidates":candidates,"createdConceptIds":concepts})
}
fn load_run(db: &Connection, key: &str) -> Result<Value> {
    db.query_row(
        "SELECT r.data FROM runs r JOIN decks d ON r.deck=d.id WHERE r.id=? AND d.archived IS NULL",
        [key],
        |row| row.get(0),
    )
    .optional()?
    .ok_or_else(|| {
        Error::new(
            StatusCode::NOT_FOUND,
            "authoring_run_not_found",
            "Run not found",
        )
    })
}
fn load_candidates(db: &Connection, key: &str) -> Result<Vec<Value>> {
    Ok(db
        .prepare("SELECT data FROM candidates WHERE run=? ORDER BY rowid")?
        .query_map([key], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?)
}
async fn get_run(State(app): State<App>, Path(run): Path<String>) -> Reply {
    ok(json!({"run":load_run(&*app.db()?,&run)?}))
}
async fn list_candidates(State(app): State<App>, Path(run): Path<String>) -> Reply {
    let db = app.db()?;
    load_run(&db, &run)?;
    ok(json!({"candidates":load_candidates(&db,&run)?}))
}
async fn workspace_query(app: State<App>, Query(query): Query<Value>) -> Reply {
    let deck = required(&query, "studyContextId")
        .map_err(|_| conflict("study_context_required", "studyContextId is required"))?;
    workspace(app, Path(deck.to_owned())).await
}
async fn workspace(State(app): State<App>, Path(deck): Path<String>) -> Reply {
    let db = app.db()?;
    let policy = language(&db, &deck)?;
    let sources = db
        .prepare(&format!("{SOURCES} ORDER BY s.rowid"))?
        .query_map([&deck], source_item)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let skills = assets();
    let mut data = json!({"sources":sources,"defaultLanguagePolicy":policy,"skillAssets":skills,"checkedAt":now(),"candidates":[],
        "providerCapabilities":[{"id":"native.synapse-authoring","title":"Synapse native Authoring","execution":"local",
        "supportedContentTypes":["text/plain","text/markdown"],"promptFormats":["recall","cloze","choice"],
        "license":{"spdx":"MIT-compatible","strongerCopyleft":false,"implementationRequired":true,"note":"Synapse-owned native pipeline."},"availability":{"status":"available"}}]});
    let latest: Option<Value> = db
        .query_row(
            "SELECT data FROM runs WHERE deck=? ORDER BY rowid DESC LIMIT 1",
            [&deck],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(run) = latest {
        let candidates = load_candidates(&db, required(&run, "id")?)?;
        let refs = run["skillAssetRefs"]
            .as_array()
            .ok_or_else(Error::internal)?;
        let selected: Vec<_> = refs
            .iter()
            .filter_map(|r| skills.iter().find(|a| a["id"] == r["id"]).cloned())
            .collect();
        let ids = run["sourceIds"].as_array().ok_or_else(Error::internal)?;
        let count = sources
            .iter()
            .filter(|s| ids.contains(&s["id"]))
            .filter_map(|s| s["chunkCount"].as_u64())
            .sum::<u64>();
        data["latestPreview"] = preview_data(&run, &selected, count as usize);
        data["latestRun"] = run_result(&run, &candidates);
        data["candidates"] = Value::Array(candidates);
    }
    ok(json!({"workspace":data}))
}

enum Action {
    Edit(Value),
    Queue,
    Discard(Value),
    Ratify(Value),
}
async fn edit(State(app): State<App>, Path(key): Path<String>, Json(body): Json<Value>) -> Reply {
    ok(change(&*app.db()?, &key, Action::Edit(body))?)
}
async fn queue(State(app): State<App>, Path(key): Path<String>) -> Reply {
    ok(change(&*app.db()?, &key, Action::Queue)?)
}
async fn discard(
    State(app): State<App>,
    Path(key): Path<String>,
    body: Option<Json<Value>>,
) -> Reply {
    ok(change(
        &*app.db()?,
        &key,
        Action::Discard(body.unwrap_or_default().0),
    )?)
}
async fn ratify(
    State(app): State<App>,
    Path(key): Path<String>,
    body: Option<Json<Value>>,
) -> Reply {
    created(change(
        &*app.db()?,
        &key,
        Action::Ratify(body.unwrap_or_default().0),
    )?)
}

fn change(db: &Connection, key: &str, action: Action) -> Result<Value> {
    let tx = db.unchecked_transaction()?;
    let (deck, run, mut candidate): (String, Value, Value) = tx.query_row(
        "SELECT r.deck,r.data,c.data FROM candidates c JOIN runs r ON c.run=r.id WHERE c.id=?",
        [key],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;
    active(&tx, &deck)?;
    let state = required(&candidate, "status")?;
    let locked = matches!(state, "queued_for_ratification" | "ratified");
    let denied = || {
        conflict(
            "authoring_candidate_discard_failed",
            "Discarded drafts cannot be edited or queued. Queued drafts cannot be discarded.",
        )
    };
    let mut response = None;
    match action {
        Action::Discard(body) => {
            if locked {
                return Err(denied());
            }
            if state != "discarded" {
                candidate["status"] = json!("discarded");
                candidate["statusUpdatedAt"] = json!(timestamp(&body, "discardedAt")?);
            }
        }
        Action::Edit(patch) => {
            if state == "discarded" || patch["status"] == "discarded" {
                return Err(denied());
            }
            if locked
                || !patch.is_object()
                || patch
                    .get("status")
                    .is_some_and(|s| !matches!(s.as_str(), Some("valid" | "draft" | "rejected")))
            {
                return Err(conflict(
                    "ratification_queue_write_failed",
                    "Cannot edit this candidate or set this status",
                ));
            }
            let mut data = candidate.clone();
            for field in [
                "conceptLabel",
                "promptText",
                "expectedRecall",
                "answerKey",
                "promptFormatPolicy",
                "sourceAnchorIds",
                "sourceChunkIds",
                "sourceQuotes",
            ] {
                if let Some(value) = patch.get(field) {
                    data[field] = value.clone();
                }
            }
            if patch.get("answerKey").is_none() {
                for (field, name) in [
                    ("expectedRecall", "expected"),
                    ("sourceAnchorIds", "sourceAnchorIds"),
                    ("sourceQuotes", "sourceQuotes"),
                ] {
                    if let Some(value) = patch.get(field) {
                        data["answerKey"][name] = value.clone();
                    }
                }
            }
            if patch.get("promptText").is_some()
                && data["promptFormatPolicy"]["primary"] == "recall"
            {
                data["promptFormatPolicy"]["recall"] = Value::Null;
            }
            let kind = required(&data["promptFormatPolicy"], "primary")?;
            if !matches!(kind, "recall" | "choice" | "cloze") {
                return Err(Error::bad("Unknown prompt format"));
            }
            draft::validate(
                &mut candidate,
                &data,
                kind,
                &selected_chunks(&tx, &deck, &run["sourceIds"])?,
            );
            if patch["status"] == "rejected" {
                candidate["status"] = json!("rejected");
            }
            candidate["statusUpdatedAt"] = json!(timestamp(&patch, "updatedAt")?);
        }
        Action::Queue if locked => {}
        Action::Queue | Action::Ratify(_) => {
            if state == "discarded" {
                return Err(denied());
            }
            let ratifying = matches!(action, Action::Ratify(_));
            let error = || {
                conflict(
                    if ratifying {
                        "ratification_failed"
                    } else {
                        "ratification_queue_write_failed"
                    },
                    "Only valid drafts can be queued and only queued drafts can be ratified",
                )
            };
            if (ratifying
                && (state != "queued_for_ratification"
                    || candidate["ratificationCandidateId"] != key))
                || (!ratifying && state != "valid")
            {
                return Err(error());
            }
            let mut checked = candidate.clone();
            draft::validate(
                &mut checked,
                &candidate,
                required(&candidate["promptFormatPolicy"], "primary")?,
                &selected_chunks(&tx, &deck, &run["sourceIds"])?,
            );
            if checked["status"] != "valid" {
                return Err(error());
            }
            candidate = checked;
            if let Action::Ratify(body) = action {
                if body.get("studyContextId").is_some_and(|v| *v != deck) {
                    return Err(error());
                }
                let at = timestamp(&body, "ratifiedAt")?;
                let card = id();
                let scheduler = review::initial(&card, &at);
                let concept = required(&candidate, "conceptId")?;
                let mut policy = candidate["promptFormatPolicy"].clone();
                policy["promptText"] = candidate["promptText"].clone();
                tx.execute("INSERT INTO cards(id,deck,candidate,concept,label,expected,answer_key,policy,anchors,ratified,scheduler) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    params![card,deck,key,concept,required(&candidate,"conceptLabel")?,required(&candidate,"expectedRecall")?,candidate["answerKey"],policy,candidate["sourceAnchorIds"],at,scheduler])?;
                let facet = json!({"id":card,"studyContextId":deck,"candidateId":key,"conceptId":concept,"expectedRecall":candidate["expectedRecall"],"answerKey":candidate["answerKey"],
                    "promptFormatPolicy":candidate["promptFormatPolicy"],"sourceAnchorIds":candidate["sourceAnchorIds"],"schedulerState":scheduler,"ratifiedAt":at});
                event(
                    &tx,
                    &deck,
                    "ratified",
                    &card,
                    &json!({"retrievalFacetId":card,"candidateId":key,"conceptId":concept,"answerKey":candidate["answerKey"],"promptFormatPolicy":policy,"schedulerState":scheduler}),
                    &at,
                )?;
                candidate["status"] = json!("ratified");
                candidate["statusUpdatedAt"] = json!(at);
                response = Some(
                    json!({"retrievalFacet":facet,"studyContextId":deck,"schedulerInitialState":scheduler,"dashboard":{"invalidate":true,"studyContextId":deck},"candidate":{"id":key,"status":"ratified"}}),
                );
            } else {
                candidate["status"] = json!("queued_for_ratification");
                candidate["ratificationCandidateId"] = json!(key);
                candidate["conceptId"] = json!(id());
            }
        }
    }
    tx.execute(
        "UPDATE candidates SET data=? WHERE id=?",
        params![candidate, key],
    )?;
    tx.commit()?;
    Ok(response.unwrap_or_else(|| json!({"candidate":candidate})))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn database() -> Connection {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(include_str!("schema.sql")).unwrap();
        db.execute_batch("INSERT INTO decks(id,name,language,created,updated) VALUES ('d','Deck','en','',''),('other','Other','en','','')").unwrap();
        db
    }

    async fn set_model(app: &App, config: Value) {
        use axum::{body::Body, http::Request};
        use tower::ServiceExt;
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

    #[tokio::test]
    async fn provider_receives_the_selected_section_without_holding_the_database() {
        let app = App::open(":memory:".into(), false).unwrap();
        let db = app.db.clone();
        let server=Router::new().route("/v1/chat/completions",post(move |Json(body):Json<Value>|async move {
            assert!(db.try_lock().is_ok());
            let input:Value=serde_json::from_str(body["messages"][1]["content"].as_str().unwrap()).unwrap();
            assert_eq!(input["promptKind"],"recall");
            let source=&input["allowedSourceAnchorIds"][0];
            let chunk=&input["sourceChunk"];
            assert_eq!(chunk["sourceId"],*source);
            let output=json!({"candidate":{"conceptLabel":"Retrieval effort","promptText":"What does effortful recall strengthen?",
                "expectedRecall":"It strengthens later access.","answerKey":{"expected":"It strengthens later access.","sourceAnchorIds":[source]},
                "promptFormatPolicy":{"primary":"recall","alternates":[]},"sourceAnchorIds":[source],"sourceChunkIds":[chunk["id"]],
                "sourceQuotes":[{"sourceId":source,"sourceChunkId":chunk["id"],"quote":"Effortful recall strengthens later access."}]}});
            Json(json!({"choices":[{"message":{"content":output.to_string()}}]}))
        }));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let task = tokio::spawn(async move { axum::serve(listener, server).await.unwrap() });
        set_model(
            &app,
            json!({"source":"local","runtime":"llama.cpp","baseUrl":url}),
        )
        .await;
        *app.db().unwrap() = database();
        let source = ingest(
            &app.db().unwrap(),
            "d",
            &json!({"body":"Try retrieval first. Effortful recall strengthens later access."}),
        )
        .unwrap();
        let body = json!({"sourceIds":[source["id"]],"skillAssetIds":["builtin.recall-from-source"],"languagePolicy":{"sourceLanguage":"en","outputLanguage":"en"}});
        let (_, Json(run)) = start(State(app), Path("d".into()), Json(body))
            .await
            .unwrap();
        task.abort();
        assert_eq!(run["result"]["candidates"][0]["status"], "valid");
    }

    #[tokio::test]
    async fn deterministic_run_generates_one_draft_per_skill_and_keeps_queue_across_reload() {
        let app = App::open(":memory:".into(), true).unwrap();
        set_model(&app, json!({"source":"local","runtime":"deterministic"})).await;
        let (deck, source): (String, String) = app
            .db()
            .unwrap()
            .query_row("SELECT deck,id FROM sources", [], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .unwrap();
        let added = ingest(
            &app.db().unwrap(),
            &deck,
            &json!({"body":"Posterior is proportional to likelihood times prior."}),
        )
        .unwrap();
        let body = json!({"sourceIds":[source,added["id"]],"skillAssetIds":["builtin.recall-from-source","builtin.cloze-from-source","builtin.choice-from-source"],"languagePolicy":{"sourceLanguage":"en","outputLanguage":"en"}});
        let (_, Json(run)) = start(State(app.clone()), Path(deck.clone()), Json(body))
            .await
            .unwrap();
        let rows = run["result"]["candidates"].as_array().unwrap();
        assert_eq!(rows.len(), 3);
        for (row, label) in rows.iter().zip([
            "Bayes theorem",
            "Bayes theorem cloze",
            "Bayes theorem choice",
        ]) {
            assert_eq!(row["conceptLabel"], label);
            assert_eq!(row["status"], "valid");
        }
        let key = required(&rows[0], "id").unwrap();
        change(&app.db().unwrap(), key, Action::Discard(json!({}))).unwrap();
        assert!(change(&app.db().unwrap(), key, Action::Queue).is_err());
        let key = required(&rows[1], "id").unwrap();
        change(&app.db().unwrap(), key, Action::Queue).unwrap();
        let (_, Json(view)) = workspace(State(app), Path(deck)).await.unwrap();
        assert_eq!(
            view["workspace"]["latestRun"]["createdConceptIds"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            view["workspace"]["candidates"][1]["status"],
            "queued_for_ratification"
        );
    }

    #[test]
    fn approval_needs_deck_sources_and_ratification_commits_with_evidence() {
        let db = database();
        let source = ingest(&db,"d",&json!({"body":"# Energy\r\n\r\nLight powers photosynthesis.\r\n\r\n## Cells\nChloroplasts capture light."})).ok().unwrap();
        assert_eq!(source["chunkCount"], 2);
        let anchors = [source["id"].as_str().unwrap().to_owned()];
        let expected = "Chloroplasts capture light.";
        assert!(propose(&db, "other", "Cells", expected, &anchors).is_err());
        let draft = propose(&db, "d", "Cells", expected, &anchors).ok().unwrap();
        assert_eq!(draft["sourceQuotes"][0]["quote"], expected);
        let key = draft["id"].as_str().unwrap();
        assert!(change(&db, key, Action::Ratify(json!({}))).is_err());
        let queued = change(&db, key, Action::Queue).ok().unwrap();
        assert_eq!(queued, change(&db, key, Action::Queue).ok().unwrap());
        let target = queued["candidate"]["ratificationCandidateId"]
            .as_str()
            .unwrap();
        assert!(
            change(
                &db,
                target,
                Action::Ratify(json!({"studyContextId":"other"}))
            )
            .is_err()
        );
        db.execute_batch("CREATE TRIGGER fail BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'no evidence'); END").unwrap();
        assert!(change(&db, target, Action::Ratify(json!({}))).is_err());
        assert_eq!(
            db.query_row("SELECT count(*) FROM cards", [], |r| r.get::<_, usize>(0))
                .unwrap(),
            0
        );
        db.execute_batch("DROP TRIGGER fail").unwrap();
        let result = change(&db, target, Action::Ratify(json!({}))).ok().unwrap();
        assert_eq!(result["retrievalFacet"]["sourceAnchorIds"], json!(anchors));
        assert!(change(&db, target, Action::Ratify(json!({}))).is_err());
    }

    #[test]
    fn edits_cannot_force_invalid_quotes_or_duplicate_identifiers_into_review() {
        let db = database();
        let source = ingest(&db, "d", &json!({"body":"Alpha beta"}))
            .ok()
            .unwrap();
        let draft = propose(
            &db,
            "d",
            "Letters",
            "Alpha beta",
            &[source["id"].as_str().unwrap().to_owned()],
        )
        .ok()
        .unwrap();
        let key = draft["id"].as_str().unwrap();
        for patch in [
            json!({"promptText":"Which phrase appears in the source?","promptFormatPolicy":{"primary":"choice","choice":{"options":[{"id":"a","text":"Alpha beta","isCorrect":true},{"id":"b","text":"Alpha  beta","isCorrect":false,"rationale":"Extra space"}]}}}),
            json!({"promptFormatPolicy":{"primary":"choice","choice":{"options":[{"id":" a ","text":"Alpha","isCorrect":true},{"id":" b ","text":"Other","isCorrect":false,"rationale":"Absent"}]}}}),
            json!({"status":"valid","promptFormatPolicy":{"primary":"choice","choice":{"options":[{"id":"x","text":"Alpha","isCorrect":true},{"id":"x","text":"Other","isCorrect":false,"rationale":"Absent"}]}}}),
            json!({"promptFormatPolicy":{"primary":"cloze","cloze":{"text":"Alpha beta","spans":[{"id":"x","start":0,"end":5,"answer":"Alpha"},{"id":"x","start":6,"end":10,"answer":"beta"}]}}}),
            json!({"promptFormatPolicy":draft["promptFormatPolicy"],"sourceQuotes":[{"sourceId":source["id"],"quote":"Invented"}]}),
        ] {
            let result = change(&db, key, Action::Edit(patch)).ok().unwrap();
            assert_eq!(result["candidate"]["status"], "rejected");
            assert!(change(&db, key, Action::Queue).is_err());
        }
    }
}
