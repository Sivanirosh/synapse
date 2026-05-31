# Review Orchestrator

The Review Orchestrator owns the model-independent review loop. It selects a
due Retrieval Facet, asks the Prompt renderer for a disposable Prompt Instance,
exposes active prompt context for later help requests, and records Memory
outcomes through the Scheduler.

This module does not import Learning Copilot, Model Gateway, voice transport,
or frontend code.

## Public Contract

The first Review Orchestrator interface is exposed through the persistence
adapter:

- `startReviewSession(input)` selects one due ratified Retrieval Facet for a
  Study Context, renders a deterministic Prompt Instance, persists the session
  and prompt, and writes `PromptInstanceRendered` evidence.
- `currentPrompt(sessionId)` returns the active Prompt Instance for a session.
- `getActivePromptContext(sessionId)` returns the active prompt context that a
  later Learning Copilot path can consume without the orchestrator importing
  Copilot code.
- `submitMemoryOutcome(input)` accepts `Again`, `Hard`, `Good`, or `Easy`,
  records `MemoryOutcomeRecorded` evidence, creates a Scheduler Review event,
  and persists the next Scheduler state.

Thin server route wrappers are available:

- `startReviewSessionRoute(request)`
- `getActivePromptContextRoute(request)`
- `submitMemoryOutcomeRoute(request)`

## Active Prompt Context

Active prompt context contains:

- `sessionId`
- `studyContextId`
- `retrievalFacetId`
- `promptInstance`
- `expectedRecall`
- `sourceAnchorIds`

It intentionally carries no Scheduler state. Help, tutoring, and chat behavior
can read the prompt context later, but they cannot mutate learning truth through
that context.

## Memory Outcome Flow

1. `startReviewSession` checks due ratified Retrieval Facets using Scheduler
   state.
2. It renders a deterministic Prompt Instance.
3. `submitMemoryOutcome` builds a Scheduler Review event from the active
   Retrieval Facet state and the learner's Memory rating.
4. Scheduler produces the next state.
5. The adapter persists the new state and `MemoryOutcomeRecorded` evidence in
   one transaction.

Calibration outcomes, duplicate-submit policy, and AI-rendered prompts are
owned by later slices.

Covered by:

```bash
pnpm test -- tests/review-orchestrator.test.ts tests/review-routes.test.ts
```
