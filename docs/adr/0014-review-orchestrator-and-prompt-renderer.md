# Review Orchestrator and Prompt renderer

Synapse will separate the Review session workflow from Prompt Instance rendering. A Review Orchestrator module selects due Retrieval Facets, requests Prompt Instances through a prompt-rendering seam, accepts Memory outcomes or Calibration outcomes, writes Learning evidence, and sends Review events to the Scheduler.

## Status

Accepted

## Consequences

- The Learning Copilot is one Prompt renderer and may use the Model Gateway.
- A deterministic Prompt renderer must exist for tests and fallback.
- Review Orchestrator tests can exercise the full review loop without a model adapter.
- Prompt engineering changes stay inside Prompt renderer adapters instead of leaking into Review Orchestrator or Scheduler.
- Scheduler remains unaware of Prompt Instances.
