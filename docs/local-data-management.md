# Local Data Management

Synapse stores normal local app data in a SQLite database. `pnpm dev` uses
`.synapse/synapse.sqlite` unless `SYNAPSE_DB` is set.

The Settings screen and local API expose the active runtime mode, database
path, data folder, storage health, and backup folder.

## Local API

- `GET /api/settings/storage` returns the active storage runtime and health.
- `POST /api/settings/storage/backup` creates a backup. Body may include
  `backupDirectory`; otherwise the API writes under the database folder's
  `backups/` directory.
- `POST /api/settings/storage/restore` restores a backup directory. Restoring
  into a non-empty runtime is rejected unless the body includes
  `{ "overwrite": true, "confirmation": "RESTORE" }`.
- `POST /api/settings/storage/reset` resets storage. Demo reset requires
  `confirmation: "RESET DEMO DATA"`. Full local reset requires
  `confirmation: "RESET ALL LOCAL DATA"`.

## Backup Format

The first backup format is a directory containing:

- `synapse.sqlite`: a SQLite snapshot created with `VACUUM INTO`;
- `manifest.json`: schema version, app version, creation time, source database
  path, database size, SHA-256 hash, SQLite integrity status, and rebuildable
  projection notes.

Restore validates the manifest schema, database size, SHA-256 hash, and SQLite
integrity check before replacing the active database.

Semantic Memory Index and Statistics projections are safe to rebuild. The
current backup still copies the whole SQLite state, so Decks, sources,
Authoring runs/candidates, Ratification state, Scheduler state, Feedback,
Learning evidence, and projections are preserved together.
