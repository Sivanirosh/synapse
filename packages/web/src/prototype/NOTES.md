# Review-loop UI prototype (THROWAWAY)

**Question:** What structure should the heart of Synapse (the Review loop) and
the app shell/Home take, within the Public Reading Room design language
(`DESIGN.md`: committed warm graphite + single ochre lamp, neo-grotesque, flat
tonal depth, mobile-first)?

**Run:** `pnpm --filter @synapse/web dev`, then open
`http://127.0.0.1:4173/prototype.html`. Switch with the floating bottom bar,
`←` / `→` keys, or the URL params `?variant=A|B|C&screen=home|review&theme=light|night`.

All three variants share the same tokens and copy on purpose. They disagree
about **structure**, not colour. No backend wiring (read-only).

## Variants

- **A — Single-column focus** (the disappearing page). No chrome during review;
  the prompt is a line in a book; reveal is the only ochre lamp; tutor and
  calibration hide behind quiet affordances. Maximises "the interface
  disappears during study". Mobile-native.
- **B — Two-pane study desk** (the instrument). Persistent FSRS state and source
  provenance flank the prompt; tutor lives in a right rail; ratings + calibration
  are an explicit action bar. Desktop-forward, "precise & expert".
- **C — Tutor-led dialogue** (conversational, mic-forward). Review is a
  structured conversation with labelled scaffold turns; memory + calibration are
  first-class; FSRS feedback is spoken back. Stress-tests AI-native without
  becoming a bare chatbot.

## Verdict

**B — Two-pane study desk won** (2026-05-31). Folded into real production screens
via `/impeccable craft`: the App shell (rail + bottom nav), Home (Study Desk
dashboard), and the Review loop now live in `packages/web/src/` (`app/`,
`components/`, `screens/`), wired to a fixture `dataClient` seam and the re-skinned
`@synapse/ui-system` tokens. The full gate (typecheck + boundaries + vitest +
Playwright) is green.

This `src/prototype/` directory and `prototype.html` are now **superseded** and
safe to delete. Kept only until the team has compared the real screens against
the prototype; remove once confirmed.
