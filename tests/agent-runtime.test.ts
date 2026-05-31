import { describe, expect, it } from "vitest";
import { createDeterministicAgentRuntime } from "@synapse/adapters";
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
});
