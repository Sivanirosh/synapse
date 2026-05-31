# Source Inbox

Synapse will expose a Source Inbox inside each Study Context as the user-facing drop zone for PDFs, markdown, notes, links, or text. Source Inbox material creates source context and candidates, but it does not create scheduled Retrieval Facets without Ratification.

## Status

Accepted

## Consequences

- The UX can feel like a folder without making filesystem folders the domain model.
- Study Context mode determines whether dropped material enters Authority Set directly, learner-added exam scope, or Learner Overlay.
- Personal Study Contexts may treat Source Inbox material as learner-defined authority.
- Course/exam Study Contexts must keep course-core authority distinct from learner-added exam scope and Learner Overlay.
- The Provenance Ledger owns classification and authority-bound eligibility for Source Inbox material.
