# SYN-043 - Local Model Settings Onboarding And Recovery

Back-reference: `roadmap/00-matrix.md`, row `SYN-043`.

Status: `planned`

## Scope

Turn the Local Model Library and managed llama.cpp runtime into a low-friction
Settings flow for non-technical users:

- combine import, selection, start, test, and use status into one Local Model
  panel;
- use learner-facing labels and hide command-line details behind Developer
  Diagnostics;
- show import progress and explain that importing copies the model into
  Synapse's local model folder;
- detect and explain missing `llama-server`, port conflict, insufficient disk
  space, permission denied, stale missing model file, and slow startup;
- provide `Open model folder` where the local runtime supports it;
- support unregistering a model and optionally deleting the copied GGUF after an
  explicit confirmation;
- document the manual fallback for advanced users who prefer to run llama.cpp
  themselves.

## Out Of Scope

- The model registry and import API are delivered by `SYN-041`.
- The runtime supervisor is delivered by `SYN-042`.
- Automatic model download, model recommendations, benchmark scoring,
  hardware-fit estimation, GPU tuning, bundled llama.cpp installers, and
  cloud-provider onboarding are deferred.
- Per-task model routing, such as separate Authoring and Chat models, is
  deferred until the single selected local model flow is stable.

## Data Model Changes

No canonical Learning truth change is required.

Allowed local preference additions:

- dismissed onboarding hints;
- most recent import directory if supported by the browser without leaking a
  local path;
- advanced diagnostics visibility;
- optional local model removal confirmation state.

## API Changes

May add local-only convenience routes over the existing library/runtime
contracts:

- `POST /api/settings/local-models/open-folder`
- `DELETE /api/settings/local-models/:modelId`

Deletion request:

```ts
type DeleteLocalModelRequest = {
  deleteFile: boolean;
  confirmation?: "DELETE LOCAL MODEL FILE";
};
```

Error contracts:

- `open_folder_unsupported`;
- `model_delete_confirmation_required`;
- `model_in_use`;
- existing `SYN-041` and `SYN-042` model library/runtime errors.

## UI States

- Success: Settings presents one clear current state: no model, imported but
  stopped, running, connected, or needs attention.
- Empty: first-run user sees a single `Add GGUF Model` action and brief storage
  explanation.
- Loading: import progress, folder scan, start runtime, stop runtime, health
  check, unregister/delete.
- Error: missing binary, invalid file, duplicate model, port conflict,
  insufficient disk, stale path, and model check failure use recovery actions.
- Permission-denied: model folder cannot be opened, written, scanned, or the
  selected file cannot be executed/read by llama.cpp.
- Edge states: user closes Settings during import; selected model file is
  manually deleted; imported model is too large to start within timeout; model
  starts but returns invalid output for structured tasks.

## Migration / Backward Compatibility

The current Settings model connection form remains available in Developer
Diagnostics or an advanced section for users who configure Ollama, external
llama.cpp, or API-compatible providers manually.

No existing model connection setting is deleted when onboarding is introduced.

## Permissions Model

The UI never claims a model is usable until API-layer checks confirm it.

API enforcement:

- deleting a copied GGUF requires explicit confirmation;
- unregistering a selected/running model either stops the managed process first
  or rejects with `model_in_use`;
- opening folders is restricted to the app model directory;
- UI affordances do not bypass the `SYN-041` registry or `SYN-042` runtime
  supervisor constraints.

## Test Plan

- UI tests for first-run, imported-stopped, running-connected, needs-attention,
  and developer diagnostics states.
- Route tests for open-folder unsupported and delete confirmation behavior.
- Playwright onboarding workflow from empty Settings to connected managed
  local model using faked import and process supervisor seams.
- Accessibility tests for file picker labels, progress, status messages, and
  destructive confirmation.
- Recovery-copy tests for missing binary, port conflict, stale file, duplicate
  import, and model unavailable.

## Workflow Acceptance Test

1. User opens Settings on a clean runtime with no configured model.
2. System shows one primary action, `Add GGUF Model`, and no command-line
   instructions in the primary path.
3. User imports a GGUF, selects it, and starts the local model from the same
   panel.
4. System shows progress for import and startup, then reports the model as
   connected after the smoke check.
5. User starts Authoring for a Deck, and the selected local model is used
   through the Model Gateway.
6. Edge condition: the selected GGUF file is manually deleted from the model
   directory before the next app launch.
7. System marks the model as missing, keeps the registry entry recoverable,
   offers reimport/remove, and keeps manual Review available.
8. Invariant: onboarding actions update local model configuration only; they do
   not create Learning evidence, Retrieval Facets, Scheduler state, or Open
   Learner Model projections.

## Acceptance Criteria

- A non-technical user can reach a connected local llama.cpp model from
  Settings without terminal commands when `llama-server` is available.
- Primary Settings copy explains actions in product terms, with command-line
  details hidden under diagnostics.
- Model import, start, test, stale-file, and remove flows all have recoverable
  UI states.
- The advanced manual provider form remains available for technical users.
- No model UX action mutates Learning truth.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Blocked by `SYN-041` and `SYN-042`.

Assumption: bundled llama.cpp installation remains a later distribution slice,
so this onboarding flow can explain how to recover when `llama-server` is not
available.
