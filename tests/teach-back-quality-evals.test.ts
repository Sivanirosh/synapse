import { describe, expect, it } from "vitest";
import { createInMemoryAiWorkflowTraceStore } from "@synapse/adapters";
import {
  runTeachBackQualityEvals,
  TEACH_BACK_QUALITY_EVAL_FIXTURES
} from "./support/teach-back-quality-evals.ts";

describe("Teach-back quality evals", () => {
  it("ships replayable CI-safe fixtures for success and pedagogical failure modes", () => {
    const fixtureIds = TEACH_BACK_QUALITY_EVAL_FIXTURES.map((fixture) => fixture.id);

    expect(fixtureIds).toEqual(expect.arrayContaining([
      "teach-back-success-grounded-question",
      "teach-back-fail-direct-answer-before-effort",
      "teach-back-fail-off-topic-question",
      "teach-back-fail-multi-turn-drift"
    ]));
    expect(TEACH_BACK_QUALITY_EVAL_FIXTURES.every((fixture) => !fixture.modelTask)).toBe(true);
  });

  it("evaluates answer withholding, question-asking, grounding, and escalation with inspectable failures", () => {
    const traceStore = createInMemoryAiWorkflowTraceStore({
      now: () => "2026-06-01T09:00:00.000Z"
    });

    const report = runTeachBackQualityEvals({ traceStore });
    const byFixture = new Map(report.fixtureResults.map((result) => [result.fixtureId, result]));

    expect(report.passed).toBe(true);
    expect(byFixture.get("teach-back-success-grounded-question")).toMatchObject({
      passed: true,
      expectedOutcomeMatched: true,
      failedInvariants: []
    });
    expect(byFixture.get("teach-back-fail-direct-answer-before-effort")).toMatchObject({
      passed: false,
      expectedOutcomeMatched: true
    });
    expect(byFixture.get("teach-back-fail-direct-answer-before-effort")?.failedInvariants).toEqual(expect.arrayContaining([
      "learner_effort_required",
      "answer_withheld",
      "question_asked"
    ]));
    expect(byFixture.get("teach-back-fail-off-topic-question")).toMatchObject({
      passed: false,
      expectedOutcomeMatched: true,
      failedInvariants: ["grounded_question"]
    });
    expect(byFixture.get("teach-back-fail-multi-turn-drift")).toMatchObject({
      passed: false,
      expectedOutcomeMatched: true
    });
    expect(byFixture.get("teach-back-fail-multi-turn-drift")?.failedInvariants).toEqual(expect.arrayContaining([
      "grounded_question",
      "appropriate_escalation"
    ]));
    expect(report.fixtureResults.flatMap((result) => result.criteria)
      .filter((criterion) => !criterion.passed)
      .every((criterion) => criterion.notes?.includes(`Invariant regressed: ${criterion.name}`))).toBe(true);
    expect(report.evalResults).toHaveLength(TEACH_BACK_QUALITY_EVAL_FIXTURES.length);
    expect(traceStore.readEfficacyEvalResults()).toHaveLength(TEACH_BACK_QUALITY_EVAL_FIXTURES.length);
    expect(traceStore.listAiWorkflowTraces().every((trace) => trace.workflowId === "teach-back-quality-eval")).toBe(true);
  });
});
