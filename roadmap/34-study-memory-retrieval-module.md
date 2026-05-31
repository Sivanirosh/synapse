# SYN-028 - Study Memory Retrieval Module

Back-reference: `roadmap/00-matrix.md`, row `SYN-028`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/memory.md`
- `~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/persistence.md`
- `~/.opensrc/repos/github.com/mem0ai/mem0/main/mem0/vector_stores/base.py`
- `~/.opensrc/repos/github.com/mem0ai/mem0/main/mem0/embeddings/base.py`
- `~/.opensrc/repos/github.com/open-webui/open-webui/main/backend/open_webui/retrieval/vector/factory.py`
- `~/.opensrc/repos/github.com/open-webui/open-webui/main/backend/open_webui/retrieval/routers/retrieval.py` if present, otherwise `~/.opensrc/repos/github.com/open-webui/open-webui/main/backend/open_webui/routers/retrieval.py`

Use those sources for retrieval adapter and ranking-shape patterns only. Synapse Study memory remains canonical in Learning evidence, source records, Retrieval Facets, Feedback Verdicts, and Scheduler state.

## Scope

Create a Study Memory Retrieval module that packages ranked evidence for:

- Chat grounding;
- Review follow-up grounding;
- Feedback Verdict context;
- Authoring candidate generation;
- Open Learner Model evidence lookup.

The first adapter can remain deterministic lexical/hybrid search. The seam must allow a future vector adapter without changing callers.

## Out of Scope

- Choosing a production vector DB.
- Cloud embeddings.
- Opaque learner-model memory.
- Letting retrieval decide correctness, source authority, or scheduling.

## Data Model Changes

May add retrieval projection metadata:

- index version;
- last Learning evidence sequence;
- freshness timestamp;
- rank/debug fields if non-canonical.

Existing Semantic Memory Index records can remain projection data.

## API Changes

Module interface:

- `rebuildStudyMemoryRetrievalIndex(input)`
- `queryStudyMemory(input)`
- `getStudyMemoryRetrievalStatus(studyContextId)`

Return shape must include:

- ranked evidence;
- source anchors;
- matched terms/signals;
- record kind;
- freshness/status.

Tool Registry should call this module instead of reaching into store-specific query logic.

## UI States

- Success: Chat/Feedback/Insights show grounded evidence where relevant.
- Empty: no retrievable Study memory yet.
- Loading: rebuild/query in progress.
- Error: rebuild/query failure.
- Permission-denied: query crosses Study Context or source authority scope.
- Edge states: stale index, deleted index, unsupported vector adapter, source anchor filtered out.

## Migration / Backward Compatibility

Existing Semantic Memory Index projection must be readable or rebuildable. Deleting retrieval projection data must never delete canonical Study memory.

## Permissions Model

API-layer scope checks enforce Study Context, Provenance Ledger source permissions, and Retrieval Facet/source-anchor filters.

## Test Plan

- Ranking tests over source chunks, Answer Keys, Learner Responses, Feedback Verdicts, and misconception tags.
- Scope-denied tests.
- Stale/deleted rebuild tests.
- Tool Registry integration tests.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User completes reviews that produce Learner Responses and Feedback Verdicts with misconception tags.
2. System rebuilds Study Memory Retrieval index.
3. User opens Review follow-up and asks for help with a similar misconception.
4. Edge condition: retrieval projection rows are deleted before the query.
5. System rebuilds from canonical Study memory and returns ranked evidence with source anchors.
6. Agent response cites the evidence package but does not mutate durable state.
7. Invariant: deleting retrieval projection loses no source records, Learning evidence, Scheduler state, or Feedback Verdicts.

## Acceptance Criteria

- Retrieval logic is concentrated behind one module interface.
- Lexical adapter works now and vector adapter seam is real later.
- Chat/Feedback/Authoring/Open Learner Model consume ranked evidence through the module.
- Scope and source-anchor policy are tested.
- Implementation notes cite LangGraph, Mem0, and Open WebUI sources read.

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

`SYN-025` should land first if the Semantic Memory Index remains inside the wide persistence implementation.
