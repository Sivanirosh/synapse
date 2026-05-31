# SQLite learning evidence log

Synapse will use SQLite with durable current-state tables and an append-only learning evidence log for provenance-sensitive study events. The event log records why Retrieval Facets exist, which Prompt Instances were rendered, which Memory outcomes and Calibration outcomes occurred, and when Learner Overlay or Authority Set changes happened.

## Status

Accepted

## Consequences

- SQLite remains the local persistence adapter for the first migration.
- Current-state tables or projections support fast UI queries and scheduling.
- Learning evidence captures provenance and review history without requiring full event sourcing for every object.
- Scheduler state is projected from accepted Memory outcomes, while Calibration outcomes remain available for scope confidence and prompt quality without changing intervals.
