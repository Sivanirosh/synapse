# Voice Pipeline

Voice is a transport pipeline. It captures or receives transcript events and
routes them into an active target input. It does not call Model Gateway, Agent
Runtime, Tool Registry, Scheduler, or mutate Study memory directly.

## Transcript Events

`VoiceTranscriptEvent` contains:

- `id`
- `text`
- `capturedAt`
- `final`
- `source`

The first adapter is `createFakeVoiceTranscriptAdapter`, which emits
deterministic transcript events for tests.

## Review Target

`createReviewTranscriptTarget` routes transcript text into active Review input.
It verifies the active prompt through Review Orchestrator read behavior before
appending text:

- `activeSessionId`
- `expectedPromptInstanceId`
- `getActivePromptContext(sessionId)`
- `appendReviewInput(input)`

If the active prompt no longer matches the expected prompt, the transcript is
ignored with `stale_review_context`. No Memory outcome is submitted, and
Scheduler state is unchanged.

## Chat Target

`createChatTranscriptTarget` routes transcript text into the active Chat input
as if the learner typed it:

- `activeThreadId`
- `studyContextId`
- `isThreadActive(threadId)`
- `appendChatInput(input)`

If the thread is stale or inactive, the transcript is ignored with
`stale_chat_context`. The Voice pipeline does not call `createChatTurnRoute`,
Agent Runtime, Model Gateway, Tool Registry, or any Chat Commit path.

## Permission And Device States

The transport result exposes visible API state:

- `listening`
- `permission-denied`
- `device-unavailable`

Permission-denied and unavailable-device states return no transcript routing
results. The browser shell renders these states as presentation-only Voice
status labels.

## Boundary Guard

Dependency checks reject Voice pipeline imports of Model Gateway, Agent
Runtime, or Tool Registry. Future real STT, TTS, wake word, and continuous VAD
must stay separate from learning-truth mutation paths.
