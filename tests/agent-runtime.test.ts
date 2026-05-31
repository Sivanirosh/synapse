import { describe, expect, it } from "vitest";
import {
  createDeterministicAgentRuntime,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  createModelBackedAgentRuntime,
  createStudyCommitToolRegistry
} from "@synapse/adapters";
import type { AgentRuntimeStartInput } from "@synapse/domain/agent-runtime";

describe("Agent Runtime seam", () => {
  it("starts a deterministic workflow with runtime events and a checkpoint", async () => {
    const runtime = createDeterministicAgentRuntime({
      startEvents: [
        { type: "output", text: "I will inspect the current Study Context first." },
        {
          type: "tool-request",
          toolCallId: "tool_call_1",
          toolName: "studyContext.read",
          arguments: { studyContextId: "ctx-1" }
        },
        { type: "interrupt", reason: "Waiting for tool result", resumable: true },
        {
          type: "approval-request",
          approval: {
            id: "approval_1",
            requiredFor: "commit-tool",
            toolCallId: "tool_call_2",
            toolName: "retrievalFacet.ratify",
            proposedAction: "Ratify candidate facet candidate-1",
            arguments: { candidateId: "candidate-1" }
          }
        }
      ]
    });
    const input: AgentRuntimeStartInput = {
      workflowId: "chat-grounded-answer",
      studyContextId: "ctx-1",
      userTurn: "Help me review the next weak idea.",
      metadata: { locale: "en" }
    };

    const result = await runtime.startWorkflow(input);
    const checkpoint = runtime.getCheckpoint({ threadId: result.threadId });

    expect(result.status).toBe("waiting-for-approval");
    expect(result.threadId).toMatch(/^thread_/);
    expect(result.checkpointId).toMatch(/^checkpoint_/);
    expect(result.events.map((event) => event.type)).toEqual([
      "output",
      "tool-request",
      "interrupt",
      "approval-request"
    ]);
    expect(result.events[0]).toMatchObject({
      type: "output",
      text: "I will inspect the current Study Context first."
    });
    expect(result.events[1]).toMatchObject({
      type: "tool-request",
      toolName: "studyContext.read",
      arguments: { studyContextId: "ctx-1" }
    });
    expect(result.events[3]).toMatchObject({
      type: "approval-request",
      approval: {
        requiredFor: "commit-tool",
        toolName: "retrievalFacet.ratify"
      }
    });
    expect(checkpoint).toMatchObject({
      threadId: result.threadId,
      checkpointId: result.checkpointId,
      workflowId: "chat-grounded-answer",
      studyContextId: "ctx-1",
      userTurn: "Help me review the next weak idea."
    });
  });

  it("resumes a checkpoint without treating thread memory as durable Study memory", async () => {
    const runtime = createDeterministicAgentRuntime({
      startEvents: [{ type: "interrupt", reason: "Need learner approval", resumable: true }],
      continueEvents: [{ type: "output", text: "Approval rejected; no durable action was taken." }]
    });

    const started = await runtime.startWorkflow({
      workflowId: "commit-approval",
      studyContextId: "ctx-1",
      userTurn: "Ratify this candidate."
    });
    const resumed = await runtime.continueWorkflow({
      threadId: started.threadId,
      checkpointId: started.checkpointId,
      resume: {
        type: "approval-decision",
        approvalRequestId: "approval_1",
        approved: false,
        reason: "Expected answer is too broad"
      }
    });
    const checkpoint = runtime.getCheckpoint({ threadId: started.threadId });

    expect(started.status).toBe("interrupted");
    expect(resumed.status).toBe("completed");
    expect(resumed.threadId).toBe(started.threadId);
    expect(resumed.checkpointId).not.toBe(started.checkpointId);
    expect(resumed.events).toEqual([
      expect.objectContaining({
        type: "output",
        text: "Approval rejected; no durable action was taken."
      })
    ]);
    expect(checkpoint).toMatchObject({
      threadId: started.threadId,
      checkpointId: resumed.checkpointId,
      workflowId: "commit-approval",
      status: "completed"
    });
    expect(checkpoint).not.toHaveProperty("schedulerState");
    expect(checkpoint).not.toHaveProperty("learningEvents");
    expect(checkpoint).not.toHaveProperty("retrievalFacets");
  });

  it("executes model-requested Read and Proposal tools inside Agent Runtime", async () => {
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
    const source = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id }).source!;
    store.promoteSourceToAuthority({ sourceId: source.id });
    const runtime = createModelBackedAgentRuntime({
      store,
      modelGateway: createDeterministicModelGateway({
        text: "I will ground this in your source.",
        chunks: [
          { type: "text-delta", text: "I will ground this in your source." },
          {
            type: "tool-call",
            toolName: "sourceContext.read",
            argumentsJson: "{}"
          },
          {
            type: "tool-call",
            toolName: "retrievalFacet.propose",
            argumentsJson: JSON.stringify({
              conceptSeed: "Impulse",
              expectedRecall: "Impulse is force multiplied by time.",
              sourceAnchorIds: [source.id]
            })
          },
          { type: "finish", finishReason: "tool-calls" }
        ]
      }),
      toolRegistry: createStudyCommitToolRegistry(store),
      now: () => "2026-01-02T08:30:00.000Z"
    });

    const result = await runtime.startWorkflow({
      workflowId: "study-context-chat",
      studyContextId: context.id,
      userTurn: "Make this reviewable."
    });

    expect(result.events.map((event) => event.type)).toEqual(["output", "tool-result", "tool-result"]);
    expect(result.events[1]).toMatchObject({
      type: "tool-result",
      toolName: "sourceContext.read",
      mutationClass: "read"
    });
    expect(result.events[2]).toMatchObject({
      type: "tool-result",
      toolName: "retrievalFacet.propose",
      mutationClass: "proposal",
      result: {
        proposal: {
          scheduled: false,
          requiresRatification: true
        }
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });

  it("pauses model-requested Commit tools until an approval decision resumes the checkpoint", async () => {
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
    const source = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id }).source!;
    store.promoteSourceToAuthority({ sourceId: source.id });
    const concept = store.createConcept({ studyContextId: context.id, seed: "Impulse" });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Impulse is force multiplied by time.",
      sourceAnchorIds: [source.id]
    });
    const runtime = createModelBackedAgentRuntime({
      store,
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
      toolRegistry: createStudyCommitToolRegistry(store),
      now: () => "2026-01-02T08:30:00.000Z"
    });

    const started = await runtime.startWorkflow({
      workflowId: "study-context-chat",
      studyContextId: context.id,
      userTurn: "Schedule this now."
    });

    expect(started.status).toBe("waiting-for-approval");
    expect(started.events).toEqual([
      expect.objectContaining({
        type: "approval-request",
        approval: expect.objectContaining({
          toolName: "retrievalFacet.ratify"
        })
      })
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);

    const approvalId = started.events.find((event) => event.type === "approval-request")!.approval.id;
    const denied = await runtime.continueWorkflow({
      threadId: started.threadId,
      checkpointId: started.checkpointId,
      resume: {
        type: "approval-decision",
        approvalRequestId: approvalId,
        approved: false,
        reason: "Review first"
      }
    });

    expect(denied.events).toEqual([
      expect.objectContaining({
        type: "output",
        text: "Approval denied; no durable action was taken. Reason: Review first"
      })
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);

    const restarted = await runtime.startWorkflow({
      workflowId: "study-context-chat",
      studyContextId: context.id,
      userTurn: "I approve scheduling this now."
    });
    const approvalId2 = restarted.events.find((event) => event.type === "approval-request")!.approval.id;
    const approved = await runtime.continueWorkflow({
      threadId: restarted.threadId,
      checkpointId: restarted.checkpointId,
      resume: {
        type: "approval-decision",
        approvalRequestId: approvalId2,
        approved: true,
        decidedAt: "2026-01-02T08:31:00.000Z"
      }
    });

    expect(approved.events).toEqual([
      expect.objectContaining({
        type: "tool-result",
        toolName: "retrievalFacet.ratify",
        mutationClass: "commit"
      })
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
  });
});
