# SYN-054 — Deck lifecycle relocation (no silent capability loss)

Back-reference: `roadmap/00-matrix.md` row "Removing deck management from Home
must not silently drop deck create/rename/archive" (Slice ID **SYN-054**).

## Status

`planned` — **blocked by SYN-053**. Relocation lands once the new Home exists so
the two surfaces are reconciled in one coherent step.

## Why this slice exists

Verified during planning: `DeckLibraryScreen` currently accepts only
`onSelectDeck`, `onStartReview`, `onAddMaterial` — it has **no** create / rename
/ archive. The current `HomeScreen` is the **only** surface in the app that can
create, rename, or archive a deck (shadcn `Dialog` + `AlertDialog` +
`DropdownMenu`). The session-launcher mock has none of these. Porting the mock
verbatim would therefore **delete the only deck-management path in the app** —
exactly the "we'll wire it later" anti-pattern the roadmap forbids. This slice
makes the relocation explicit and tested.

## Scope

1. Move deck create / rename / archive into `DeckLibraryScreen` (the natural
   home for deck management): add `onCreateDeck`, `onRenameDeck`, `onArchiveDeck`
   props and the corresponding `Dialog` / `AlertDialog` / `DropdownMenu` flows
   ported from the old Home implementation (focus-trapped, keyboard-navigable,
   themed; the menu→dialog focus-race `setTimeout(…, 0)` guard is preserved).
2. `AppShell` passes the existing `createDeck` / `renameDeck` / `archiveDeck`
   handlers to `DeckLibraryScreen`.
3. Home keeps only the first-run create path (so a zero-deck user is never
   stuck) and the `Add material` secondary; rename/archive no longer live on
   Home.
4. Remove now-dead deck-CRUD props from `HomeScreen` (except first-run create)
   and delete any orphaned handlers/state.

## Out of scope

- Visual restyle of the Decks screen — that is SYN-051.
- Bulk deck operations — deferred.
- Any contract/route change — the create/rename/archive client calls already
  exist and are reused.

## Data model changes

None. Reuses existing `onCreateDeck` / `onRenameDeck` / `onArchiveDeck` client
operations and their existing request contracts.

## API changes

None.

## UI states (Decks deck-management flows)

- **Create**: dialog with name field; success toast; disabled submit on empty
  name; error message on failure.
- **Rename**: dialog pre-filled with current name; validation on empty; error on
  failure.
- **Archive**: `AlertDialog` confirmation; success toast; error on failure.
- **First-run (Home)**: zero decks → Home create path remains functional.
- **Pending / error**: in-flight submit disables the action; failures surface a
  role="alert" message and a toast (parity with current Home behavior).

## Migration / backward-compatibility behavior

- Net capability is preserved: every deck-management action available before the
  port is available after it, on a reachable surface.
- No durable data migration. Archiving still routes through the existing
  archive operation; archived decks behave exactly as today.
- If SYN-053 shipped an interim where Home still held CRUD, this slice removes
  that duplication so there is a single owner (Decks), plus the Home first-run
  create path.

## Permissions model

Not applicable — deck management is local; no multi-user permissions. Mutations
remain backend-authoritative through existing operations.

## Test plan

Workflow (`tests/workflow/empty-shell.spec.ts`, Playwright) + boundary:

1. From the Decks screen: create a deck → it appears; rename it → name updates;
   archive it → it leaves the active list; each shows its success toast.
2. First-run: with zero decks, the user creates the first deck from Home and is
   not stuck.
3. Cancel paths: opening then cancelling create/rename leaves state unchanged.
4. Frontend boundary test via `pnpm check`.

### Workflow acceptance test

```text
1. User with one active deck opens the Decks screen.
2. User renames the deck; the list reflects the new name and a success toast appears.
3. User archives the same deck via the row menu and confirms in the AlertDialog.
4. Edge condition: the archive operation rejects (simulated failure).
5. System keeps the deck in the active list, shows a role="alert" error + error toast, and does not leave a half-open dialog.
6. Invariant: after the sequence there are no orphaned AppShell deck-CRUD callbacks and no deck is left in an inconsistent (neither active nor archived) state.
```

## Acceptance criteria (from matrix)

- After the port a user can still create, rename, and archive a deck from a
  reachable surface.
- Archive confirmation + rename validation preserved.
- First-run still lets a user create the first deck.
- No dangling `onCreateDeck` / `onRenameDeck` / `onArchiveDeck` wiring.

## Definition of Done

- [ ] Data model changes applied/migrated, or explicitly not needed. (Not needed.)
- [ ] API endpoints implemented with contracts, or explicitly not needed. (Not needed — reuses existing operations.)
- [ ] All named UI states implemented: create, rename, archive, first-run, pending/error.
- [ ] Permissions enforced at API layer when applicable. (Not applicable.)
- [ ] Migration / backward-compatibility verified: no deck-management capability lost; archived-deck behavior unchanged.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Docs updated: this workpackage + matrix; note the move in `samples/home-mock.WRITER.md`.
- [ ] Invariants checked: no orphaned callbacks; no deck left in an inconsistent state; `pnpm check` green.

## Open questions

- None blocking. Decision recorded: deck management owner is `DeckLibraryScreen`;
  Home retains only first-run create + `Add material`. Revisit only if user
  testing shows create needs to stay one click from Home for returning users.
