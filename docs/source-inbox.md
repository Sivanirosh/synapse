# Source Inbox

Source Inbox is the learner-facing intake surface inside a Study Context. This
slice stores raw learner material for later Source Ingestion. It does not create
Concepts, candidate Retrieval Facets, scheduled Retrieval Facets, or Scheduler
input.

## Accepted Content Types

The first Source Inbox contract accepts:

- `text/plain`
- `text/markdown`

PDF, web links, OCR, embeddings, and normalized source chunking are separate
future slices.

## Size Limit

The first limit is `200000` characters per Source Inbox entry. Oversized entries
raise `SourceInboxValidationError` with `field: "body"` and
`code: "too_large"`.

## Public Interface

The persistence store exposes:

- `addSourceInboxEntry(input)`
- `listSourceInboxEntries(studyContextId)`

Entry metadata includes:

- `id`
- `studyContextId`
- `contentType`
- `title`
- `body`
- `bodyHash`
- `characterCount`
- `createdAt`

`bodyHash` is a SHA-256 hash over the content type and raw body. It is metadata
for later normalization and duplicate handling; this slice does not classify
provenance or create normalized chunks.

## Error Shape

Invalid requests raise `SourceInboxValidationError` with structured issues:

- `field`
- `code`
- `message`

The first validation codes are:

- `not_found` for missing Study Context parents.
- `unsupported` for content types other than `text/plain` and `text/markdown`.
- `required` for blank bodies.
- `too_large` for entries beyond the character limit.
- `invalid` for malformed ids.

The Source Inbox persistence path is covered by:

```bash
pnpm test -- tests/source-inbox-store.test.ts
```
