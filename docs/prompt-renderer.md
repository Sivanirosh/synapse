# Prompt Renderer

The deterministic Prompt renderer turns a ratified Retrieval Facet into a
disposable Prompt Instance without calling a model. It is the fallback and test
renderer for the Review Orchestrator.

## Public Contract

`renderDeterministicPromptInstance(input)` is exported from `@synapse/domain`.
It accepts:

- `retrievalFacet`: a ratified Retrieval Facet with Scheduler state;
- optional `promptFormat`: `recall`, `cloze`, or `choice`;
- `renderedAt`: the render timestamp.

It returns a `PromptInstance` with:

- `id`
- `renderer: "deterministic"`
- `promptKind: "recall" | "cloze" | "choice"`
- `retrievalFacetId`
- `studyContextId`
- `promptText`
- `expectedRecall`
- `answerKey`
- `references`
- `scopeAnchor`
- `renderedAt`

`PromptInstance` is a typed union exported from both `@synapse/domain` and
`@synapse/contracts`:

- `RecallPromptInstance`
- `ClozePromptInstance`
- `ChoicePromptInstance`

## Invariants

- Prompt Instances carry no Scheduler state, due date, interval, or FSRS fields.
- Prompt Instances reference the Retrieval Facet they measure.
- Recall, Cloze, and Choice can all render from one Retrieval Facet without
  creating extra Scheduler state.
- Prompt format policy constrains which formats may be rendered.
- Cloze spans must have valid bounds and be grounded in the Answer Key.
- Choice prompts must include a correct option and each distractor must include
  a rationale.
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
