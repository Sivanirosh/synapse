# Statistics definitions and scope confidence

Synapse Statistics will use explicit, reproducible definitions for the first learning measurements so independent slices do not invent incompatible formulas.

The first retention projection is split into two measurements:

- **Predicted retrievability**: the FSRS `R` value or equivalent retrievability estimate computed from Scheduler state at query time.
- **Observed retention**: the proportion of Memory outcomes in a chosen window that are remembered outcomes (`Hard`, `Good`, `Easy`) rather than `Again`.

The first Open Learner Model mastery formula is an inspectable projection, not an opaque model. For each Concept, it aggregates ratified Retrieval Facets and exposes:

- facet count and candidate-only count;
- predicted retrievability summary from Scheduler state;
- observed retention summary from Memory outcomes;
- calibration burden from Calibration outcomes;
- Efficacy evidence counts such as hints, Socratic turns, self-explanations, worked examples, and answer reveals;
- weak Retrieval Facets contributing to the Concept state;
- evidence trace ids used to compute the view.

The first scope confidence signal is derived from explicit Learning evidence, not raw model output. It is produced from Calibration outcomes and prompt-rendering metadata:

- `Outside scope` and `Not what I meant` decrease scope confidence for the Prompt Instance and related Retrieval Facet.
- `Bad prompt` and `Wrong expected answer` affect prompt quality but do not automatically mean the Retrieval Facet is out of scope.
- rendered Prompt Instances may include a deterministic `scopeAnchor` describing which source anchor or expected recall they attempted to test.

## Status

Accepted

## Consequences

- Statistics slices must not define independent retention or mastery formulas in issue-local prose.
- Scheduler remains the source for predicted retrievability; Statistics reads Scheduler state but does not mutate it.
- Scope confidence has a concrete producer before Statistics consumes it.
- Open Learner Model must expose evidence trace ids so the learner can inspect why the mastery view says what it says.
- Model Gateway is not used to compute the first Statistics or Open Learner Model projections.
