# Open-source learning & PKM tools

The free-aligned competitive/collaborative landscape — what to learn from, what
to interoperate with, and where Synapse's wedge is.

## Spaced-repetition apps

- **Anki** — open source, huge plugin ecosystem, first to adopt FSRS. Powerful
  but dated UX ("never left 2012"). The gravity well of the space; its `.apkg`
  format is a de-facto interchange standard.
- **RemNote** — notes + flashcards unified; FSRS-4.5; turns any bullet into a
  linked card. Not fully open/local.
- **Mochi** — Markdown-powered, **offline-first**, local-before-sync, usable
  without an account. Closest commercial analogue to Synapse's local-first feel.
- **Hashcards** — plain-text spaced repetition; the minimalist, file-owned end of
  the spectrum.

## Privacy-first PKM (knowledge base) tools

- **Logseq** — privacy-first, open-source, local-first outliner/PKM.
- **SiYuan** — privacy-first, **self-hosted**, open source (TypeScript/Go) PKM.
- **Obsidian** — local markdown vault; the most common host for DIY
  [Karpathy LLM-wiki](./00-karpathy-llm-wiki.md) builds.

## The AI integration pattern

The ecosystem is converging on **MCP (Model Context Protocol) servers** to let
assistants (e.g. Claude) generate cards and sync between tools (e.g.
`logseq-mochi-sync`). Markdown + plain text + open formats are the lingua franca.

## Relevance to Synapse

Synapse's differentiator is sharp against this field: it is **AI-native** (AI is
the primary study surface, not a side panel — CONTEXT.md) *and* **local-first**
*and* keeps a **provenance/ratification spine** none of these have. Anki is local
but not AI-native; ChatGPT Study Mode is AI-native but not local
([09](./09-frontier-non-free-opportunities.md)); Synapse is deliberately both.

- **FSRS** (already covered in [03](./03-spaced-repetition-and-ai.md)) is the
  shared algorithmic substrate — adopting it makes Synapse instantly legible to
  the serious-learner community.
- The deferred **legacy import/export** slice
  ([roadmap 18](../../roadmap/18-deferral-legacy-import-export.md)) is where
  Anki `.apkg` and Markdown interop belong — interoperate, don't lock in.
- **MCP** is a natural future shape for the **Tool Registry** (ADR 0017): expose
  Read/Proposal/Commit tools over MCP so *other* local assistants can safely
  drive Synapse — without breaking the Ratification gate.

**Opportunities:**

- `[FREE-ALIGNED]` **Anki/Markdown import-export** to meet learners where their
  data already lives; map imported cards to candidate Retrieval Facets via
  Ratification rather than blind ingestion.
- `[FREE-ALIGNED]` **Expose the Tool Registry as a local MCP server** so Synapse
  becomes a safe study backend for any MCP-capable local agent — provenance and
  Ratification enforced server-side.
- `[FREE-ALIGNED]` Plain-markdown export of the Concept/Provenance graph so the
  learner truly *owns* and can leave with their knowledge (the Obsidian/Logseq
  ethos).

## Sources

- [awesome-fsrs implementations & resources (GitHub)](https://github.com/open-spaced-repetition/awesome-fsrs)
- [RemNote alternatives 2026 (okti)](https://okti.app/en/blog/remnote-alternative-2026-en/)
- [Mochi — spaced repetition, offline-first (Mochi)](https://mochi.cards/API)
- [mochi-cards/open-source integrations (GitHub)](https://github.com/mochi-cards/open-source)
- [Hashcards: a plain-text spaced repetition system (Borretti)](https://borretti.me/article/hashcards-plain-text-spaced-repetition)
- [Self-hosted open-source flashcards apps](https://flashcards-open-source-app.com/blog/self-hosted-open-source-flashcards-app-for-spaced-repetition/)
- [spaced-repetition topic (GitHub)](https://github.com/topics/spaced-repetition)
