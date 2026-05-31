import { describe, expect, it } from "vitest";
import {
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  nextTutorTurn
} from "@synapse/adapters";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

describe("Open Learner Model", () => {
  it("returns an empty model for an empty Study Context", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Empty",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(
      store.getOpenLearnerModel({
        studyContextId: context.id,
        now: ratifiedAt
      })
    ).toEqual({
      studyContextId: context.id,
      concepts: []
    });
  });

  it("represents candidate-only Concepts without scheduler-backed mastery", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: []
    });

    expect(
      store.getOpenLearnerModel({
        studyContextId: context.id,
        now: ratifiedAt
      }).concepts
    ).toEqual([
      expect.objectContaining({
        conceptId: concept.id,
        label: "Bayes theorem",
        ratifiedFacetCount: 0,
        candidateOnlyCount: 1,
        schedulerBacked: false,
        masteryScore: null,
        predictedRetrievability: {
          average: 0,
          facets: []
        }
      })
    ]);
  });

  it("exposes Concept mastery with evidence traces from memory, calibration, efficacy, and scope signals", async () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: []
    });
    store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt
    });

    const calibrationSession = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });
    store.submitCalibrationOutcome({
      sessionId: calibrationSession.session.id,
      promptInstanceId: calibrationSession.promptInstance.id,
      outcome: "Not what I meant",
      recordedAt: "2026-01-02T08:31:00.000Z"
    });

    const memorySession = store.startReviewSession({
      studyContextId: context.id,
      now: "2026-01-02T08:31:30.000Z"
    });
    await nextTutorTurn({
      store,
      modelGateway: createDeterministicModelGateway({
        text: JSON.stringify({
          move: "hint",
          message: "Focus on how the prior changes."
        })
      }),
      activePromptContext: store.getActivePromptContext(memorySession.session.id),
      learnerRequest: "Give me the answer.",
      requestedAt: "2026-01-02T08:31:30.000Z"
    });
    store.submitMemoryOutcome({
      sessionId: memorySession.session.id,
      promptInstanceId: memorySession.promptInstance.id,
      rating: "Good",
      reviewedAt: "2026-01-02T08:32:00.000Z"
    });

    const conceptModel = store.getOpenLearnerModel({
      studyContextId: context.id,
      now: "2026-01-03T08:32:00.000Z"
    }).concepts[0]!;

    expect(conceptModel).toMatchObject({
      conceptId: concept.id,
      ratifiedFacetCount: 1,
      candidateOnlyCount: 0,
      schedulerBacked: true,
      observedRetention: {
        remembered: 1,
        total: 1,
        rate: 1
      },
      calibrationBurden: {
        calibrationOutcomes: 1
      },
      efficacyEvidenceCounts: {
        hint: 1,
        socratic_question: 0,
        worked_example: 0,
        answer_reveal: 0
      }
    });
    expect(conceptModel.masteryScore).toBeGreaterThan(0);
    expect(conceptModel.evidenceTraceIds.memory).toHaveLength(1);
    expect(conceptModel.evidenceTraceIds.calibration).toHaveLength(1);
    expect(conceptModel.evidenceTraceIds.efficacy).toHaveLength(1);
    expect(conceptModel.evidenceTraceIds.scopeConfidence).toHaveLength(1);
  });

  it("rebuilds deterministic Open Learner Model projections", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    const input = {
      studyContextId: context.id,
      now: ratifiedAt
    };

    expect(store.rebuildOpenLearnerModel(input)).toEqual(store.getOpenLearnerModel(input));
  });
});
