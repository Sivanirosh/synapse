# Knowledge tracing & learner modeling

Modeling *what the learner knows now* and *what to study next* — the layer above
the scheduler.

## Knowledge tracing (KT)

KT estimates a learner's evolving knowledge state from their answer history to
predict future performance. Deep KT (DLKT) families:

- **RNN-based** (the original Deep Knowledge Tracing).
- **Attention-based** (transformer-style over interaction sequences).
- **GNN-based** (knowledge graphs of skills/concepts).
- **LLM-based** (newest; reason over concept semantics).
- **Neural-symbolic** — e.g. **Responsible-DKT** injects symbolic rules
  (mastery / non-mastery states) into neural models for *interpretable,
  responsible* learner modeling.

2025 directions: contrastive learning for sparse data (**DECKT**), and KT fused
with **cognitive load estimation** to generate personalized learning paths.

## Learning-path recommendation

KT predictions feed **personalized path recommendation**: dynamically sequencing
content along an optimal trajectory through a knowledge domain. Recent work pairs
KT with **knowledge graphs** and **LLMs** to recommend the next best concept.

## Open Learner Model (OLM)

An **open** learner model makes the system's estimate of the learner's state
*visible to the learner* — a transparency/metacognition tool. It turns the model
from a hidden controller into a mirror the learner can inspect and challenge.
This aligns with the SRL findings in [02](./02-learning-science.md).

## Relevance to Synapse

Synapse already has the raw material for a learner model and, crucially, the
*provenance* to make it responsible:

- **Learning evidence** (ADR 0009) is the interaction log KT needs — append-only,
  with Memory and Calibration outcomes already separated (so a bad prompt
  doesn't poison the knowledge estimate).
- **Statistics projections** (ADR 0021) are already an *open* learner model in
  embryo: retention, weak facets, scope-confidence trends — visible to the
  learner by design. Extending this toward an explicit OLM is a small step, not
  a new subsystem.
- **Neural-symbolic / Responsible-DKT** maps onto Synapse's ethos: the symbolic
  layer is the learner-ratified Concept/Retrieval Facet graph; any neural
  estimate sits *under* learner-visible, learner-owned structure.

**Opportunities:**

- `[FREE-ALIGNED]` A **local FSRS-derived learner model**: FSRS already yields
  per-facet Stability/Difficulty (see [03](./03-spaced-repetition-and-ai.md));
  aggregate to a Concept-level mastery view in Statistics — a lightweight OLM
  with zero new ML infrastructure.
- `[FREE-ALIGNED]` **Next-concept recommendation** over the local Concept graph
  ([05](./05-agent-memory-architectures.md)) using mastery + prerequisite edges,
  surfaced as *proposals* (Proposal tools), never auto-enrolled — preserving
  learner ownership of the journey. Natural fit for the deferred Knowledge-graph
  slice ([roadmap 17](../../roadmap/17-deferral-knowledge-graph.md)).
- `[FRONTIER-NONFREE]` Heavy DLKT/transformer learner models need training data
  and compute beyond a single local learner's history; valuable for cohort
  products but mismatched to a private single-user boundary. Reference only.

## Sources

- [Deep Learning Based Knowledge Tracing: a literature review (ACM 2025)](https://dl.acm.org/doi/10.1145/3729605.3729620)
- [Deep knowledge tracing + cognitive load for personalized paths (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12246154/)
- [Dual-Encoder Contrastive Learning for Knowledge Tracing — DECKT (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12294018/)
- [Neural-Symbolic Knowledge Tracing — Responsible-DKT (arXiv)](https://arxiv.org/pdf/2604.08263)
- [Learning Path Recommendation Enhanced by KT and LLM (MDPI)](https://www.mdpi.com/2079-9292/14/22/4385)
- [Personalized Learning Path Recommendation Based on Knowledge Graphs: a survey (MDPI)](https://www.mdpi.com/2079-9292/15/1/238)
