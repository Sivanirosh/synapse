# Learning science foundations

The evidence base Synapse is built to honor. These are the *durable* findings;
AI is a delivery mechanism, not a replacement for the mechanism of learning.

## Core principles

- **Retrieval practice (the testing effect)**: actively recalling beats
  re-reading, across age groups and domains, and — importantly — improves
  *transfer* (applying concepts to novel situations) and *metacognition*, not
  just verbatim retention.
- **Desirable difficulties (Bjork)**: learning is more durable when practice is
  effortful in the right way. The five levers: **spacing, interleaving,
  retrieval, generation,** and variation. Too easy → fragile memory; too hard →
  failure. The target is the productive middle.
- **Generative learning**: learners who *generate* (explain, predict,
  self-test) outperform those who passively receive — the basis for AI that
  asks rather than tells.
- **Metacognition & self-regulated learning (SRL)**: planning, monitoring, and
  evaluating one's own learning. 2025 work shows GenAI can *boost* SRL when it
  scaffolds metacognition — but can *erode* it when it short-circuits effort by
  just handing over answers. Metacognitive support is the differentiator.

## The 2025 AI tension

Generative AI cuts both ways. Used as an answer machine it removes desirable
difficulty and degrades self-regulation. Used as a *scaffold* — prompting
retrieval, withholding answers, nudging self-explanation — it amplifies the
exact mechanisms above. The research consensus: design for **effort and
calibration**, not convenience.

## Relevance to Synapse

This is the philosophical spine of CONTEXT.md, and Synapse encodes it in the
type system rather than leaving it to prompt wording:

- **Retrieval Facet vs. Prompt Instance** (ADR 0006): the durable atom is a
  *memory target*, and prompts are disposable, regenerated surfaces. This is
  *generation* + *variation* made structural — the same facet can be tested many
  ways, defeating pattern-memorization of a fixed card.
- **Calibration outcome vs. Memory outcome** (CONTEXT.md): the system refuses to
  penalize memory when the *prompt* was bad/out-of-scope. This protects the
  integrity of the desirable-difficulty signal — only genuine recall failures
  move the scheduler.
- **Scope confidence** is a metacognitive instrument: it measures whether the
  next prompt will actually test the intended facet, separate from memory
  strength.
- **Statistics** (ADR 0021) over Learning evidence is the SRL surface: retention,
  calibration rate, weak facets — the learner monitors and regulates.

**Opportunities:**

- `[FREE-ALIGNED]` **Interleaving scheduler hints**: a Review Orchestrator mode
  that deliberately mixes Retrieval Facets across Concepts (interleaving), not
  just due-date ordering.
- `[FREE-ALIGNED]` **Metacognitive prompts**: before revealing, the Learning
  Copilot asks for a confidence rating or a self-explanation (generation
  effect), stored as Learning evidence — boosting SRL without leaking the answer.
- `[FREE-ALIGNED]` **"Productive struggle" guardrail in the Chat tab**: a Copilot
  policy that scaffolds (hints, Socratic questions) before answering, encoding
  the 2025 finding that answer-on-demand erodes learning. See
  [04](./04-ai-tutoring-and-pedagogy.md).

## Sources

- [Desirable Difficulties: Bjork's 5 principles (Structural Learning)](https://www.structural-learning.com/post/desirable-difficulties)
- [Effects of retrieval practice on retention and application of complex concepts (ResearchGate)](https://www.researchgate.net/publication/395691861_Effects_of_retrieval_practice_on_retention_and_application_of_complex_educational_concepts)
- [Leveraging generative AI to foster metacognition and self-directed learning (ASM/JMBE)](https://journals.asm.org/doi/10.1128/jmbe.00153-25)
- [Metacognitive support for SRL in GenAI environments (BJET, Xu 2025)](https://bera-journals.onlinelibrary.wiley.com/doi/10.1111/bjet.13599)
- [Spaced repetition & retrieval practice empowered by AI (IJASSR)](https://journals.zeuspress.org/index.php/IJASSR/article/view/425)
