# Decks mock — WRITER handoff (CRM refine)

**Artifact:** `samples/decks-mock.html`  
**Version:** `0.4.1-pattern-accents` (current) · `0.4.0-balanced` · `0.3.0-geo-hatch`  
**Writer pass date:** 2026-06-01  
**Prior:** `0.1.0-writer-initial` (editorial three-pane sketch)  
**Pipeline role:** WRITER → REVIEWER → VALIDATOR → ORCHESTRATOR

---

## Research synthesis (web)

| Source | Pattern adopted | Rejected for Synapse |
|--------|-----------------|----------------------|
| [Linear design system](https://github.com/marcus/marcus-skills/blob/main/skills/linear-design-patterns/references/linear-design-system.md) | Flat tiled grid, 1px borders, list/detail split, no nested cards | Full zero-radius everywhere (keep 8px controls) |
| [Attio lists/views](https://lelab0.com/en/guide-attio/lists-views/) | Saved views (tabs), high-density table, record side peek | Kanban board for cards (deferred) |
| [Notion side peek](https://www.notion.com/help/views-filters-and-sorts) | Master table stays live while detail opens | Full-page card open |
| [SalesSheet / Linear CRM](https://salessheets.ai/blog/mobile-crm-linear-attio-design) | **3px accent bar** on selected rows; tabular-nums | Random avatar colors |
| [Relio navigation](https://docs.reliocrm.com/essentials/navigation) | ⌘K command search, filter chips, keyboard grid | Enterprise filter builder UI |
| [Streak command palette](https://start.streak.com/post/turbocharge-your-workflow-with-the-new-command-palette) | Unified search + category filters | Gmail-specific chrome |
| [Modern flashcard UX 2025](https://medium.com/@prajapatisuketu/modern-flashcard-app-ui-ux-design-2025-4545294a17b4) | One action per screen, minimal menus | Swipe-only mobile study (Review tab owns that) |

**Positioning:** Decks tab = **CRM for Review Cards**, not a study surface. Study stays on Review / header CTA.

---

## 3-second scan path (v0.2)

1. **Breadcrumb** — `Decks / Histoire suisse` + inline meta (cards · due · retention)
2. **Deck rail** — which workspace; due count with hatch dot
3. **View tab** — `Due now (3)` active
4. **Table** — due rows with 3px left accent

Inspector = detail on demand (Notion side peek).

---

## Geometry usage policy (v0.4.1)

| Placement | Pattern | Meaning |
|-----------|---------|---------|
| Header left | `geo-mark--tick` | Zone anchor / wayfinding |
| Header meta | `pixel-strip` 5 cells | Retention % visual |
| Active deck | `deck-glyph` 2×2 diagonal + `due-pressure` 5 cells | Selected deck + due load |
| Inspector title | `geo-mark--corner` | Open record anchor |
| Due rows | `.due-mark` dot | Card due today |
| Due filter (optional) | hatch dot on chip when on | Active filter (kept from v0.4) |

| Do not use | |
|------------|--|
| Format glyphs on every table row | |
| Pixel rank on all decks | |
| Strips on inactive decks | |

Selection = **2px ink bar** (deck + row).

## Layout (v0.3 → v0.4 balanced)

| v0.3 | v0.4 |
|------|------|
| Floating zone islands + gap | One surface, **flex columns** with hairline dividers |
| Mismatched grid (glyph column) | Shared `--cols` on head + rows |
| Geo marks, meta strip, format glyphs | Removed |
| Hatch on Study button | Solid primary button |

---

## Layout (v0.2 → v0.3 organic geometry)

| v0.2 CRM | v0.3 geo-hatch |
|----------|----------------|
| Full-bleed flat grid, 1px pane borders | One `.decks-surface` on canvas; zones separated by **gap + tonal shift** |
| Solid CRM table borders | **List rows** with hairline separators only |
| 3px accent bars (solid fill) | **Hatch pixel** selection bar + geo marks |
| Bordered inputs/chips/buttons | Borderless controls; hatch swatches on active filters |
| Separate rail bg with border-right | Soft `--syn-zone` islands inside surface |

Geo vocabulary (aligned with `insights-mock.html`): `geo-mark--tick/corner`, `pixel-cell` strips, `format-glyph` grids, insights-style **tab underline**.

---

## Layout (v0.1 → v0.2)

| v0.1 | v0.2 |
|------|------|
| Rounded `.surface` wrapper | Full-bleed `.crm-app` shell |
| h1 + deck stat band | Meta in breadcrumb line |
| Three bordered panes | Flat grid: rail \| table \| peek |
| Card list as `<button>` rows | **`<table>`** CRM grid |
| Four filter `<select>`s | ⌘K command input + **filter chips** |
| Format pixel glyphs + chips | Mono format column; due hatch dot only |
| 8-cell due strip on rail | **3px accent bar** + due count |

---

## Core functionalities (mock demonstrates)

| Feature | UI | Contract mapping |
|---------|-----|------------------|
| Deck switcher | Left rail + search | `listContexts()`, filter by name client-side |
| Deck context | Top breadcrumb | `StudyContextSummary` |
| Saved views | Tabs: All / Due now / Not due | `ReviewCardQuery.due` presets |
| Search | Command input (⌘K) | `ReviewCardQuery.q` |
| Quick filters | Chips (format, state) | `promptFormat`, `scheduler.state` |
| Sort | Toolbar control | `ReviewCardQuery.sort` |
| Bulk select | Checkbox column | Future SYN-039 batch actions |
| Row select | Click row → peek | `selectedCardId` |
| Row study | Hover "Study" | `onStartReview(deckId, cardId?)` future |
| Inspector | Side peek | `getReviewCard()` |
| Primary CTA | Study now (deck) | `onStartReview(deckId)` when due > 0 |
| Secondary | Add material | `onAddMaterial(deckId)` |

---

## Structure

```
crm-app
├── crm-topbar          (breadcrumb + meta + actions)
├── crm-body
│   ├── crm-rail        (deck search + list)
│   ├── crm-main        (view tabs + command bar + table + footer)
│   └── crm-peek        (record detail)
└── mock-footnote
```

---

## Copy rules

- Breadcrumb meta: `{cardCount} cards · {dueCount} due` (+ optional sources, retention)
- View tabs show counts in whisper `.num`
- Due cells: `Today` vs short date
- Grid footer: keyboard hints (production: optional, locale later)

---

## Responsive

| Breakpoint | Behavior |
|------------|----------|
| >1024px | Three columns |
| ≤1024px | Peek overlays from right |
| ≤720px | Rail horizontal scroll; hide Answer column |

---

## Constraints

- Self-contained HTML; interactive tabs, chips, row select, ⌘K focus
- Synapse OKLCH tokens preserved
- Hatch dot only for due (not full pixel strips in table)
- One primary button: Study now
