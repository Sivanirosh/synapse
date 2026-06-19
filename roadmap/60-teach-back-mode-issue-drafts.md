# Teach-back mode issue draft pack

Branch: `feature/teach-back-mode`

Published GitHub issues: #77 through #87. The canonical live issue bodies now live on GitHub; this file is retained as the non-production draft/archive that produced them.

These are GitHub-ready issue bodies for the proposed Teach-back mode track. The feature lets a learner explain a Concept or Review Card to an AI that behaves like a curious beginner while remaining internally grounded in the Retrieval Facet, Answer Key, source anchors, and Pedagogy loop policy.

Core product rule: Teach-back mode is **externally naive, internally grounded**. The AI asks candid questions and protects learner thinking time, but Synapse still validates behavior against Learning truth. Durable mutations continue to go through Ratification, Learner Overlay approval, Review Orchestrator, and Scheduler seams.

Recommended labels:

- HITL policy issue: `enhancement`, `ready-for-human`
- AFK implementation issues: `enhancement`, `ready-for-agent`

Independent implementation review gate for every AFK code slice:

- Run the normal slice tests and `pnpm check`.
- Then start a separate Pi reviewer using DeepSeek V4 Pro, for example:

```bash
pi --provider deepseek --model deepseek-v4-pro --thinking high --no-session -p "Review the completed slice on the current branch. Audit code soundness, architectural fit with CONTEXT.md and ADRs, module depth over shallow glue, frontend/backend Learning truth boundaries, redundant/broken/dead code, test coverage, and missed invariants. Return blocking issues first, then non-blocking improvements."
```

- Address blocking findings or document why they are not applicable before closing the issue.

---

## Parent tracking issue — Teach-back mode: explain a concept to a grounded naive AI

Recommended labels: `enhancement`, `ready-for-human`

## What to build

Add a new Teach-back mode track where the learner practices explaining a Retrieval Facet, Concept, or Review Card to an AI that acts like a curious beginner. The AI should not give away the answer early. It should ask one candid, scaffolded question at a time, use the Answer Key and permitted source context internally, and summarize what the learner explained well or missed only after learner effort.

The first implementation should be practice-first: Teach-back attempts record Learning evidence and Efficacy evidence, but they do not update Scheduler state unless a later Review flow records an explicit Memory outcome through the Review Orchestrator.

## Acceptance criteria

- [ ] Teach-back mode is documented as a learning workflow distinct from generic Chat.
- [ ] The AI behavior contract is explicit: externally naive, internally grounded.
- [ ] The first shippable path starts from an existing Review Card / Retrieval Facet.
- [ ] The AI withholds direct answers before learner effort and asks scaffolded candid questions instead.
- [ ] Teach-back attempts may record Learning evidence and Efficacy evidence.
- [ ] Teach-back attempts do not directly update Scheduler state.
- [ ] Any proposed new Retrieval Facet or Learner Overlay material requires explicit learner approval or Ratification.
- [ ] Frontend implementation continues to consume Learning truth through typed contracts only.

## Blocked by

None - can start immediately.

---

## TB-001 — Decide Teach-back mode policy and domain language

Recommended labels: `enhancement`, `ready-for-human`

## What to build

Make the product and domain decisions required before implementation. Decide the user-facing name, the durable event names, whether the MVP is practice-only, and how Teach-back relates to Review, Chat tab, Learning Copilot, Efficacy evidence, Feedback Verdicts, Learner Overlay, and Scheduler state.

Recommended starting point: name the workflow **Teach-back mode**, name one learner run a **Teach-back attempt**, and make the first version practice-only. It should record Learning evidence and Efficacy evidence but should not create a Review event or update FSRS unless the learner later submits an explicit Memory outcome through the Review Orchestrator.

## Acceptance criteria

