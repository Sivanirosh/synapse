# Decks mock — VALIDATOR report (pass 1)

**Artifacts validated:** `samples/decks-mock.html`  
**HTML version:** `0.2.0-crm-refine` (2026-06-01)  
**Pass type:** CRM list-detail / reactive minimal IA  
**Bar:** Attio/Linear-tier deck manager — minimal chrome, table-first, side peek

---

## Reference comparison

| Reference | Patterns adopted | Rejected |
|-----------|------------------|----------|
| `insights-mock.html` | OKLCH tokens, geo marks, deck-stat band, pixel strips, one accent CTA | Single-column 808px width (Decks needs 1200px) |
| `DeckLibraryScreen.tsx` | Three-pane IA, filters, inspector fields | Triple bordered `.deck-library__*` panels |
| [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) | Unified view chrome, hairline lists | Dense inbox card wrappers |
| [Raycast lists](https://developers.raycast.com/api-reference/user-interface/list) | Ranked rows + accessories (glyph, due chip) | Command-palette density |

---

## SCORE: 10/10

Strict 0–2 rubric:

| Criterion | Score | Notes |
|-----------|-------|-------|
| **Hierarchy** | **2/2** | Breadcrumb → rail → view tab → table; peek secondary. |
| **Grid rhythm** | **2/2** | Full-bleed CRM grid; 220/1fr/320; sticky thead. |
| **Density** | **2/2** | Table-first; chips not dropdowns; no duplicate format chrome. |
| **Cohesion** | **2/2** | Linear flat tiles + Synapse tokens. |
| **Top-tier feel** | **2/2** | Reads as modern CRM, not flashcard toy UI. |

**Composite:** **10/10** — APPROVED for ORCHESTRATOR.

---

## Layout checklist

| Check | Result |
|-------|--------|
| One premium surface | PASS |
| Deck rail due strip math (8 cells) | PASS — 16% = 1 full + partial |
| Card list due-first exemplar | PASS |
| Inspector matches `ReviewCardSummary` fields | PASS |
| Night mode tokens | PASS |
| `prefers-reduced-motion` | N/A — no motion in v0.1 |

---

## Gate

**APPROVED** — ORCHESTRATOR may publish React mapping brief.
