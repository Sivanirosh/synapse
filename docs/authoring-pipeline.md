# Native Authoring Pipeline

The native Authoring pipeline is Synapse-owned source-to-question generation. It
is the default path for producing draft Recall, Cloze, and Choice candidates
from normalized Source Inbox material.

## Boundary

The backend owns Authoring truth:

- eligible source selection
- explicit Authoring language policy
- Versioned skill asset selection
- model request construction
- model-output validation
- Ratification queue writes
- the invariant that generated candidates are not scheduled automatically

The frontend owns the Authoring experience:

- recipe cards
- preview-before-run interaction
- run progress and history
- candidate review tables
- validation and edit affordances
- Ratification handoff controls

The frontend consumes typed contracts and must not create scheduled flashcards
or reimplement validation rules.

## Public Operations

- `listVersionedSkillAssets()`
- `previewAuthoringRun(input)`
- `startAuthoringRun(input)`
- `getAuthoringRun(runId)`
- `listAuthoringCandidates(runId)`
- `sendCandidateToRatification(candidateId)`

## Versioned Skill Assets

The first implementation ships developer-editable built-in skill assets:

- `builtin.recall-from-source`
- `builtin.cloze-from-source`
- `builtin.choice-from-source`

User-editable skill assets and external recipe providers are deferred behind
the provider boundary.

## Validation

Authoring requires an explicit language policy before preview or run. Generated
output must include grounded source anchors, Answer Keys, and Prompt Format
policies. Cloze spans must match the generated cloze text. Choice distractors
must include rationales so the later review feedback loop can explain why an
option is wrong.

Valid candidates enter the Ratification queue as pending Retrieval Facet
candidates. Rejected candidates are preserved in the Authoring run with
validation issues. No Authoring operation writes Scheduler state.
