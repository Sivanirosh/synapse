# SYN-002 SQLite Learning Evidence Log

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Introduce the local SQLite persistence adapter, migration harness, append-only Learning evidence log, and projection rebuild hook. This slice establishes Study memory storage without implementing product workflows.

## Out Of Scope

No Source Inbox, no Retrieval Facet UI, no Scheduler algorithm, no Agent Runtime, no Voice pipeline.

## Data Model Changes

Initial SQLite schema:

- `schema_migrations`
- `learning_events`
- `projection_state`

`learning_events` stores event id, event type, aggregate id, Study Context id when available, JSON payload, created timestamp, and causation/correlation ids.

Event type names used in this slice's tests are opaque fixtures for the log contract. Later slices own the domain meaning of events such as `RetrievalFacetRatified` and `MemoryOutcomeRecorded`.

The evidence log must support a shared event taxonomy without interpreting payloads:

- `memory` evidence can produce Review events for Scheduler only when a later domain slice creates a valid Memory outcome.
- `calibration` evidence records prompt-quality or scope issues and must not be Scheduler input.
- `efficacy` evidence records pedagogical moves such as hints, Socratic turns, self-explanations, worked examples, and answer reveals and must not be Scheduler input.
- `source`, `provenance`, `ratification`, and `overlay` evidence remain append-only Study memory.

This slice does not implement the domain events, but it establishes that non-memory evidence categories can be appended and projected without any Scheduler coupling.

## API Changes

Public module interface:

- `appendLearningEvent(event)`
- `readLearningEvents(filter)`
- `rebuildProjection(name)`
- `getProjectionCheckpoint(name)`

HTTP endpoints: not needed.

Error contracts: duplicate event id is idempotent only when payload hash matches; invalid payload returns a validation error; projection rebuild failure leaves previous checkpoint intact.

## UI States

No user UI. Diagnostic states are success, empty log, migration error, projection rebuild error. Loading and permission-denied are not applicable.

## Migration / Backward Compatibility

Migrations must be repeatable on an empty DB and no-op when already applied. No migration from the C++ SQLite schema in this slice.

## Permissions Model

Local single-user. Filesystem access errors are surfaced as persistence errors.

## TDD Plan

1. RED: append/read one Learning evidence event through the public store interface.
2. GREEN: create SQLite adapter and minimal migration.
3. RED: duplicate event with different payload fails.
4. GREEN: add payload hash/idempotency check.
5. RED: projection rebuild checkpoint survives failed rebuild.
6. GREEN: add transactional rebuild behavior.
7. RED: append/read opaque non-memory evidence category without exposing it to Scheduler.
8. GREEN: store event category metadata as part of the evidence log contract.

## Workflow Acceptance Test

1. System opens a new local SQLite database.
2. System appends `RetrievalFacetRatified` and `MemoryOutcomeRecorded` events.
3. System rebuilds a test projection from the event log.
4. Edge condition: rebuild code throws after writing partial projection data.
5. System rolls back partial writes and preserves the prior projection checkpoint.
6. Invariant: Learning evidence remains append-only and ordered after projection failure.

## Acceptance Criteria

- SQLite migrations run repeatably.
- Learning evidence append/read works through one public interface.
- Evidence categories can distinguish memory evidence from calibration and efficacy evidence without interpreting domain payloads.
- Append-only and idempotency invariants are tested.
- Projection rebuild is transactional.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Learning efficacy behavior verified, or explicitly not applicable.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Confirm SQLite event payload validation library.
- Confirm whether event ids are UUIDv7 or database-generated.