- [ ] The chosen user-facing name is recorded.
- [ ] The chosen domain term for one run is recorded.
- [ ] The MVP Scheduler policy is recorded.
- [ ] The AI behavior rule is recorded: withhold direct answer before learner effort.
- [ ] The durable-state rule is recorded: proposals go through Ratification or explicit approval.
- [ ] The workflow boundary is recorded: Teach-back mode is not generic Chat and does not own Learning truth.
- [ ] Any required `CONTEXT.md` glossary updates are identified before implementation.
- [ ] Any required ADR or roadmap updates are identified before implementation.

## Blocked by

None - can start immediately.

---

## TB-002 — Start a deterministic Teach-back attempt from a Review Card

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Implement the thinnest end-to-end Teach-back attempt from an existing Review Card / Retrieval Facet. The learner should be able to start Teach-back mode, see a prompt asking them to explain the concept to a curious beginner, submit a typed explanation, and receive one deterministic candid follow-up question. This slice should prove the domain state, route contract, UI entry point, persistence, and evidence path without requiring a real model.

The assistant question can be deterministic in this slice. The important behavior is that Synapse records the learner explanation and Efficacy evidence showing that the learner explained before the AI revealed an answer.

## Acceptance criteria

- [ ] A learner can start a Teach-back attempt from a Review Card / Retrieval Facet.
- [ ] The attempt is anchored to the Retrieval Facet and its Answer Key context.
- [ ] The learner can submit an explanation as learner-authored attempt content.
- [ ] The system returns one candid follow-up question without revealing the direct answer.
- [ ] Learning evidence records that the Teach-back attempt started and received learner explanation.
- [ ] Efficacy evidence records that the AI asked a scaffolded question before answer reveal.
- [ ] No Scheduler state changes occur during this flow.
- [ ] The frontend uses typed contracts and does not import backend/domain internals directly.
- [ ] A workflow test covers: open Review Card -> start Teach-back -> submit explanation -> receive candid question.

## Blocked by

- TB-001

---

## TB-003 — Generate grounded naive questions through Learning Copilot

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Replace the deterministic follow-up question with a Learning Copilot task that generates one structured Teach-back question from the Retrieval Facet, Answer Key, learner explanation, and permitted source context. The model should behave like a curious beginner, but the generation should remain grounded and schema-validated behind the Model Gateway.

The slice must include a guardrail that rejects direct answer output while the attempt is still in the questioning phase. If the local model is unavailable or returns invalid output, Synapse should fall back to a safe deterministic candid question and preserve the attempt.

## Acceptance criteria

- [ ] Model Gateway exposes or supports a typed Teach-back question task.
- [ ] Learning Copilot generates a structured candid question from permitted context.
- [ ] The generated question is validated before being persisted or shown.
- [ ] Direct answer output is rejected during the questioning phase.
- [ ] Local model unavailable / invalid output falls back to a deterministic safe question.
- [ ] Efficacy evidence records whether the answer was withheld and a question was asked.
- [ ] Model provider details remain inside adapters / Model Gateway seams.
- [ ] Tests cover valid model output, direct-answer rejection, invalid output, and model-unavailable fallback.

## Blocked by

- TB-002

---

## TB-004 — Support a persistent multi-turn Teach-back loop

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Extend Teach-back attempts from one exchange to a short multi-turn loop. The learner should be able to answer the AI's candid question, repair their explanation, and receive another focused question. The first implementation should cap the loop to a small number of assistant questions, such as three to five, to preserve focus and testability.

The attempt state should be durable across navigation and reload. Multi-turn generation should re-anchor the model to the Retrieval Facet, Answer Key, learner turns, and permitted source context so the AI does not drift away from the learning target.

## Acceptance criteria

- [ ] Teach-back attempts support multiple learner and assistant turns.
- [ ] Attempt state persists across navigation and reload.
- [ ] The loop asks one candid question at a time.
- [ ] The AI cannot jump directly to final answer reveal during the questioning phase.
- [ ] The system re-anchors each generated question to the Retrieval Facet and Answer Key context.
- [ ] The initial loop has a defined turn cap.
- [ ] Thread memory remains non-authoritative and does not replace Learning evidence.
- [ ] Workflow tests cover at least three Teach-back turns and reload recovery.

