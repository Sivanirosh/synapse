# Authoring Workspace

The Authoring workspace is the learning-experience surface for the native
Authoring pipeline. It stays separate from Review and keeps generated material
out of the Scheduler until Ratification.

## User Flow

1. Select normalized Source Inbox material.
2. Select developer-editable Versioned question skills.
3. Preview the run with explicit source and output language policy.
4. Start native generation.
5. Inspect valid, rejected, and regenerated candidates.
6. Edit a candidate draft in the workspace.
7. Send a valid candidate to the Ratification queue.

## Boundary

The frontend owns the workspace layout, recipe cards, progress steps, local
draft edits, validation display, and responsive behavior.

The backend owns source eligibility, model orchestration, generated-candidate
validation, Ratification queue writes, and the invariant that Authoring never
writes Scheduler state directly.

The UI consumes contract-shaped Authoring data from the data-client seam. It
does not import domain internals or scheduling logic.

## Implemented States

- No run yet
- Preview ready
- Native run completed
- Valid candidates
- Rejected candidate with validation issue
- Edited candidate draft
- Regenerated valid draft
- Candidate sent to Ratification queue

External recipe providers, user-editable skill-asset editors, and final provider
marketplace UI remain deferred.
