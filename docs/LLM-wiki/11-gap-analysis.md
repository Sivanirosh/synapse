# Gap analysis: plan vs. identified solutions

Compares Synapse's current implementation plan (`roadmap/00-matrix.md`, slices
SYN-001…SYN-013, deferrals DEF-001…DEF-006) against the opportunities surfaced in
this wiki. Grounded in a direct read of the matrix and the SYN-006, SYN-007,
SYN-008, SYN-009, SYN-013, DEF-003, DEF-004 workpackages.

## Headline

The gap is **one-directional**: the plan is *ahead* of the external field on
safety and governance, and *behind* it on **learning efficacy**. No gap requires
reversing an ADR — every one fits a seam already cut. The machine is being built
correctly; what's missing is any notion of *"does it teach better?"* as an owned
slice and an acceptance criterion.

## The structural pattern

Every slice's success criteria are architectural — "the seam holds," "the
invariant holds," "Calibration outcomes aren't representable as Scheduler input."
No slice's Definition of Done asks whether the learner learns better. Per
[02](./02-learning-science.md) and [04](./04-ai-tutoring-and-pedagogy.md), that
question (transfer, desirable difficulty, scaffolding quality) is exactly what
separates an *AI-native learning app* (the identity claimed in
[`../../CONTEXT.md`](../../CONTEXT.md)) from a flashcard app with a chatbot.

## Gaps, ranked

| # | Gap | Where in the plan | Severity | Wiki ref |
|---|-----|-------------------|----------|----------|
| 1 | **Tutoring layer is unowned.** Scaffolded/Socratic tutoring sits between the Prompt renderer and the Copilot, but is `Out Of Scope` in *both* SYN-007 ("Learning Copilot renderer") and SYN-008 ("prompt-rendering during Review"). No slice owns it. | SYN-007 + SYN-008 boundary | **High** | [04](./04-ai-tutoring-and-pedagogy.md), [02](./02-learning-science.md) |
| 2 | **No efficacy acceptance criterion.** The DoD template is engineering-only; a slice can be `done` while pedagogically untested. The frontier *is* the measurement loop (eval-driven development). | Whole matrix / DoD | **High** | [04](./04-ai-tutoring-and-pedagogy.md) |
| 3 | **Scheduler ceiling.** SYN-006 ships SM-2 and defers "FSRS parity," yet FSRS fits the Review-event contract exactly (R/S/D state in, no prompt text), is MIT/open, and is ~20–30% more efficient — a drop-in adapter behind the existing seam. | SYN-006 | **Medium** | [03](./03-spaced-repetition-and-ai.md) |
| 4 | **Fragmented knowledge substrate.** DEF-003 (wiki) and DEF-004 (knowledge graph) are deferred separately; the wiki revisit condition frames it as sre-engine note-taking, missing the Karpathy reframing. They are one Concept-graph-over-provenance substrate, not three features. | DEF-003, DEF-004 | **Medium** | [00](./00-karpathy-llm-wiki.md), [05](./05-agent-memory-architectures.md), [06](./06-knowledge-tracing-learner-modeling.md) |
| 5 | **Statistics is a dashboard, not an Open Learner Model.** SYN-009 reports retention/calibration/weak facets; an FSRS-derived per-Concept mastery view (an inspectable OLM) needs zero new ML infra and turns reporting into self-regulation. | SYN-009 | **Medium-Low** | [06](./06-knowledge-tracing-learner-modeling.md) |
| 6 | **Seam-ready modalities left dormant.** Spoken retrieval practice (local Whisper; SYN-013 is transport-only) and multi-agent / longitudinal companion (SYN-012 defers multi-agent) are novel and seam-supported, but unowned. | SYN-013, SYN-012 | **Low** (correctly deferred) | [07](./07-local-private-stack.md), [01](./01-agentic-learning.md) |

## The honest counter-balance

Gaps 5 and 6 are *appropriately* deferred — ADR 0002 (core learning loop first)
and ADR 0003 are deliberate, and rushing them would be wrong. And on the
dimension the research worries about most — agent ethics, autonomous commits,
memory bleed ([01](./01-agentic-learning.md), [05](./05-agent-memory-architectures.md))
— the plan is *ahead* of the field: **Ratification** (ADR 0017), the
**Calibration-vs-Memory** split (CONTEXT.md), and the **Provenance Ledger** (ADR
0010) are precisely the guardrails those papers are still asking for. Synapse
solved the safety problem the frontier hasn't.

## Most actionable conclusion

Gaps 1 and 2 are the same gap: **there is no home, and no acceptance test, for
"does Synapse teach well."** The cheapest high-leverage move is a foundation
slice (proposed: **SYN-008.5, Copilot tutor renderer**) that:

- owns the Learning Copilot Prompt renderer (scaffolding depth — hint → Socratic
  question → worked example → answer — as Model Gateway prompt policy);
- ships a **workflow acceptance test that asserts a pedagogical behavior**, e.g.
  *the Copilot withholds the answer and emits a hint/Socratic turn first, and the
  withhold is recorded as Learning evidence*;
- stays fully `[FREE-ALIGNED]` (local model via Model Gateway, no cloud).

That one slice closes Gap 1, establishes the measurement pattern for Gap 2, and
needs no new architecture.

## Recommended sequence (free-aligned, no ADR reversals)

1. **Now / drop-in:** adopt FSRS as the SYN-006 first adapter (Gap 3).
2. **Foundation add:** SYN-008.5 Copilot tutor renderer + first pedagogical
   acceptance test (Gaps 1, 2).
3. **Cheap extension:** Concept-level mastery view in SYN-009 → Open Learner
   Model (Gap 5).
4. **Reframe deferrals:** merge DEF-003 + DEF-004 revisit conditions into one
   "Concept knowledge substrate" slice, reframed around the
   [Karpathy LLM-wiki](./00-karpathy-llm-wiki.md) pattern (Gap 4).
5. **Later, seam-ready:** spoken review (Whisper) and multi-agent companion when
   the foundation loop is proven (Gap 6).

## Sources

- [`../../roadmap/00-matrix.md`](../../roadmap/00-matrix.md) (execution matrix)
- [`../../roadmap/06-scheduler-review-events.md`](../../roadmap/06-scheduler-review-events.md)
- [`../../roadmap/07-review-orchestrator-prompt-renderer.md`](../../roadmap/07-review-orchestrator-prompt-renderer.md)
- [`../../roadmap/08-learning-copilot-model-gateway.md`](../../roadmap/08-learning-copilot-model-gateway.md)
- [`../../roadmap/09-statistics-projections.md`](../../roadmap/09-statistics-projections.md)
- [`../../roadmap/13-voice-transcript-transport.md`](../../roadmap/13-voice-transcript-transport.md)
- [`../../roadmap/16-deferral-wiki.md`](../../roadmap/16-deferral-wiki.md), [`../../roadmap/17-deferral-knowledge-graph.md`](../../roadmap/17-deferral-knowledge-graph.md)
- Synthesis: [10-synthesis-opportunities-for-synapse.md](./10-synthesis-opportunities-for-synapse.md)
