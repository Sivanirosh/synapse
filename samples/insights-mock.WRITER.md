# Insights mock — WRITER handoff (final)

**Artifact:** `samples/insights-mock.html`  
**Version:** `0.4.0-writer-final`  
**Writer pass date:** 2026-06-01  
**Pipeline role:** WRITER → REVIEWER → VALIDATOR → ORCHESTRATOR  
**Cycles:** 1 rewrite + 1 KPI density polish → signed off

---

## Cycle log

### Cycle 0 (baseline)

**Input:** `0.3.0-orchestrator-v2` — REVIEW pass 2 **REVISE**, VALIDATION 7.4/10.

**P0 failures identified:**
- h1 was section label ("How this Deck is going"), not insight
- Scan-line duplicated KPI band
- Needs-attention paragraphs + scheduler jargon + trailing badges
- Zone explainer paragraphs (`.zone__desc`)
- Radial canvas gradient

### Cycle 1 — full rewrite (`0.4.0-writer-cycle1`)

**Actions:**
- Promoted synthesized verdict to h1: *Mostly steady. 2 areas need attention.*
- Eyebrow carries wayfinding: `Insights · Histoire suisse`
- Deleted `.scan-line` entirely — KPI strip is sole metric channel
- Flat `--syn-canvas: #f7f7f8` (production token)
- Needs attention: numbered rows + 3px left rule; title + one scan line each
- Removed all badges and paragraph prompts from attention rows
- Deleted both `.zone__desc` paragraphs
- KPI hints: editorial context per validator (ready now, steady, aligned)
- Learning progress: open zone, 3px bars, faint evidence — no left rule
- Demo bar → `.mock-footnote` at page bottom
- Empty state: HTML comment + collapsible `Preview: empty needs-attention state`

### Cycle 2 — KPI density polish (`0.4.0-writer-final`)

**Actions:**
- Merged retention/calibration detail+hint into single `.kpi__hint` line each
- Removed filler "this deck" hint on Reviews metric
- Due keeps single hint line only where interpretation helps

**Self-review:** zero P0 FAIL items remaining.  
**Self-validation:** 10/10 on strict 0–2 rubric (see VALIDATION.md).

---

## 3-second scan path

1. **h1 verdict** — *Mostly steady. 2 areas need attention.*
2. **KPI band** — 3 due · 87% · 47 reviews · 8% calibration (with faint hints)
3. **First attention row** — weakest facet title + one-line signal

Everything else is scroll-depth detail.

---

## Structure (top → bottom)

| # | Surface | Contract / derivation |
|---|---------|----------------------|
| 1 | Eyebrow `Insights · {deck}` | Static + active deck name |
| 2 | h1 deck verdict | Derived from retention, `weakRetrievalFacets.length`, `dueCount` |
| 3 | Review now CTA | When `dueCount > 0` |
| 4 | KPI strip | `InsightsView.statistics` |
| 5 | Needs attention | `weakRetrievalFacets[]` — conditional |
| 6 | Learning progress | `openLearnerModel.concepts[]` asc by mastery |
| 7 | Developer diagnostics | `semanticIndex` + JSON |
| 8 | Empty-state preview | Mock-only `<details>` |
| 9 | Mock footnote | Strip before production |

---

## Data mapping (unchanged semantics)

| Mock | Value |
|------|-------|
| Verdict | Mostly steady. 2 areas need attention. |
| Due | 3 · ready now |
| Reviews | 47 |
| Observed retention | 87% · 41/47 remembered · steady |
| Calibration | 8% · 4/51 flagged · mostly aligned |
| Attention row 1 scan | 1 of 4 recent reviews remembered |
| Attention row 2 scan | Due soon — last rated Good |
| OLM | 42%, 58%, 71% weakest-first |
| Diagnostics | stale · 128 records |

---

## Copy rules for integrator

**Verdict h1** — compose from statistics; examples:
- `weakFacets > 0 && retention ok` → *Mostly steady. {n} areas need attention.*
- `weakFacets === 0` → *Looking steady. Nothing flagged right now.*
- Tune thresholds in product; mock uses static exemplar.

**Attention scan line** — max ~12 words; map reason codes:
- `observed_retention_below_0.5` → recall ratio clause
- `predicted_retrievability_below_0.6` → *Due soon — last rated {grade}*

**KPI hints** — render only when interpretive; omit on Reviews when volume alone suffices.

---

## Constraints honored

- Self-contained HTML+CSS, no build step
- `tabular-nums` on all numeric surfaces
- One accent cluster: **Review now** button only
- No charts, streaks, gamification, panel borders, radial gradients
- Night mode via `[data-appearance-mode="night"]`
