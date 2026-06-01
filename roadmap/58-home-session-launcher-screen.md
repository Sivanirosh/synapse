# SYN-053 — Home Session Launcher screen

Back-reference: `roadmap/00-matrix.md` row "Home should be a Session Launcher
driven by real Dashboard data, not a study-desk dashboard" (Slice ID
**SYN-053**).

Source of truth for layout/copy/animation: `samples/home-mock.html`
(`0.7.0-curve-glyph`). Consumes the foundation from **SYN-052**.

## Status

`done` — SYN-052 foundation in place; launcher shipped. State derivation lives
in the pure `homeUtils` module (`tests/web-home-utils.test.ts`), `HomeScreen`
renders the single/multi/caught/first-run hero, and `AppShell` passes
`appearanceMode` / `onOpenInsights` / `onOpenDecks`. The slice's deck-name copy
was additionally localized by the concurrent interface-locale epic. Note: the
named test file is `tests/web-home-utils.test.ts` (pure-util convention),
covering state derivation, session estimate, greeting, and the Enter guard;
home→review / home→insights navigation is covered by the Playwright workflow.

## Scope

Rewrite `packages/web/src/screens/HomeScreen.tsx` from the current study-desk
layout to the session-launcher IA, driven entirely by the existing `Dashboard`
view-model. End-to-end deliverables:

1. **State derivation** from `Dashboard` (no new data):
   - `leadQueue` = primary context if due > 0, else first context with due > 0.
   - `single`: exactly one deck has `due > 0`.
   - `multi`: two or more decks have `due > 0`.
   - `caught`: at least one deck exists but total due == 0.
   - `first-run`: zero decks (mock does not depict this; see UI states).
2. **Hero render** per state: greeting, verdict headline (`N cards ready · ~M
   min`), starting-deck subtitle, `.session-strip` fill, `.hero-mark` curve
   glyph (random curve via `pickCurve` on mount), single `Study now` lamp,
   `Enter` hint.
