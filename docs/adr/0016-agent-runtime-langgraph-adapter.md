# Agent Runtime with LangGraph adapter

Synapse will introduce an Agent Runtime module for multi-step AI workflows, tool execution order, checkpoint/resume, human approval, and traceable agent state. LangGraph is accepted as the first adapter behind this seam because it provides low-level orchestration, persistence, streaming, interrupts, and human-in-the-loop support without owning Synapse's product architecture.

## Status

Accepted

## Consequences

- Chat tab and Learning Copilot depend on Agent Runtime, not LangGraph directly.
- Model Gateway remains the only module that owns model calls.
- Tool Registry exposes safe domain tools to Agent Runtime.
- Domain tools validate and mutate state through domain modules; raw model output cannot mutate durable state directly.
- LangGraph checkpoint state is adapter state, not the source of truth for Flashcard domain, Provenance Ledger, Scheduler, or Learning evidence.
- Agent Runtime must support local open-source models by combining detailed instructions, guarded tools, provenance checks, and human approval.
