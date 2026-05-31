# Agent tool mutation classes

Synapse Agent Runtime tools will be split into Read tools, Proposal tools, and Commit tools. Read tools inspect permitted Study Context state, Proposal tools create drafts, and Commit tools mutate durable state only after explicit learner approval or Ratification.

## Status

Accepted

## Consequences

- Open-source models may inspect and propose freely within the active Study Context, but cannot create scheduled obligations or authority changes by raw model output.
- Candidate Retrieval Facets, suggested splits, and candidate Learner Overlay remain drafts until Ratification or approval.
- Ratifying Retrieval Facets, promoting source material, saving durable Learner Overlay, or starting a Review session in a chosen mode are Commit tool operations.
- Tool Registry tests must verify mutation class behavior independently from model quality.
