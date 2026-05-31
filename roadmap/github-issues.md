# GitHub Issue Index

This index maps the accepted roadmap to GitHub Issues after decomposing the
coarse roadmap-slice tickets into AFK-ready implementation leaf issues.

## Parent PRD

| Issue | Role | Title |
|---|---|---|
| [#1](https://github.com/Sivanirosh/synapse/issues/1) | Tracking / coordination | PRD: Synapse AI-native local-first learning foundation |

## Implementation Rule

Agents should pick `ready-for-agent` leaf implementation issues, not tracking
issues. Tracking issues preserve roadmap context and decomposition history.

## Leaf Implementation Issues

| Leaf | Issue | Immediate blockers | Notes |
|---|---|---|---|
| SYN-001 | [#2](https://github.com/Sivanirosh/synapse/issues/2) | None | First issue to run. Establishes commands and package boundaries. |
| SYN-002a | [#15](https://github.com/Sivanirosh/synapse/issues/15) | #2 | SQLite migration harness and Learning evidence append/read. |
| SYN-002b | [#16](https://github.com/Sivanirosh/synapse/issues/16) | #15 | Projection rebuild hook and idempotent projections. |
| SYN-003a | [#17](https://github.com/Sivanirosh/synapse/issues/17) | #16 | Study Context creation and persistence. |
| SYN-003b | [#18](https://github.com/Sivanirosh/synapse/issues/18) | #17 | Source Inbox text/markdown entry workflow. |
| SYN-003c | [#19](https://github.com/Sivanirosh/synapse/issues/19) | #18 | Source Ingestion normalization, chunks, ingest errors, and no-facet invariant. |
| SYN-004a | [#20](https://github.com/Sivanirosh/synapse/issues/20) | #19 | Provenance Ledger source classification rules. |
| SYN-004b | [#21](https://github.com/Sivanirosh/synapse/issues/21) | #20 | Authority eligibility and promotion rules. |
| SYN-005 | [#6](https://github.com/Sivanirosh/synapse/issues/6) | #21 | Concepts, candidate Retrieval Facets, and Ratification. |
| SYN-006 | [#7](https://github.com/Sivanirosh/synapse/issues/7) | #6 | Scheduler interface and SM-2-compatible ReviewEvent adapter. |
| SYN-007a | [#22](https://github.com/Sivanirosh/synapse/issues/22) | #6 | Deterministic Prompt renderer. |
| SYN-007b | [#23](https://github.com/Sivanirosh/synapse/issues/23) | #22, #7 | Review Orchestrator memory branch. |
| SYN-007c | [#24](https://github.com/Sivanirosh/synapse/issues/24) | #23 | Review Orchestrator calibration branch and duplicate-submit guard. |
| SYN-008a | [#25](https://github.com/Sivanirosh/synapse/issues/25) | #6 | Model Gateway interface and deterministic adapter boundary. |
| SYN-008b | [#26](https://github.com/Sivanirosh/synapse/issues/26) | #25, #21, #6 | Learning Copilot proposal path with validation and provenance gate. |
| SYN-009a | [#27](https://github.com/Sivanirosh/synapse/issues/27) | #7, #23 | Statistics for due counts, review volume, and retention. |
| SYN-009b | [#28](https://github.com/Sivanirosh/synapse/issues/28) | #24, #27 | Statistics for calibration, scope confidence inputs, and weak Retrieval Facets. |
| SYN-010a | [#29](https://github.com/Sivanirosh/synapse/issues/29) | #2 | Appearance tokens and light/night/system mode. |
| SYN-010b | [#30](https://github.com/Sivanirosh/synapse/issues/30) | #17, #29 | Interface locale and Study language separation. |
| SYN-011 | [#12](https://github.com/Sivanirosh/synapse/issues/12) | #19, #21, #6, #24, #26, #28, #30 | MVP local server and browser workflow capstone. |
| SYN-012a | [#31](https://github.com/Sivanirosh/synapse/issues/31) | #25 | Agent Runtime seam and fake adapter. |
| SYN-012b | [#32](https://github.com/Sivanirosh/synapse/issues/32) | #31, #21, #28 | Tool Registry and Read tools for Study memory. |
| SYN-012c | [#33](https://github.com/Sivanirosh/synapse/issues/33) | #32, #26 | Proposal tools for candidate study actions. |
| SYN-012d | [#34](https://github.com/Sivanirosh/synapse/issues/34) | #33, #6 | Commit tools with human approval gate. |
| SYN-012e | [#35](https://github.com/Sivanirosh/synapse/issues/35) | #31, #32, #33, #34, #30 | Grounded Chat tab route/UI and Thread memory boundary. |
| SYN-013 | [#14](https://github.com/Sivanirosh/synapse/issues/14) | #24, #30, #35 | Transport-only Voice pipeline and Transcript routing. |

## Tracking Issues

| Roadmap slice | Tracking issue | Leaf issues |
|---|---|---|
| SYN-002 | [#3](https://github.com/Sivanirosh/synapse/issues/3) | #15, #16 |
| SYN-003 | [#4](https://github.com/Sivanirosh/synapse/issues/4) | #17, #18, #19 |
| SYN-004 | [#5](https://github.com/Sivanirosh/synapse/issues/5) | #20, #21 |
| SYN-007 | [#8](https://github.com/Sivanirosh/synapse/issues/8) | #22, #23, #24 |
| SYN-008 | [#9](https://github.com/Sivanirosh/synapse/issues/9) | #25, #26 |
| SYN-009 | [#10](https://github.com/Sivanirosh/synapse/issues/10) | #27, #28 |
| SYN-010 | [#11](https://github.com/Sivanirosh/synapse/issues/11) | #29, #30 |
| SYN-012 | [#13](https://github.com/Sivanirosh/synapse/issues/13) | #31, #32, #33, #34, #35 |

## Kept Single-Issue Slices

| Slice | Issue | Reason |
|---|---|---|
| SYN-001 | [#2](https://github.com/Sivanirosh/synapse/issues/2) | Infrastructure boundary must land coherently before product work. |
| SYN-005 | [#6](https://github.com/Sivanirosh/synapse/issues/6) | Concept -> candidate -> Ratification is one behavior cluster. |
| SYN-006 | [#7](https://github.com/Sivanirosh/synapse/issues/7) | Scheduler is already a narrow deterministic module. |
| SYN-011 | [#12](https://github.com/Sivanirosh/synapse/issues/12) | Capstone value is the full end-to-end browser workflow. |
| SYN-013 | [#14](https://github.com/Sivanirosh/synapse/issues/14) | Voice remains transport-only; real STT/TTS are deferred. |

## Deferred Work

`DEF-001` through `DEF-006` are intentionally not published as
`ready-for-agent` implementation issues. They remain visible in the PRD and in
their roadmap workpackages until a future accepted decision reactivates them.
