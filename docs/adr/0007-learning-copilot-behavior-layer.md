# Learning Copilot behavior layer

Synapse will name the AI behavior layer around the Flashcard domain **Learning Copilot**. The Learning Copilot may render Prompt Instances, critique answers, explain mistakes, propose Retrieval Facets, and coordinate Chat tab or Voice pipeline interactions through the Model Gateway, while the Flashcard domain remains independent from AI infrastructure.

## Status

Accepted

## Consequences

- The Flashcard domain owns Study Contexts, Authority Sets, Learner Overlays, Concepts, Retrieval Facets, Prompt Instances, Ratification, and outcomes.
- The Flashcard domain must not import the Model Gateway or Learning Copilot.
- The Learning Copilot is the module where AI-specific behavior changes during prototyping.
- Tests for Flashcard invariants should not require a model adapter.
