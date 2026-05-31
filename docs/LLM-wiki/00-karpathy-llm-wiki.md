# Karpathy's LLM wiki model

> The organizing pattern for this whole folder. We adopt it twice: as the shape
> of `docs/LLM-wiki/`, and as a candidate Synapse feature.

## The idea

In April 2026 Andrej Karpathy published a gist (`llm-wiki`) arguing that AI
workflows should stop rediscovering knowledge from scratch each session. Instead
of query-time RAG over a raw document pile, an LLM should **incrementally build
and maintain a persistent, interlinked markdown wiki** that *compounds* over
time. The human curates and directs; the LLM does the tedious bookkeeping
(cross-references, contradiction flagging, synthesis) that humans abandon. He
frames it as a working instantiation of Vannevar Bush's 1945 **Memex** — a
personal associative knowledge store — finally practical because the LLM does
the upkeep.

## Three-layer architecture

- **Raw sources** — immutable inputs (articles, papers, images). The LLM reads,
  never edits.
- **The wiki** — LLM-generated markdown: entity pages, concept pages, summaries,
  syntheses. The LLM fully owns this layer.
- **The schema** — a config doc (his example: `CLAUDE.md`) defining structure,
  naming, and workflows. This is what turns the model from "generic chatbot"
  into "disciplined wiki maintainer." (Our version: [schema.md](./schema.md).)

## Core workflows

- **Ingest** a source: read it, write a summary page, update `index.md`, revise
  every relevant entity/concept page, log the entry. One source may touch 10–15
  pages.
- **Query**: search relevant pages, answer with citations, file good answers
  back as new pages.
- **Lint**: periodic health check for contradictions, stale claims, orphan
  pages, missing cross-references, data gaps.
- **index.md** — catalog of every page with a one-line summary.
- **log.md** — append-only, grep-able record of ingests/queries/lint passes.

## Why it resonated

It solves the failure mode of every personal knowledge base: collapse under its
own maintenance weight. The gist drew thousands of stars within days and spawned
a wave of "build your second brain with Claude Code / Obsidian" tutorials.

## Relevance to Synapse

This is unusually close to Synapse's own architecture — Synapse is, in effect, a
**pedagogically disciplined LLM wiki with a scheduler bolted on**.

- The **Authority Set / Learner Overlay / Source Inbox** split is exactly
  Karpathy's *raw-sources vs. LLM-owned* layer separation, but with a sharper
  provenance gate (the [Provenance Ledger](../../CONTEXT.md), ADR 0010).
- **Ratification** is the missing safety valve the raw Karpathy model lacks: in
  Synapse the LLM may *propose* wiki edits (Proposal tools) but only
  learner-ratified facts become durable scheduled atoms (ADR 0017). A pure LLM
  wiki silently rewrites itself; Synapse keeps a human gate.
- Karpathy's `log.md` is conceptually our **Learning evidence** append-only log
  (ADR 0009): history is immutable, projections give current state.
- The **deferred Wiki slice** ([roadmap/16-deferral-wiki.md](../../roadmap/16-deferral-wiki.md))
  is the natural home for a literal in-app LLM wiki over a Study Context.

**Opportunity `[FREE-ALIGNED]`:** A Study-Context-scoped LLM wiki. The
[Agent Runtime](./05-agent-memory-architectures.md) ingests Source Inbox
material into an interlinked markdown/SQLite knowledge graph of Concepts, with
contradiction flags surfaced as Calibration signals and orphan concepts surfaced
as candidate Retrieval Facets. Entirely local; no condition violated. This is
the single most direct line from the external landscape to Synapse's deferred
roadmap.

## Sources

- [karpathy/llm-wiki gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [MindStudio: What is Karpathy's LLM Wiki](https://www.mindstudio.ai/blog/andrej-karpathy-llm-wiki-knowledge-base-claude-code)
- [Analytics Vidhya: LLM Wiki Revolution](https://www.analyticsvidhya.com/blog/2026/04/llm-wiki-by-andrej-karpathy/)
- [Data Science Dojo: LLM Wiki tutorial](https://datasciencedojo.com/blog/llm-wiki-tutorial/)
- [aimaker: LLM Wiki + Obsidian second brain](https://aimaker.substack.com/p/llm-wiki-obsidian-knowledge-base-andrej-karphaty)
