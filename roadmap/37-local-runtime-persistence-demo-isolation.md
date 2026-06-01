# SYN-031 - Local Runtime Persistence And Demo Isolation

Back-reference: `roadmap/00-matrix.md`, row `SYN-031`.

Status: `done`

## Scope

Make the normal local runtime durable and honest by default:

- `pnpm dev` starts the API with a stable SQLite database path unless an explicit in-memory mode is requested.
- demo Bayes/Conditional Probability data is opt-in and never seeded in the normal product runtime.
- fixture data remains available for isolated frontend tests, but the browser cannot silently use fixtures in a normal app run.
- model/API/storage runtime status is visible in Settings or a developer status surface, not confused with learning content.
- stale API/web process conflicts are detected with actionable messages.

## Out Of Scope

- Hosted deployment, cloud sync, multi-user auth, and packaged desktop installers are deferred.
- Data backup/restore UX is SYN-036.
- Learner-facing Deck CRUD is SYN-032.

## Data Model Changes

No canonical Learning truth model change is required.

Allowed additions:

- runtime metadata table or setting for schema/runtime version if needed;
- default local database path convention, such as `.synapse/synapse.sqlite` or a documented user-data path;
- explicit demo workspace marker if demo seeding remains available.

## API Changes

Add or harden local runtime endpoints/contracts:

- `GET /api/health`: server, database mode, schema version, demo mode flag.
- `GET /api/model-status`: provider, configured model, availability, last error.
- startup configuration must distinguish `persistent`, `memory-test`, and `demo` modes.

Errors must return stable JSON with `code`, `message`, and optional `details`.

## UI States

- Success: app loads from persistent backend state and shows model/storage status in a non-learning diagnostic surface.
- Empty: new persistent database shows no Study Contexts and no seeded Bayes content.
- Loading: Home waits for the backend health/dashboard query before choosing empty or populated state.
- Error: missing API, database open failure, port conflict, and unavailable model show recoverable actions.
- Permission-denied: not applicable to local single-user runtime; if a file path cannot be read/written, surface it as a storage permission error.
- Edge states: old server on the expected port, frontend compiled without HTTP API env, explicit in-memory test run, explicit demo run.

## Migration / Backward Compatibility

Existing databases must still open. Existing fixture tests must keep working by selecting fixture mode explicitly.

Normal `pnpm dev` must not silently use the fixture client or an in-memory store.

## Permissions Model

No user auth. The API layer must still enforce local file access failure handling and must not let web query arbitrary filesystem paths through diagnostic endpoints.

## Test Plan

- Unit test runtime config resolution: persistent default, explicit memory, explicit demo.
- API test that a new normal runtime has no Bayes demo context.
- API test that explicit demo mode includes seeded demo data and marks it as demo.
- Web data-client test that normal runtime requires HTTP client configuration.
- Playwright workflow for empty persistent runtime and restart persistence smoke.

## Workflow Acceptance Test

1. Test starts Synapse with no `SYNAPSE_DB` and no demo flag.
2. System chooses a documented persistent SQLite path and reports `databaseMode: persistent`.
3. User opens Home.
4. System shows an empty first-run state with no Bayes, Conditional Probability, or sample cards.
5. Edge condition: an old API is already running on the default port.
6. Dev script either reuses the healthy matching API or starts on a new port and passes the correct API base URL to the web app.
7. User restarts the app.
8. Invariant: runtime mode remains persistent, fixture mode is not selected, and no demo Study Context is inserted.

## Acceptance Criteria

- `pnpm dev` is durable by default.
- Demo data is opt-in.
- In-memory runtime is explicit and named as test/runtime mode.
- Normal browser runtime cannot silently fall back to fixtures.
- Runtime status is visible without polluting Deck/Home learning data.
- Startup errors tell the user which command or process to fix.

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

## Open Questions Before `ready`

None blocking. Use a repo-local development DB path if no accepted user-data-path convention exists yet, and document it.
