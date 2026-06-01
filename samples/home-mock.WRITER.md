# Home mock — WRITER handoff (session launcher pass)

**Artifact:** `samples/home-mock.html`  
**Version:** `0.3.2-secondary-trim`  
**Writer pass date:** 2026-06-01  
**Prior:** `0.3.1-secondary-everywhere` · `0.3.0-hero-launcher`  
**Pipeline role:** WRITER → REVIEWER → VALIDATOR → ORCHESTRATOR

**References:** Things 3 Today, Duolingo session start, Linear open layout, `samples/insights-mock.html`, `samples/decks-mock.html`.

---

## Positioning shift (0.2 → 0.3)

| v0.2 flat launcher | v0.3 hero launcher |
|--------------------|-------------------|
| Text on open canvas | **Raised hero banner** with shadow + 20px radius |
| Tight vertical gaps | **s6/s7 spacing rhythm** — copy band, divider, CTA foot |
| Small strip only | **7×7 session matrix** (insights language) + strip |
| Static appear | **Staggered ease-out entrance** + pixel cell pop |
| scale(0.985) press | **scale(0.97) :active** on all buttons (Emil) |
| No blur crossfade | **blur(3px) → 0** on hero text enter (state swap) |

Session launcher IA unchanged; craft and presence restored.

## Secondary paths (0.3.1)

All three preview states share the same footer secondary band:

| Action | Production route |
|--------|------------------|
| Add material | Authoring / source entry |
| View progress in Insights → | Insights tab |

**Due states:** Study now remains the lamp; secondary sits below Enter hint, separated by hairline.  
**Caught up:** No Study now; secondary band is the primary action row.  
**Decks browse:** `All decks →` in Due elsewhere only — no duplicate in hero foot.

| v0.1 study desk | v0.2 session launcher |
|-----------------|----------------------|
| Deck name as h1 | **Verdict as h1** — `3 cards ready · ~5 min` |
| Raised card surface | **Open canvas** — only Study button is elevated |
| Eyebrow `Home · Study desk` | **Contextual greeting** — `Good evening` |
| All other decks listed | **Due-only queue** — `Due elsewhere` |
| Recent activity timeline | **Removed** — logs belong in Insights / Decks |
| Retention in whisper | **Session estimate** — `~90 sec per card` |

Home answers: **“What happens if I press Study, and for how long?”**

---

## 3-second scan path

1. **Greeting whisper** — `Good evening`
2. **Verdict h1** — `8 cards ready · ~12 min`
3. **Subtitle** — `Starting with Histoire suisse` (context, not headline)
4. **Study now** — full-width ink button (the only lamp)

Scroll (only when needed): **Due elsewhere** ranked list + `All decks →`.

---

## Preview states (mock footnote)

| State | Verdict | CTA | Below fold |
|-------|---------|-----|------------|
| **Single due** | `3 cards ready · ~5 min` | Study now | 1 row in Due elsewhere |
| **Multi due** | `8 cards ready · ~12 min` | Study now (primary deck) | Due elsewhere (other due decks only) |
| **Caught up** | `You're caught up` | Add material · Insights link | Due zone hidden |

Toggle: **Single due / Multi due / Caught up** + Light/Night.

---

## Structure

```
.page (open canvas)
├── .launcher.state-*        (verdict + subtitle + session meta + Study lamp)
└── .due-zone.state-*        (due-only rows — hidden when caught up)
mock-footnote                  (state + appearance toggles)
```

---

## Geometry usage policy

| Placement | Pattern | Meaning |
|-----------|---------|---------|
| Verdict anchor | `geo-mark--tick` (filled when due) | Today's session zone |
| Caught up tick | geo tick arms only (empty) | Quiet / no queue |
| Session meta | `session-strip` 5 cells | Relative session load |
| Due rows | `.due-mark` hatch dot | Actionable queue item |

| Do not use | |
|------------|--|
| Raised panel around launcher | Dashboard card habit |
| Deck name as h1 | CRM/library pattern |
| Zero-due decks on Home | Decks tab owns browse |
| Recent activity | Audit log ≠ home |

---

## Copy rules

- Verdict: `{n} card(s) ready · ~{m} min` (estimate: ~90s × due count, rounded)
- Multi subtitle: `Across {k} Decks · starting with {primary}`
- Single subtitle: `Starting with {primary}`
- Caught up subtitle: `Next review opens in ~{t} for {deck}`
- Hint: `Press Enter to start` + pointer to due list when present
- Section: `Due elsewhere` not `Other Decks`
- Link: `All decks →` routes to Decks tab in production

---

## Data mapping (production)

| Mock | Derivation |
|------|------------|
| Greeting | Time-of-day helper (optional, locale-aware) |
| Verdict count | Sum of `due` across decks OR lead deck when single |
| Time estimate | `round(dueTotal * 1.5)` minutes (configurable) |
| Primary deck | `primaryContextId` if due > 0, else first due deck |
| Due elsewhere | `contexts.filter(d => d.due > 0 && d.id !== primary)` |
| Caught up next | Scheduler projection for soonest `due` (future slice) |

---

## Responsive

| Breakpoint | Behavior |
|------------|----------|
| All | Study button full width |
| ≤560px | Hint text slightly smaller |

---

## Next: production port

Update `HomeScreen.tsx` + `.desk-*` CSS to match launcher IA:
- Remove `.desk-lead` raised card shadow
- Promote verdict line; demote deck name
- Filter queue to due-only; rename section
- Drop recent activity from default Home
- Add caught-up secondary paths (Add material, Insights)
