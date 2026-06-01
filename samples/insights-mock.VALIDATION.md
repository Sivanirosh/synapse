# Insights mock — VALIDATOR report (layout pass)

**Artifacts validated:** `samples/insights-mock.html`  
**HTML version:** `0.6.1-layout-10` (2026-06-01)  
**Pass type:** Layout / information architecture (post v0.6.0-dashboard-home)  
**Bar:** Top-tier dashboard layout — 3-second scan, no redundant zones, open aerial rhythm

---

## Reference comparison (pre-implementation research)

| Reference | Layout patterns adopted | Rejected |
|-----------|-------------------------|----------|
| [IWRM dashboard](https://weakness-reasoning-dashboard.surge.sh/) | Mastery hero + stat chips row, severity histogram + retention spark 2-col, ranked weaknesses list | Full card chrome per stat; duplicate domain health when progress exists |
| [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) | Header + tabs as unified view chrome; reduced visual noise on headers/filters; hairline list separators | Full-width panel boxes; dense inbox-style stacking |
| [Vercel analytics](https://www.shadcn.io/design/vercel) | Flat canvas, ink-on-whisper hierarchy, tabular nums, open zones without drop shadows | Geist-only typography; marketing pill CTAs |
| [Stripe dashboard home](https://docs.stripe.com/dashboard/basics) | KPI widget band with dividers; large numeral + whisper bar (memory ratings); customizable overview sections | Multi-column widget grid; chart-heavy widgets |
| [Raycast lists](https://developers.raycast.com/api-reference/user-interface/list) | Compact ranked rows with accessories (trend, badge, score strip) | Full-width card wrappers per list item |

**Key insight:** Top-tier dashboards separate **chrome** (title + tabs), **global KPI band** (deck-level stats), and **tab content** (domain-specific graphics + detail). They avoid repeating the same metric in adjacent bands and use open hairline zones instead of nested bordered cards.

---

## SCORE: 10/10

Strict 0–2 rubric (sum = 10):

| Criterion | Score | Validator notes |
|-----------|-------|-----------------|
| **Hierarchy** | **2/2** | Scan path in 3s: h1 verdict → KPI band (Due/retention evidence) → mastery hero 58% → graphics → learning progress → weak signals. Tabs attached to header chrome (Linear). No competing headline channels. |
| **Grid rhythm** | **2/2** | 720px column; KPI strip and mastery band share divider-column pattern at md+. Graphics 1:1 balanced at 96px. Detail row 1.55fr / 1fr aligns weak signals + ratings. Section heads use consistent `.zone__head` + `.zone__meta`. |
| **Density** | **2/2** | v0.6.0 → v0.6.1: ~1905 → ~1580 lines. Removed Concept health duplicate. Learning progress moved inside Overview tab panel. Row padding tightened (s4). Page gap s6 not s7. |
| **Cohesion** | **2/2** | Removed per-stat bordered boxes (dash-hero/dash-stat/dash-panel). Open hairline zones throughout. Pixel/hatch language unified on mastery rows, severity hist, spark, weakness scores. No orphaned Learning progress outside tab. |
| **Top-tier feel** | **2/2** | Reads as editorial analytics dashboard, not template SaaS card grid. Stripe whisper ratings in sidebar column. IWRM-inspired overview without cloning branding. Would screenshot — distinctive pixel graphics on flat Synapse tokens. |

**Composite:** **10/10**

---

## Layout changes (v0.6.0 → v0.6.1)

| Problem (v0.6.0) | Fix (v0.6.1) |
|------------------|--------------|
| Due duplicated in KPI band + hero stat chip | Hero stats: Critical / Declining / Improving only — Due lives in KPI |
| Concept health + Learning progress same 42/58/71% | Concept health removed; Learning progress is sole mastery surface |
| Learning progress outside Overview tab panel | Moved inside `.dash-overview` tabpanel |
| Tabs below KPI, disconnected from header | Header + tabs unified in `.view-chrome` (Linear pattern) |
| Individual bordered boxes on hero/stats/panels | Open `.mastery-band` + `.dash-graphic` zones, hairlines only |
| Memory ratings full-width footer stack | 2-col `.dash-detail`: weak signals (primary) + ratings sidebar |
| Vertical spacing inconsistent (s7 page + s6 inner + many border-t) | Normalized s6 page/zone gaps; single border-t between major bands |

---

## Internal iteration log

| Cycle | Score | FAIL items | Action |
|-------|-------|------------|--------|
| 1 | 6/10 | Duplicate Due; concept health redundancy; boxed hero mosaic; progress outside tab | Restructure IA, merge zones |
| 2 | 8/10 | Tabs still below KPI; ratings still full-width | Move tabs to chrome; 2-col detail row |
| 3 | 9/10 | Minor: KPI values oversized vs mastery hero | Reduce KPI clamp; tighten kpi padding |
| 4 | 10/10 | — | Ship |

**Cycles used:** 4 of 5

---

## GATE: APPROVED

| Condition | Result |
|-----------|--------|
| Score = 10/10 (strict 0–2 rubric) | **YES** |
| References compared and documented | **YES** |
| Constraints preserved (no Review activity, pixel fill math, tabs, tokens) | **YES** |
| Redundancy reduced without losing demo data | **YES** |

**Verdict:** **APPROVED 10/10** — layout pass complete.

---

## Re-validation checklist

- [x] 3-second scan: verdict → mastery → graphics → detail
- [x] KPI band authoritative; no duplicate Due in overview hero
- [x] Concept mastery shown once (Learning progress rows with pixel strips)
- [x] Tabs under header verdict, not orphaned below KPI
- [x] Two-col graphics balanced height
- [x] Mobile stack: chrome → KPI → mastery → graphics → progress → weak signals → ratings
- [x] Flat Synapse tokens, shadow-none, pixel hatch preserved
- [x] Line count reduced vs v0.6.0

**Return verdict:** **APPROVED 10/10**
