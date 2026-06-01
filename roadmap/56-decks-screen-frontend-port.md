# SYN-051 Decks Screen — Frontend Port

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Restyle `DeckLibraryScreen` to match the approved `samples/decks-mock.html` (`0.2.0-crm-refine`)
using **existing contracts only** — no backend changes.

Delivered end to end:

- **CRM topbar** — breadcrumb `Decks / {name}` + inline meta (`cards · due · sources`).
- **Full-bleed layout** — flat three-column grid (deck rail · table · side peek), Linear-style.
- **Deck rail** — search, 3px accent on active deck, due hatch dot + count.
- **Saved view tabs** — All / Due now / Not due (maps to `ReviewCardQuery.due`).
- **Command bar** — unified search (optional ⌘K focus) + filter chips (format, state).
- **Review Card table** — sortable columns, bulk checkbox, row accent, hover Study action.
- **Side peek inspector** — record detail + Study CTA; master table stays visible.
- **All UI states**: no decks, loading, error, empty deck, empty filter results, no card selected.

## Out Of Scope

- Card edit / archive / delete UI polish beyond current SYN-039 behavior.
- New retention field on `StudyContextSummary` (hide band stat until backend provides it).
- i18n → SYN-046/SYN-048.
- Deck create/rename from Decks tab (stays on Home).
- Nested deck hierarchy → SYN-040 deferral.

## Data Model Changes

None. Frontend-only.

## API Changes

None. Uses existing:

- `StudyContextSummary[]` from app shell
- `dataClient.listDeckReviewCards(deckId, query)`
- `dataClient.getReviewCard(reviewCardId)`

### Fields consumed

| Field | Usage |
|-------|--------|
| `StudyContextSummary.name` | Eyebrow, rail labels |
| `StudyContextSummary.cardCount` | h1, stats, due strip denominator |
| `StudyContextSummary.dueCount` | h1, stats, due strip, Study now disabled |
| `StudyContextSummary.sourceCount` | Sources stat |
| `ReviewCardSummary.conceptLabel` | Row title, inspector |
| `ReviewCardSummary.answerKeySummary` | Row whisper |
| `ReviewCardSummary.primaryPromptFormat` | Glyph + chip |
| `ReviewCardSummary.scheduler.*` | Due line, inspector facts |
| `ReviewCardSummary.sourceAnchorIds` | Inspector anchors |

## CSS Changes

New section `/* === Decks screen === */` in `packages/web/src/styles.css`.

Reuse pixel tokens from Insights slice when both exist (`--pixel-*`, `--hatch-*`).

New classes (minimum set):

- `.crm-app`, `.crm-topbar`, `.crm-breadcrumb*`, `.crm-body`
- `.crm-rail`, `.deck-list`, `.deck-item*`
- `.crm-main`, `.view-tabs`, `.view-tab`, `.crm-command`, `.command-input`
- `.filter-chips`, `.filter-chip`, `.card-grid`, `.card-grid-wrap`, `.grid-footer`
- `.crm-peek`, `.peek-head`, `.peek-body`, `.peek-facts`, `.anchor-chip`

Night overrides on `[data-appearance-mode="night"]`.

## UI States

| State | Trigger | Rendering |
|-------|---------|-----------|
| **No decks** | `decks.length === 0` | Full-page `EmptyState` (unchanged copy) |
| **Loading** | list fetch in flight | `LoadingState` in list pane |
| **Error** | fetch failed | `RecoveryNotice` above list |
| **Empty deck** | `total === 0` | `EmptyState` in list pane |
| **No matches** | `total > 0`, filtered empty | Filter empty copy |
| **No selection** | no `selectedCardId` | Inspector `EmptyState` |
| **Success** | cards + selection | Full mock layout |

## Migration / Backward Compatibility

Behavior unchanged: localStorage deck selection, filter query, callbacks to AppShell.

Visual-only migration; remove obsolete `.deck-library__*` bordered panel styles after port.

## TDD Plan

1. RED: h1 renders `{cardCount} cards — {dueCount} due now` for selected deck.
2. GREEN: compute headline string helper.
3. RED: Study now disabled when `dueCount === 0`.
4. GREEN: wire disabled prop.
5. RED: deck due strip fills `round(dueCount/cardCount*100)` of 8 cells with partial math.
6. GREEN: port `buildDueStrip` to `decksUtils.ts` (share partial math with insights if present).
7. RED: format glyph pattern differs for recall vs cloze vs choice.
8. GREEN: `formatGlyphPattern(format)` utility.
9. RED: card list still respects filter query (regression).
10. Refactor: extract presentational subcomponents.

## Workflow Acceptance Test

```text
1. User has two Decks with ratified cards (fixture: Bayes revision + second deck).
2. User opens the Decks tab.
3. System shows deck rail with both Decks, card counts, and due counts from backend summaries.
4. User selects a Deck with 3 due cards.
5. Screen shows h1 "N cards — 3 due now", Study now enabled, due strip on rail, due cards in list.
6. User selects a Review Card row.
7. Inspector shows concept, expected recall, Answer Key, scheduler facts, and source anchors.
8. Edge: Deck with zero cards — list EmptyState, Study now disabled, h1 uses nothing-due copy.
9. Edge: viewport 375px — rail scrolls horizontally, inspector stacks below list.
10. Invariant: DeckLibraryScreen imports only contracts/ui-system/data modules; pnpm check:boundaries passes.
```

## Acceptance Criteria

- Visual parity with `decks-mock.html` at desktop and mobile breakpoints.
- h1 and due strip are computed from data, not hardcoded.
- All UI states reachable and tested.
- Existing Deck Library workflow acceptance test remains green.
- `pnpm check` passes.

## Definition Of Done

- [ ] Mock pipeline docs signed (WRITER/REVIEW/VALIDATION/ORCHESTRATOR).
- [ ] CSS ported under namespaced selectors.
- [ ] `DeckLibraryScreen` restructured to mock component tree.
- [ ] Unit tests for headline, due strip, format glyph.
- [ ] Workflow acceptance test passes.
- [ ] `pnpm check` passes.
- [ ] ORCHESTRATOR note: mock ported in `decks-mock.ORCHESTRATOR.md`.

## Open Questions Before `ready`

1. **Retention stat** — show only when `StudyContextSummary` gains retention or borrow from insights call? Default: hide until field exists.
2. **Glyph vs chip** — drop format chip in list rows if redundant with glyph?
3. **Fixture deck** — add Histoire suisse to fixtures for workflow parity with mock, or keep Bayes in workflow test?
