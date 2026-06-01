# SYN-036 - Local Data Management And Recovery

Back-reference: `roadmap/00-matrix.md`, row `SYN-036`.

Status: `done`

## Scope

Make local-first data ownership visible and recoverable:

- show the active database path and runtime mode;
- open or reveal the data folder where supported by the local runtime;
- export/backup learning data;
- restore/import a backup into a clean runtime;
- reset demo data or local data through explicit destructive confirmation;
- document storage location and recovery commands.

## Out Of Scope

- Cloud backup, hosted sync, encryption-at-rest, account management, and collaborative data management are deferred.
- Legacy sre-engine import/export remains `DEF-005` unless a backup format happens to be compatible.
- Packaged desktop shell integration is deferred.

## Data Model Changes

No Learning truth model change is required.

Allowed additions:

- backup manifest with schema version, app version, created timestamp, database mode, and integrity hash;
- restore metadata event if the product needs audit visibility.

Backup format must preserve Learning evidence, Study Contexts, source records, authoring runs/candidates, Ratification state, Scheduler state, Statistics rebuild ability, and Semantic Memory rebuild ability.

## API Changes

Add local-only settings/data routes:

- `GET /api/settings/storage`
- `POST /api/settings/storage/backup`
- `POST /api/settings/storage/restore`
- `POST /api/settings/storage/reset`

Error contracts:

- database busy;
- invalid backup;
- schema version unsupported;
- permission denied;
- restore would overwrite existing data without confirmation.

## UI States

- Success: Settings shows database path, mode, backup action, restore action, and reset action.
- Empty: no backups selected, clean runtime after reset.
- Loading: backup creation, restore validation, restore execution, reset.
- Error: invalid backup, permission denied, database busy, unsupported schema.
- Permission-denied: filesystem read/write denied.
- Edge states: restoring into non-empty runtime, backup from newer schema, reset demo data only, reset all local data.

## Migration / Backward Compatibility

Backups from the current schema version must restore into the current app. Older backup versions can be explicitly unsupported until a migration path is designed, but the error must be clear.

## Permissions Model

The API layer owns filesystem access. The frontend cannot request arbitrary filesystem reads beyond approved backup/restore paths or runtime-managed locations.

## Test Plan

- Backup manifest and integrity tests.
- Restore into clean store tests.
- Restore blocked into non-empty store without confirmation.
- Reset tests for demo-only and all-data modes.
- Playwright Settings workflow for backup -> reset -> restore.

## Workflow Acceptance Test

1. User has one Deck, one source, one ratified card, and one Review outcome.
2. User opens Settings and creates a backup.
3. System writes a backup with manifest and integrity hash.
4. Edge condition: user attempts restore into the same non-empty runtime without overwrite confirmation.
5. System blocks restore and explains the risk.
6. User resets local data with explicit confirmation, then restores the backup.
7. Invariant: restored Home, Review, Statistics, and authoring history match the pre-backup state; Learning evidence sequence and Scheduler state are not duplicated.

## Acceptance Criteria

- User can identify where local data lives.
- User can backup and restore core learning data.
- Destructive actions require explicit confirmation.
- Backup/restore does not corrupt Learning evidence or Scheduler state.
- Documentation explains dev and product storage behavior.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Resolved Decisions

- Backup format is a SQLite database snapshot plus JSON manifest. Semantic Memory Index and Statistics projections remain rebuildable, while the current snapshot preserves the whole SQLite state.
