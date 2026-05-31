# LLM-wiki — index

Research wiki mapping the external landscape of **future-oriented, agentic
learning** onto Synapse's domain language and its boundary: *self-owned, local,
private, open-source, free*. Structured as a [Karpathy-style LLM wiki](./00-karpathy-llm-wiki.md);
see [schema.md](./schema.md) for how it's maintained and [log.md](./log.md) for
the ingest history.

> Not product truth. ADRs in [`../adr/`](../adr/) and `CONTEXT.md` always win.
> Opportunities are tagged `[FREE-ALIGNED]` (respects the boundary) or
> `[FRONTIER-NONFREE]` (violates a condition — opt-in only).

## Pages

| # | Page | One-line summary |
|---|------|------------------|
| — | [schema.md](./schema.md) | How this wiki is built and maintained (layers, conventions, lint). |
| 00 | [Karpathy's LLM wiki model](./00-karpathy-llm-wiki.md) | The organizing pattern; raw-source/wiki/schema layers; a candidate Synapse feature. |
| 01 | [Agentic learning](./01-agentic-learning.md) | Think–Plan–Act, multi-agent tutoring, autonomous companions, agent ethics. |
| 02 | [Learning science foundations](./02-learning-science.md) | Retrieval practice, desirable difficulties, metacognition/SRL, the GenAI tension. |
| 03 | [Spaced repetition + AI](./03-spaced-repetition-and-ai.md) | FSRS, SM-2, LECTOR, LLM-generated retrieval questions. |
| 04 | [AI tutoring & pedagogy](./04-ai-tutoring-and-pedagogy.md) | LearnLM, Socratic method, MathTutorBench/SHAPE, RCT evidence. |
| 05 | [Agent memory architectures](./05-agent-memory-architectures.md) | Semantic/episodic/procedural memory, LangGraph/LangMem, the Synapse memory split. |
| 06 | [Knowledge tracing & learner modeling](./06-knowledge-tracing-learner-modeling.md) | DLKT, neural-symbolic, open learner models, learning-path recommendation. |
| 07 | [Local & private stack](./07-local-private-stack.md) | Ollama, SLMs (Qwen/Phi/Llama), Whisper — the enabling layer. |
| 08 | [Open-source learning tools](./08-open-source-learning-tools.md) | Anki/RemNote/Mochi, Logseq/SiYuan/Obsidian, MCP interop, Synapse's wedge. |
| 09 | [Frontier & non-free opportunities](./09-frontier-non-free-opportunities.md) | `[FRONTIER-NONFREE]` watchlist: Study Mode, NotebookLM, Khanmigo, frontier models. |
| 10 | [Synthesis: opportunities for Synapse](./10-synthesis-opportunities-for-synapse.md) | **Start here for conclusions** — ranked, tiered, mapped to ADRs and roadmap. |
| 11 | [Gap analysis: plan vs. solutions](./11-gap-analysis.md) | Where the current roadmap and the identified solutions diverge; ranked gaps + recommended sequence. |

## Suggested reading order

- **Want the answer fast?** → [10 Synthesis](./10-synthesis-opportunities-for-synapse.md), then [11 Gap analysis](./11-gap-analysis.md).
- **Want the why?** → [02 Learning science](./02-learning-science.md) →
  [03 Spaced repetition](./03-spaced-repetition-and-ai.md) →
  [04 Tutoring](./04-ai-tutoring-and-pedagogy.md).
- **Want the how (architecture)?** → [01 Agentic](./01-agentic-learning.md) →
  [05 Memory](./05-agent-memory-architectures.md) →
  [07 Local stack](./07-local-private-stack.md).
- **Want the meta-pattern?** → [00 Karpathy LLM wiki](./00-karpathy-llm-wiki.md).

## Constraint legend

- **`[FREE-ALIGNED]`** — self-owned, local, private, open-source, free. Default-safe.
- **`[FRONTIER-NONFREE]`** — breaks ≥1 condition. Documented for capability bar
  and pattern donation; only ever an explicit, reversible Model Gateway opt-in.
