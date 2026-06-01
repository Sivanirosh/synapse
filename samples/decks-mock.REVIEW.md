# Decks mock — REVIEWER report (pass 2 — CRM refine)

**Artifact reviewed:** `samples/decks-mock.html`  
**Writer version:** `0.2.0-crm-refine` (2026-06-01)  
**Reviewer pass:** 2 — CRM / list-detail bar  
**Prior pass:** 0.1.0 editorial sketch — superseded
**Pipeline role:** WRITER → **REVIEWER** → VALIDATOR → ORCHESTRATOR

**References:** `samples/insights-mock.html`, `packages/web/src/screens/DeckLibraryScreen.tsx`, DESIGN.md Public Reading Room principles.

---

## Strict user bar

| Criterion | Result |
|-----------|--------|
| CRM list-detail clarity (Attio/Linear bar) | **PASS** |
| Minimal but modern (flat grid, no card nesting) | **PASS** |
| Reactive affordances (tabs, chips, ⌘K, row select) | **PASS** |
| Deck + due scannable in ≤3s | **PASS** — breadcrumb + rail + Due tab |
| One primary action | **PASS** — Study now |
| Tabular-nums on counts | **PASS** |
| Synapse identity (hatch due dot, OKLCH) | **PASS** — restrained vs insights |

---

## Zone verdicts

| Zone | Verdict | Notes |
|------|---------|-------|
| **Topbar** | **PASS** | Breadcrumb + inline meta replaces duplicate stat band. |
| **Deck rail** | **PASS** | 3px accent selection; due dot + count; deck search. |
| **View tabs** | **PASS** | Saved views pattern (All / Due / Not due) with counts. |
| **Command bar** | **PASS** | ⌘K search + chips; replaces four dropdowns. |
| **Table** | **PASS** | Dense CRM grid; sticky header; row accent; hover Study. |
| **Peek** | **PASS** | Notion side-peek; primary Study on record. |
| **Keyboard** | **PASS** | Footer hints + ⌘K wired in mock. |

---

## P0 checklist

| # | Item | Status |
|---|------|--------|
| 1 | h1 = deck summary (cards + due), not generic section title | **PASS** |
| 2 | Single surface, hairline panes | **PASS** |
| 3 | Due visible in header + rail + list | **PASS** |
| 4 | Insights token parity | **PASS** |
| 5 | Responsive collapse (inspector below, rail scroll) | **PASS** |
| 6 | Mock footnote demoted | **PASS** |

---

## REVISE candidates (non-blocking)

| Item | Severity | Suggestion |
|------|----------|------------|
| Format glyph + chip duplicate | P2 | Drop text chip on md+ or keep chip only for screen readers |
| Retention in deck band | P2 | Hide stat when projection absent |
| Histoire suisse not in fixtures | P2 | OK for mock; workflow fixture may add later |

---

## Gate

**PASS** — forward to VALIDATOR.
