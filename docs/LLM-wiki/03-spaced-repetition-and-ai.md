# Spaced repetition + AI

The scheduling core of Synapse, and where the open-source frontier is strongest.

## FSRS — the modern open standard

**FSRS (Free Spaced Repetition Scheduler)** by Jarrett Ye and the
`open-spaced-repetition` community is the de-facto modern algorithm:

- ML-based, ~21 parameters, models three memory variables — **Retrievability
  (R), Stability (S), Difficulty (D)** — on a power-function forgetting curve.
- ~20–30% fewer reviews for the same retention vs. the legacy **SM-2**.
- Anki's built-in scheduler since 2023; adopted by RemNote (FSRS-4.5) and others.
- **MIT/open-source**, with implementations in many languages
  (`awesome-fsrs`) — directly embeddable, no service dependency.

## LLM-enhanced scheduling (research frontier)

- **LECTOR** (LLM-Enhanced Concept-based Test-Oriented Repetition): uses an LLM
  to reason about *concept* relationships rather than treating cards as opaque.
  Reported 90.2% success vs. FSRS 89.6% — a *marginal* gain at *much higher*
  compute cost. Takeaway: the algorithmic ceiling above FSRS is currently thin
  and expensive.
- **LLM-generated retrieval-practice questions**: empirical studies (e.g. in
  data-science courses) show LLMs can author effective retrieval questions; the
  hard part is hitting **desirable difficulty** and higher-order thinking, not
  mere fact recall (see [02](./02-learning-science.md)).
- Modern stacks combine the two: LLM identifies concepts and drafts Q/A; FSRS
  decides timing.

## Relevance to Synapse

This validates Synapse's separation of concerns almost exactly:

- The **Scheduler** (ADR 0008) consumes **Review events** containing only facet
  identity, prior state, Memory outcome, timestamp — *no prompt text*. FSRS
  fits this contract directly: it needs R/S/D state, not the question. **Adopt
  FSRS as the Scheduler implementation behind the ADR-0008 seam** — it's
  free-aligned and battle-tested.
- The **Retrieval Facet = scheduled atom, Prompt Instance = disposable** split
  is precisely what LECTOR-style "concept-aware" scheduling assumes. Synapse is
  already structured for concept-level reasoning; LLM scheduling could be a
  future Model-Gateway-backed Scheduler experiment without changing the atom.
- LLM-generated questions map to the **Prompt renderer** (ADR 0014): a
  deterministic renderer uses templates; the Learning Copilot renderer uses the
  Model Gateway. Desirable-difficulty calibration becomes a **Scope
  confidence** + **Calibration outcome** problem, which Synapse already models.

**Opportunities:**

- `[FREE-ALIGNED]` Ship **FSRS** as the first Scheduler; expose R/S/D in
  Statistics. Lowest-risk, highest-leverage borrow in this whole wiki.
- `[FREE-ALIGNED]` **Local LLM prompt-renderer** that varies difficulty per
  facet using FSRS Difficulty as an input signal (harder prompts for
  high-stability facets) — desirable difficulty, computed locally.
- `[FRONTIER-NONFREE]` LECTOR-class LLM scheduling: interesting research, poor
  cost/benefit on local hardware today; revisit when local models get cheaper.

## Sources

- [awesome-fsrs (open-spaced-repetition)](https://github.com/open-spaced-repetition/awesome-fsrs)
- [FSRS vs SM-2 comparison (Neurako)](https://www.neurako.com/blog/fsrs-vs-sm2-spaced-repetition-algorithms-compared)
- [The FSRS algorithm (RemNote Help)](https://help.remnote.com/en/articles/9124137-the-fsrs-spaced-repetition-algorithm)
- [LECTOR: LLM-Enhanced Concept-based Test-Oriented Repetition (arXiv)](https://www.arxiv.org/pdf/2508.03275)
- [Enhancing Student Learning with LLM-Generated Retrieval Practice Questions (arXiv)](https://arxiv.org/html/2507.05629v1)
- [Spaced repetition (Wikipedia)](https://en.wikipedia.org/wiki/Spaced_repetition)
