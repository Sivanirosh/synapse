use super::*;
use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
};
use chrono::{DateTime, SecondsFormat, Utc};
use rusqlite::OptionalExtension;
use serde::Deserialize;
use std::collections::{BTreeMap, HashSet};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/contexts/{deck}/insights", get(insights))
        .route(
            "/contexts/{deck}/semantic-memory/rebuild",
            post(rebuild_route),
        )
        .route("/contexts/{deck}/semantic-memory/query", post(query_route))
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Window {
    now: Option<DateTime<Utc>>,
    window_start: Option<DateTime<Utc>>,
    window_end: Option<DateTime<Utc>>,
}

fn iso(date: DateTime<Utc>) -> String {
    date.to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn inclusive_start(start: DateTime<Utc>) -> Result<String> {
    if start.timestamp_subsec_nanos().is_multiple_of(1_000_000) {
        return Ok(iso(start));
    }
    start
        .checked_add_signed(chrono::Duration::milliseconds(1))
        .map(iso)
        .ok_or_else(|| Error::bad("windowStart is out of range"))
}

async fn insights(
    State(app): State<App>,
    Path(deck): Path<String>,
    Query(window): Query<Window>,
) -> Reply {
    let db = app.db()?;
    ok(project(&db, &deck, &window)?)
}

#[derive(Default)]
struct Summary {
    remembered: usize,
    memory: Vec<String>,
    calibration: Vec<String>,
    predicted: Vec<Value>,
    sum: f64,
    weak: Vec<Value>,
}

impl Summary {
    fn observed(&self) -> Value {
        json!({"remembered":self.remembered,"total":self.memory.len(),"rate":self.rate()})
    }
    fn rate(&self) -> f64 {
        self.remembered as f64 / self.memory.len().max(1) as f64
    }
    fn average(&self) -> f64 {
        self.sum / self.predicted.len().max(1) as f64
    }
    fn burden(&self) -> Value {
        let count = self.calibration.len();
        json!({"calibrationOutcomes":count,"rate":count as f64/(count+self.memory.len()).max(1) as f64})
    }
}

#[derive(Default)]
struct Concept {
    label: String,
    candidates: usize,
    stats: Summary,
    efficacy: Vec<String>,
    moves: BTreeMap<&'static str, usize>,
}

impl Concept {
    fn view(self, id: String) -> Value {
        let s = self.stats;
        let mastery = (!s.predicted.is_empty()).then(|| {
            if s.memory.is_empty() {
                s.average()
            } else {
                (s.average() + s.rate()) / 2.
            }
        });
        json!({"conceptId":id,"label":self.label,"ratifiedFacetCount":s.predicted.len(),"candidateOnlyCount":self.candidates,
            "schedulerBacked":mastery.is_some(),"masteryScore":mastery,"observedRetention":s.observed(),
            "predictedRetrievability":{"average":s.average(),"facets":s.predicted},"calibrationBurden":s.burden(),
            "efficacyEvidenceCounts":self.moves,"weakRetrievalFacets":s.weak,
            "evidenceTraceIds":{"memory":s.memory,"calibration":s.calibration,"efficacy":self.efficacy,"scopeConfidence":s.calibration}})
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Schedule {
    reps: u32,
    last_review: Option<DateTime<Utc>>,
    stability: Option<f32>,
    stability_fast: Option<f32>,
    difficulty: Option<f32>,
}

impl Schedule {
    fn prediction(&self, scheduler: &fsrs::FSRS, at: DateTime<Utc>) -> f64 {
        let (Some(last), Some(stability), Some(difficulty)) =
            (self.last_review, self.stability, self.difficulty)
        else {
            return 0.;
        };
        let state = fsrs::MemoryState {
            stability,
            difficulty,
            stability_fast: self.stability_fast.unwrap_or(stability),
        };
        scheduler.current_retrievability(state, (at - last).num_days().max(0) as f32) as f64
    }
}

#[derive(Default)]
struct History {
    memory: Vec<bool>,
    signals: Vec<Value>,
    penalties: usize,
}

impl History {
    fn weak(&self, id: &str, label: &str, reviewed: bool, prediction: f64) -> Option<Value> {
        let rate = |seq: &[bool]| seq.iter().filter(|&&v| v).count() as f64 / seq.len() as f64;
        let mut reasons = vec![];
        let lapse = if self.memory.is_empty() {
            0.
        } else {
            1. - rate(&self.memory)
        };
        if lapse > 0.5 {
            reasons.push("observed_retention_below_0.5");
        }
        if reviewed && prediction < 0.6 {
            reasons.push("predicted_retrievability_below_0.6");
        }
        if reasons.is_empty() {
            return None;
        }
        let severity =
            (100. * lapse.max(if reviewed { 1. - prediction } else { 0. })).round() as usize;
        let change = if self.memory.len() < 4 {
            0.
        } else {
            let (early, recent) = self.memory.split_at(self.memory.len() / 2);
            rate(recent) - rate(early)
        };
        let trend = if change > 0.15 {
            "improving"
        } else if change < -0.15 {
            "declining"
        } else {
            "stable"
        };
        Some(
            json!({"retrievalFacetId":id,"conceptLabel":label,"severityScore":severity,"reasons":reasons,"trend":trend}),
        )
    }
}

fn project(db: &Connection, deck: &str, window: &Window) -> Result<Value> {
    active(db, deck)?;
    let at = window.now.unwrap_or_else(Utc::now);
    let mut concepts = BTreeMap::<String, Concept>::new();
    let mut cards = BTreeMap::new();
    let mut due = 0;
    let mut stmt=db.prepare("SELECT id,concept,label,scheduler,available_at<=?3 FROM review_queue WHERE deck=?1
        UNION ALL SELECT NULL,c.data->>'conceptId',c.data->>'conceptLabel',NULL,NULL
        FROM candidates c JOIN runs r ON r.id=c.run WHERE r.deck=?2 AND c.data->>'status'='queued_for_ratification'")?;
    let mut rows = stmt.query(params![deck, deck, iso(at)])?;
    while let Some(row) = rows.next()? {
        let key: String = row.get(1)?;
        let concept = concepts.entry(key.clone()).or_insert_with(|| Concept {
            moves: BTreeMap::from([
                ("hint", 0),
                ("socratic_question", 0),
                ("worked_example", 0),
                ("answer_reveal", 0),
            ]),
            ..Default::default()
        });
        concept.label = row.get(2)?;
        if let Some(id) = row.get::<_, Option<String>>(0)? {
            due += usize::from(row.get::<_, bool>(4)?);
            let schedule: Schedule = serde_json::from_str(&row.get::<_, String>(3)?)?;
            cards.insert(id, (key, schedule, History::default()));
        } else {
            concept.candidates += 1;
        }
    }
    let mut total = Summary::default();
    let mut ratings = BTreeMap::<String, usize>::new();
    let mut rejections = BTreeMap::<String, usize>::new();
    let mut stmt=db.prepare("SELECT id,aggregate_id,kind,payload FROM events WHERE deck=?1 AND kind IN ('memory','calibration','efficacy')
        AND (?2 IS NULL OR occurred>=?2) AND (?3 IS NULL OR occurred<=?3) ORDER BY sequence")?;
    let mut rows = stmt.query(params![
        deck,
        window.window_start.map(inclusive_start).transpose()?,
        window.window_end.map(iso)
    ])?;
    while let Some(row) = rows.next()? {
        let id: String = row.get(0)?;
        let card: String = row.get(1)?;
        let Some((key, _, history)) = cards.get_mut(&card) else {
            continue;
        };
        let concept = concepts.get_mut(key).ok_or_else(Error::internal)?;
        let payload: Value = row.get(3)?;
        match row.get::<_, String>(2)?.as_str() {
            "memory" => {
                let rating = required(&payload, "rating")?;
                *ratings.entry(rating.to_lowercase()).or_default() += 1;
                let remembered = matches!(rating, "Good" | "Easy" | "Hard");
                history.memory.push(remembered);
                for s in [&mut total, &mut concept.stats] {
                    s.memory.push(id.clone());
                    s.remembered += remembered as usize;
                }
            }
            "calibration" => {
                let outcome = required(&payload, "outcome")?;
                *rejections.entry(outcome.into()).or_default() += 1;
                let penalty = matches!(outcome, "Outside scope" | "Not what I meant");
                history.penalties += penalty as usize;
                let mut signal =
                    json!({"eventId":id,"outcome":outcome,"delta":if penalty {-0.25}else{0.}});
                if let Some(prompt) = payload.get("promptInstanceId") {
                    signal["promptInstanceId"] = prompt.clone();
                }
                history.signals.push(signal);
                total.calibration.push(id.clone());
                concept.stats.calibration.push(id);
            }
            _ => {
                if let Some(count) = payload["move"]
                    .as_str()
                    .and_then(|m| concept.moves.get_mut(m))
                {
                    *count += 1;
                }
                concept.efficacy.push(id);
            }
        }
    }
    let mut scope = vec![];
    let scheduler = fsrs::FSRS::default();
    for (id, (key, schedule, history)) in cards {
        let concept = concepts.get_mut(&key).ok_or_else(Error::internal)?;
        let value = schedule.prediction(&scheduler, at);
        let weak = history.weak(&id, &concept.label, schedule.reps > 0, value);
        for s in [&mut total, &mut concept.stats] {
            s.sum += value;
            s.predicted
                .push(json!({"retrievalFacetId":id,"value":value}));
            s.weak.extend(weak.clone());
        }
        if !history.signals.is_empty() {
            scope.push(json!({"retrievalFacetId":id,"score":1.-history.penalties.min(4) as f64*0.25,"signals":history.signals}));
        }
    }
    let volume = total.memory.len();
    let mut distribution = Value::Null;
    if volume > 0 {
        distribution = json!({"total":volume});
        for name in ["again", "hard", "good", "easy"] {
            let count = ratings.get(name).copied().unwrap_or_default();
            distribution[name] =
                json!({"count":count,"pct":(count as f64/volume as f64*100.).round() as usize});
        }
    }
    let mut burden = total.burden();
    burden["totalReviewOutcomes"] = json!(volume + total.calibration.len());
    let statistics = json!({"studyContextId":deck,"dueCount":due,"reviewVolume":volume,"observedRetention":total.observed(),
        "predictedRetrievability":{"source":"scheduler","average":total.average(),"facets":total.predicted},
        "calibrationRate":burden,"promptRejectionReasons":rejections,"scopeConfidence":{"facets":scope},
        "weakRetrievalFacets":total.weak,"memoryRatings":distribution,
        "signalCounts":{"critical":total.weak.iter().filter(|f|f["severityScore"].as_u64()>=Some(70)).count(),
        "declining":total.weak.iter().filter(|f|f["trend"]=="declining").count(),"improving":total.weak.iter().filter(|f|f["trend"]=="improving").count()}});
    let views: Vec<_> = concepts.into_iter().map(|(id, c)| c.view(id)).collect();
    Ok(
        json!({"statistics":statistics,"openLearnerModel":{"studyContextId":deck,"concepts":views},"semanticIndex":status(db,deck)?}),
    )
}

fn sequence(db: &Connection, deck: &str) -> Result<i64> {
    Ok(db.query_row(
        "SELECT coalesce(max(sequence),0) FROM events WHERE deck=?",
        [deck],
        |r| r.get(0),
    )?)
}
fn status(db: &Connection, deck: &str) -> Result<Value> {
    let stored: Option<Value> = db
        .query_row(
            "SELECT status FROM semantic_index WHERE deck=?",
            [deck],
            |r| r.get(0),
        )
        .optional()?;
    let Some(mut status) = stored else {
        return Ok(
            json!({"studyContextId":deck,"status":"missing","version":"deterministic-hybrid-v1","recordCount":0,"lastSequence":0}),
        );
    };
    if sequence(db, deck)?
        > status["lastSequence"]
            .as_i64()
            .ok_or_else(Error::internal)?
    {
        status["status"] = json!("stale");
        status["errorCode"] = json!("index_stale");
        status["errorMessage"] =
            json!("Semantic Memory Index is behind canonical Learning evidence");
    }
    Ok(status)
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Rebuild {
    rebuilt_at: Option<DateTime<Utc>>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Filters {
    kinds: HashSet<String>,
    source_anchor_ids: HashSet<String>,
    retrieval_facet_id: Option<String>,
}

#[derive(Deserialize)]
struct Search {
    query: String,
    #[serde(default)]
    filters: Filters,
    limit: Option<usize>,
}

async fn rebuild_route(
    State(app): State<App>,
    Path(deck): Path<String>,
    body: Option<Json<Rebuild>>,
) -> Reply {
    let db = app.db()?;
    semantic_scope(&db, &deck)?;
    let at = body
        .and_then(|Json(b)| b.rebuilt_at)
        .map(iso)
        .unwrap_or_else(now);
    ok(json!({"status":rebuild(&db,&deck,&at)?}))
}

async fn query_route(
    State(app): State<App>,
    Path(deck): Path<String>,
    Json(input): Json<Search>,
) -> Reply {
    let db = app.db()?;
    ok(json!({"result":search(&db,&deck,&input)?}))
}

fn strings(value: &Value) -> impl Iterator<Item = &str> {
    value
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
}

fn rebuild(db: &Connection, deck: &str, at: &str) -> Result<Value> {
    let tx = db.unchecked_transaction()?;
    let mut records = Vec::new();
    let mut add = |kind: &str, owner: &str, text: &str, anchors: &Value, mut record: Value| {
        if text.trim().is_empty() {
            return;
        }
        let hash = format!("{:x}", Sha256::digest(format!("{kind}\0{owner}\0{text}")));
        record["id"] = json!(format!("semantic_{}", &hash[..32]));
        record["kind"] = json!(kind);
        record["studyContextId"] = json!(deck);
        record["ownerId"] = json!(owner);
        record["text"] = json!(text);
        record["sourceAnchorIds"] = anchors.clone();
        record["createdAt"] = json!(at);
        records.push(record);
    };
    {
        let mut stmt=tx.prepare("SELECT s.id,c.value FROM sources s,json_each(s.chunks) c WHERE s.deck=? ORDER BY s.rowid,c.key")?;
        let mut rows = stmt.query([deck])?;
        while let Some(row) = rows.next()? {
            let chunk: Value = row.get(1)?;
            add(
                "source_chunk",
                required(&chunk, "id")?,
                required(&chunk, "text")?,
                &json!([row.get::<_, String>(0)?]),
                json!({}),
            );
        }
    }
    {
        let mut stmt = tx.prepare(
            "SELECT id,expected,answer_key,anchors FROM cards WHERE deck=? ORDER BY rowid",
        )?;
        let mut rows = stmt.query([deck])?;
        while let Some(row) = rows.next()? {
            let id: String = row.get(0)?;
            let expected: String = row.get(1)?;
            let key: Value = row.get(2)?;
            let text = std::iter::once(key["expected"].as_str().unwrap_or(&expected))
                .chain(strings(&key["acceptedVariants"]))
                .filter(|s| !s.trim().is_empty())
                .collect::<Vec<_>>()
                .join(" ");
            add(
                "answer_key",
                &id,
                &text,
                &row.get(3)?,
                json!({"retrievalFacetId":id}),
            );
        }
    }
    {
        let mut stmt=tx.prepare("SELECT c.id,r.id,r.data,j.verdict,s.prompt FROM cards c JOIN sessions s ON s.card=c.id JOIN responses r ON r.session=s.id
            LEFT JOIN jobs j ON j.session=s.id AND j.verdict IS NOT NULL WHERE c.deck=? ORDER BY r.rowid,j.rowid")?;
        let mut rows = stmt.query([deck])?;
        let mut previous = String::new();
        while let Some(row) = rows.next()? {
            let response_id: String = row.get(1)?;
            let data: Value = row.get(2)?;
            let prompt: Value = row.get(4)?;
            let mut links = json!({"retrievalFacetId":row.get::<_,String>(0)?,"learnerResponseId":response_id,
                "promptInstanceId":data.get("promptInstanceId").unwrap_or(&prompt["id"])});
            if response_id != previous {
                let payload = &data["payload"];
                let text = match payload["kind"].as_str() {
                    Some("text" | "transcript") => required(payload, "text")?.to_owned(),
                    Some("choice") => required(payload, "selectedOptionId")?.to_owned(),
                    Some("cloze") => payload["answers"]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter_map(|a| a["text"].as_str())
                        .collect::<Vec<_>>()
                        .join(" "),
                    _ => return Err(Error::internal()),
                };
                add(
                    "learner_response",
                    &response_id,
                    &text,
                    &json!([]),
                    links.clone(),
                );
                previous = response_id;
            }
            if let Some(v) = row.get::<_, Option<Value>>(3)? {
                let id = required(&v, "id")?;
                links["feedbackVerdictId"] = json!(id);
                let text = std::iter::once(required(&v, "feedbackText")?)
                    .chain(strings(&v["missingPieces"]))
                    .chain(strings(&v["misconceptionTags"]))
                    .collect::<Vec<_>>()
                    .join(" ");
                add(
                    "feedback_verdict",
                    id,
                    &text,
                    &v["sourceAnchorIds"],
                    links.clone(),
                );
                for tag in strings(&v["misconceptionTags"]) {
                    add(
                        "misconception_tag",
                        id,
                        tag,
                        &v["sourceAnchorIds"],
                        links.clone(),
                    );
                }
            }
        }
    }
    let status = json!({"studyContextId":deck,"version":"deterministic-hybrid-v1","status":if records.is_empty(){"empty"}else{"ready"},
        "recordCount":records.len(),"lastSequence":sequence(&tx,deck)?,"rebuiltAt":at});
    tx.execute("INSERT INTO semantic_index VALUES(?,?,?) ON CONFLICT(deck) DO UPDATE SET status=excluded.status, records=excluded.records",params![deck,status,Value::Array(records)])?;
    tx.commit()?;
    Ok(status)
}

fn tokens(text: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.chars().count() >= 3 && seen.insert(*t))
        .map(str::to_owned)
        .collect()
}

fn semantic_scope(db: &Connection, deck: &str) -> Result<()> {
    active(db, deck).map_err(|e| {
        if e.0 == StatusCode::NOT_FOUND {
            Error::new(
                StatusCode::FORBIDDEN,
                "query_scope_denied",
                "Study Context does not exist",
            )
        } else {
            e
        }
    })
}

fn search(db: &Connection, deck: &str, input: &Search) -> Result<Value> {
    semantic_scope(db, deck)?;
    let filters = &input.filters;
    for source in &filters.source_anchor_ids {
        if !db.query_row(
            "SELECT EXISTS(SELECT 1 FROM sources WHERE deck=? AND id=?)",
            [deck, source],
            |r| r.get::<_, bool>(0),
        )? {
            return Err(Error::new(
                StatusCode::FORBIDDEN,
                "query_scope_denied",
                "Source is outside this Deck",
            ));
        }
    }
    let mut status = status(db, deck)?;
    if matches!(status["status"].as_str(), Some("missing" | "stale")) {
        status = rebuild(db, deck, &now())?;
    }
    let records: String = db.query_row(
        "SELECT records FROM semantic_index WHERE deck=?",
        [deck],
        |r| r.get(0),
    )?;
    let terms = tokens(&input.query);
    let phrase = terms.join(" ");
    let mut results = vec![];
    for record in serde_json::from_str::<Vec<Value>>(&records)? {
        let kind = required(&record, "kind")?;
        if !filters.kinds.is_empty() && !filters.kinds.contains(kind)
            || filters
                .retrieval_facet_id
                .as_ref()
                .is_some_and(|f| record["retrievalFacetId"] != *f)
            || !filters.source_anchor_ids.is_empty()
                && !strings(&record["sourceAnchorIds"])
                    .any(|s| filters.source_anchor_ids.contains(s))
        {
            continue;
        }
        let words = tokens(required(&record, "text")?);
        let vocabulary: HashSet<_> = words.iter().collect();
        let matched: Vec<_> = terms.iter().filter(|t| vocabulary.contains(*t)).collect();
        let score = if terms.is_empty() {
            1
        } else {
            matched.len() + 2 * usize::from(words.join(" ").contains(&phrase))
        };
        if score > 0 {
            results.push(json!({"record":record,"matchedTerms":matched,"score":score}));
        }
    }
    results.sort_by(|a, b| {
        b["score"].as_u64().cmp(&a["score"].as_u64()).then_with(|| {
            a["record"]["kind"]
                .as_str()
                .cmp(&b["record"]["kind"].as_str())
        })
    });
    results.truncate(input.limit.unwrap_or(10));
    Ok(json!({"status":status,"results":results}))
}

#[cfg(test)]
mod tests {
    use super::*;

    const AT: &str = "2026-04-01T00:00:00.000Z";
    fn database() -> Connection {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(include_str!("schema.sql")).unwrap();
        seed_decks(&db);
        db
    }

    fn seed_decks(db: &Connection) {
        db.execute_batch(r#"
            INSERT INTO decks(id,name,language,created,updated) VALUES ('d','Deck','en','',''), ('other','Other','en','','');
            INSERT INTO cards VALUES ('c','d','candidate','concept','Recall','Effortful recall','{"expected":"Effortful recall"}','{}','["s"]','',
                '{"due":"2026-04-02T00:00:00.000Z","reps":1,"stability":2,"difficulty":5,"lastReview":"2026-04-01T00:00:00.000Z"}');
        "#).unwrap();
    }

    #[test]
    fn query_checks_scope_before_rebuilding_and_refreshes_stale_feedback() {
        let db = database();
        db.execute_batch(r#"
            INSERT INTO sources VALUES('s','d','Notes','','text/plain','[{"id":"chunk","text":"Effortful recall"}]','');
            INSERT INTO sessions VALUES('sess','c','{"id":"p"}','',NULL);
            INSERT INTO responses VALUES('r','sess','{"promptInstanceId":"p","payload":{"kind":"cloze","answers":[{"text":"recall"}]}}');
        "#).unwrap();
        let query = serde_json::from_value(
            json!({"query":"effortful recall","filters":{"sourceAnchorIds":["s"]}}),
        )
        .unwrap();
        assert_eq!(
            search(&db, "other", &query).unwrap_err().0,
            StatusCode::FORBIDDEN
        );
        assert_eq!(status(&db, "other").unwrap()["status"], "missing");
        let result = search(&db, "d", &query).unwrap();
        assert_eq!(result["status"]["recordCount"], 3);
        assert_eq!(result["results"][0]["score"], 4);
        assert_eq!(result["results"].as_array().unwrap().len(), 2);
        db.execute_batch(r#"INSERT INTO jobs VALUES('j','sess','{}','{"id":"v","feedbackText":"Check the notes","sourceAnchorIds":["s"],"misconceptionTags":["retrieval-effort"]}');"#).unwrap();
        event(&db, "d", "feedback", "v", &json!({"verdictId":"v"}), AT).unwrap();
        assert_eq!(status(&db, "d").unwrap()["status"], "stale");
        let query=serde_json::from_value(json!({"query":"effort","filters":{"kinds":["misconception_tag"],"retrievalFacetId":"c"}})).unwrap();
        let result = search(&db, "d", &query).unwrap();
        assert_eq!(result["status"]["recordCount"], 5);
        assert_eq!(result["results"][0]["record"]["feedbackVerdictId"], "v");
    }

    #[test]
    fn only_ratified_facets_contribute_to_mastery_and_weak_signals() {
        let db = database();
        db.execute_batch(r#"
            INSERT INTO runs VALUES('run','d','{}','');
            INSERT INTO candidates VALUES('draft','run','{"status":"queued_for_ratification","conceptId":"unratified","conceptLabel":"Draft"}');
        "#).unwrap();
        for rating in ["Hard", "Again", "Again", "Again"] {
            event(&db, "d", "memory", "c", &json!({"rating":rating}), AT).unwrap();
        }
        event(&db, "d", "efficacy", "c", &json!({"move":"hint"}), AT).unwrap();
        let view = project(
            &db,
            "d",
            &Window {
                now: Some(AT.parse().unwrap()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(
            view["statistics"]["signalCounts"],
            json!({"critical":1,"declining":1,"improving":0})
        );
        let concepts = &view["openLearnerModel"]["concepts"];
        assert_eq!(concepts[0]["efficacyEvidenceCounts"]["hint"], 1);
        assert_eq!(concepts[0]["weakRetrievalFacets"][0]["severityScore"], 75);
        assert_eq!(concepts[1]["candidateOnlyCount"], 1);
        assert!(concepts[1]["masteryScore"].is_null());
    }

    #[tokio::test]
    async fn insights_exclude_outcomes_before_a_fractional_millisecond_start() {
        use axum::{
            body::{Body, to_bytes},
            http::Request,
        };
        use tower::ServiceExt;

        let root = tempfile::tempdir().unwrap();
        let app = App::open(root.path().join("insights.sqlite"), false).unwrap();
        let good = {
            let db = app.db().unwrap();
            seed_decks(&db);
            event(&db, "d", "memory", "c", &json!({"rating":"Again"}), AT).unwrap();
            event(
                &db,
                "d",
                "memory",
                "c",
                &json!({"rating":"Good"}),
                "2026-04-01T00:00:00.001Z",
            )
            .unwrap()
        };
        let request = Request::get("/contexts/d/insights?windowStart=2026-04-01T00:00:00.000500Z")
            .body(Body::empty())
            .unwrap();
        let response = routes().with_state(app).oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let bytes = to_bytes(response.into_body(), 65536).await.unwrap();
        let view: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(view["statistics"]["reviewVolume"], 1);
        assert_eq!(view["statistics"]["observedRetention"]["rate"], 1.0);
        assert_eq!(
            view["openLearnerModel"]["concepts"][0]["evidenceTraceIds"]["memory"],
            json!([good])
        );
    }

    #[test]
    fn insights_separate_memory_and_calibration_in_an_inclusive_window() {
        let db = database();
        event(
            &db,
            "d",
            "memory",
            "c",
            &json!({"rating":"Again"}),
            "2026-03-31T00:00:00.000Z",
        )
        .unwrap();
        let memory = event(&db, "d", "memory", "c", &json!({"rating":"Good"}), AT).unwrap();
        let window =
            serde_json::from_value(json!({"now":AT,"windowStart":AT,"windowEnd":AT})).unwrap();
        let view = project(&db, "d", &window).unwrap();
        assert_eq!(view["statistics"]["reviewVolume"], 1);
        assert_eq!(view["statistics"]["dueCount"], 0);
        assert_eq!(view["statistics"]["memoryRatings"]["good"]["pct"], 100);
        let concept = &view["openLearnerModel"]["concepts"][0];
        assert_eq!(concept["ratifiedFacetCount"], 1);
        assert_eq!(concept["evidenceTraceIds"]["memory"], json!([memory]));
        assert_eq!(concept["evidenceTraceIds"]["calibration"], json!([]));
        let calibration = event(
            &db,
            "d",
            "calibration",
            "c",
            &json!({"outcome":"Outside scope"}),
            AT,
        )
        .unwrap();
        let view = project(&db, "d", &window).unwrap();
        assert_eq!(
            view["statistics"]["scopeConfidence"]["facets"][0]["score"],
            0.75
        );
        assert_eq!(view["statistics"]["calibrationRate"]["rate"], 0.5);
        assert_eq!(
            view["openLearnerModel"]["concepts"][0]["evidenceTraceIds"]["scopeConfidence"],
            json!([calibration])
        );
    }
}
