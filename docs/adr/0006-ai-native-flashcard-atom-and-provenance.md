# ADR 0006: AI-native flashcard atom and provenance

Status: Accepted
Date: 2026-05-30

## Context

Synapse is an AI-native, local-first study platform. It should keep spaced retrieval practice as the learning engine while avoiding a mere port of static front/back flashcards.

The unresolved product/domain question was: what is a Flashcard in an AI-native Synapse?

A traditional flashcard is cheap to author but encourages surface-form memorization. A broad AI-generated concept is flexible but too ambiguous to schedule safely. A generated prompt instance is useful for one review but has no durable memory state. Synapse needs a durable learner-owned unit that can be scheduled, rendered in varied ways, and kept inside a bounded study scope.

The decision must also preserve these constraints:

- Learners should not have to author full retrieval contracts or rubrics.
- AI-generated interpretations are hypotheses, not durable source of truth.
- Prompt failures must not be treated as memory failures.
- Importing study material must not silently create scheduled obligations.
- Exam-faithful review must remain faithful on screen, not only in the database.
- The Flashcard domain must not depend on the Model Gateway; AI rendering/coaching belongs in a separate behavior layer.

## Decision

Synapse will model an AI-native Flashcard as a scheduled **Retrieval Facet** inside a bounded **Study Context**.

### Study Context

A Study Context is the parent scope for retrieval practice. It may represent a course, exam, module, textbook chapter, certification goal, or personal study area.

A Study Context contains:

- an **Authority Set**: materials and goals that define the authoritative study scope, such as a syllabus, lecture slides, assigned readings, official exercises, instructor notes, or learner-added sources explicitly promoted into authority;
- a **Learner Overlay**: learner-owned additions such as saved AI answers, questions, annotations, mnemonics, generated examples, personal explanations, and exported syntheses.

Original source materials are immutable. Learner additions live in overlays. A study view or export may render source material and overlay together, but Synapse must not mutate the original imported source as if it were authored there.

Synapse should not pretend the instructor assigned something just because the learner liked an AI answer.

### Flashcard atom

Synapse will use a three-level model:

```text
Concept
  learner-visible container or topic
  no scheduler interval

Retrieval Facet
  learner-ratified ability or memory target
  scheduled atom
  owns scheduler state

Prompt Instance
  disposable review surface generated for one review
  no scheduler interval
  produces memory evidence or calibration evidence
```

A Concept groups or names subject matter. It does not carry an SM-2 interval, because a broad concept does not decay at one rate.

A Retrieval Facet is the scheduled atom. It represents one stable, testable ability or memory target, narrow enough for a meaningful scheduler interval and durable enough to persist across reviews.

A Prompt Instance is a measurement, not the thing being learned. It is generated or selected for a single review and must not carry independent scheduler state.

### Scheduler attachment

Scheduler memory state attaches only to Retrieval Facets.

A memory grade updates a Retrieval Facet only when the Prompt Instance is accepted as in scope. Concepts are containers and rollups. Prompt Instances are evidence. Neither Concepts nor Prompt Instances carry scheduler intervals.

### Ratification gate

Ratification is the gate between draft and scheduled.

A bare seed creates a Concept, not a scheduled Flashcard. For example, `Bayes' theorem` creates a Concept with zero scheduled facets until the learner gives a ratified scope signal.

Valid ratification signals may include:

- choosing a scope chip;
- accepting a sample prompt;
- writing a classic front/back card;
- selecting source material and asking Synapse to create practice from it;
- explicitly accepting one or more proposed Retrieval Facets;
- marking a runtime prompt as useful but belonging to a new target.

AI may propose Concepts, Retrieval Facets, prompts, rewrites, splits, and forks. Proposed Retrieval Facets are candidates only. They are not scheduled until learner-ratified.

Importing materials creates source context and candidate structure. It does not create scheduled obligations by itself.

### Review outcomes

Review outcomes are split into memory outcomes and calibration outcomes.

Memory outcomes update the Retrieval Facet's scheduler state:

- Again
- Hard
- Good
- Easy

Calibration outcomes do not penalize memory and do not update the scheduler interval:

- Not what I meant
- Outside scope
- Bad prompt
- Wrong expected answer
- Useful, but different

`Useful, but different` may create a candidate Retrieval Facet, but the new facet is not scheduled until accepted.

### Provenance at facet and prompt level

Provenance governs both the Retrieval Facet and the Prompt Instance.

For an exam-faithful or authority-bound review, both of these must trace to the Study Context's Authority Set:

- the Retrieval Facet's expected recall;
- the Prompt Instance's subject matter.

A Learner Overlay may assist exam-mode prompting and feedback only when it does not expand the subject matter or expected recall beyond the Authority Set.

