# Flashcard Ratification

Flashcard Ratification is the backend-owned gate that turns a draft Retrieval
Facet into scheduled learning truth. The frontend may redesign how Concepts,
candidate facets, and approval flows are presented, but it cannot create
scheduled obligations directly.

## Public Contracts

The Flashcard path is exposed through `@synapse/adapters` over domain types
from `@synapse/domain`:

- `createConcept(input)` creates a learner-visible Concept for a Study Context.
  A Concept has no scheduler interval and never appears as a due review.
- `proposeRetrievalFacet(input)` creates a candidate Retrieval Facet with
  expected recall text and source anchors. Candidates are drafts and are never
  scheduled.
- `ratifyRetrievalFacet(input)` is the explicit learner approval step. It
  creates the durable Retrieval Facet, asks the Scheduler for initial state, and
  persists both atomically with Ratification evidence.
- `listScheduledRetrievalFacets(studyContextId)` returns only ratified facets
  with Scheduler-owned state.

The server route contract is intentionally thin:

- `ratifyRetrievalFacetRoute(request)` delegates to the persistence/domain
  interface.
- Success returns status `201` and the ratified Retrieval Facet.
- Duplicate or invalid Ratification returns status `409` with
  `error.code = "ratification_failed"`.

## Learning Evidence

The ratification path records these evidence facts:

- `ConceptCreated`
- `RetrievalFacetProposed`
- `RetrievalFacetRatified`

Source Inbox and Source Ingestion do not emit these events and do not create
scheduled facets. The only scheduling path is Ratification.

## Scheduler Boundary

Flashcard does not define FSRS state shape. During Ratification it calls
`createInitialSchedulerState` from the Scheduler contract and stores the
returned opaque state alongside the ratified facet.

This keeps the core boundary clear:

- backend/domain owns Learning truth: Concepts, candidates, Ratification,
  Scheduler state, and Learning evidence;
- frontend owns Learning experience: layout, language, visual style,
  interaction model, and approval presentation.

Covered by:

```bash
pnpm test -- tests/flashcard-ratification.test.ts tests/ratification-route.test.ts
```
