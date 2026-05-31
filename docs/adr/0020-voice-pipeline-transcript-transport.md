# Voice pipeline as Transcript transport

Synapse Voice pipeline will remain a transport module. It owns capture, transcription, optional TTS, device/model settings, and Transcript events; it does not call Model Gateway, write Learning evidence, or mutate Study memory directly.

## Status

Accepted

## Consequences

- Chat tab, Review Orchestrator, and Learning Copilot decide what a Transcript means.
- Voice pipeline can be implemented across browser capture and local-server STT without changing product modules.
- Transcript events must carry enough context for routing to Chat tab, Review session, or Prompt Instance answer input.
- Voice tests can focus on routing and transcription adapters without invoking AI workflows.
