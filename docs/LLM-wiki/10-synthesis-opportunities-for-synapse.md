# Synthesis: opportunities for Synapse

The payload page. Everything above, mapped to Synapse's domain and ranked by
leverage. Tags: `[FREE-ALIGNED]` respects the boundary; `[FRONTIER-NONFREE]`
violates a condition (cloud/proprietary/paid) — opt-in only, never default.

## The one-sentence finding

The external frontier is converging on exactly what Synapse already designed —
**agentic, source-grounded, pedagogically-scaffolded learning with persistent
memory** — and almost every winning pattern can be re-implemented *locally and
privately*, because the algorithms (FSRS), runtimes (Ollama, Whisper, LangGraph),
and patterns (LLM-wiki, scaffolded tutoring, citation grounding) are open. The
only genuine gap is raw model capability, which is the sole legitimate reason to
ever reach for `[FRONTIER-NONFREE]`.

## Ranked opportunities (free-aligned)

### Tier 1 — adopt now, highest leverage, lowest risk

1. **FSRS as the Scheduler.** Open, MIT, battle-tested, ~20–30% fewer reviews;
   fits the ADR-0008 Review-event contract exactly. → [03](./03-spaced-repetition-and-ai.md)
2. **Whisper behind the Voice pipeline.** The obvious local STT engine for ADR
   0020; keeps voice on-device. → [07](./07-local-private-stack.md)
3. **Model Gateway local model matrix** (Qwen / Phi / Llama + Whisper) with
   hardware-tier degradation; the abstraction the SLM churn demands. →
   [07](./07-local-private-stack.md)

### Tier 2 — strong fit, build on the foundation modules

4. **Copilot "tutor policy"** — configurable scaffolding (hint → Socratic →
   worked example → answer); encodes the productive-struggle evidence and the
   LearnLM/Khanmigo "guide, don't tell" pattern, locally. →
   [04](./04-ai-tutoring-and-pedagogy.md), [02](./02-learning-science.md)
5. **Metacognitive prompts + open learner model** — confidence ratings &
   self-explanation as Learning evidence; surface a Concept-level mastery view in
   Statistics. → [02](./02-learning-science.md), [06](./06-knowledge-tracing-learner-modeling.md)
6. **Interleaving review mode** in the Review Orchestrator (desirable difficulty
   beyond due-date ordering). → [02](./02-learning-science.md)
7. **Difficulty-aware local prompt rendering** — use FSRS Difficulty to vary
   Prompt Instance hardness per facet. → [03](./03-spaced-repetition-and-ai.md)

### Tier 3 — maps onto deferred roadmap slices

8. **Study-Context LLM wiki** (Karpathy pattern): Agent Runtime ingests Source
   Inbox into an interlinked local knowledge base of Concepts; contradictions →
   Calibration signals; orphans → candidate Retrieval Facets. →
   [00](./00-karpathy-llm-wiki.md) · [roadmap 16](../../roadmap/16-deferral-wiki.md)
9. **Local Concept knowledge graph + next-concept recommendation** (associative
   memory + KT-lite, proposal-only). → [05](./05-agent-memory-architectures.md),
   [06](./06-knowledge-tracing-learner-modeling.md) ·
   [roadmap 17](../../roadmap/17-deferral-knowledge-graph.md)
10. **Multi-agent study orchestrator** (concept-mapper / weak-spot / tutor agents
    behind Tool Registry). → [01](./01-agentic-learning.md)
11. **Anki/Markdown import-export + Tool Registry as a local MCP server** —
    interoperate and let other local agents drive Synapse safely. →
    [08](./08-open-source-learning-tools.md) ·
    [roadmap 18](../../roadmap/18-deferral-legacy-import-export.md)
12. **Local pedagogical eval harness** (mini MathTutorBench/SHAPE over own Prompt
    Instances, local judge model) feeding Scope confidence. →
    [04](./04-ai-tutoring-and-pedagogy.md)

## Frontier watchlist (non-free, opt-in only)

- **LearnLM** as an *offline benchmark target* for Copilot quality.
- **ChatGPT Study Mode / NotebookLM / Khanmigo** as *pattern donors*
  (scaffolding, citation grounding, pedagogical refusal) to re-create locally.
- **Frontier models** as *opt-in Model Gateway routes* for users who consciously
  trade privacy for capability — reversible, per-context, never default.
- All detailed in [09](./09-frontier-non-free-opportunities.md).

## What the research does *not* justify

- Replacing the human Ratification gate with autonomous agent commits — the
  agent-ethics gap ([01](./01-agentic-learning.md)) and the memory-bleed risk
  ([05](./05-agent-memory-architectures.md)) argue *for* Synapse's gate, not
  against it.
- LECTOR-class LLM scheduling on local hardware today (thin gain, high cost) —
  [03](./03-spaced-repetition-and-ai.md).
- Heavy cohort-scale DLKT for a single private learner — [06](./06-knowledge-tracing-learner-modeling.md).
- Any default cloud dependency — it would break ADR 0001 and the product's
  reason to exist.

## How this connects to the codebase

Every Tier-1/2 item lives inside the **Foundation module set** (Flashcard
domain, Scheduler, Chat tab, Voice, Statistics) and respects current ADRs.
Every Tier-3 item maps to an existing **deferred roadmap slice** — so this
research is an argument for *which deferrals to reactivate first*, not for new
architecture. The boundary holds; the opportunities fit the seams already cut.
