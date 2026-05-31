# Statistics

Statistics are backend-owned Learning truth projections over Learning evidence
and Scheduler state. They do not read UI state, raw Prompt Instance text, or
Model Gateway output.

## Memory-Health Contract

`getStudyContextStatistics(input)` is exposed through the persistence adapter.

Input:

- `studyContextId`
- `now`
- optional `windowStart`
- optional `windowEnd`

The first returned fields are:

- `dueCount`
- `reviewVolume`
- `observedRetention`
- `predictedRetrievability`
- `calibrationRate`
- `promptRejectionReasons`
- `scopeConfidence`
- `weakRetrievalFacets`

`rebuildStatistics(input)` returns the same deterministic projection from the
same Learning evidence and Scheduler state.

`getOpenLearnerModel(input)` returns an inspectable Concept-level mastery
projection. `rebuildOpenLearnerModel(input)` returns the same deterministic
projection.

## Formulas

Review volume:

```text
count(MemoryOutcomeRecorded events in the selected window)
```

Observed retention:

```text
remembered Memory outcomes / total Memory outcomes
```

Remembered outcomes are:

- `Hard`
- `Good`
- `Easy`

`Again` is not remembered. Empty windows return rate `0`.

Predicted retrievability:

```text
Scheduler-derived retrievability for each ratified Retrieval Facet at query time
```

The first adapter reads the FSRS Scheduler state and exposes this separately
from observed retention:

- `predictedRetrievability.source = "scheduler"`
- `predictedRetrievability.average`
- `predictedRetrievability.facets[]`

Due count:

```text
count(ratified Retrieval Facets where Scheduler state is due at now)
```

Calibration rate:

```text
CalibrationOutcomeRecorded / (MemoryOutcomeRecorded + CalibrationOutcomeRecorded)
```

Empty windows return rate `0`.

Prompt rejection reasons:

```text
count(CalibrationOutcomeRecorded grouped by outcome)
```

Scope confidence:

```text
start at 1.0 per Retrieval Facet with calibration evidence
```

Signals:

- `Outside scope`: `-0.25`
- `Not what I meant`: `-0.25`
- `Bad prompt`: `0`
- `Wrong expected answer`: `0`
- `Useful, but different`: `0`

Scores are clamped to `[0, 1]`. Prompt-quality reasons remain queryable but do
not automatically lower scope confidence.

Weak Retrieval Facets:

```text
observed retention < 0.5 after at least one Memory outcome
or predicted retrievability < 0.6 after at least one Scheduler review
```

Weak facets report reason codes:

- `observed_retention_below_0.5`
- `predicted_retrievability_below_0.6`

## Open Learner Model

Open Learner Model concepts contain:

- `conceptId`
- `label`
- `ratifiedFacetCount`
- `candidateOnlyCount`
- `schedulerBacked`
- `masteryScore`
- predicted retrievability summary
- observed retention summary
- calibration burden
- Efficacy evidence counts
- weak Retrieval Facets
- evidence trace ids

Candidate-only Concepts are represented with:

```text
schedulerBacked = false
masteryScore = null
```

Ratified Concepts are scheduler-backed. The first mastery score is inspectable:

```text
if no ratified facets:
  null
else if Memory evidence exists:
  average(predictedRetrievability.average, observedRetention.rate)
else:
  predictedRetrievability.average
```

Evidence trace ids are grouped by producer:

- `memory`
- `calibration`
- `efficacy`
- `scopeConfidence`

The Open Learner Model does not call Model Gateway and does not store opaque
mastery judgements.

Thin server wrappers:

- `getStudyContextStatisticsRoute(request)`
- `getOpenLearnerModelRoute(request)`

Covered by:

```bash
pnpm test -- tests/statistics-memory.test.ts
pnpm test -- tests/statistics-calibration.test.ts
pnpm test -- tests/open-learner-model.test.ts
pnpm test -- tests/statistics-routes.test.ts
```
