import { describe, expect, it } from "vitest";
import {
  createDeterministicAgentRuntime,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  createModelBackedAgentRuntime,
  createStudyCommitToolRegistry
} from "@synapse/adapters";
import { continueChatApprovalRoute, createChatTurnRoute } from "@synapse/server";

function createGroundedStudyContext() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Mechanics",
    mode: "personal",
    studyLanguage: "en"
  });
  const inboxEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/plain",
    body: "Impulse is force multiplied by time."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: inboxEntry.id
  });

  return { store, context, source: normalized.source! };
}

describe("Study Context Chat route", () => {
  it("grounds a learner turn through Read tools, Proposal tools, and pending approval requests", async () => {
    const { store, context, source } = createGroundedStudyContext();
    const agentRuntime = createDeterministicAgentRuntime({
      startEvents: [
        { type: "output", text: "I found the active Study Context and source grounding." },
        {
          type: "tool-request",
          toolCallId: "read_1",
          toolName: "studyContext.read",
          arguments: {}
        },
        {
          type: "tool-request",
          toolCallId: "proposal_1",
          toolName: "retrievalFacet.propose",
          arguments: {
            conceptSeed: "Impulse",
            expectedRecall: "Impulse is force multiplied by time.",
            sourceAnchorIds: [source.id]
          }
        },
        {
          type: "approval-request",
          approval: {
            id: "approval_1",
            requiredFor: "ratification",
            toolCallId: "commit_1",
            toolName: "retrievalFacet.ratify",
            proposedAction: "Ratify the proposed Impulse Retrieval Facet",
            arguments: { candidateId: "pending-from-proposal" }
          }
        }
      ]
    });

    const response = await createChatTurnRoute({
      agentRuntime,
      toolRegistry: createStudyCommitToolRegistry(store),
      studyContextId: context.id,
      body: {
        userTurn: "Help me make this reviewable.",
        now: "2026-01-02T08:30:00.000Z"
      }
    });

    expect(response.status).toBe(200);
    expect(response.body.events.map((event) => event.kind)).toEqual([
      "grounded-response",
      "tool-result",
      "proposal",
      "approval-request"
    ]);
    expect(response.body.events[1]).toMatchObject({
      kind: "tool-result",
      toolName: "studyContext.read",
      mutationClass: "read"
    });
    expect(response.body.events[2]).toMatchObject({
      kind: "proposal",
      toolName: "retrievalFacet.propose",
      mutationClass: "proposal",
      result: {
        proposal: {
          scheduled: false,
          requiresRatification: true
        }
      }
    });
    expect(response.body.events[3]).toMatchObject({
      kind: "approval-request",
      approval: {
        id: "approval_1",
        toolName: "retrievalFacet.ratify"
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed"
    ]);
    expect(agentRuntime.getCheckpoint({ threadId: response.body.threadId })).not.toHaveProperty("learningEvents");
  });

  it("delegates study-context direct-answer requests to the Learning Copilot Pedagogy loop", async () => {
    const { store, context, source } = createGroundedStudyContext();
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Impulse"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Impulse is force multiplied by time.",
      sourceAnchorIds: [source.id]
    });
    store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt: "2026-01-02T08:30:00.000Z"
    });
    const review = store.startReviewSession({
      studyContextId: context.id,
      now: "2026-01-02T08:30:00.000Z"
    });

    const response = await createChatTurnRoute({
      agentRuntime: createDeterministicAgentRuntime(),
      toolRegistry: createStudyCommitToolRegistry(store),
      store,
      modelGateway: createDeterministicModelGateway({
        text: JSON.stringify({
          move: "hint",
          message: "Think about how force accumulates over a time interval."
        })
      }),
      studyContextId: context.id,
      body: {
        userTurn: "Just tell me the answer.",
        mode: "tutor",
        sessionId: review.session.id,
        now: "2026-01-02T08:31:00.000Z"
      }
    });

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([
      expect.objectContaining({
        kind: "tutor-turn",
        move: "hint",
        message: "Think about how force accumulates over a time interval."
      })
    ]);
    expect(store.readLearningEvents().map((event) => event.type)).toContain("EfficacyEvidenceRecorded");
  });

  it("resumes approval decisions through the chat approval route", async () => {
    const { store, context, source } = createGroundedStudyContext();
    store.promoteSourceToAuthority({ sourceId: source.id });
    const concept = store.createConcept({ studyContextId: context.id, seed: "Impulse" });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Impulse is force multiplied by time.",
      sourceAnchorIds: [source.id]
    });
    const agentRuntime = createModelBackedAgentRuntime({
      store,
      toolRegistry: createStudyCommitToolRegistry(store),
      modelGateway: createDeterministicModelGateway({
        chunks: [
          {
            type: "tool-call",
            toolName: "retrievalFacet.ratify",
            argumentsJson: JSON.stringify({ candidateId: candidate.id })
          },
          { type: "finish", finishReason: "tool-calls" }
        ]
      }),
      now: () => "2026-01-02T08:30:00.000Z"
    });
    const started = await createChatTurnRoute({
      agentRuntime,
      toolRegistry: createStudyCommitToolRegistry(store),
      studyContextId: context.id,
      body: {
        userTurn: "Ratify this.",
        now: "2026-01-02T08:30:00.000Z"
      }
    });
    const approval = started.body.events.find((event) => event.kind === "approval-request")!;

    const resumed = await continueChatApprovalRoute({
      agentRuntime,
      toolRegistry: createStudyCommitToolRegistry(store),
      body: {
        threadId: started.body.threadId,
        checkpointId: started.body.checkpointId,
        approvalRequestId: approval.approval.id,
        approved: true,
        decidedAt: "2026-01-02T08:31:00.000Z"
      }
    });

    expect(resumed.status).toBe(200);
    expect(resumed.body.events).toEqual([
      expect.objectContaining({
        kind: "tool-result",
        toolName: "retrievalFacet.ratify",
        result: expect.objectContaining({
          mutationClass: "commit"
        })
      })
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
  });
});
