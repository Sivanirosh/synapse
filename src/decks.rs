use super::*;
use axum::{
    extract::{Path, Query},
    routing::patch,
};
use serde::Deserialize;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/dashboard", get(dashboard))
        .route("/contexts", get(list))
        .route("/contexts/{deck}", get(context))
        .route("/contexts/{deck}/language", patch(language))
        .route("/study-contexts", get(list).post(create))
        .route("/study-contexts/{deck}", get(detail).patch(rename))
        .route("/study-contexts/{deck}/archive", post(archive))
        .route("/decks/{deck}/review-cards", get(cards))
        .route("/review-cards/{card}", get(card))
}

const SUMMARY:&str="SELECT json_object('id',id,'name',name,'description',description,'studyLanguage',language,
 'mode','personal','status',iif(archived IS NULL,'active','archived'),'createdAt',created,'updatedAt',updated,
 'archivedAt',archived,'sourceCount',(SELECT count(*) FROM sources WHERE deck=d.id),
 'cardCount',total,'facets',total,'dueCount',due,'due',due,'lastStudiedAt',last_studied,'retention',retention)
 FROM (SELECT decks.*,
 (SELECT count(*) FROM cards WHERE deck=decks.id) total,
 (SELECT count(*) FROM review_queue WHERE deck=decks.id AND available_at<=?1) due,
 (SELECT max(occurred) FROM events WHERE deck=decks.id AND kind IN ('memory','calibration')) last_studied,
 coalesce((SELECT avg(payload->>'rating'!='Again') FROM events WHERE deck=decks.id AND kind='memory'),0) retention
 FROM decks) d";
fn summary(db: &Connection, deck: &str) -> Result<Value> {
    Ok(db.query_row(
        &format!("{SUMMARY} WHERE id=?2"),
        params![now(), deck],
        |r| r.get(0),
    )?)
}
fn all(db: &Connection) -> Result<Vec<Value>> {
    Ok(db
        .prepare(&format!(
            "{SUMMARY} WHERE archived IS NULL ORDER BY created,id"
        ))?
        .query_map([now()], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?)
}
async fn dashboard(State(app): State<App>) -> Reply {
    let db = app.db()?;
    let decks = all(&db)?;
    let primary = decks
        .first()
        .and_then(|d| d["id"].as_str())
        .unwrap_or_default();
    let due: u64 = decks.iter().filter_map(|d| d["due"].as_u64()).sum();
    let retention = decks
        .first()
        .and_then(|d| d["retention"].as_f64())
        .unwrap_or_default();
    let (reviews, calibration): (i64, f64) = db.query_row(
        "SELECT count(*) FILTER(WHERE kind='memory'),coalesce(avg(kind='calibration'),0)
         FROM events WHERE deck=? AND kind IN ('memory','calibration')",
        [primary],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let stats = json!([
        {"key":"due","label":"Due now","value":due.to_string()},
        {"key":"retention","label":"Retention","value":format!("{:.0}%",retention*100.)},
        {"key":"calibration","label":"Calibration","value":format!("{:.0}%",calibration*100.)},
        {"key":"reviewed","label":"Reviewed","value":reviews.to_string()}]);
    ok(
        json!({"primaryContextId":primary,"contexts":decks,"decks":decks,"stats":stats,"recent":[],"dueTotal":due}),
    )
}
async fn list(State(app): State<App>) -> Reply {
    let db = app.db()?;
    let decks = all(&db)?;
    ok(json!({"contexts":decks,"decks":decks}))
}
async fn context(State(app): State<App>, Path(deck): Path<String>) -> Reply {
    let db = app.db()?;
    active(&db, &deck)?;
    ok(json!({"context":summary(&db,&deck)?}))
}
async fn detail(State(app): State<App>, Path(deck): Path<String>) -> Reply {
    let db = app.db()?;
    active(&db, &deck)?;
    ok(json!({"deck":summary(&db,&deck)?}))
}
fn study_language(value: &str) -> Result<&str> {
    let mut parts = value.split('-');
    let code = parts.next().unwrap_or_default();
    if !(2..=3).contains(&code.len())
        || !code.bytes().all(|b| b.is_ascii_lowercase())
        || !parts
            .all(|p| (2..=8).contains(&p.len()) && p.bytes().all(|b| b.is_ascii_alphanumeric()))
    {
        return Err(Error::bad("Invalid Study language"));
    }
    Ok(value)
}
fn check_name(db: &Connection, name: &str, key: &str) -> Result<()> {
    let normalized = name.to_lowercase();
    let mut statement = db.prepare("SELECT name FROM decks WHERE archived IS NULL AND id<>?")?;
    for other in statement.query_map([key], |r| r.get::<_, String>(0))? {
        if other?.to_lowercase() == normalized {
            return Err(Error::conflict("A Deck with this name already exists"));
        }
    }
    Ok(())
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DeckInput {
    name: String,
    description: Option<String>,
    study_language: Option<String>,
}
fn save(db: &mut Connection, deck: Option<String>, input: DeckInput) -> Result<Value> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(Error::bad("Deck name is required"));
    }
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let at = now();
    let new = deck.is_none();
    let key = deck.unwrap_or_else(id);
    check_name(&tx, name, &key)?;
    if new {
        let lang = study_language(input.study_language.as_deref().unwrap_or("en"))?;
        tx.execute(
            "INSERT INTO decks(id,name,language,description,created,updated) VALUES(?,?,?,?,?,?)",
            params![key, name, lang, input.description, at, at],
        )?;
    } else {
        active(&tx, &key)?;
        tx.execute(
            "UPDATE decks SET name=?,description=coalesce(?,description),updated=? WHERE id=?",
            params![name, input.description, at, key],
        )?;
    }
    let deck = summary(&tx, &key)?;
    tx.commit()?;
    Ok(deck)
}
async fn create(State(app): State<App>, Json(input): Json<DeckInput>) -> Reply {
    let mut db = app.db()?;
    created(json!({"deck":save(&mut db,None,input)?}))
}
async fn rename(
    State(app): State<App>,
    Path(deck): Path<String>,
    Json(input): Json<DeckInput>,
) -> Reply {
    let mut db = app.db()?;
    ok(json!({"deck":save(&mut db,Some(deck),input)?}))
}
async fn language(
    State(app): State<App>,
    Path(deck): Path<String>,
    Json(body): Json<Value>,
) -> Reply {
    let lang = study_language(required(&body, "studyLanguage")?)?;
    let db = app.db()?;
    if db.execute(
        "UPDATE decks SET language=?,updated=? WHERE id=? AND archived IS NULL",
        params![lang, now(), deck],
    )? == 0
    {
        return Err(Error::missing("Deck not found"));
    }
    ok(json!({"context":summary(&db,&deck)?}))
}
async fn archive(State(app): State<App>, Path(deck): Path<String>) -> Reply {
    let db = app.db()?;
    if db.execute(
        "UPDATE decks SET archived=?1,updated=?1 WHERE id=?2 AND archived IS NULL",
        params![now(), deck],
    )? == 0
    {
        return Err(Error::missing("Deck not found"));
    }
    ok(json!({"deck":summary(&db,&deck)?}))
}
const CARD:&str="SELECT json_object('id',c.id,'deckId',deck,'conceptId',concept,'conceptLabel',label,
 'primaryPromptFormat',policy->>'primary',
 'expectedRecall',expected,'answerKeySummary',answer_key->>'expected','sourceAnchorIds',json(anchors),
 'scheduler',json(scheduler),'availableAt',available_at,'ratifiedAt',ratified),policy->'alternates' FROM review_queue c JOIN decks d ON d.id=deck WHERE d.archived IS NULL";
