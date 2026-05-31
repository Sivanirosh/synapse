# Persistence

Synapse starts with a local SQLite adapter for append-only Learning evidence.

## Learning Evidence Log

The first store interface is exported from `@synapse/adapters`:

- `createLearningEvidenceStore(location)`
- `createInMemoryLearningEvidenceStore()`
- `appendLearningEvent(event)`
- `readLearningEvents(filter)`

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

## Migrations

Opening a store runs repeatable migrations that create:

- `schema_migrations`
- `learning_events`

The migration and append/read path is covered by:

```bash
pnpm test -- tests/learning-evidence-store.test.ts
```

Use the full local verification path before closing persistence changes:

```bash
pnpm check
```
