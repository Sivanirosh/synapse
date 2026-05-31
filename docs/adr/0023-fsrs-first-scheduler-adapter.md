# FSRS first Scheduler adapter

Synapse will use FSRS as the first production Scheduler adapter instead of starting with an SM-2-compatible adapter. FSRS fits the accepted Scheduler seam because it consumes Review events for ratified Retrieval Facets and does not require Prompt Instance text, model output, or Calibration outcomes.

The Scheduler owns the initial scheduler-state contract. Ratification calls the Scheduler to create initial state; the Flashcard domain must not invent scheduler-state shape itself. The first initial-state policy is:

- a ratified Retrieval Facet starts as due immediately;
- `reps` and `lapses` start at zero;
- FSRS stability and difficulty are either absent/null until the first Memory outcome or populated by the chosen FSRS adapter's documented default for new cards;
- deterministic tests pin the FSRS parameter set used by the adapter.

## Status

Accepted

## Consequences

- Scheduler callers still depend on the Scheduler interface, not on FSRS package details.
- The first adapter stores the FSRS state needed to compute future due dates for Retrieval Facets.
- Flashcard Ratification depends on the Scheduler initial-state contract when creating the first scheduled Retrieval Facet.
- Calibration outcomes remain unrepresentable as Scheduler input.
- SM-2 compatibility and legacy scheduling migration are deferred until a concrete import or parity workflow requires them.
- Scheduler tests should include deterministic FSRS transition fixtures and the existing Review event invariants.
