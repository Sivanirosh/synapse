# Frontier & non-free opportunities `[FRONTIER-NONFREE]`

> **Read this as a watchlist, not a shopping list.** Everything here violates at
> least one of Synapse's conditions — *self-owned, local, private, open-source,
> free* — usually by requiring the cloud, a proprietary model, a subscription,
> or telemetry. They are documented because they (a) set the capability bar, (b)
> reveal product patterns worth re-implementing locally, and (c) could become
> *opt-in, reversible* extensions behind the Model Gateway seam **only by an
> explicit learner choice**, never the default.

## Why they're worth exploring anyway

The honest gap is capability: frontier hosted models still beat local
8B-class models at long-horizon agentic planning ([01](./01-agentic-learning.md))
and the hardest pedagogy ([04](./04-ai-tutoring-and-pedagogy.md)). Knowing how
far ahead they are tells Synapse how much to invest locally and what to
re-create.

## The landscape

### Hosted AI study products (pattern donors)

- **ChatGPT Study Mode** (OpenAI, launched 29 Jul 2025) — guided, step-by-step,
  hint-based learning instead of answer-dumping; roadmap includes goals,
  progress tracking, visual aids. *Pattern to steal locally: the
  guide-don't-tell interaction loop.* Violates: cloud, proprietary, account,
  telemetry.
- **NotebookLM** (Google) — answers *strictly from your uploaded sources* with
  inline citations; "Audio Overview" turns sources into a two-host podcast.
  *Pattern to steal: source-grounded, citation-bound answers (Synapse's
  Provenance Ledger is a stronger, local version of this) and audio
  generation.* Violates: cloud, proprietary.
- **Khanmigo** (Khan Academy) — guided tutor that refuses to just give answers.
  *Pattern: pedagogical refusal as a feature.* Violates: cloud, subscription.
- **Duolingo Max**, **Gemini for students**, **Perplexity Pro** — LLM tutoring
  layered onto existing products; often free-for-students for a year. Violates:
  cloud, proprietary; "free" is promotional, not libre.

### Frontier model families (capability bar / benchmark targets)

- **LearnLM** (DeepMind) — the pedagogy reference model; use as an *offline
  benchmark target* for the local Copilot ([04](./04-ai-tutoring-and-pedagogy.md)).
- **Frontier general models** (Claude, GPT, Gemini classes) — best long-horizon
  agentic planners; relevant to the agentic-orchestrator opportunity in
  [01](./01-agentic-learning.md). Violates: cloud, proprietary, paid.

### Managed agent/memory infrastructure (convenience, not boundary-safe)

- Hosted vector DBs, managed long-term-memory services, cloud knowledge-graph
  memory ([05](./05-agent-memory-architectures.md)). The *patterns* are
  reusable locally (SQLite + local vector store); the *hosting* is the part that
  breaks the boundary.

## How to engage without breaking the boundary

1. **Re-implement the interaction pattern locally.** Study Mode's scaffolding,
   NotebookLM's citation grounding, Khanmigo's refusal — none require the cloud;
   they require good prompt policy in the Learning Copilot.
2. **Use frontier models as offline judges/benchmarks**, not as runtime
   dependencies. Score the local Copilot against them; don't route learner data
   through them.
3. **If routing to cloud at all, make it a Model Gateway opt-in** — per-Study-
   Context, reversible, clearly labeled as leaving the local boundary, never on
   by default. ADR 0001/0005 already make this the only acceptable shape.

## Relevance to Synapse

These define the ceiling and donate patterns; the **Model Gateway** (ADR 0005)
is the *only* sanctioned door for any of them, and **ADR 0001** says that door
stays shut by default. The product wedge ([08](./08-open-source-learning-tools.md))
is precisely doing what these do — *but local, private, and owned by the
learner.*

## Sources

- [ChatGPT Study Mode (Learn & Work Ecosystem Library)](https://learnworkecosystemlibrary.com/initiatives/chatgpt-study-mode/)
- [ChatGPT Study Mode vs NotebookLM (Tom's Guide)](https://www.tomsguide.com/ai/chatgpt/i-tested-chatgpt-study-mode-vs-notebooklm-heres-which-one-came-out-on-top)
- [Khanmigo (Khan Academy)](https://www.khanmigo.ai/)
- [AI study tools reshape student workflows in 2026 (Aitoolsbee)](https://aitoolsbee.com/news/ai-study-tools-reshape-student-workflows-in-2026-with-free-student-access/)
- [Best AI study guide tools 2026 (Forasoft)](https://www.forasoft.com/blog/article/ai-tools-creating-study-guides)
- [LearnLM Nov 2025 report (DeepMind PDF)](https://storage.googleapis.com/deepmind-media/LearnLM/learnLM_nov25.pdf)
