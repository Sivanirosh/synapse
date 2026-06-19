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

## Teach-back Mode Policy

Teach-back mode is a Pedagogy loop workflow governed by ADR-0026. The learner explains a Concept, Retrieval Facet, Review Card, or active Prompt Instance to an AI that behaves like a curious beginner while remaining internally grounded in the Answer Key, source anchors, and permitted Study memory.

One bounded run is a Teach-back attempt. The first implementation is practice-only: it may append Learning evidence and Efficacy evidence, but it must not emit Scheduler Review events or update FSRS state. Direct answer reveal is rejected during the questioning phase. The AI asks one candid question at a time and may summarize only after learner effort or explicit completion.

Teach-back summaries may identify well-explained pieces, missing pieces, and grounded gap or misconception candidates. Any suggested Memory outcome is advisory only. Proposed Retrieval Facets must enter the Ratification queue, and Learner Overlay saves require explicit learner approval.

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
