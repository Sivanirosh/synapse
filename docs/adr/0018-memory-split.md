# Thread, Study, and Preference memory

Synapse will split memory into Thread memory, Study memory, and Preference memory. Thread memory is Agent Runtime checkpoint and conversation state for one Chat tab thread; Study memory is durable learning state; Preference memory stores learner presentation and model preferences.

## Status

Accepted

## Consequences

- LangGraph checkpoints may back Thread memory, but they are not the source of truth for study correctness.
- Study memory lives in Synapse domain storage: Learning evidence, Retrieval Facets, Statistics, Learner Overlay, source provenance, and Scheduler state.
- Preference memory shapes responses and UI but does not replace Study memory.
- Model grounding must happen through tools that read Study memory and Provenance Ledger decisions, not by trusting conversation history.
