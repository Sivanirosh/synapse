# Decks mock — ORCHESTRATOR report (initial)

**Final artifact:** `samples/decks-mock.html` (`0.2.0-crm-refine`)  
**Orchestrator pass date:** 2026-06-01  
**Pipeline role:** WRITER → REVIEWER → VALIDATOR → **ORCHESTRATOR** → INTEGRATOR → QA  
**User bar:** minimal CRM-style deck manager (Linear / Attio / Notion peek)

---

## Upstream gates

| Stage | Outcome |
|-------|---------|
| **Reviewer** | **PASS** — zero P0 |
| **Validator** | **APPROVED 10/10** |

---

## Final gate status

### **APPROVED** — ready for roadmap slice + React integration planning

Open mock: `samples/decks-mock.html` (file:// locally)

---

## React mapping brief

**Target:** restyle `packages/web/src/screens/DeckLibraryScreen.tsx` — no contract changes for v1.

**Layout:** full-height `.crm-app`, `grid: rail | main | peek`, no floating surface card.

### Component tree (proposed)

```
DeckLibraryScreen
├── DecksTopbar              (breadcrumb, meta, Add material, Study now)
├── DecksCrmBody
│   ├── DeckRail             (search, deck list, 3px accent, due dot)
│   ├── ReviewCardWorkspace
│   │   ├── ViewTabs         (All / Due now / Not due — maps to query.due)
│   │   ├── CommandBar       (search + filter chips)
│   │   ├── ReviewCardTable  (thead sort, tbody rows, bulk checkbox)
│   │   └── GridFooter       (selection count, optional kbd hints)
│   └── CardPeek             (side inspector, Study CTA)
└── (loading/error/empty — same behavior, new chrome)
```

### Header

| Mock | React | Notes |
|------|-------|-------|
| `.t-label` Decks · deck | eyebrow | `{selectedDeck.name}` |
| `.t-headline` | `<h1>` | `{cardCount} cards — {dueCount} due now` |
| `.btn--outline` Add material | shadcn outline | existing `onAddMaterial` |
| `.btn--accent` Study now | shadcn default | `disabled={dueCount <= 0}` |

### Deck rail

| Mock | React | Notes |
|------|-------|-------|
| `.deck-rail__rank` | mono index | 01, 02, … |
| `.deck-rail__due-strip` | 8-cell strip | `round(dueCount/cardCount*100)` |
| `aria-pressed` | selection | persist `SELECTED_DECK_STORAGE_KEY` |

### Card list

| Mock | React | Notes |
|------|-------|-------|
| `.card-row__glyph` | format pattern | map `primaryPromptFormat` |
| `.chip--due` | due chip | `isCardDue(card)` |
| `.card-row__due` | scheduler whisper | state + reps |

### CSS strategy

Port classes under `/* === Decks screen === */` in `styles.css` (same approach as SYN-049 Insights). Share pixel tokens with Insights block when both land.

### States (unchanged behavior, new chrome)

| State | Behavior |
|-------|----------|
| Loading | `LoadingState` on list; inspector skeleton |
| Error | `RecoveryNotice` compact above list |
| No decks | `EmptyState` full page |
| Empty deck | `EmptyState` in list pane |
| No selection | Inspector empty state |

---

## Roadmap

Implementation tracked in `roadmap/56-decks-screen-frontend-port.md` as **SYN-051**.

**Blocked by:** nothing (SYN-038 Deck Library read path is `done`).  
**Informs:** SYN-039 card mutations (inspector actions later).

---

## Revision cycles

| Cycle | Score | Action |
|-------|-------|--------|
| 1 | 9/10 | Initial writer pass — approved |

**Total cycles:** 1
