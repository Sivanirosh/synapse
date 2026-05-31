# SYN-003 Study Context And Source Inbox

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Deliver Study Context creation, personal/course-exam mode storage, Source Inbox entries, and Source Ingestion for plain text and markdown. Source Ingestion produces normalized source records and chunks; it never creates scheduled Retrieval Facets.

First markdown chunking rule: split deterministically by markdown headings, then by paragraphs inside each heading section. Preserve heading ancestry in chunk metadata. The first implementation should reject or split any chunk over the configured size limit rather than silently truncating it.

## Out Of Scope

PDF parsing, OCR, web links, embeddings, automatic Concepts, automatic Retrieval Facets, polished drag-and-drop UI.

## Data Model Changes

Tables or projections:

- `study_contexts`
- `source_inbox_items`
- `normalized_sources`
- `source_chunks`
- Learning evidence event: `SourceIngested`

`source_chunks` must store deterministic ordering, heading path when available, source character offsets when available, and content fingerprint.

## API Changes

HTTP endpoints:

- `POST /study-contexts` -> create Study Context
- `POST /study-contexts/:id/source-inbox` -> add text/markdown source
- `GET /study-contexts/:id/source-inbox` -> list Source Inbox items

Request errors: invalid mode, empty source, unsupported media type, duplicate fingerprint, malformed markdown.

Chunking errors: unsupported markdown shape, chunk over configured maximum after paragraph split, or missing normalized text.

## UI States

Success: Study Context and Source Inbox item visible.
Empty: no Study Context, empty Source Inbox.
Loading: creating context, ingesting source.
Error: invalid input or ingest failure.
Permission-denied: not applicable for text/markdown paste.
Edge states: duplicate source fingerprint, very large text rejected with clear limit.

## Migration / Backward Compatibility

New schema only. No C++ import in this slice.

## Permissions Model

Local single-user. Later file picker permissions are deferred.

## TDD Plan

1. RED: create personal Study Context through public interface.
2. GREEN: persist and reload Study Context.
3. RED: add markdown source and receive normalized source/chunks.
4. GREEN: implement text/markdown Source Ingestion adapter.
5. RED: assert no Retrieval Facets are created after ingestion.
6. GREEN: keep ingestion output separate from Flashcard domain.
7. RED: markdown headings and paragraphs produce deterministic chunks with heading metadata.
8. GREEN: implement first chunking heuristic and size guard.

## Workflow Acceptance Test

1. User creates personal Study Context "Bayes revision".
2. System shows an empty Source Inbox.
3. User pastes markdown with a heading and two paragraphs.
4. Edge condition: user pastes the same markdown again.
5. System reports duplicate source or stores one canonical source without creating duplicate chunks.
6. Invariant: no Concept or Retrieval Facet is scheduled by ingestion alone.

## Acceptance Criteria

- Study Context mode is persisted.
- Source Inbox accepts text/markdown.
- Normalized source and deterministic heading/paragraph chunks are queryable.
- Ingestion creates no scheduled learning obligation.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Learning efficacy behavior verified, or explicitly not applicable.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Maximum accepted text size for the first slice.
- Markdown chunking heuristic for headings and paragraphs.
