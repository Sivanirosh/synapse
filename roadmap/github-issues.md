# GitHub Issue Index

This index maps the accepted roadmap to GitHub Issues after the initial PRD
and issue publication.

## Parent PRD

| Issue | Title |
|---|---|
| [#1](https://github.com/Sivanirosh/synapse/issues/1) | PRD: Synapse AI-native local-first learning foundation |

## Implementable Foundation Slices

| Slice | Issue | Immediate blockers | Notes |
|---|---|---|---|
| SYN-001 | [#2](https://github.com/Sivanirosh/synapse/issues/2) | None | First issue to run. Establishes commands and package boundaries. |
| SYN-002 | [#3](https://github.com/Sivanirosh/synapse/issues/3) | #2 | Starts persistence and Learning evidence. |
| SYN-003 | [#4](https://github.com/Sivanirosh/synapse/issues/4) | #3 | Adds Study Context and Source Inbox ingestion. |
| SYN-004 | [#5](https://github.com/Sivanirosh/synapse/issues/5) | #4 | Adds Provenance Ledger classification. |
| SYN-005 | [#6](https://github.com/Sivanirosh/synapse/issues/6) | #5 | Adds Concepts, candidate Retrieval Facets, and Ratification. |
| SYN-006 | [#7](https://github.com/Sivanirosh/synapse/issues/7) | #6 | Adds Scheduler and ReviewEvent contract. |
| SYN-007 | [#8](https://github.com/Sivanirosh/synapse/issues/8) | #6, #7 | Adds Review Orchestrator and deterministic Prompt renderer. |
| SYN-008 | [#9](https://github.com/Sivanirosh/synapse/issues/9) | #5, #6 | Adds Model Gateway seam and Learning Copilot proposals. |
| SYN-009 | [#10](https://github.com/Sivanirosh/synapse/issues/10) | #7, #8 | Adds Statistics projections. |
| SYN-010 | [#11](https://github.com/Sivanirosh/synapse/issues/11) | #2 | Can run in parallel with backend/domain slices after SYN-001. |
| SYN-011 | [#12](https://github.com/Sivanirosh/synapse/issues/12) | #4, #5, #6, #8, #9, #10, #11 | Connects the MVP browser workflow end to end. |
| SYN-012 | [#13](https://github.com/Sivanirosh/synapse/issues/13) | #6, #9, #11 | Adds grounded Chat tab, Agent Runtime, and Tool Registry. |
| SYN-013 | [#14](https://github.com/Sivanirosh/synapse/issues/14) | #8, #11, #13 | Adds transport-only Voice pipeline and Transcript routing. |

## Deferred Work

`DEF-001` through `DEF-006` are intentionally not published as
`ready-for-agent` implementation issues. They remain visible in the PRD and in
their roadmap workpackages until a future accepted decision reactivates them.