Allowed overlay assistance in authority-bound review:

- phrasing feedback in the learner's preferred language or style;
- explaining an authority-grounded answer using a saved learner note;
- adapting wording to a known misconception already tied to the authority-grounded facet;
- showing a learner mnemonic after the answer.

Disallowed overlay assistance in authority-bound review:

- introducing a new example domain not present or implied by the Authority Set;
- making an overlay-only claim part of the expected answer;
- using a saved AI answer as independent exam truth;
- rendering an exam-mode prompt whose visible subject matter cannot be traced to authority.

Example: if spam filtering appears only in a learner-saved overlay, an exam-mode Bayes prompt must not be framed around spam filtering unless spam filtering has been explicitly promoted into the relevant authority scope. The overlay may still help explain an authority-grounded base-rate prompt after the learner answers.

### Learner Overlay and promotion

Saved learner answers are Learner Overlay by default. Saving an answer never expands exam scope by itself.

Promotion into authority requires an explicit scope-changing action. Two promotion paths are allowed:

- **Source-backed promotion**: the learner adds an instructor note, official correction, assigned reading, textbook chapter, or other source that should join the Authority Set.
- **Learner-declared promotion**: the learner explicitly marks material as part of their own exam prep scope. This must remain visibly labeled as learner-added exam scope, not course-core authority.

The exact review-mode UI, including strict exam mode versus exam prep with learner additions, is deferred. Both can be expressed as Authority Set configurations.

### Scope confidence

Scope confidence is distinct from memory strength.

- Memory strength estimates how well the learner knows a Retrieval Facet.
- Scope confidence estimates how likely the next generated Prompt Instance is to test the intended Retrieval Facet.

Scope confidence is derived from behavior, such as accepted prompts, rejected prompts, source anchors, and correction history. It is not authored as a rubric and not trusted merely because AI drafted it.

This ADR does not couple Scheduler interval growth to scope confidence. Scope confidence may influence prompt rendering freedom, calibration handling, and AI behavior. Any future policy that lets scope confidence alter scheduler intervals requires a separate Scheduler decision.

## Consequences

This locks the core Flashcard vocabulary:

- Study Context bounds learning scope.
- Authority Set defines authoritative scope.
- Learner Overlay enriches study without silently changing authority.
- Concept groups subject matter but has no interval.
- Retrieval Facet is the scheduled Flashcard atom.
- Prompt Instance is disposable measurement evidence.

This keeps the spaced-retrieval loop while changing the atom from static card to ratified retrieval facet.

This avoids AI-owned scheduled obligations: AI may propose, but learner ratification creates durable schedule state.

This keeps Scheduler cleaner: Scheduler receives valid memory-grade events for ratified Retrieval Facets. Prompt complaints and scope corrections update calibration, not memory intervals.

This requires Prompt Instances to carry or reference provenance sufficient to distinguish authority-grounded subject matter from overlay-only material.

This supports AI-native review without making the Flashcard domain depend on the Model Gateway. AI rendering, critique, coaching, prompt generation, and candidate-facet proposal belong in a separate Flashcard Coach / Learning Copilot behavior layer.

## Alternatives considered

### Static front/back cards only

Rejected as the sole model. Static cards are cheap and understandable, but they preserve surface-form memorization and underuse AI-native rendering.

### Broad Concepts as scheduled atoms

Rejected. A broad concept such as `Bayes' theorem` does not have one decay rate. The learner may remember the formula, forget the intuition, and fail applied problems. Scheduling the whole concept would corrupt memory evidence.

### Prompt Instances as scheduled atoms

Rejected. A generated prompt is a measurement surface for one review. It has no durable identity to decay over time and should not carry an interval.

### AI auto-decomposition into scheduled facets

Rejected. AI may propose decomposition, but automatically scheduling generated facets would reintroduce AI-owned learning obligations and violate the ratification gate.

### Learner-authored retrieval contracts

Rejected as the default. Full control through authored rubrics would make the AI-native atom heavier than a classic flashcard. Synapse should compile the hidden retrieval contract from lightweight learner actions.

### Saved answers become source by default

Rejected. This leaks scope. Saved answers are overlay until explicitly promoted.

### Fixed scope-tier taxonomy

Deferred. Core / clarification / extension / personal tiers may be useful later, but the foundation only needs Authority Set vs Learner Overlay plus provenance.

## Open questions deliberately deferred

- Exact data schema for Concepts, Retrieval Facets, Prompt Instances, source anchors, and overlays.
- Exact scope confidence formula.
- Review-mode UI, including strict exam mode versus exam prep with learner additions.
- Whether the user-facing term `Concept` remains distinct from Study Context sections, tags, or source-derived topics.
- Scheduler algorithm details beyond the attachment of memory state to Retrieval Facets.
