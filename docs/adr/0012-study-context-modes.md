# Study Context modes

Synapse will model both personal and course/exam Study Context modes from the start, while the first UI defaults to personal mode. Personal mode lets dropped Source Inbox material become learner-defined authority by default; course/exam mode distinguishes course-core authority from learner-added exam scope and Learner Overlay.

## Status

Accepted

## Consequences

- The domain model and Provenance Ledger must support both modes.
- The first Study Context creation UI may default to personal mode.
- Course/exam mode can begin as an advanced option, but its authority distinctions must not be impossible to represent later.
- Review eligibility checks must consider Study Context mode.
