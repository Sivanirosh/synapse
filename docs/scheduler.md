# Scheduler

Scheduler owns initial scheduler state and Review-event transitions for
ratified Retrieval Facets. It does not accept Prompt Instance text, model
output, Calibration outcomes, Efficacy evidence, source evidence, or any other
non-memory evidence.

## Public Interface

The first Scheduler functions are exported from `@synapse/domain`:

- `createInitialSchedulerState(input)`
- `createReviewEvent(input)`
- `schedule(reviewEvent)`
- `isDue(schedulerState, now)`

`createReviewEvent` is the runtime guard at the Scheduler seam. It accepts only:

- `retrievalFacetId`
- `previousState`
- `rating`
- `reviewedAt`
- `responseTimeMs`

Any prompt text, model output, or unsupported rating is rejected with
`SchedulerInputError`.

## Scheduler State Shape

The first state shape contains:

- `retrievalFacetId`
- `adapter: "fsrs"`
- `adapterVersion: "ts-fsrs@5.4.1"`
- `parameterSetId: "fsrs-v6-default-request-0.9-fuzz-off"`
- `due`
- `stability`
- `difficulty`
- `elapsedDays`
- `scheduledDays`
- `learningSteps`
- `reps`
- `lapses`
- `state`
- `lastReview`
- `rating`

Initial state for a newly ratified Retrieval Facet is due immediately. `reps`
and `lapses` start at zero, and `stability` / `difficulty` start as `null`
until the first Memory outcome.

## FSRS Parameter Source

The first adapter uses `ts-fsrs@5.4.1`, MIT licensed, with FSRS v6 defaults from
`generatorParameters` and these explicit pins:

- `request_retention: 0.9`
- `maximum_interval: 36500`
- `enable_fuzz: false`
- `enable_short_term: true`

Fuzzing is disabled so fixtures are deterministic.

## Memory Outcomes

Valid Scheduler ratings are:

- `Again`
- `Hard`
- `Good`
- `Easy`

Calibration outcomes such as `Bad prompt`, `Outside scope`, or `Not what I
meant` are not valid Scheduler input.

The Scheduler contract is covered by:

```bash
pnpm test -- tests/scheduler.test.ts
```
