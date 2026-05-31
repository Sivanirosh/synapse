# Frontend owns Learning experience, backend owns Learning truth

Synapse will keep Learning truth behind backend/domain modules while letting the frontend freely evolve the Learning experience. The web module may change design, layout, visual language, component hierarchy, and interaction model without being able to accidentally redefine scheduling, provenance, Ratification, Learning evidence, Statistics, or Open Learner Model policy.

## Status

Accepted

## Consequences

- Frontend code owns Learning experience: presentation, interaction state, navigation, visual language, client-side form state, optimistic affordances, and accessibility behavior.
- Backend/domain modules own Learning truth: durable state changes, Learning evidence, Provenance Ledger decisions, Ratification, Scheduler updates, Statistics projections, and Open Learner Model policy.
- The web module must not import domain internals or adapters directly. It consumes server/API contracts and UI-system modules.
- UI previews and optimistic states are allowed, but backend responses remain authoritative and must be reconciled.
- Package-boundary tests must fail if frontend code imports learning-domain implementation modules, persistence adapters, Scheduler internals, Provenance Ledger internals, or Learning evidence writers directly.
- Future frontend redesigns should be possible without changing domain tests unless the product deliberately changes Learning truth through a new accepted issue or ADR.
