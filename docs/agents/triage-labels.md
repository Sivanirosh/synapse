# Triage Labels

The skills speak in terms of canonical triage roles. This file maps those
roles to the actual label strings used in this repo's issue tracker.

| Canonical role | Label in this tracker | Meaning |
|---|---|---|
| `bug` | `bug` | Something is broken |
| `enhancement` | `enhancement` | New feature or improvement |
| `needs-triage` | `needs-triage` | Maintainer needs to evaluate this issue |
| `needs-info` | `needs-info` | Waiting on reporter for more information |
| `ready-for-agent` | `ready-for-agent` | Fully specified, ready for an AFK agent |
| `ready-for-human` | `ready-for-human` | Requires human implementation |
| `wontfix` | `wontfix` | Will not be actioned |

Every triaged issue should carry exactly one category role and one state role.
For implementation issues generated from the accepted roadmap, use
`enhancement` plus `ready-for-agent` unless the issue body explicitly says it
requires human review.
