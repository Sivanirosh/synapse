# Pedagogy loop and efficacy evidence

Synapse will make pedagogical behavior a first-class foundation concern. The Learning Copilot owns a Pedagogy loop that withholds direct answers when retrieval practice would be harmed, offers scaffolds such as hints and Socratic questions, escalates to worked examples or answer reveal only after learner action, and records Efficacy evidence as Learning evidence.

Learning-facing implementation slices must include at least one efficacy-oriented acceptance criterion when they shape review, tutoring, chat, proposal, or learner feedback behavior. Engineering correctness is necessary but not sufficient for these slices.

## Status

Accepted

## Consequences

- The Learning Copilot owns tutoring behavior; Review Orchestrator and Chat tab call into it instead of duplicating prompt policy.
- Efficacy evidence is append-only Learning evidence and never updates Scheduler state directly.
- The first Pedagogy loop can use deterministic adapters in tests; real local model quality remains behind the Model Gateway seam.
- Statistics may project Efficacy evidence into an Open Learner Model, but Statistics must not call Model Gateway.
- Workflow acceptance tests for learning-facing slices must assert concrete pedagogical behavior, such as withholding an answer before a hint or preserving memory intervals after a prompt-quality failure.
