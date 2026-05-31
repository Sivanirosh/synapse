# Provenance Ledger

Provenance Ledger centralizes source classification and later authority-bound
eligibility rules. Product modules should ask the ledger instead of duplicating
Study Context mode checks or reading source tables directly.

## Source Classification Values

The first source classification enum is:

- `authority_set`
- `learner_added_exam_scope`
- `learner_overlay`
- `unclassified`

## Defaults

Personal Study Context normalized sources default to:

- `authority_set`

Course/exam Study Context normalized sources default to:

- `unclassified`

Course/exam sources can then be classified through the Provenance Ledger as
`authority_set`, `learner_added_exam_scope`, or `learner_overlay`.

Personal sources may be explicitly classified as `learner_overlay`, but cannot
be classified as `learner_added_exam_scope`.

## Public Interface

The first Provenance Ledger methods are:

- `getSourceClassification(sourceId)`
- `classifySource({ sourceId, classification })`

`getSourceClassification` returns default classifications when no explicit row
exists. `classifySource` persists an explicit classification and returns
`defaulted: false`.

Invalid source ids or unsupported classification transitions raise
`ProvenanceClassificationError` with structured issues.

The first classification path is covered by:

```bash
pnpm test -- tests/provenance-classification.test.ts
```