3. **Session estimate**: `~M min` derived from due count using a single
   documented constant (`SECONDS_PER_CARD`), matching the mock's `~90 sec per
   card` whisper.
4. **Due elsewhere**: due-only list of non-lead decks with per-row `Study` and a
   `All decks →` control that calls `onOpenDecks`.
5. **Secondary actions** in every hero state: `Add material` (`onAddMaterial`)
   and `View progress in Insights →` (`onOpenInsights`).
6. **Keyboard accelerator**: preserve the current `Enter`-starts-lead-queue
   behavior and its focus guard (skip when INPUT/TEXTAREA/SELECT/BUTTON/A or
   contentEditable owns focus, or a modifier is held).
7. **Appearance replay**: re-trigger the `hero-enter` entrance when
   `appearanceMode` changes (parity with Insights SYN-049 replay).
8. **AppShell wiring**: pass `appearanceMode={props.resolvedMode}`,
   `onOpenInsights={() => setScreen("insights")}`,
   `onOpenDecks={() => setScreen("decks")}`.

## Out of scope

- Deck create/rename/archive relocation → **SYN-054** (this slice keeps those
  props threaded but may render them only on the first-run path; see Migration).
- Dev-only preview-state toggle and curve-name footnote → excluded.
- Localization → SYN-046 / SYN-048.
- Any change to `Dashboard`/contracts/routes.

## Data model changes

None. All values derive from the existing `Dashboard`
(`dueTotal`, `primaryContextId`, `contexts: DeckSummary[]`, `recent`) and
`DeckSummary` (`due`, `dueCount`, `name`, `id`). `recent` is intentionally not
rendered on Home (logs belong in Insights).

## API changes

None.

## UI states

- **single** (one due deck): verdict + subtitle naming the lead deck, Study now,
  Due elsewhere hidden or empty.
- **multi** (≥2 due decks): verdict aggregates due across decks, Due elsewhere
  lists only the *other* due decks.
- **caught-up** (decks exist, 0 due): "You're caught up", no Study now, Add
  material is the primary action, Due elsewhere hidden.
- **first-run** (0 decks): reuses caught-up framing but the primary action lets
  the user create their first deck (capability owned with SYN-054).
- **loading / error**: handled upstream by `AppShell` (Home only renders when
  `dashboard` is present); no regression to that gate.
- **reduced motion**: inherited from SYN-052 CSS — content visible without
  motion.

## Migration / backward-compatibility behavior

- The current Home owns deck create/rename/archive dialogs. To avoid a
  capability regression *within this slice*, the `onCreateDeck` / `onRenameDeck`
  / `onArchiveDeck` props remain wired and the **first-run create path stays
  functional**. Relocation of rename/archive for populated states is **SYN-054**
  and must land before this slice is marked `done` at the epic level, or the
  capability is explicitly reachable via `onOpenDecks` (Decks screen).
- `.desk*` CSS usage is removed from Home; classes may remain in `styles.css`
  until confirmed unused elsewhere (cleanup is non-blocking).

## Permissions model

Not applicable — Home reads view-model state and dispatches navigation/start
callbacks; all Learning truth stays backend-authoritative.

## Test plan

Unit (`tests/web-home-screen.test.ts`, render the screen with fixture
`Dashboard` objects; no backend):

1. Single-due dashboard → renders single state; verdict shows correct count;
   clicking Study now calls `onStartReview(leadQueue.id)`.
2. Multi-due dashboard → multi state; Due elsewhere lists exactly the other due
   decks (lead excluded, non-due excluded).
3. Zero-due dashboard with decks → caught-up state; no Study now button; Add
   material present.
4. Zero-deck dashboard → first-run state; create path reachable.
5. `Enter` with no focused control calls `onStartReview(leadQueue.id)`; `Enter`
   while an INPUT is focused does **not**.
6. `View progress in Insights` calls `onOpenInsights`; `All decks →` calls
   `onOpenDecks`.

Workflow (`tests/workflow/empty-shell.spec.ts`, Playwright) + boundary:

7. Playwright home → review and home → insights navigation.
8. Frontend boundary test via `pnpm check`.

### Workflow acceptance test (slice)

```text
1. User opens Home with a dashboard whose primary deck has 3 due cards and a second deck has 5 due cards.
2. System renders the multi state: verdict "8 cards ready · ~M min", Study now lamp, and Due elsewhere listing only the second deck.
3. User presses Enter while no control is focused.
4. Edge condition: focus is instead inside the (first-run) deck-name input when Enter is pressed in a separate run.
5. System starts the lead queue via onStartReview only in the no-focus case; in the input-focused case the keystroke is left to the field and no review starts.
6. Invariant: Home never starts a review for a deck with due == 0, and Due elsewhere never lists the lead deck or any not-due deck.
```

### Cross-slice workflow acceptance test (SYN-052 + SYN-053 + SYN-054)

```text
1. Fresh user (0 decks) opens Home → first-run state renders with a working create path (SYN-053 + SYN-054).
2. User creates a deck and adds material; dashboard now reports 1 deck with due > 0.
3. Home re-renders the single state with a rasterized hero curve mark drawn from heroCurves (SYN-052); user clicks Study now and reviews.
4. After review the deck reaches due == 0; Home shows caught-up with Add material primary and no Study now.
5. Edge condition: user toggles appearance light↔night on the caught-up screen.
6. System replays the hero entrance animation and renders correctly in both modes; the curve mark stays within its grid.
7. Invariant: across create → study → caught-up → appearance toggle, deck create/rename/archive remain reachable (SYN-054) and no AppShell callback is left dangling.
```

## Acceptance criteria (from matrix)

- Correct state for one due deck / multiple due decks / zero due / zero decks.
- Study now starts the lead queue; `Enter` accelerator with focus guard.
- Appearance toggle replays hero entrance.
- Insights/Decks navigation works; all named UI states present.
- Frontend imports only contracts/ui-system/data.

## Definition of Done

- [ ] Data model changes applied/migrated, or explicitly not needed. (Not needed.)
- [ ] API endpoints implemented with contracts, or explicitly not needed. (Not needed.)
- [ ] All named UI states implemented: single, multi, caught-up, first-run, (upstream) loading/error, reduced motion.
- [ ] Permissions enforced at API layer when applicable. (Not applicable.)
- [ ] Migration / backward-compatibility verified: deck CRUD not silently lost (first-run create works; rename/archive reachable or explicitly moved by SYN-054).
- [ ] Unit tests pass (`tests/web-home-screen.test.ts`).
- [ ] Workflow acceptance test passes (slice + cross-slice).
- [ ] Docs updated: this workpackage + matrix; `samples/home-mock.WRITER.md` production-mapping section.
- [ ] Invariants checked: never start review for a 0-due deck; Due elsewhere excludes lead + not-due decks; no dangling navigation/start callbacks.

## Open questions

1. **Deck CRUD placement** — confirm `DeckLibraryScreen` already exposes
   create/rename/archive (SYN-051 / roadmap 44). If yes, Home can drop those
   props for populated states and SYN-054 only verifies reachability. If no,
   SYN-054 must add them to Decks. *Must be resolved before this slice moves to
   `ready`.*
2. **Session-estimate constant** — adopt the mock's ~90 sec/card as
   `SECONDS_PER_CARD`? (Assumption: yes, documented inline; revisit if a real
   per-deck estimate becomes available.)
