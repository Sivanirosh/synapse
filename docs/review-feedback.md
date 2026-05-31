# Review Feedback

Learner Response and Feedback jobs sit between Prompt Instances and Memory
outcomes. They improve the review loop without giving the model authority over
Scheduler state.

## Public Contracts

The durable feedback path is exposed through `@synapse/adapters`:

- `submitLearnerResponse(input)` records a learner-authored response for the
  active Prompt Instance and returns immediate deterministic feedback when an
  accepted answer can be matched.
- `startFeedbackJob(input)` creates a non-blocking Feedback job for a Learner
  Response.
- `getFeedbackJob(jobId)` reads job status.
- `recordFeedbackVerdict(input)` validates and records a Feedback Verdict as
  Learning evidence.
- `markFeedbackJobFailed(input)` records model or validation failure without
  blocking manual Memory rating.
- `runFeedbackJob(input)` is an adapter helper that calls Model Gateway and
  stores either a validated verdict or a failed job.

Thin server wrappers mirror those calls for frontend use:

- `submitLearnerResponseRoute`
- `startFeedbackJobRoute`
- `getFeedbackJobRoute`
- `recordFeedbackVerdictRoute`

The frontend consumes the DTO shapes from `@synapse/contracts`.

## Trust Boundary

Raw model output is parsed and validated before persistence. Canonical state
stores only:

- the Learner Response payload;
- Feedback job status;
- a validated Feedback Verdict envelope;
- Learning evidence explaining the response, job, verdict, or failure.

Feedback Verdicts may suggest a Memory outcome, but `submitMemoryOutcome`
remains the only Scheduler update path.

## Failure Behavior

If the local model is unavailable or returns invalid verdict JSON, the Feedback
job moves to `failed`. The Review session can still continue through manual
Memory rating, and a later valid verdict can be recorded on a new job without
changing an existing Scheduler outcome.

Covered by:

```bash
pnpm test -- tests/learner-response-feedback.test.ts tests/feedback-routes.test.ts
```
