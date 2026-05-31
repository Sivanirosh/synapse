# Domain Docs

How engineering skills should consume this repo's domain documentation when
exploring or implementing Synapse.

## Before exploring, read these

- `CONTEXT.md` at the repo root.
- Relevant ADRs in `docs/adr/`.
- `roadmap/00-matrix.md` for execution order and status.
- The specific `roadmap/*.md` workpackage for the active slice.

If any optional document is missing, proceed silently and use the closest
accepted ADR or roadmap slice as the authority.

## File structure

This is a single-context repo:

```text
/
├── CONTEXT.md
├── docs/adr/
└── roadmap/
```

## Use the glossary's vocabulary

When naming domain concepts in issue titles, code, tests, or implementation
notes, use the term as defined in `CONTEXT.md`. Do not substitute older
`sre-engine` terms when Synapse has a sharper term.

## Flag ADR conflicts

If an implementation choice contradicts an accepted ADR, surface the conflict
explicitly before making the change.
