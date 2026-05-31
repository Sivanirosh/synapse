# Agent memory architectures

How agents remember across sessions — and why Synapse's memory split is ahead of
the curve.

## The three memory types (LangGraph / LangMem consensus)

- **Semantic** — general facts/concepts; usually RAG over vector embeddings.
- **Episodic** — specific past events/interactions; conversation history and
  session summaries.
- **Procedural** — behavior rules / how-to; how the agent should act.
- **Associative / knowledge-graph** — entities + relationships, navigated to
  infer patterns (graph stores).

## Open-source tooling

- **LangGraph** — graph-based agent runtime with checkpointing; the orchestration
  layer.
- **LangMem SDK** (LangChain, open source) — unified API over semantic /
  episodic / procedural memory.
- **Knowledge-graph memory** (e.g. Hindsight, `hindsight-langgraph`) — auto-
  extracts facts, builds entity graphs, multi-strategy recall.
- These can run against local stores (SQLite, local vector DBs) — no cloud
  required, so the *pattern* is free-aligned even where vendor blogs assume
  managed services.

## The key risk

Naïve agent memory blurs three different things: durable knowledge, throwaway
chat state, and behavior config. When they mix, the agent "remembers" a casual
chat aside as if it were established truth — corrupting study data.

## Relevance to Synapse

Synapse's **ADR 0018 memory split** is essentially this literature, but with
sharper ownership boundaries and an integrity guarantee the generic frameworks
lack:

| Generic agent memory | Synapse |
|---|---|
| Episodic (chat history) | **Thread memory** — Agent Runtime checkpoint per Chat thread; explicitly *not* study truth |
| Semantic (facts) | **Study memory** — Learning evidence, Retrieval Facets, provenance, Scheduler state |
| Procedural (behavior) | **Preference memory** — tone, locale, explanation style, model settings |

The crucial Synapse addition: a fact cannot migrate from Thread memory into Study
memory **except through Ratification** (ADR 0017). That is the structural answer
to the "agent remembers chat aside as truth" failure — the exact bug the generic
stacks are prone to.

- **Agent Runtime** (ADR 0016) is the LangGraph-adapter host; LangMem-style
  semantic/episodic/procedural distinctions map onto the existing split rather
  than introducing a new dependency surface.
- **Tool Registry** Read tools are how the agent *recalls* Study memory without
  mutating it — read-as-recall, write-only-via-Commit.

**Opportunities:**

- `[FREE-ALIGNED]` Implement Thread memory as LangGraph checkpoints in local
  SQLite (consistent with ADR 0009's evidence log), with no managed memory
  service.
- `[FREE-ALIGNED]` A **local knowledge-graph projection** of Concepts and
  Retrieval Facets (associative memory) to power "related facets," contradiction
  detection, and the [LLM-wiki feature](./00-karpathy-llm-wiki.md). This is the
  shared substrate behind the deferred Wiki and Knowledge-graph slices
  ([roadmap 16](../../roadmap/16-deferral-wiki.md),
  [17](../../roadmap/17-deferral-knowledge-graph.md)).
- `[FRONTIER-NONFREE]` Managed memory services (vendor vector DBs, hosted graph
  memory) are convenient but violate the local boundary — note as reference
  only; the patterns are reusable, the hosting is not.

## Sources

- [Long-Term Agentic Memory with LangGraph (Saptak Sen)](https://saptak.in/writing/2025/03/23/mastering-long-term-agentic-memory-with-langgraph)
- [LangMem SDK for Agent Long-Term Memory (DigitalOcean)](https://www.digitalocean.com/community/tutorials/langmem-sdk-agent-long-term-memory)
- [Long-Term Agentic Memory With LangGraph (DeepLearning.AI course)](https://www.deeplearning.ai/courses/long-term-agentic-memory-with-langgraph)
- [Adding Long-Term Memory to LangGraph (Hindsight)](https://hindsight.vectorize.io/blog/2026/03/24/langgraph-longterm-memory)
- [Powering Long-Term Memory for Agents (MongoDB)](https://www.mongodb.com/company/blog/product-release-announcements/powering-long-term-memory-for-agents-langgraph)
