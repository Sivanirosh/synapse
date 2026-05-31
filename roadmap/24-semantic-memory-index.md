# SYN-018 Semantic Memory Index Projection

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

## Scope

Create a rebuildable Semantic Memory Index projection over Study memory. It can support semantic retrieval for Feedback Verdicts, Review follow-up threads, Learning Copilot, and Open Learner Model evidence lookup without becoming the canonical store. The first implementation may be a deterministic local hybrid index; a vector store is optional behind the projection seam.

## Out Of Scope

Production vector database choice, cloud embedding providers, ranking optimization, and opaque learner modeling.

## Data Model Changes

- Add semantic index records derived from canonical Learning evidence and source records.
- Index selected source chunks, Answer Keys, Learner Responses, Feedback Verdicts, misconception tags, follow-up summaries, and accepted Learner Overlay.
- Store index version and source event sequence so rebuilds are deterministic.

## API Changes

Public module/server contracts:

- `rebuildSemanticMemoryIndex(studyContextId)`
- `querySemanticMemoryIndex(studyContextId, query, filters)`
- `getSemanticIndexStatus(studyContextId)`

Error contracts:

- `index_stale`
- `index_rebuild_failed`
- `unsupported_embedding_provider`
- `query_scope_denied`

## UI States

Success: related evidence is retrievable for chat/feedback.
Empty: no indexable Study memory yet.
Loading: rebuilding or querying.
Error: rebuild failed or stale index.
Permission-denied: query attempts to cross Study Context or provenance scope.
Edge states: index deleted; canonical data remains intact and rebuild restores projection.

## Migration / Backward Compatibility

No existing index. The projection must be rebuildable from existing Learning evidence and source records.

## Permissions Model

Read-only projection. Query scope is enforced by Study Context and Provenance Ledger where relevant.

## Test Plan

- Projection rebuild tests from Learning evidence fixtures.
- Query tests for exact and semantic-like fallback retrieval.
- Deletion/rebuild invariant tests.
- Scope-denied tests.
- Workflow test that Chat/Feedback can retrieve related past verdict without mutating Study memory.

## Workflow Acceptance Test

1. User completes two reviews with Feedback Verdicts containing misconception tags.
2. System rebuilds Semantic Memory Index from canonical Learning evidence.
3. User opens Review follow-up thread for a similar mistake.
4. Edge condition: the index file/table is deleted before the query.
5. System reports stale/missing index, rebuilds from canonical evidence, and retries the read.
6. Invariant: no Learning evidence, Scheduler state, source record, or Learner Overlay is lost when the index is deleted.

## Acceptance Criteria

- Semantic Memory Index is a projection, not Study memory.
- It can be deleted and rebuilt without data loss.
- Chat/feedback can query it through read-only tools.
- It never decides correctness, scheduling, or source authority.
- Tests prove canonical Learning evidence remains sufficient to explain projection results.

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

## Completion Notes

- Implemented deterministic hybrid text search as the first projection. No vector DB or embedding provider dependency is required.
- Index records are derived from source chunks, Answer Keys, Learner Responses, Feedback Verdicts, and misconception tags.
- Deleting the index deletes projection rows only. Query auto-rebuilds from canonical source records and Learning evidence.
- Added `semanticMemory.query` as a read-only Tool Registry tool.
- Verification: `pnpm check`.
