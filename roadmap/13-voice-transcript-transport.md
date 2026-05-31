# SYN-013 Voice Transcript Transport

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement Voice pipeline as Transcript transport. The first leaf routes browser capture or fake transcript adapter into Review input without giving Voice pipeline authority to call Model Gateway or mutate Study memory. Chat-tab routing uses the same target abstraction but is a separate leaf after the Chat tab exists.

## Out Of Scope

Real Whisper integration, TTS, wake word, continuous VAD, mobile audio, model downloader UI, and Chat transcript target wiring before SYN-012e exists.

## Data Model Changes

No Study memory changes. Optional Preference memory for selected input device/model may be added.

## API Changes

Public module interface:

- `VoicePipeline.startCapture(context)`
- `VoicePipeline.stopCapture()`
- `onTranscript({ text, context, language, source })`

Server endpoints or WebSocket events:

- `voice.transcriptReady`
- `voice.error`

Error contracts: microphone denied, capture unavailable, transcription failed, context missing.

## UI States

Success: Transcript inserted into target input.
Empty: no active capture.
Loading: recording/transcribing.
Error: transcription failed.
Permission-denied: microphone denied.
Edge states: transcript arrives for stale Review session or inactive Chat tab.

## Migration / Backward Compatibility

Preserve the `sre_engine` decision that Voice pipeline is transport-only. No direct reuse of C++ audio code.

## Permissions Model

Browser microphone permission is required for real capture. Fake transcript adapter is used in tests. Transcript routing validates context before insertion.

## TDD Plan

1. RED: fake transcript routes to active Review input.
2. GREEN: implement transcript event and Review context routing.
3. RED: stale context is ignored with warning.
4. GREEN: validate context/session.
5. RED: Chat target routing is absent unless the Chat leaf is installed.
6. GREEN: keep target routing explicit and transport-only.

## Workflow Acceptance Test

1. User opens Review session with one Prompt Instance.
2. User activates fake Voice input for review context.
3. System receives Transcript "Bayes updates prior odds".
4. Edge condition: a second Transcript arrives with stale Review context.
5. System inserts only the active review Transcript and ignores the stale one.
6. Invariant: Voice pipeline emits Transcripts only; it does not write Learning evidence or call Model Gateway.

## Acceptance Criteria

- Voice pipeline is transport-only.
- Transcript routing supports Review context in the first leaf.
- Chat context routing is explicitly deferred to a separate leaf after SYN-012e.
- Permission-denied and stale-context states are handled.
- Tests use fake transcript adapter.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Learning efficacy behavior verified, or explicitly not applicable.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Browser-first capture versus local-server capture for the first real adapter.
- First STT adapter choice and model location.
