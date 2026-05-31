# Product

## Register

product

Synapse is a product surface first: inside the app, design serves memory, focus,
trust, and long-term study habits, and should mostly disappear so learners can
study better. Identity and mission are allowed to come forward on two surfaces,
the **landing page** and **onboarding**, which should be treated as the **brand**
register when worked on directly (e.g. `/impeccable craft landing page`).

## Users

Self-directed learners anywhere in the world who want effective studying without
paying for expensive tutors, subscriptions, or closed platforms. A typical user
might be a high-school student revising for exams on a phone, an apprentice in
Switzerland studying after work, a university student reviewing complex material,
an adult changing careers, or a learner in a place where high-quality educational
support is hard to access.

They often study under real constraints: imperfect internet, no budget for
premium tools, real concern for privacy, and short sessions snatched between
school, work, family, or a commute. The product also supports teachers,
pedagogues, and educators who want to build better learning material using proven
study methods.

Design for tired, busy, curious people, not for an ideal desktop user with
infinite time.

## Product Purpose

Make high-quality learning support free, open, private, and globally accessible.
Synapse combines proven memory science (FSRS and retrieval practice), real
pedagogy, and local open-weight AI models so learners can study effectively
without depending on expensive closed platforms. The learner owns their study
journey: AI scaffolds, explains, and proposes, but only learner-ratified memory
targets become durable study state.

Success looks like a learner remembering, understanding, and progressing over
months, on whatever device they have, without paying or surrendering their data.
The product should feel like a public educational instrument: useful,
trustworthy, generous, and built to last.

## Brand Personality

**Warm. Rigorous. Open.**

- **Warm**: human, encouraging, and supportive, like a good teacher. Never
  childish, even though young learners must feel welcome.
- **Rigorous**: built on real pedagogy and evidence-based learning. Serious,
  trustworthy, precise. Show the method and the evidence, never claim hype.
- **Open**: free forever, transparent, local-first where possible, built on
  open-weight models rather than closed, extractive systems.

**References** (positive lane, detailed for DESIGN.md): Swiss International
Typographic Style (clear hierarchy, grid, restraint, legibility, confidence
without decoration); SBB signage and Swiss civic wayfinding (calm, useful,
accessible, multilingual, for everyone); Wikipedia (open knowledge, public-good
energy); Khan Academy (education as mission); Proton (privacy, Switzerland,
trust, user protection); Anki (spaced repetition as core behavior, but more
modern and approachable); Notion (calm knowledge organization, without becoming
generic or productivity-coded).

## Anti-references

- **Duolingo-style gamification overload**: streak pressure, cartoon mascots,
  dopamine loops, learning made childish.
- **Crypto/Web3 landing pages**: hype gradients, vague futurism, inflated
  promises, "revolutionary AI" language.
- **Blackboard / old enterprise LMS**: clutter, admin complexity, dense tables,
  institutional coldness.
- **Premium SaaS exclusivity**: signaling that the product is for founders,
  startups, or wealthy professionals.
- **AI chatbot wrappers**: just another chat UI with no pedagogical structure.
- **Children's edtech aesthetics**: childish styling, even while staying
  accessible to young learners.

## Design Principles

1. **The interface disappears during study.** Inside the app, design serves focus
   and recedes; visual noise is a bug. Identity and warmth live at the edges
   (landing, onboarding), not in the review loop.
2. **Rigor you can trust, shown not claimed.** Surface the method and the
   evidence (FSRS state, the Open Learner Model's evidence trace, provenance).
   Never sell with hype or "revolutionary AI" language; the credibility comes
   from being legible, not loud.
3. **A public instrument, not a funnel.** Free, open, and generous by default. No
   dark patterns, no manufactured streak pressure, no premium-exclusivity cues.
   The product should feel like civic infrastructure for learning.
4. **Built for real constraints.** Works on a phone, tolerant of poor or no
   connectivity, friendly to short sessions, multilingual, and private by
   default. Optimize for the tired commuter, not the ideal desktop.
5. **Warm rigor, never childish.** Encouraging and human like a good teacher,
   while staying serious and precise. Welcoming to young learners without
   infantilizing anyone.

## Accessibility & Inclusion

Target **WCAG 2.2 AA** as the baseline, reaching toward AAA on text contrast
where feasible. Specifically:

- Honor `prefers-reduced-motion`; motion is never required to understand state.
- Full keyboard operability for the core review and chat flows; visible focus.
- Colorblind-safe palettes for Statistics and the Open Learner Model: never
  encode meaning by hue alone (pair with shape, label, or value).
- Multilingual by design: Interface locale is distinct from Study language;
  layouts tolerate text expansion and right-to-left where applicable.
- Low-bandwidth and offline-tolerant; legible on small, low-DPI phone screens.

**Open product/architecture tension (flagged, not yet resolved):** the user base
is phone-first and often low-connectivity, while the current architecture
(ADR-0001) is a local-first web app with a local server running open-weight
models on the user's own machine, which a low-end phone cannot easily host.
Design assumes a responsive, mobile-capable canvas that degrades gracefully
offline; the deployment story that reconciles "phone-first" with "local model"
remains an architecture decision, not a design one.
