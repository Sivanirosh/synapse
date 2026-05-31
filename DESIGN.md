---
name: Synapse
description: Free, open, local-first spaced-retrieval learning, built like a public reading room.
---

<!-- SEED: re-run /impeccable document once there's code, to extract real tokens (hex, fonts, components) and generate the .impeccable/design.json sidecar. Values below are direction, not final tokens. -->

> 2026-05-31 update: the restrained product grammar remains valid, but the
> warm graphite/ochre palette is no longer accepted as final. Treat the color
> section as historical direction until a replacement semantic token palette is
> chosen. Current frontend planning is governed by
> `docs/frontend-unsloth-alignment-audit.md` and roadmap slices SYN-014 through
> SYN-021.

# Design System: Synapse

## Overview

**Creative North Star: "The Public Reading Room."**

Synapse should feel like a quiet, well-made reading room that happens to be free
and open to everyone. You do not notice the room; you notice that you can think.
The surface commits to a warm graphite tone (paper by day, slate by night), lit by
a single ochre signal, the way one good lamp marks the page you are working on.
Identity comes from typographic hierarchy and a disciplined grid in the Swiss
civic tradition (SBB wayfinding, Wikipedia, Proton), never from color volume or
decoration. The register is product: inside the app the design recedes so memory,
focus, and trust can carry the experience.

The theme is **system-aware, not a single default**, because the scene demands it:
a tired apprentice reviewing on a phone on a dim night train, and a high-school
student revising outdoors in bright daylight, are the same product. Light mode is
warm paper with heavy graphite ink; night mode lets the committed graphite become
the surface itself. The accent (warm ochre) is the only color that carries across
both, and it stays rare on purpose.

This system explicitly rejects the things that make learning tools feel cheap or
extractive: Duolingo-style gamification and dopamine loops, crypto/Web3 hype and
"revolutionary AI" language, Blackboard/LMS clutter and institutional coldness,
premium-SaaS exclusivity cues, bare AI-chatbot chrome with no pedagogical
structure, and childish edtech styling. It is warm and rigorous, never childish;
serious, never cold.

**Key Characteristics:**
- Committed warm-graphite surface, system-aware: paper by day, slate by night.
- A single warm-ochre signal: the lamp, never decoration.
- One neo-grotesque voice; hierarchy from scale and weight, not ornament.
- Flat by default; depth is tonal, and a shadow only ever answers state.
- Mobile-first and low-bandwidth; `prefers-reduced-motion` always honored.
- Colorblind-safe data: meaning is never carried by hue alone.

## Colors

**Strategy: Committed.** The brand commits to a warm-graphite surface as its
identity (not a white-by-default neutral), with one warm-ochre accent. Exact
values are resolved at implementation; the anchors below are direction.

### Primary
- **Warm Ochre** (anchor `oklch(62% 0.11 70)` ~ `#B8761F`, to be resolved): the
  single accent. Marks the primary action and the live focus of attention (the
  due card, the current prompt, the ratify button). It is the lamp in the room.

### Neutral
- **Warm Graphite** (anchor `oklch(28% 0.012 75)` ~ `#26241F`, warm-tinted, to be
  resolved): the committed surface in night mode and the ink in light mode. Note:
  the seed preview leaned cool (hue 250); we tilt it warm (hue ~70-85) at very low
  chroma to match the "warm" voice.
- **Warm Paper** (anchor `oklch(96% 0.008 80)`, to be resolved): the light-mode
  surface. Never pure `#fff`; always tinted toward the graphite/ochre hue.
- **Tonal surface steps**: a small ramp between paper/graphite for layering
  (containers, nav, raised menus). Resolved at implementation as an 8-step ramp
  per mode.

### Tertiary (semantic, reserved)
- **Error Red** (cool, saturated, distinct from ochre, to be resolved): reserved
  for destructive and error states only.
- **Mastery / Due / Weak** (Statistics and Open Learner Model): a tiny
  colorblind-safe categorical set, each role paired with shape or label, never
  hue alone. Resolved at implementation.

### Named Rules
**The Committed Graphite Rule.** The surface commits to warm graphite, not white.
Identity lives in the surface tone, which is precisely why the single ochre accent
can stay rare and still feel intentional.

**The One Lamp Rule.** Ochre is the only accent. It marks the one most important
action or the current focus on a screen, never decoration, never a second
"brand splash." If two things are ochre, one of them is wrong.

**The Reserved Red Rule.** True red is forbidden except for destructive and error
states, and must be visibly distinct (cooler, more saturated) from the warm ochre
signal, so the brand accent never reads as an alarm.

