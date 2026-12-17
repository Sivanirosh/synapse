use super::*;
use axum::{
    extract::{Path, State},
    routing::{get, post},
};
use chrono::{DateTime, Duration, SecondsFormat, Utc};
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};

mod feedback;
pub(crate) use feedback::interrupt_pending;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/contexts/{deck}/review/sessions", post(start))
        .route("/review/sessions/{session}/scaffold", post(scaffold))
        .route(
            "/review/sessions/{session}/learner-response",
            post(feedback::respond),
        )
        .route(
            "/review/sessions/{session}/feedback-jobs",
            post(feedback::enqueue),
        )
        .route("/feedback-jobs/{job}", get(feedback::poll))
        .route("/review/sessions/{session}/memory-outcome", post(memory))
        .route(
            "/review/sessions/{session}/calibration-outcome",
            post(calibrate),
        )
}

fn iso(at: DateTime<Utc>) -> String {
    at.to_rfc3339_opts(SecondsFormat::Millis, true)
}

pub fn initial(card: &str, at: &str) -> Value {
    let due = at.parse().map(iso).unwrap_or_else(|_| now());
    json!({
        "retrievalFacetId": card, "adapter": "fsrs", "adapterVersion": "fsrs@7",
        "parameterSetId": "fsrs-v7-default-request-0.9-fuzz-off", "due": due,
        "stability": null, "stabilityFast": null, "difficulty": null, "elapsedDays": 0,
        "scheduledDays": 0, "learningSteps": 0, "reps": 0, "lapses": 0, "state": "New"
    })
}

#[derive(Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(try_from = "String")]
enum Rating {
    Again,
    Hard,
    Good,
    Easy,
}