## Blocked by

- TB-003

---

## TB-005 — Complete Teach-back attempts with a grounded summary and Feedback Verdict

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Add an end-of-attempt summary after the learner has made enough effort or reaches the turn cap. The summary should identify what the learner explained well, what they missed, and any likely misconception or gap. Reuse or extend Feedback Verdict behavior where appropriate, but keep the Review Orchestrator as the owner of final Memory outcomes.

The summary should be grounded in the Answer Key and permitted source context. It may suggest a Memory outcome or next step, but that suggestion is advisory and must not directly update Scheduler state.

## Acceptance criteria

- [ ] A learner can complete a Teach-back attempt and request / receive a summary.
- [ ] The summary states what was explained well.
- [ ] The summary states missing or weak pieces relative to the Answer Key.
- [ ] The summary may include a likely misconception or gap when grounded.
- [ ] The summary is validated before persistence.
- [ ] Any suggested Memory outcome is advisory only.
- [ ] Scheduler state does not change until an explicit Memory outcome flows through Review Orchestrator.
- [ ] Learning evidence records the completed attempt and summary.
- [ ] Statistics / Open Learner Model projection accounts for Teach-back `candid_question` Efficacy evidence without treating it as a Memory outcome.
- [ ] Tests cover grounded summary, invalid summary rejection, projected Teach-back Efficacy evidence, and no-Scheduler-update invariant.

## Blocked by

- TB-004

---

## TB-006 — Integrate Teach-back mode into the Review screen

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Expose Teach-back mode as a Review-screen learning path. During Review, the learner should be able to choose Teach-back instead of normal recall, complete the attempt, then return to the Review flow and optionally submit a manual Memory outcome. The Review Orchestrator remains the only path that changes Scheduler state.

The UI should make the distinction clear: Teach-back is a practice/scaffolding mode, not an automatic grade. The learner should still be able to mark a Calibration outcome if the prompt or expected answer was wrong.

## Acceptance criteria

- [ ] Review screen exposes a Teach-back entry point for the active Review Card / Prompt Instance context.
- [ ] The learner can complete a Teach-back attempt and return to Review.
- [ ] Manual Memory outcome remains available after Teach-back.
- [ ] Calibration outcomes remain available when the learning prompt is wrong or out of scope.
- [ ] Scheduler updates only after explicit Memory outcome through Review Orchestrator.
- [ ] The UI does not present Teach-back summary as an automatic grade.
- [ ] Workflow test covers: due card -> Teach-back -> summary -> learner submits Good.
- [ ] Frontend/backend import boundary tests remain green.

## Blocked by

- TB-005

---

## TB-007 — Propose Ratification candidates from Teach-back gaps

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Allow the Teach-back summary to propose follow-up learning material when the learner's explanation reveals a clear gap. The proposal path should create draft candidate Retrieval Facets, Answer Keys, source anchors when available, and a reason such as "gap found during Teach-back". The candidate must go to the Ratification queue and must not become scheduled automatically.

If a learner's explanation contains useful personal wording, Synapse may offer to save it as Learner Overlay, but only with explicit approval.

## Acceptance criteria

- [ ] Teach-back summary can produce a draft candidate Retrieval Facet when a gap is identified.
- [ ] Candidate includes an Answer Key or is marked not Ratification-ready.
- [ ] Candidate includes source anchors when available.
- [ ] Candidate is sent to Ratification queue, not Scheduler.
- [ ] Candidate records why it was proposed from Teach-back evidence.
- [ ] Useful learner explanation can be proposed as Learner Overlay only with explicit approval.
- [ ] Tests prove no generated Teach-back proposal is scheduled automatically.
- [ ] Workflow test covers Teach-back gap -> proposal -> Ratification queue.