## Typography

**Display / Body / Label Font:** one neo-grotesque sans (the Swiss International
Typographic lineage). Specific family chosen at implementation; favor open-source
faces consistent with the free/open mission and broad multilingual coverage
(candidates: Inter, IBM Plex Sans, or similar). `[family to be chosen at implementation]`

**Character:** confident, neutral, legible. Personality comes from a strict grid
and decisive size/weight contrast, not from a second display face.

### Hierarchy
Use a single family across the scale; differentiate by size and weight with a
contrast ratio of at least 1.25 between steps.
- **Display** (heavy weight, large clamp): landing and onboarding only.
- **Headline** (semibold): screen and section titles inside the app.
- **Title** (medium): card, panel, and group headers.
- **Body** (regular, capped at 65-75ch): prompts, explanations, source text.
- **Label** (medium, slightly tightened, occasional uppercase for wayfinding):
  controls, metadata, statistics keys.

### Named Rules
**The Hierarchy-Not-Decoration Rule.** Contrast is created with scale and weight
on one grotesque. Decorative or second display faces are prohibited inside the
app.

**The Tabular Figures Rule.** Numbers in Statistics, scheduler state, and the Open
Learner Model use the sans's tabular/lining figures so columns align; do not reach
for a separate monospace face to do this.

## Elevation

Flat by default. Depth is conveyed by **tonal layering** (stepped warm-graphite /
warm-paper surfaces), not by ambient shadow. Because motion energy is Responsive,
elevation changes are feedback: a surface lifts on hover, focus, drag, or when it
genuinely floats (menu, dialog, the active review card), with an eased transition,
never as resting decoration. All motion honors `prefers-reduced-motion`.

### Shadow Vocabulary (direction)
- **State lift** (soft, low, warm-tinted shadow, exact value to be resolved): the
  only sanctioned shadow. Appears on hover/focus and on truly floating surfaces.

### Named Rules
**The Flat-By-Default Rule.** Surfaces are flat at rest. A shadow is a response to
state (hover, focus, float), not a property of a card. If a card has a resting
shadow for decoration, remove it.

**The Feedback-Not-Choreography Rule.** Inside the app, transitions exist to
confirm a state change (selection, due to answered, panel open). Ease out
(quart/quint), roughly 150-250ms, no bounce, no scroll-driven sequences.
Choreography is reserved for the landing page (brand register).

## Do's and Don'ts

Concrete guardrails. The Don'ts carry every `PRODUCT.md` anti-reference by name so
the strategic line is enforced visually.

### Do:
- **Do** commit to the warm-graphite surface and let it be the identity; treat
  light (warm paper) and night (warm slate) as one system, switched by Appearance.
- **Do** use warm ochre as a single, rare signal (the One Lamp Rule).
- **Do** build hierarchy from one neo-grotesque via size and weight, on a strict
  Swiss grid.
- **Do** convey depth with tonal surface steps; let shadows answer state only.
- **Do** design mobile-first and low-bandwidth; keep the core review and chat
  flows fully keyboard-operable with visible focus.
- **Do** keep Statistics and the Open Learner Model colorblind-safe: pair every
  color with shape, label, or value.
- **Do** reserve a distinct, cooler red strictly for destructive and error states.
- **Do** honor `prefers-reduced-motion` everywhere.

### Don't:
- **Don't** add Duolingo-style gamification: streak pressure, cartoon mascots,
  confetti, or dopamine loops.
- **Don't** use crypto/Web3 hype gradients, vague futurism, or "revolutionary AI"
  language.
- **Don't** reproduce Blackboard / old enterprise LMS clutter: dense admin tables
  and institutional coldness.
- **Don't** signal premium-SaaS exclusivity (the hero-metric template: big number,
  small label, gradient accent). It says "for founders," not "for everyone."
- **Don't** ship a bare AI-chatbot wrapper: chat without pedagogical structure.
- **Don't** use childish edtech styling (candy colors, cartoon shapes), even while
  staying welcoming to young learners.
- **Don't** use a colored `border-left`/`border-right` greater than 1px as a stripe
  accent on cards, list items, or callouts.
- **Don't** use gradient text (`background-clip: text`) or decorative glassmorphism.
- **Don't** reach for a modal as the first answer; exhaust inline and progressive
  alternatives.
- **Don't** use `#000` or `#fff`; every neutral is tinted toward the brand hue.
- **Don't** use em dashes in UI copy; use commas, colons, or parentheses.
