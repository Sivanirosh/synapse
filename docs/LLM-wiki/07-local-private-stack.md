# Local & private stack

The technology that makes "self-owned, local, private, open-source, free"
actually achievable for an AI-native learning app. This is the enabling layer
for everything else in the wiki.

## Local LLM runtime

- **Ollama** — free, open-source runner for 200+ open-weight models on
  Mac/Windows/Linux. No cloud, no monthly fee, no data leaving the machine.
  Synapse already names **Ollama context** as a routing tag (CONTEXT.md).

## Small Language Models (SLMs) for on-device

SLMs (<~10B params) run on consumer hardware (8GB RAM class). Gartner predicts
task-specific SLMs used 3× more than general LLMs by 2027. Notable open weights:

- **Qwen 3** family (incl. sub-1B multimodal variants) — strong multilingual,
  good for a study app with **Study language ≠ Interface locale**.
- **Phi-4 / Phi-4-mini** (Microsoft, 3.8B) — reasoning/multilingual comparable
  to 7–9B models; fits 8GB.
- **Llama 3.2** — viable on consumer hardware.

Implication: the Learning Copilot and Prompt renderer can run *fully locally* on
a mid-range laptop, with model choice abstracted behind the Model Gateway.

## Local voice

- **Whisper** (OpenAI, MIT license) — still the best general-purpose STT you can
  self-host; runs on-device, even Raspberry-Pi-class with the right variant.
  Research specifically motivates on-device Whisper for **privacy-preserving**
  educational use (no cloud, fewer regulatory issues).

## Relevance to Synapse

This stack *is* the local-first boundary (ADR 0001) in concrete components:

- **Model Gateway** (ADR 0005) is the seam that lets Synapse swap Ollama models
  (Qwen ↔ Phi ↔ Llama) without leaking provider details into product modules —
  exactly the abstraction the SLM-churn rate demands.
- **Voice pipeline** (ADR 0020) is a Transcript transport; **Whisper is the
  obvious local engine** behind it, satisfying the "voice stays local" clause of
  the product boundary.
- SLM capability ceilings are the honest constraint behind every
  `[FRONTIER-NONFREE]` tag elsewhere in this wiki: local models are *good enough*
  for prompt rendering, mistake explanation, and Socratic hints, but trail
  frontier models on long-horizon planning and hardest pedagogy
  ([04](./04-ai-tutoring-and-pedagogy.md), [01](./01-agentic-learning.md)).

**Opportunities:**

- `[FREE-ALIGNED]` Ship a **default local model matrix** in the Model Gateway
  (e.g. Qwen-class for chat/tutoring, a smaller model for fast prompt rendering,
  Whisper for voice) with graceful degradation by hardware tier.
- `[FREE-ALIGNED]` **On-device voice review**: speak answers, Whisper
  transcribes to a Transcript, Review Orchestrator scores against the facet —
  fully private spoken retrieval practice.
- `[FRONTIER-NONFREE]` Optional, explicitly-opt-in cloud model routing behind the
  same Model Gateway seam for users who *choose* to trade privacy for capability
  — must be a conscious, reversible decision, never the default. See
  [09](./09-frontier-non-free-opportunities.md).

## Sources

- [Ollama: run AI models on your computer for free (Beginners in AI)](https://beginnersinai.org/ollama-guide/)
- [Best Open-Source Small Language Models 2026 (BentoML)](https://www.bentoml.com/blog/the-best-open-source-small-language-models)
- [Best Small Language Models for 8GB RAM (Local AI Master)](https://localaimaster.com/blog/small-language-models-guide-2026)
- [openai/whisper (GitHub)](https://github.com/openai/whisper)
- [Adapting Whisper for lightweight on-device ASR (arXiv)](https://arxiv.org/html/2507.14451v1)
- [Best open-source speech-to-text 2026 (Northflank)](https://northflank.com/blog/best-open-source-speech-to-text-stt-model-in-2026-benchmarks)