impl TryFrom<String> for Rating {
    type Error = &'static str;
    fn try_from(value: String) -> std::result::Result<Self, Self::Error> {
        match value.as_str() {
            "Again" => Ok(Self::Again),
            "Hard" => Ok(Self::Hard),
            "Good" => Ok(Self::Good),
            "Easy" => Ok(Self::Easy),
            _ => Err("Invalid memory rating"),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Schedule {
    retrieval_facet_id: String,
    reps: u32,
    lapses: u32,
    state: String,
    learning_steps: u32,
    last_review: Option<DateTime<Utc>>,
    stability: Option<f32>,
    stability_fast: Option<f32>,
    difficulty: Option<f32>,
}

impl Schedule {
    fn options(&self, at: DateTime<Utc>) -> Result<[(Rating, Value, String); 4]> {
        use Rating::*;
        let (prior, elapsed) = match self.last_review {
            None if self.reps == 0 => (None, 0),
            Some(last) => (
                Some(fsrs::MemoryState {
                    stability: self.stability.ok_or_else(Error::internal)?,
                    stability_fast: self.stability_fast.ok_or_else(Error::internal)?,
                    difficulty: self.difficulty.ok_or_else(Error::internal)?,
                }),
                (at - last).num_days().max(0) as u32,
            ),
            _ => return Err(Error::internal()),
        };
        let states = fsrs::FSRS::default()
            .next_states(prior, 0.9, elapsed)
            .map_err(|_| Error::internal())?;
        let at_str = iso(at);
        let base = initial(&self.retrieval_facet_id, &at_str);
        Ok([
            (Again, states.again),
            (Hard, states.hard),
            (Good, states.good),
            (Easy, states.easy),
        ]
        .map(|(rating, item)| {
            // FSRS computes memory for every grade. Short learning steps override only the interval.
            let (state, steps, minutes) = match (self.state.as_str(), rating) {
                ("Review" | "Relearning", Again) => ("Relearning", 0, 10),
                ("Relearning", Hard) => ("Relearning", 0, 15),
                ("New" | "Learning", Again) => ("Learning", 0, 1),
                ("New" | "Learning", Hard) if self.learning_steps == 0 => ("Learning", 0, 6),
                ("Learning", Hard) => ("Learning", 1, 10),
                ("New" | "Learning", Good) if self.learning_steps == 0 => ("Learning", 1, 10),
                _ => ("Review", 0, 0),
            };
            let days = if minutes == 0 {
                item.interval.round().clamp(1., 36500.) as i64
            } else {
                0
            };
            let label = if days > 0 {
                format!("{days}d")
            } else {
                format!("{minutes}m")
            };
            let mut next = base.clone();
            next["due"] = json!(iso(at + Duration::days(days) + Duration::minutes(minutes)));
            next["lastReview"] = json!(at_str);
            next["rating"] = json!(rating);
            next["reps"] = json!(self.reps + 1);
            next["lapses"] =
                json!(self.lapses + u32::from(self.state == "Review" && rating == Again));
            next["state"] = json!(state);
            next["learningSteps"] = json!(steps);
            next["scheduledDays"] = json!(days);
            next["elapsedDays"] = json!(elapsed);
            next["stability"] = json!(item.memory.stability);
            next["stabilityFast"] = json!(item.memory.stability_fast);
            next["difficulty"] = json!(item.memory.difficulty);
            (rating, next, label)
        }))
    }
}

async fn start(State(app): State<App>, Path(deck): Path<String>) -> Reply {
    let mut db = app.db()?;
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    active(&tx, &deck)?;
    let time = Utc::now();
    let at = iso(time);
    let mut query = tx.prepare(
        "SELECT c.*,COALESCE(src.title,'No source anchor') AS source,
            s.id AS session,s.prompt,count(*) OVER () AS total
         FROM review_queue c LEFT JOIN sessions s ON s.card=c.id AND s.completed IS NULL
         LEFT JOIN sources src ON src.deck=c.deck AND src.id=json_extract(c.anchors,'$[0]')
         WHERE c.deck=?1 AND c.available_at<=?2
         ORDER BY s.id IS NULL,c.available_at,c.ordinal LIMIT 1",
    )?;
    let mut rows = query.query(params![deck, at])?;
    let row = rows
        .next()?
        .ok_or_else(|| Error::new(StatusCode::CONFLICT, "no_due", "No due cards"))?;
    let card: String = row.get("id")?;
    let key: Value = row.get("answer_key")?;
    let scheduler: Value = row.get("scheduler")?;
    let source: String = row.get("source")?;
    let label: String = row.get("label")?;
    let count: usize = row.get("total")?;
    let session = row.get::<_, Option<String>>("session")?.unwrap_or_else(id);
    let prompt = if let Some(prompt) = row.get::<_, Option<Value>>("prompt")? {
        prompt
    } else {
        let policy: Value = row.get("policy")?;
        let anchors: Value = row.get("anchors")?;
        let expected: String = row.get("expected")?;
        let candidate: String = row.get("candidate")?;
        let concept: String = row.get("concept")?;
        let mut prompt = json!({"id":id(),"renderer":"deterministic","promptKind":policy["primary"],
            "retrievalFacetId":card,"studyContextId":deck,"promptText":policy["promptText"],
            "expectedRecall":expected,"answerKey":key,"renderedAt":at,
            "references":{"retrievalFacetId":card,"candidateId":candidate,"conceptId":concept,"sourceAnchorIds":anchors},
            "scopeAnchor":{"kind":"retrieval-facet","retrievalFacetId":card,"sourceAnchorIds":anchors}});
        match policy["primary"].as_str() {
            Some("choice") => prompt["choices"] = policy["choice"]["options"].clone(),
            Some("cloze") => prompt["cloze"] = policy["cloze"].clone(),
            Some("recall") => (),
            _ => return Err(Error::internal()),
        }
        tx.execute(
            "INSERT INTO sessions(id,card,prompt,started) VALUES(?,?,?,?)",
            params![session, card, prompt, at],
        )?;
        event(
            &tx,
            &deck,
            "prompt",
            &card,
            &json!({"sessionId":session,"promptInstanceId":prompt["id"]}),
            &at,
        )?;
        prompt
    };
    drop(rows);
    drop(query);
    let response: Option<Value> = tx
        .query_row(
            "SELECT data FROM responses WHERE session=?",
            [&session],
            |row| row.get(0),
        )
        .optional()?;
    let job: Option<Value> = tx
        .query_row(
            "SELECT data FROM jobs WHERE session=? ORDER BY rowid DESC LIMIT 1",
            [&session],
            |row| row.get(0),
        )
        .optional()?;
    let steps = scaffold_steps(&tx, &session)?;
    let schedule: Schedule = serde_json::from_value(scheduler.clone())?;
    let intervals = schedule
        .options(time)?
        .map(|(rating, _, label)| (rating, label))
        .into_iter()
        .collect::<std::collections::BTreeMap<_, _>>();
    tx.commit()?;
    let question = if label == "Bayes theorem" {
        "Which term updates the prior in this source?"
    } else {
        "Which details distinguish this concept?"
    };
    created(
        json!({"session":{"id":session,"studyContextId":deck,"retrievalFacetId":card,"promptInstanceId":prompt["id"],"status":"active","startedAt":prompt["renderedAt"]},
        "learnerResponse":response,"feedbackJob":job,"scaffoldStep":steps,
        "dueTotal":count,"card":{"facetId":card,"concept":label,"promptInstance":prompt,"source":source,
        "classification":"Authority Set","fsrs":scheduler,"intervals":intervals,
        "scaffold":[{"move":"hint","text":"Name the key relation first; details can come after."},
            {"move":"socratic_question","text":question},{"move":"worked_example","text":key["expected"]},
            {"move":"answer_reveal","text":key["expected"]}],
        "feedbackScenario":{"result":"failed","deterministic":unjudged(),"job":{"id":"not-started","sessionId":session,
            "promptInstanceId":prompt["id"],"learnerResponseId":"not-started","retrievalFacetId":card,
            "studyContextId":deck,"status":"pending","createdAt":prompt["renderedAt"],"updatedAt":prompt["renderedAt"]}}}}),
    )
}

fn scaffold_steps(db: &Connection, session: &str) -> Result<usize> {
    Ok(db.query_row(
        "SELECT count(*) FROM events WHERE kind='efficacy' AND payload->>'sessionId'=?",
        [session],
        |row| row.get(0),
    )?)
}

async fn scaffold(
    State(app): State<App>,
    Path(key): Path<String>,
    Json(body): Json<Value>,
) -> Reply {
    let mut db = app.db()?;
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let s = session(&tx, &key, &body)?;
    let steps = scaffold_steps(&tx, &key)?;
    let requested = body["step"]
        .as_u64()
        .ok_or_else(|| Error::bad("Expected a scaffold step"))?;
    if requested == 0 || requested > 2 || requested > steps as u64 + 1 {
        return Err(Error::bad("Invalid scaffold step"));
    }
    if requested > steps as u64 {
        let action = if requested == 1 {
            "hint"
        } else {
            "socratic_question"
        };
        event(
            &tx,
            &s.deck,
            "efficacy",
            &s.card,
            &json!({"sessionId":key,"promptInstanceId":s.prompt["id"],"move":action}),
            &now(),
        )?;
    }
    tx.commit()?;
    ok(json!({"step":requested}))
}

fn unjudged() -> Value {
    json!({"kind":"not_available","correctness":"unjudged","feedbackText":"No exact answer match available."})
}

struct Session {
    card: String,
    deck: String,
    prompt: Value,
    scheduler: Value,
    submitted: Option<String>,
}

fn session(db: &Connection, key: &str, body: &Value) -> Result<Session> {
    let (session, done) = db.query_row(
        "SELECT c.id,c.deck,s.prompt,c.scheduler,json_extract(r.data,'$.submittedAt'),s.completed IS NOT NULL
         FROM sessions s JOIN cards c ON c.id=s.card LEFT JOIN responses r ON r.session=s.id WHERE s.id=?",
        [key], |r| {
            let session = Session {
                card:r.get(0)?,deck:r.get(1)?,prompt:r.get(2)?,scheduler:r.get(3)?,submitted:r.get(4)?,
            };
            Ok((session,r.get::<_,bool>(5)?))
        })?;
    active(db, &session.deck)?;
    if done {
        return Err(Error::conflict("Review session already completed"));
    }
    if required(body, "promptInstanceId")? != session.prompt["id"] {
        return Err(Error::conflict("Prompt does not belong to this session"));
    }
    Ok(session)
}

enum Outcome<'a> {
    Memory(Rating),
    Calibration(&'a str),
}

async fn memory(State(app): State<App>, Path(key): Path<String>, Json(body): Json<Value>) -> Reply {
    let rating = serde_json::from_value(body["rating"].clone())
        .map_err(|_| Error::bad("Invalid memory rating"))?;
    finish(&app, &key, &body, Outcome::Memory(rating))
}
async fn calibrate(
    State(app): State<App>,
    Path(key): Path<String>,
    Json(body): Json<Value>,
) -> Reply {
    let reason = required(&body, "outcome")?;
    if !matches!(
        reason,
        "Bad prompt"
            | "Outside scope"
            | "Wrong expected answer"
            | "Not what I meant"
            | "Useful, but different"
    ) {
        return Err(Error::bad("Invalid calibration reason"));
    }
    finish(&app, &key, &body, Outcome::Calibration(reason))
}
fn finish(app: &App, key: &str, body: &Value, outcome: Outcome) -> Reply {
    let mut db = app.db()?;
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let s = session(&tx, key, body)?;
    let time = Utc::now();
    let at = iso(time);
    let started = required(&s.prompt, "renderedAt")?;
    let elapsed = s
        .submitted
        .as_deref()
        .unwrap_or(&at)
        .parse::<DateTime<Utc>>()
        .map_err(|_| Error::internal())?
        - started
            .parse::<DateTime<Utc>>()
            .map_err(|_| Error::internal())?;
    let ms = elapsed.num_milliseconds().max(0);
    let mut payload =
        json!({"sessionId":key,"promptInstanceId":s.prompt["id"],"responseTimeMs":ms});
    let mut result = json!({"session":{"id":key,"studyContextId":s.deck,"retrievalFacetId":s.card,"promptInstanceId":s.prompt["id"],"status":"completed","startedAt":started,"completedAt":at}});
    let kind = match outcome {
        Outcome::Memory(rating) => {
            let previous: Schedule = serde_json::from_value(s.scheduler.clone())?;
            if previous.retrieval_facet_id != s.card {
                return Err(Error::internal());
            }
            let (_, next, _) = previous
                .options(time)?
                .into_iter()
                .find(|(r, _, _)| *r == rating)
                .ok_or_else(Error::internal)?;
            tx.execute(
                "UPDATE cards SET scheduler=? WHERE id=?",
                params![next, s.card],
            )?;
            payload["rating"] = json!(rating);
            payload["scheduler"] = next.clone();
            result["nextSchedulerState"] = next;
            result["reviewEvent"] = json!({"retrievalFacetId":s.card,"previousState":s.scheduler,"rating":rating,"reviewedAt":at,"responseTimeMs":ms});
            "memory"
        }
        Outcome::Calibration(reason) => {
            payload["outcome"] = json!(reason);
            result["calibrationOutcome"] = json!(reason);
            "calibration"
        }
    };
    tx.execute(
        "UPDATE sessions SET completed=? WHERE id=?",
        params![at, key],
    )?;
    event(&tx, &s.deck, kind, &s.card, &payload, &at)?;
    tx.commit()?;
    ok(json!({"result":result}))
}

#[cfg(test)]
mod tests;
