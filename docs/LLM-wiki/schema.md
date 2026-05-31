# LLM-wiki schema

This folder is a **Karpathy-style LLM wiki**: a persistent, interlinked markdown
knowledge base that an LLM agent incrementally builds and maintains, instead of
re-deriving knowledge from raw sources every session. See
[00-karpathy-llm-wiki.md](./00-karpathy-llm-wiki.md) for the source idea.

It is **research scaffolding for Synapse**, not product data. Nothing here is
authoritative study truth, an ADR, or a roadmap commitment. It exists to map the
external landscape (methodology, frameworks, innovation in future-oriented,
agentic learning) onto Synapse's domain language and constraints.

## Layers

1. **Raw sources** — external articles, papers, gists (linked, never copied in
   full). The wiki reads them; it does not own them.
2. **The wiki** — the numbered concept pages `00`–`10`. Agent-owned: created,
   updated, cross-referenced here.
3. **The schema** — this file. It tells a future agent how to maintain the wiki.

## Conventions

- One topic per numbered page. Filenames are `NN-kebab-topic.md`.
- Every page ends with a `## Sources` section of markdown links actually used.
- Every page has a `## Relevance to Synapse` section tying it to the domain
  language in [`../../CONTEXT.md`](../../CONTEXT.md) and the ADRs in
  [`../adr/`](../adr/). This is the reason the page exists.
- Cross-link freely with relative markdown links, e.g.
  [agent memory](./05-agent-memory-architectures.md).
- Each opportunity is tagged with one of:
  - **`[FREE-ALIGNED]`** — respects Synapse's boundary: self-owned, local,
    private, open-source, free.
  - **`[FRONTIER-NONFREE]`** — violates one or more of those conditions
    (cloud, proprietary, paid, telemetry) but is worth understanding. Collected
    in [09-frontier-non-free-opportunities.md](./09-frontier-non-free-opportunities.md).

## Maintenance workflow (for the next agent)

- **Ingest** a new source: read it, update the relevant concept page(s), add a
  one-line entry to [index.md](./index.md), append to [log.md](./log.md).
- **Query**: answer from these pages first; if you produce a good new synthesis,
  file it back as a page or section.
- **Lint**: check for stale claims, dead links, orphan pages, and contradictions
  with current ADRs. Synapse decisions in `docs/adr/` always win over this wiki.

## Reading order

Start with [index.md](./index.md).
