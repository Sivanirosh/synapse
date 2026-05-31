# Prompt Renderer

The deterministic Prompt renderer turns a ratified Retrieval Facet into a
disposable Prompt Instance without calling a model. It is the fallback and test
renderer for the Review Orchestrator.

## Public Contract

`renderDeterministicPromptInstance(input)` is exported from `@synapse/domain`.
It accepts:

- `retrievalFacet`: a ratified Retrieval Facet with Scheduler state;
- `renderedAt`: the render timestamp.

It returns a `PromptInstance` with:

- `id`
- `renderer: "deterministic"`
- `promptKind: "deterministic-recall"`
- `retrievalFacetId`
- `studyContextId`
- `promptText`
- `expectedRecall`
- `references`
- `scopeAnchor`
- `renderedAt`

The first deterministic text shape is:

```text
Retrieve: <expectedRecall>
```

## Invariants

- Prompt Instances carry no Scheduler state, due date, interval, or FSRS fields.
- Prompt Instances reference the Retrieval Facet they measure.
- Prompt Instances carry source anchors through `references` and `scopeAnchor`
  so Review Orchestrator and later Statistics can record grounded outcomes.
- The renderer rejects non-ratified or malformed Retrieval Facets by requiring
  Scheduler state whose `retrievalFacetId` matches the facet id.
- The renderer is deterministic for the same Retrieval Facet and `renderedAt`.

The frontend may render Prompt Instances however it wants, but it must treat
the returned contract as backend-owned Learning truth for review measurement.

Covered by:

```bash
pnpm test -- tests/prompt-renderer.test.ts
```
