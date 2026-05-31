# Learning Copilot Proposals

Learning Copilot proposal generation is the first AI-native behavior layer over
Source Ingestion, Provenance Ledger, Model Gateway, and Flashcard Ratification.
It may create draft Concepts and candidate Retrieval Facets, but it cannot
create scheduled Retrieval Facets.

## Proposal Schema

The first accepted model output is JSON:

```json
{
  "conceptLabel": "Bayes theorem",
  "retrievalFacets": [
    {
      "expectedRecall": "Recall Bayes formula",
      "sourceAnchorIds": ["source-id"]
    }
  ]
}
```

Validation rules:

- `conceptLabel` must be a non-empty string.
- `retrievalFacets` must be a non-empty array.
- each facet must include non-empty `expectedRecall`;
- each facet must include at least one `sourceAnchorId`;
- every source anchor must belong to the Study Context;
- every source anchor must be authority-eligible through the Provenance Ledger.

## Public Contract

`proposeLearningCopilotFromSource(input)` is exported from `@synapse/adapters`.
It accepts:

- `store`
- `modelGateway`
- `studyContextId`
- `sourceId`
- optional `model`

On success it:

- calls Model Gateway through the provider-independent contract;
- validates the full model output before durable writes;
- checks source eligibility through Provenance Ledger;
- creates one Concept;
- creates candidate Retrieval Facets with source anchors;
- appends `CopilotProposalRequested` evidence;
- leaves `listScheduledRetrievalFacets(studyContextId)` empty.

The thin server wrapper is `createCopilotProposalRoute(request)`.

## Failure Behavior

Invalid JSON, malformed proposal schema, missing source anchors, unknown sources,
or provenance-denied sources raise `LearningCopilotProposalError`.

On failure, the proposal path creates no Concept, no candidate Retrieval Facet,
no Scheduler state, no authority mutation, and no Learning evidence.

Covered by:

```bash
pnpm test -- tests/learning-copilot-proposals.test.ts tests/learning-copilot-route.test.ts
```
