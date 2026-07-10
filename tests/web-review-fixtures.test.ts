import { describe, expect, it } from "vitest";
import type { PromptInstance } from "@synapse/contracts";
import { fixtureDataClient as dataClient } from "../packages/web/src/data/fixtures";

describe("web review contract fixtures", () => {
  it("covers recall, cloze, and choice prompt instances without importing learning truth", () => {
    const queue = dataClient.getReviewQueue("ctx-bayes");
    const promptKinds = queue.map((card) => card.promptInstance.promptKind);

    expect(promptKinds).toContain("recall");
    expect(promptKinds).toContain("cloze");
    expect(promptKinds).toContain("choice");

    for (const card of queue) {
      expect(card.promptInstance.answerKey.expected.length).toBeGreaterThan(0);
      expect(JSON.stringify(card.promptInstance)).not.toContain("stability");
      expect(JSON.stringify(card.promptInstance)).not.toContain("difficulty");
    }
  });

  it("exposes feedback states needed by the Review UI", () => {
    const queue = dataClient.getReviewQueue("ctx-bayes");
    const states = queue.map((card) => card.feedbackScenario.result);

    expect(states).toContain("failed");
    expect(states).toContain("completed");
    expect(states).toContain("late");
  });

  it("keeps each prompt format structurally complete", () => {
    const queue = dataClient.getReviewQueue("ctx-bayes");

    expect(queue.find(isCloze)?.promptInstance.cloze.spans.length).toBeGreaterThan(0);
    expect(queue.find(isChoice)?.promptInstance.choices.some((choice) => choice.isCorrect)).toBe(true);
  });
});

function isCloze(
  card: { readonly promptInstance: PromptInstance }
): card is { readonly promptInstance: Extract<PromptInstance, { readonly promptKind: "cloze" }> } {
  return card.promptInstance.promptKind === "cloze";
}

function isChoice(
  card: { readonly promptInstance: PromptInstance }
): card is { readonly promptInstance: Extract<PromptInstance, { readonly promptKind: "choice" }> } {
  return card.promptInstance.promptKind === "choice";
}