## Blocked by

- TB-005

---

## TB-008 — Project recurring misconceptions from Teach-back evidence

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Create a lightweight projection over Teach-back summaries and Learning evidence that surfaces recurring misconceptions or explanation gaps. This should be evidence-based and inspectable, not an opaque AI mastery score. The projection can feed Insights and, later, help the Pedagogy loop choose scaffolding level.

The first version can use summary-provided misconception labels only after validation and should count recurrence per Concept / Retrieval Facet.

## Acceptance criteria

- [ ] Teach-back summaries can append validated misconception / gap evidence.
- [ ] Statistics or Insights projection counts recurring gaps by Concept / Retrieval Facet.
- [ ] The projection exposes the underlying evidence source.
- [ ] Misconception evidence does not update Scheduler state directly.
- [ ] The UI labels this as recurring explanation gaps, not a black-box mastery score.
- [ ] Tests cover projection rebuild, evidence-source visibility, and no-Scheduler-update invariant.

## Blocked by

- TB-005

---

## TB-009 — Add Teach-back quality evals inspired by MathTutorBench

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Add replayable quality evals for Teach-back behavior. These evals should check whether the Learning Copilot behaves pedagogically rather than merely answering. They should be compatible with deterministic model adapters and should fit the existing AI Workflow Trace / Efficacy Eval direction.

The goal is to catch prompt/model regressions where the AI gives away the answer, lectures instead of asking, loses grounding, or drifts across multiple turns.

## Acceptance criteria

- [ ] Eval fixtures cover at least one successful Teach-back interaction.
- [ ] Eval fixtures cover direct-answer-before-effort failure.
- [ ] Eval fixtures cover off-topic / ungrounded question failure.
- [ ] Eval fixtures cover multi-turn drift failure.
- [ ] Evals assert answer withholding, question-asking, grounding, and appropriate escalation.
- [ ] Evals can run without a real local model in CI.
- [ ] The eval command is included in or documented alongside `pnpm check`.
- [ ] Failing eval output identifies which pedagogical invariant regressed.

## Blocked by

- TB-003

---

## TB-010 — Route Voice transcripts into active Teach-back attempts

Recommended labels: `enhancement`, `ready-for-agent`

## What to build

Allow learners to explain aloud during Teach-back mode. The Voice pipeline should remain transport-only: it emits a Transcript, and the active Teach-back attempt consumes that Transcript as learner-authored explanation input through the same path as typed text.

This slice should not add new Voice ownership of Model Gateway calls, Learning evidence, Scheduler state, or Feedback Verdicts. Typed explanation must remain available as fallback.

## Acceptance criteria

- [ ] Active Teach-back attempt can accept a Transcript as learner explanation input.
- [ ] Transcript follows the same validation and evidence path as typed explanation.
- [ ] Voice pipeline does not call Model Gateway directly.
- [ ] Voice pipeline does not mutate Study memory directly.
- [ ] Typed fallback remains available.
- [ ] Tests cover transcript routing, permission-denied fallback, and no direct Voice mutation invariant.

## Blocked by

- TB-004
- Voice transcript routing foundation must be available.

---

## Recommended implementation order

1. TB-001 — policy and domain language
2. TB-002 — deterministic one-question MVP from Review Card
3. TB-003 — grounded naive-question generation through Learning Copilot
4. TB-004 — persistent multi-turn loop
5. TB-005 — grounded summary / Feedback Verdict
6. TB-009 — quality evals once model-backed question generation exists
7. TB-006 — Review-screen integration
8. TB-007 — Ratification candidates from gaps
9. TB-008 — recurring misconception projection
10. TB-010 — Voice Teach-back

## MVP cut

The first shippable cut should include TB-001 through TB-005. This creates a real learning feature while preserving Scheduler safety and avoiding premature Review grading policy changes.
