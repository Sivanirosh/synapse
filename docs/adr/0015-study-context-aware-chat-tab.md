# Study Context-aware Chat tab

Synapse will make the Chat tab Study Context-aware without making it the owner of study state. The Chat tab may inspect permitted source summaries, Retrieval Facets, Statistics, and recent Learning evidence, and may propose actions such as creating candidate Retrieval Facets, saving Learner Overlay, explaining source material, or starting review.

## Status

Accepted

## Consequences

- Chat tab mutations must go through domain modules and Ratification.
- The Chat tab must not bypass the Provenance Ledger, Review Orchestrator, Scheduler, or Learning evidence log.
- A global chat surface may exist later, but the foundation optimizes for Study Context-aware study support.
- Chat architecture must support grounding, tools, instructions, and guardrails for local open-source models.
