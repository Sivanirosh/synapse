# Source Ingestion module

Synapse will keep Source Ingestion separate from the Provenance Ledger. Source Ingestion turns Source Inbox files, links, and text into normalized source records with extracted text, chunks, fingerprints, metadata, and ingest errors; the Provenance Ledger classifies those records into Authority Set, learner-added exam scope, or Learner Overlay.

## Status

Accepted

## Consequences

- File parsing, chunking, fingerprints, and ingest errors stay out of the Provenance Ledger.
- Authority classification, promotion, source anchors, and review eligibility stay inside the Provenance Ledger.
- The Learning Copilot must not parse source files directly.
- Source Ingestion can grow adapters for PDF, markdown, plain text, and later web links without changing provenance rules.
