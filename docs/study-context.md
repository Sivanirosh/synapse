# Study Context

Study Context is the persisted bounded scope for learning work. It is backend
Learning truth, not frontend view state.

## Identity

Study Context ids are UUID strings. Callers may provide deterministic ids in
tests, or the persistence store generates an id with `crypto.randomUUID()`.

The first public persistence methods are exported by `@synapse/adapters`:

- `createStudyContext(input)`
- `getStudyContext(id)`
- `listStudyContexts()`

## Mode

The supported mode values are:

- `personal`
- `course-exam`

The first UI may default to `personal`, but persistence supports both modes so
later Provenance Ledger work can distinguish personal authority from
course/exam authority and Learner Overlay.

## Study Language

`studyLanguage` is stored on the Study Context. It is separate from Interface
locale and should be treated as source/review/model language data, not app
chrome preference data.

The first validator accepts BCP 47-style language tags such as `en`, `fr`, or
`de-CH`.

## Validation

Invalid creation requests raise `StudyContextValidationError` with structured
issues containing:

- `field`
- `code`
- `message`

Validation runs before persistence. Invalid requests do not create partial
Study Context rows.

The Study Context persistence path is covered by:

```bash
pnpm test -- tests/study-context-store.test.ts
```
