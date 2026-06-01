import { describe, expect, it } from "vitest";
import { toLearnerFacingText } from "../packages/web/src/components/InlineMessageText";
import { classifyRecovery, recoveryCopy } from "../packages/web/src/data/recovery";

describe("production UX recovery copy", () => {
  it("maps API failures to learner-facing runtime recovery", () => {
    const kind = classifyRecovery({
      area: "dashboard",
      message: "Failed to fetch"
    });

    expect(kind).toBe("api_unavailable");
    expect(recoveryCopy(kind)).toMatchObject({
      title: "Synapse cannot reach your local app runtime.",
      actions: expect.arrayContaining(["Retry", "Open Settings"])
    });
  });

  it("maps Local Model failures without implying cards were created", () => {
    const kind = classifyRecovery({
      area: "authoring",
      message: "Ollama connection refused"
    });

    expect(kind).toBe("model_unavailable");
    expect(recoveryCopy(kind).body).toContain("keep adding Sources");
    expect(recoveryCopy(kind).developerHint).toContain("configured provider");
  });

  it("maps generation failures to retryable Draft Card recovery", () => {
    const kind = classifyRecovery({
      area: "authoring",
      message: "authoring_pipeline_failed"
    });

    expect(kind).toBe("generation_failed");
    expect(recoveryCopy(kind).title).toBe("Draft Cards were not generated.");
    expect(recoveryCopy(kind).developerHint).toContain("persisted Authoring candidates");
  });

  it("maps feedback failures to manual memory rating recovery", () => {
    const kind = classifyRecovery({
      area: "feedback",
      message: "feedback_start_failed: local model unavailable"
    });

    expect(kind).toBe("feedback_failed");
    expect(recoveryCopy(kind).body).toContain("Rate the Review Card from memory");
  });

  it("maps invalid Source failures to edit-and-retry recovery", () => {
    const kind = classifyRecovery({
      area: "source",
      message: "Source chunk is oversized"
    });

    expect(kind).toBe("source_invalid");
    expect(recoveryCopy(kind).actions).toEqual(["Edit Source", "Try again"]);
  });

  it("maps Ratification failures to approval recovery with no scheduling claim", () => {
    const kind = classifyRecovery({
      area: "ratification",
      message: "ratification_failed: permission_denied"
    });

    expect(kind).toBe("permission_denied");
    expect(recoveryCopy("ratification_failed").body).toContain("Nothing was scheduled");
    expect(recoveryCopy("ratification_failed").developerHint).toContain("no Scheduler state");
  });

  it("converts implementation terms in assistant text before display", () => {
    expect(
      toLearnerFacingText("I can read this Study Context and send a Retrieval Facet to Ratification, not the Scheduler.")
    ).toBe("I can read this Deck and send a Review Card to approval, not the schedule.");
  });
});
