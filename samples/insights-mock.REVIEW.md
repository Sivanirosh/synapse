# Insights mock — REVIEWER report (pass 3 — final)

**Artifact reviewed:** `samples/insights-mock.html`  
**Writer version:** `0.4.0-writer-final` (2026-06-01)  
**Reviewer pass:** 3 — strict aerial/graphic bar, post–pass-2 REVISE  
**Pipeline role:** WRITER → **REVIEWER** → VALIDATOR → ORCHESTRATOR

**References:** `packages/web/src/styles.css` (Public Reading Room), pass-2 REVIEW P0 list, VALIDATION.md v2 bar.

---

## Strict user bar

| Criterion | Result |
|-----------|--------|
| Very light, aerial, graphic, professional | **PASS** |
| Insightful in a few seconds | **PASS** |
| Dense paragraph copy in needs-attention | **PASS** — one scan line per row |
| Heavy bordered cards everywhere | **PASS** — open zones, hairlines only |
| Find due + retention + weak areas in ≤5s | **PASS** — h1 + KPI band |
| Generic Bootstrap admin | **PASS** — editorial typography, no pill badges |
| Too much vertical noise | **PASS** — scan-line removed; single KPI channel |
| Strong typographic insight headline | **PASS** — h1 is the verdict |
| Airy whitespace | **PASS** |
| Scannable KPI ribbon/strip | **PASS** |
| Minimal list treatments | **PASS** |
| Public Reading Room calm | **PASS** — flat canvas, tonal hierarchy |

---

## Zone verdicts

| Zone | Verdict | Notes |
|------|---------|-------|
| **Header** | **PASS** | Eyebrow `Insights · Histoire suisse` wayfinds; **h1** *Mostly steady. 2 areas need attention.* is the loudest type — correct hierarchy. **Review now** holds One Lamp Rule. No scan-line duplication. |
| **KPI strip** | **PASS** | Authoritative metric band with hairline top/bottom and column dividers at md+. Faint `.kpi__hint` lines contextualize Due, Retention, Calibration without chart widgets or red/green. Reviews stays value-only — appropriate. |
| **Needs attention** | **PASS** | Left 3px rule + numbered rows differentiate from OLM. Each row: facet title + one scan line (≤8 words). No scheduler jargon, no badges, no paragraphs. Empty-state comment + preview `<details>` present. |
| **Learning progress** | **PASS** | Open zone, no left rule, wider vertical rhythm, 3px neutral progress bars, faint evidence lines. Weakest-first order clear from list order + %. No zone explainer. |
| **Diagnostics** | **PASS** | Collapsed, dashed, de-emphasized. Not on insight scan path. |
| **Mock harness** | **PASS** | Footnote at bottom — does not compete with first impression. |

---

## P0 checklist (pass 2 → pass 3)

| # | Item | Status |
|---|------|--------|
| 1 | h1 = synthesized deck insight | **Fixed** |
| 2 | One-line needs-attention rows | **Fixed** |
| 3 | No duplicate scan channel | **Fixed** — scan-line deleted |
| 4 | Remove zone explainer paragraphs | **Fixed** |
| 5 | Flat canvas #f7f7f8 | **Fixed** |
| 6 | KPI editorial context | **Fixed** |
| 7 | Visual diff attention vs OLM | **Fixed** — left rule + numbering |
| 8 | Demo bar demoted | **Fixed** — footnote |
| 9 | Empty-state variant visible | **Fixed** — comment + preview details |

---

## DESIGN.md / token compliance

| Principle | Result |
|-----------|--------|
| Public Reading Room — flat, calm, typographic hierarchy | **PASS** |
| Study desk, not dashboard | **PASS** |
| One Lamp Rule | **PASS** |
| Hairlines rather than cards | **PASS** |
| No gamification | **PASS** |
| Tabular figures | **PASS** |
| Colorblind-safe | **PASS** |
| No charts | **PASS** |
| Quiet, inspectable mastery | **PASS** |

---

## Pass-2 delta

| v0.3 (fail) | v0.4 (pass) |
|-------------|-------------|
| h1 "How this Deck is going" | h1 deck verdict |
| Scan-line repeats KPIs | Scan-line removed |
| Paragraph attention copy | One scan line each |
| Pill badges trailing copy | Badges removed |
| `.zone__desc` spec copy | Deleted |
| Radial gradient canvas | Flat #f7f7f8 |
| Demo bar first | Footnote last |
| Attention = OLM weight | Left rule + numbers |

---

## Overall verdict

**PASS** — all zones PASS, zero P0 FAIL items. Proceed to VALIDATOR.
