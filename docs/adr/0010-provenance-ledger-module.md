# Provenance Ledger module

Synapse will centralize source, overlay, promotion, and authority-bound review rules in a Provenance Ledger module. Product modules ask domain questions such as whether a Retrieval Facet can be used in authority-bound review, whether a Prompt Instance can be rendered in strict exam mode, and which Authority Set anchors justify expected recall.

## Status

Accepted

## Consequences

- Product modules must not hand-roll source checks or promotion rules.
- Authority Set and Learner Overlay eligibility is tested through the Provenance Ledger interface.
- Source tables, overlay rows, learning evidence queries, and promotion mechanics stay inside the Provenance Ledger implementation.
- Review flows can change without duplicating authority-bound eligibility logic.
