# Teach-back mode and grounded naive tutoring

Synapse will add **Teach-back mode** as a first-class learning workflow where the learner explains a Concept, Retrieval Facet, or Review Card to an AI that behaves like a curious beginner while remaining internally grounded in Synapse Learning truth.

## Status

Accepted

## Context

Generic AI chat often answers too quickly. That can feel helpful while replacing the learner's retrieval, self-explanation, and productive struggle. Synapse already has a Pedagogy loop that withholds direct answers before learner effort (ADR-0022, Pedagogy loop and efficacy evidence), but the product also needs a mode that makes self-explanation the primary activity rather than a side effect of Review help or Chat.

Research directions such as TutorRL and MathTutorBench reinforce the need to evaluate both subject expertise and pedagogical behavior. A useful Synapse tutor must know the Answer Key and permitted source context, but must not immediately present that knowledge when the learner needs to practice explaining.

## Decision

- The user-facing workflow name is **Teach-back mode**.
- One bounded learner run is a **Teach-back attempt**.
- The AI behavior rule is **externally naive, internally grounded**: it may ask candid beginner-style questions, but generation is grounded in the Retrieval Facet, Answer Key, Prompt Instance when present, source anchors, and permitted Study memory.
- The first implementation is practice-only. Teach-back attempts may record Learning evidence and Efficacy evidence, but they do not emit Review events or update Scheduler state directly.
- The Learning Copilot owns Teach-back behavior as an extension of the Pedagogy loop. Review Orchestrator may expose active Prompt Instance context for Teach-back, but it does not import Learning Copilot.
- During the questioning phase, direct answer reveal is rejected. The AI asks one scaffolded question at a time and may summarize only after learner effort or an explicit completion step.
- A Teach-back summary may identify well-explained parts, missing pieces, and grounded misconception candidates. Any suggested Memory outcome is advisory only; the Review Orchestrator still owns final Memory outcomes.
- Any proposed Retrieval Facet from a Teach-back gap enters the Ratification queue. Any useful learner wording saved as Learner Overlay requires explicit learner approval.
- Voice transcripts may feed Teach-back attempts later, but the Voice pipeline remains transport-only.

## Consequences

- Teach-back mode is not generic Chat and does not own Learning truth.
- Teach-back state and evidence are durable learning artifacts, while Thread memory remains non-authoritative.
- Scheduler safety is preserved: FSRS changes only through explicit Memory outcomes produced by the Review Orchestrator.
- Model providers remain behind the Model Gateway. Local model failures must not destroy an attempt; deterministic fallback questions are acceptable.
- Efficacy evals should test that Teach-back withholds direct answers, asks grounded questions, avoids multi-turn drift, and escalates only after learner effort.
- Statistics and Insights may later project recurring Teach-back gaps or misconceptions, but those projections must expose their evidence and must not become opaque mastery scores.
