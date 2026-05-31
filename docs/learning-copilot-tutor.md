# Learning Copilot Tutor Turns

The Learning Copilot Pedagogy loop owns tutor behavior during active retrieval
practice. Review Orchestrator exposes active Prompt Instance context; Learning
Copilot decides the pedagogical move and records Efficacy evidence.

## Public Contract

`nextTutorTurn(input)` is exported from `@synapse/adapters`.

Input:

- `store`
- `modelGateway`
- `activePromptContext`
- `learnerRequest`
- `requestedAt`
- optional `escalationState`
- optional `model`

Output:

- `move`
- `message`
- `studyContextId`
- `sessionId`
- `retrievalFacetId`
- `promptInstanceId`
- `modelResponseId`

The thin route wrapper is `createCopilotTutorTurnRoute(request)`. It reads the
active Prompt Instance context from Review Orchestrator and passes that context
into the Pedagogy loop. Review Orchestrator does not import Learning Copilot.

## Tutor Move Schema

The first accepted model output is JSON:

```json
{
  "move": "hint",
  "message": "Focus on how the prior is updated by the likelihood."
}
```

Supported moves:

- `hint`
- `socratic_question`
- `worked_example`
- `answer_reveal`

## Escalation Policy

Default `escalationState` is `first_scaffold`.

During `first_scaffold`, only these moves are accepted:

- `hint`
- `socratic_question`

`worked_example` and `answer_reveal` are rejected as first active-retrieval
moves. This keeps "just tell me the answer" requests from bypassing retrieval
practice.

`answer_allowed` is reserved for later explicit escalation flows.

## Efficacy Evidence

Valid tutor turns append `EfficacyEvidenceRecorded` with:

- move
- message
- session id
- Prompt Instance id
- Retrieval Facet id
- model response id
- escalation state

Tutor turns never emit Scheduler Review events and never update Scheduler
state.

Invalid JSON, unsupported moves, empty messages, or first-turn answer reveal
attempts raise `LearningCopilotTutorError` and write no Efficacy evidence.

Covered by:

```bash
pnpm test -- tests/learning-copilot-tutor.test.ts tests/learning-copilot-tutor-route.test.ts
```
