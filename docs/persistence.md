# Persistence

Synapse starts with a local SQLite adapter for append-only Learning evidence.

## Learning Evidence Log

The first store interface is exported from `@synapse/adapters`:

- `createLearningEvidenceStore(location)`
- `createInMemoryLearningEvidenceStore()`
- `appendLearningEvent(event)`
- `readLearningEvents(filter)`
- `rebuildProjection(projection)`
- `getProjectionCheckpoint(name)`

The public interface intentionally exposes no update or delete operation for
historical Learning evidence.

## Event IDs

Learning event ids are UUID strings. Callers may provide one for deterministic
tests or idempotent command handling. If omitted, the store generates one with
`crypto.randomUUID()`.

Appending the same event id twice is idempotent only when the canonical payload
hash matches. Reusing an event id with a different payload raises
`LearningEvidenceConflictError`.

## Payload Validation

Payloads must be JSON objects. Nested values must be JSON-serializable:
strings, finite numbers, booleans, null, arrays, or objects. Values such as
`undefined`, functions, symbols, bigint, and non-finite numbers are rejected
with `LearningEvidenceValidationError`.

The SQLite adapter stores a canonical JSON payload string plus a SHA-256 payload
hash. The adapter does not interpret domain payload meaning.

## Projection Rebuilds

Projections are registered by passing a `LearningEvidenceProjection` to
`rebuildProjection`:

- `name`: stable projection identifier.
- `initialState()`: returns the empty JSON projection state.
- `apply(state, event)`: folds one stored Learning event into the next state.

The store reads Learning evidence through the public interface, applies events
in sequence order, and writes one checkpoint row containing:

- projection name
- last processed sequence
- canonical JSON state
- rebuild timestamp

Rebuilds are deterministic for the same event log and projection definition.
Running the same projection again replaces the checkpoint with equivalent state.
If rebuild fails, the previous checkpoint remains available and the Learning
evidence log remains unchanged.

## Migrations

Opening a store runs repeatable migrations that create:

- `schema_migrations`
- `learning_events`
- `projection_state`

The migration and append/read path is covered by:

```bash
pnpm test -- tests/learning-evidence-store.test.ts
pnpm test -- tests/projection-rebuild.test.ts
```

Use the full local verification path before closing persistence changes:

```bash
pnpm check
```
