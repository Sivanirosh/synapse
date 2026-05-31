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
- `getAuthorityEligibility(sourceId)`
- `promoteSourceToAuthority({ sourceId })`
- `promoteSourceToLearnerAddedExamScope({ sourceId })`

`getSourceClassification` returns default classifications when no explicit row
exists. `classifySource` persists an explicit classification and returns
`defaulted: false`.

Invalid source ids or unsupported classification transitions raise
`ProvenanceClassificationError` with structured issues.

## Authority Eligibility

Authority-bound eligibility is intentionally narrow in the first contract:

- `authority_set` is eligible.
- `learner_added_exam_scope` is not course-core authority.
- `learner_overlay` is not authority.
- `unclassified` is not authority.

`getAuthorityEligibility` returns `eligible: false` with a reason when a source
cannot ground authority-bound review.

## Promotion

`promoteSourceToAuthority` is the source-backed promotion path. It changes the
source classification to `authority_set` and appends `SourcePromotedToAuthority`
Learning evidence with category `provenance`.

`promoteSourceToLearnerAddedExamScope` is the learner-declared exam-prep path.
It changes classification to `learner_added_exam_scope` and appends
`SourcePromotedToLearnerAddedExamScope` Learning evidence. This does not make
the source course-core authority.

Saving or classifying material as `learner_overlay` does not promote it to
authority and does not create authority-promotion evidence.

The first classification path is covered by:

```bash
pnpm test -- tests/provenance-classification.test.ts
pnpm test -- tests/provenance-eligibility.test.ts
```
