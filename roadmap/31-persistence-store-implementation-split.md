# SYN-025 - Persistence Store Implementation Split

Back-reference: `roadmap/00-matrix.md`, row `SYN-025`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these local and retrieved sources:

- `docs/persistence.md`
- `docs/source-inbox.md`
- `docs/review-feedback.md`
- `docs/statistics.md`
- `docs/adr/0009-sqlite-learning-evidence-log.md`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/lib/db/queries.ts` if present, otherwise inspect `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/lib/db`.
- `~/.opensrc/repos/github.com/open-webui/open-webui/main/backend/open_webui/env.py` for SQLite/local runtime tuning patterns only.

External sources are patterns for locality and local persistence behavior; Synapse's store contract and Learning evidence model are the source of product truth.

## Scope

Split `packages/adapters/src/index.ts` internals while preserving the external `SynapsePersistenceStore` interface.

Private implementation modules should align with domain vocabulary:

- Study Context;
- Source Inbox and Source Ingestion persistence;
- Provenance/Ratification;
- Review and Prompt Instance;
- Learner Response and Feedback Verdict;
- Statistics/Open Learner Model projections;
- Semantic Memory Index;
- Authoring pipeline.

## Out of Scope

- Replacing SQLite.
- Changing public route contracts.
- Multi-user auth or cloud sync.
- Behavior changes to Scheduler, Feedback, Authoring, or Semantic Memory.

## Data Model Changes

No schema changes are required unless tests reveal missing constraints. Any migration must be behavior-preserving and idempotent.

Allowed additions:

- missing foreign keys;
- missing unique constraints;
- projection metadata needed for rebuild idempotency.

## API Changes

No public API changes are expected. Existing server route modules and web contracts must continue to call the same store interface.

Internal module interfaces may be introduced under `packages/adapters/src/persistence/*`, but they are not public package exports unless a later ADR accepts them.

## UI States

No direct UI change.

- Success: all existing UI workflows behave identically.
- Empty: empty store states remain unchanged.
- Loading: not applicable beyond existing route/client states.
- Error: migration/store errors still surface through existing route error contracts.
- Permission-denied: scope enforcement behavior remains unchanged.
- Edge states: deleted projection, missing source, missing verdict, and no-due review keep existing behavior.

## Migration / Backward Compatibility

Existing databases must open without data loss. If schema constraints are added, migration tests must cover repeated migration and legacy fixture data.

## Permissions Model

No new permissions. Existing API-layer Study Context scope, Provenance Ledger scope, Semantic Memory query scope, and Ratification-before-scheduling rules must remain enforced.

## Test Plan

- Public store compatibility tests before and after split.
- Migration idempotency tests.
- Projection rebuild tests.
- No orphan/dangling reference invariant tests.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. Test seeds a Study Context with source, ratified Retrieval Facet, Review session, Learner Response, Feedback Verdict, Memory outcome, Statistics projection, Semantic Memory Index, and Authoring run.
2. System reloads the same SQLite store through the split implementation.
3. User starts a new Review session and queries Insights.
4. Edge condition: Semantic Memory Index rows are deleted before Insights query.
5. Store rebuilds projection from canonical records.
6. Invariant: no Learning evidence sequence changes, no Scheduler state changes, and no orphaned prompt/verdict/source references appear.

## Acceptance Criteria

- `packages/adapters/src/index.ts` no longer owns unrelated SQL blocks directly.
- External store interface remains stable.
- Domain-vocabulary implementation modules have focused tests.
- Existing route and workflow tests stay green.
- Implementation notes cite the source/local docs read.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

None blocking. This slice should start before `SYN-026` and `SYN-028` to reduce route and retrieval churn.
