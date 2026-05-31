# Statistics projections

Synapse Statistics will read maintained projections over Learning evidence and Scheduler state. Statistics tracks due counts, retention, calibration rate, prompt rejection reasons, scope confidence trends, review volume, and weak Retrieval Facets without interpreting raw Prompt Instance text or calling Model Gateway.

## Status

Accepted

## Consequences

- Learning evidence remains the historical source for review activity.
- Statistics projections can be rebuilt from Learning evidence if needed.
- Prompt quality and calibration health become first-class measurements alongside memory outcomes.
- Statistics does not depend on AI model behavior or provider adapters.
