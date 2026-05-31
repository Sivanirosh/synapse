# Frontend owns Learning experience, backend owns Learning truth

Synapse will keep Learning truth behind backend/domain modules while letting
the frontend freely evolve the Learning experience. The web module may change
design, layout, visual language, component hierarchy, interaction model,
motion, onboarding, accessibility, responsive behavior, and study-flow
composition without being able to accidentally redefine scheduling, provenance,
Ratification, Learning evidence, Statistics, Open Learner Model policy, model
orchestration, privacy rules, persistence, or pedagogical behavior.

The boundary between these layers is a stable typed contract. The frontend
requests learning state, presents it clearly, collects learner actions, and
submits those actions back through the contract. It must not reach into backend
internals or reimplement core learning logic.

A redesign of the study interface should not require changing FSRS logic. An
improvement to FSRS, model orchestration, or the pedagogy engine should not
require redesigning the UI.

## Status

Accepted

## Consequences

- Frontend code owns Learning experience: presentation, layout, interaction
  patterns, study-flow choreography, navigation, visual language, motion,
  onboarding, accessibility, responsive behavior, client-side form state, and
  optimistic affordances.
- Backend/domain modules own Learning truth: durable educational logic, FSRS
  scheduling, review history, learner progress, data persistence, model
  orchestration, privacy rules, pedagogical behavior, Learning evidence,
  Provenance Ledger decisions, Ratification, Statistics projections, and Open
  Learner Model policy.
- The web module must not import domain internals or adapters directly. It
  consumes stable typed contracts and UI-system modules.
- UI previews and optimistic states are allowed, but backend responses remain authoritative and must be reconciled.
- Package-boundary tests must fail if frontend code imports learning-domain implementation modules, persistence adapters, Scheduler internals, Provenance Ledger internals, or Learning evidence writers directly.
- Future frontend redesigns should be possible without changing domain tests
  unless the product deliberately changes Learning truth through a new accepted
  issue or ADR.
- Future FSRS, review, pedagogy, privacy, model orchestration, or persistence
  changes should be possible without changing UI layout tests unless the
  contract deliberately changes.
