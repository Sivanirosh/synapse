# AI tutoring & pedagogy

How to make an AI *teach* rather than *tell* — and how to measure whether it
does. This is the behavior contract for Synapse's Learning Copilot.

## LearnLM (Google DeepMind) — the reference point

LearnLM is a model family explicitly tuned for pedagogy via
**evaluation-driven development**: multidimensional pedagogical benchmarking,
scenario-based human evaluation, and LLM auto-critique.

- Supervising tutors approved **>76%** of LearnLM messages unchanged or with
  minimal edits; several reported *learning* pedagogy from its Socratic
  questioning.
- **UK classroom RCT (May–June 2025)**: students supported by LearnLM were
  **5.5 pp more likely** to solve novel problems on later topics (66.2% vs.
  60.7% for human-tutored-only) — i.e. measurably better *knowledge transfer*.
  Post-trial audit: **zero harmful messages, 0.1% factual errors.**
- Takeaway: a well-tuned tutor can match or beat human-only tutoring on
  transfer *and* be safe — but this rests on heavy evaluation infrastructure.

## Socratic method & guided discovery

The strongest pedagogical pattern is **withholding the answer**: ask guiding
questions, give hints, push self-explanation. But benchmarks find many "Socratic"
LLMs are *generic tutors* in disguise — they ask questions without genuine
instructional adaptation.

## Measuring tutor quality (benchmarks)

- **MathTutorBench** (ETH, EMNLP 2025): measures *open-ended pedagogical*
  ability — scaffolding, error remediation, Socratic guidance — not just answer
  correctness.
- **SHAPE**: unifies **Safety, Helpfulness, and Pedagogy** for educational LLMs
  — the three axes you must trade off, not optimize independently.

These exist because "the model got the right answer" is the wrong metric for a
tutor; pedagogical adaptation is the real target.

## Relevance to Synapse

- The **Learning Copilot** (ADR 0007) is the natural home for a LearnLM-style
  behavior layer: critique answers, explain mistakes, ask Socratic questions —
  *around* the Flashcard domain, never owning durable state.
- The **Chat tab** (ADR 0015) is Study-Context-aware and can propose actions but
  routes durable changes through Ratification — structurally enforcing the
  "guide, don't just give" stance the research recommends.
- Synapse can run pedagogical benchmarks **locally and privately** against its
  own Prompt Instances using Learning evidence as ground truth — a free-aligned
  analogue of LearnLM's eval-driven loop, without a cloud or a benchmark vendor.

**Opportunities:**

- `[FREE-ALIGNED]` A **Copilot "tutor policy"**: configurable scaffolding depth
  (hint → Socratic question → worked example → answer), encoded as Model Gateway
  prompt policy. Directly implements [02](./02-learning-science.md)'s
  productive-struggle finding.
- `[FREE-ALIGNED]` A **local pedagogical eval harness**: replay anonymized
  Prompt Instances, score with a local judge model on
  scaffolding/safety/relevance, feed into Scope confidence. A privacy-preserving
  MathTutorBench/SHAPE-in-miniature.
- `[FRONTIER-NONFREE]` LearnLM / frontier tutors set the quality bar; local 8B
  models won't match them yet. Use them as an *offline benchmark target* to know
  how far the local Copilot is behind — see [09](./09-frontier-non-free-opportunities.md).

## Sources

- [LearnLM Nov 2025 report: AI tutoring can safely and effectively support students (DeepMind PDF)](https://storage.googleapis.com/deepmind-media/LearnLM/learnLM_nov25.pdf)
- [AI tutoring RCT in UK classrooms (arXiv)](https://arxiv.org/html/2512.23633v1)
- [MathTutorBench (eth-lre, EMNLP 2025)](https://github.com/eth-lre/mathtutorbench)
- [SHAPE: Unifying Safety, Helpfulness and Pedagogy for Educational LLMs (arXiv)](https://arxiv.org/html/2604.22134)
- [Discerning minds or generic tutors? Evaluating Socratic LLMs (arXiv)](https://arxiv.org/abs/2508.06583)
- [LearnLM topic overview (Emergent Mind)](https://www.emergentmind.com/topics/learnlm)
