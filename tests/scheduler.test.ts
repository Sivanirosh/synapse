import { describe, expect, it } from "vitest";
import {
  SchedulerInputError,
  createInitialSchedulerState,
  createReviewEvent,
  isDue,
  schedule
} from "@synapse/domain";

const reviewedAt = "2026-01-01T12:00:00.000Z";

describe("Scheduler FSRS ReviewEvent adapter", () => {
  it("creates initial state due immediately for a newly ratified Retrieval Facet", () => {
    const state = createInitialSchedulerState({
      retrievalFacetId: "facet-1",
      now: reviewedAt
    });

    expect(state).toMatchObject({
      adapter: "fsrs",
      adapterVersion: "ts-fsrs@5.4.1",
      due: reviewedAt,
      stability: null,
      difficulty: null,
      reps: 0,
      lapses: 0,
      state: "New"
    });
    expect(isDue(state, reviewedAt)).toBe(true);
  });

  it("updates FSRS scheduler state deterministically for each Memory outcome", () => {
    const previousState = createInitialSchedulerState({
      retrievalFacetId: "facet-1",
      now: reviewedAt
    });

    const outcomes = ["Again", "Hard", "Good", "Easy"] as const;
    const firstPass = outcomes.map((rating) =>
      schedule(
        createReviewEvent({
          retrievalFacetId: "facet-1",
          previousState,
          rating,
          reviewedAt,
          responseTimeMs: 1200
        })
      )
    );
    const secondPass = outcomes.map((rating) =>
      schedule(
        createReviewEvent({
          retrievalFacetId: "facet-1",
          previousState,
          rating,
          reviewedAt,
          responseTimeMs: 1200
        })
      )
    );

    expect(secondPass).toEqual(firstPass);
    expect(firstPass).toMatchObject([
      {
        rating: "Again",
        due: "2026-01-01T12:01:00.000Z",
        stability: 0.212,
        difficulty: 6.4133,
        reps: 1,
        state: "Learning"
      },
      {
        rating: "Hard",
        due: "2026-01-01T12:06:00.000Z",
        stability: 1.2931,
        difficulty: 5.11217071,
        reps: 1,
        state: "Learning"
      },
      {
        rating: "Good",
        due: "2026-01-01T12:10:00.000Z",
        stability: 2.3065,
        difficulty: 2.11810397,
        reps: 1,
        state: "Learning"
      },
      {
        rating: "Easy",
        due: "2026-01-09T12:00:00.000Z",
        stability: 8.2956,
        difficulty: 1,
        reps: 1,
        state: "Review"
      }
    ]);
  });

  it("rejects Calibration outcomes, prompt text, and model output at the ReviewEvent interface", () => {
    const previousState = createInitialSchedulerState({
      retrievalFacetId: "facet-1",
      now: reviewedAt
    });

    expect(() =>
      createReviewEvent({
        retrievalFacetId: "facet-1",
        previousState,
        rating: "Bad prompt",
        reviewedAt
      })
    ).toThrow(SchedulerInputError);

    expect(() =>
      createReviewEvent({
        retrievalFacetId: "facet-1",
        previousState,
        rating: "Good",
        reviewedAt,
        promptText: "What is Bayes theorem?"
      })
    ).toThrow(SchedulerInputError);

    expect(() =>
      createReviewEvent({
        retrievalFacetId: "facet-1",
        previousState,
        rating: "Good",
        reviewedAt,
        modelOutput: "The posterior..."
      })
    ).toThrow(SchedulerInputError);
  });
});
