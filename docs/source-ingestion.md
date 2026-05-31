# Source Ingestion

Source Ingestion converts Source Inbox text or markdown entries into immutable
normalized source records and ordered chunks. It remains separate from
Provenance Ledger classification and never creates Concepts, candidate
Retrieval Facets, scheduled Retrieval Facets, or Scheduler input.

## Public Interface

The persistence store exposes:

- `normalizeSourceInboxEntry(input)`
- `listNormalizedSources(studyContextId)`
- `listSourceChunks(sourceId)`
- `listSourceIngestErrors(sourceInboxEntryId)`

`normalizeSourceInboxEntry` is idempotent for a Source Inbox entry. If a source
record already exists for that entry, the existing source and chunks are
returned.

## Source Record Contract

A normalized source record contains:

- `id`
- `sourceInboxEntryId`
- `studyContextId`
- `contentType`
- `title`
- `fingerprint`
- `normalizedText`
- `characterCount`
- `createdAt`

The first fingerprint is a SHA-256 hash over content type and normalized text.
Normalized text converts CRLF/CR newlines to LF and trims leading/trailing
whitespace.

## Chunk Contract

Chunks contain:

- `id`
- `sourceId`
- `sequence`
- `headingPath`
- `text`
- `fingerprint`
- `startOffset`
- `endOffset`
- `createdAt`

Markdown is split deterministically by heading sections, then by paragraphs
inside each section. Heading ancestry is stored in `headingPath`.

Plain text is split by blank-line-separated paragraphs with an empty heading
path.

The first chunk fingerprint is a SHA-256 hash over source fingerprint, sequence,
and chunk text.

## Size Guard

The default maximum chunk size is `4000` characters. A caller may pass
`maxChunkCharacters` for tests or future workflows.

Oversized paragraph chunks are rejected with an observable ingest error:

- `code: "chunk_too_large"`

The first implementation rejects oversize chunks instead of splitting them. It
does not silently truncate.

## Ingest Errors

Ingest errors are stored separately from normalized source records. A failed
normalization returns errors and does not corrupt existing source records or
chunks.

The Source Ingestion path is covered by:

```bash
pnpm test -- tests/source-ingestion.test.ts
```
