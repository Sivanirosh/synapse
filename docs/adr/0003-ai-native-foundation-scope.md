# AI-native foundation scope

Synapse will not migrate sre-engine by maturity or feature parity. The foundation scope is Flashcards, Scheduler, Chat tab, Voice pipeline, and Statistics, because these are the modules needed to prototype an AI-native local-first learning app while leaving unrelated sre-engine surfaces behind.

## Status

Accepted

## Supersedes

ADR-0002

## Consequences

- Import/export, exams, wiki, Curriculum Authoring Workflow, knowledge graph visualisation, and language tutoring are not foundation modules unless explicitly reintroduced later.
- The implementation roadmap must prioritise code architecture: modules need deep interfaces, clear seams, replaceable adapters, and test surfaces that survive frequent prototyping.
- Multilingual options and light/night mode are foundation architecture concerns, not later UI polish.
