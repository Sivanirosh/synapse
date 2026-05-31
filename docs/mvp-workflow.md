# MVP Workflow

The MVP workflow proves the foundation loop end to end without adding new
domain behavior. It stitches existing contracts together:

1. Create a personal Study Context.
2. Add markdown source to Source Inbox.
3. Normalize source material.
4. Create a candidate Retrieval Facet proposal.
5. Ratify the candidate into a scheduled Retrieval Facet.
6. Start Review.
7. Ask for scaffolded Copilot help and record Efficacy evidence.
8. Record one Calibration outcome.
9. Record one Memory outcome through FSRS scheduling.
10. Read Statistics and Open Learner Model updates.

`createMvpWorkflowRoute` runs this flow through backend-owned contracts and
returns an `MvpWorkflowSnapshot` for frontend display.

## Frontend Boundary

The browser shell renders a stateful workflow panel from frontend-consumable
contracts. It owns interaction state such as which step has been clicked. It
does not import adapters, server modules, or learning-domain internals.

The frontend may redesign layout, visual hierarchy, study-flow choreography,
motion, onboarding, accessibility, and responsive behavior around this
contract. It should not reimplement FSRS scheduling, review history, learner
progress, privacy rules, model orchestration, or pedagogy decisions.

The backend route remains the authoritative proof for Learning truth:

- Learning evidence contains Efficacy, Calibration, and Memory outcomes.
- Scheduler state changes only after the Memory outcome.
- Statistics and Open Learner Model are read after backend updates.
- Provenance-ineligible and Ratification pending/declined edge states are
  represented for the tested UI flow.

## Reconciliation

The tested UI shows optimistic workflow progress, then surfaces the
authoritative state label:

```text
Backend confirmed
```

The backend route returns:

```text
Backend Statistics and Open Learner Model updated
```

This keeps frontend experience flexible while backend/domain modules own
Learning truth.