fn card_summary(row: &rusqlite::Row) -> rusqlite::Result<Value> {
    let mut card: Value = row.get(0)?;
    let alternates: Option<Value> = row.get(1)?;
    let mut formats = vec![card["primaryPromptFormat"].clone()];
    if let Some(Value::Array(items)) = alternates {
        formats.extend(items);
    }
    card["promptFormats"] = Value::Array(formats);
    Ok(card)
}
async fn card(State(app): State<App>, Path(key): Path<String>) -> Reply {
    let db = app.db()?;
    let item = db.query_row(&format!("{CARD} AND c.id=?"), [key], card_summary)?;
    ok(json!({"card":item}))
}
async fn cards(
    State(app): State<App>,
    Path(deck): Path<String>,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Reply {
    let param = |field: &str| query.get(field).map(String::as_str);
    let sort = match param("sort").unwrap_or("created") {
        "created" => "ratified",
        "concept" => "label COLLATE NOCASE,ratified",
        "due" => "available_at,ratified",
        _ => return Err(Error::bad("Unsupported sort")),
    };
    let format = param("promptFormat").unwrap_or("all");
    let due = param("due").unwrap_or("all");
    if !matches!(format, "all" | "recall" | "choice" | "cloze")
        || !matches!(due, "all" | "due" | "not-due")
    {
        return Err(Error::bad("Invalid filter"));
    }
    let text = param("q").unwrap_or_default().trim().to_lowercase();
    let db = app.db()?;
    active(&db, &deck)?;
    let at = now();
    let info = summary(&db, &deck)?;
    let mut statement = db.prepare(&format!(
        "{CARD} AND deck=?1 AND (?2='all' OR (available_at<=?3)=(?2='due')) ORDER BY {sort},ordinal"
    ))?;
    let mut items = Vec::new();
    for item in statement.query_map(params![deck, due, at], card_summary)? {
        let item = item?;
        if format != "all"
            && !item["promptFormats"]
                .as_array()
                .is_some_and(|a| a.iter().any(|v| v == format))
        {
            continue;
        }
        if !text.is_empty()
            && !["conceptLabel", "expectedRecall", "answerKeySummary"]
                .into_iter()
                .map(|key| &item[key])
                .chain(item["sourceAnchorIds"].as_array().into_iter().flatten())
                .filter_map(Value::as_str)
                .any(|value| value.to_lowercase().contains(&text))
        {
            continue;
        }
        items.push(item);
    }
    ok(json!({"deck":info,"total":info["cardCount"],"cards":items,"query":query}))
}
