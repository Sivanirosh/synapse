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

`rebuildStatistics(input)` returns the same deterministic projection from the
same Learning evidence and Scheduler state.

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

Covered by:

```bash
pnpm test -- tests/statistics-memory.test.ts
```
