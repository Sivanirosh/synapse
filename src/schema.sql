CREATE TABLE decks(id TEXT PRIMARY KEY, name TEXT NOT NULL, language TEXT NOT NULL, description TEXT, created TEXT NOT NULL, updated TEXT NOT NULL, archived TEXT, demo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sources(id TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks ON DELETE CASCADE, title TEXT NOT NULL, body TEXT NOT NULL, kind TEXT NOT NULL, chunks TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE runs(id TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks ON DELETE CASCADE, data TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE candidates(id TEXT PRIMARY KEY, run TEXT NOT NULL REFERENCES runs ON DELETE CASCADE, data TEXT NOT NULL);
CREATE TABLE cards(id TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks ON DELETE CASCADE, candidate TEXT NOT NULL UNIQUE, concept TEXT NOT NULL, label TEXT NOT NULL, expected TEXT NOT NULL, answer_key TEXT NOT NULL, policy TEXT NOT NULL, anchors TEXT NOT NULL, ratified TEXT NOT NULL, scheduler TEXT NOT NULL);
CREATE TABLE sessions(id TEXT PRIMARY KEY, card TEXT NOT NULL REFERENCES cards ON DELETE CASCADE, prompt TEXT NOT NULL, started TEXT NOT NULL, completed TEXT);
CREATE UNIQUE INDEX active_session ON sessions(card) WHERE completed IS NULL;
CREATE TABLE responses(id TEXT PRIMARY KEY, session TEXT NOT NULL UNIQUE REFERENCES sessions ON DELETE CASCADE, data TEXT NOT NULL);
CREATE TABLE jobs(id TEXT PRIMARY KEY, session TEXT NOT NULL REFERENCES sessions ON DELETE CASCADE, data TEXT NOT NULL, verdict TEXT);
CREATE TABLE events(sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, deck TEXT NOT NULL REFERENCES decks ON DELETE CASCADE, kind TEXT NOT NULL, aggregate_id TEXT NOT NULL, payload TEXT NOT NULL, hash TEXT NOT NULL, occurred TEXT NOT NULL);
CREATE TABLE semantic_index(deck TEXT PRIMARY KEY REFERENCES decks ON DELETE CASCADE, status TEXT NOT NULL, records TEXT NOT NULL);
CREATE INDEX events_by_deck ON events(deck, kind);
CREATE UNIQUE INDEX scaffold_move ON events((payload->>'sessionId'),(payload->>'move')) WHERE kind='efficacy';
CREATE INDEX jobs_by_session ON jobs(session);
CREATE INDEX calibration_by_card ON events(aggregate_id, occurred) WHERE kind='calibration';
-- Calibration pauses the prompt for one day without changing FSRS memory.
CREATE VIEW review_queue AS
SELECT rowid AS ordinal, cards.*,
       max(scheduler->>'due', coalesce((
           SELECT strftime('%Y-%m-%dT%H:%M:%fZ', max(occurred), '+1 day') FROM events
           WHERE kind='calibration' AND aggregate_id=cards.id
       ), '')) AS available_at
FROM cards;
CREATE INDEX cards_by_deck ON cards(deck);
CREATE INDEX sources_by_deck ON sources(deck);
PRAGMA application_id = 1398361665;
PRAGMA user_version = 1;
