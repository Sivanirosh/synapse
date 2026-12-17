import { describe, expect, it } from "vitest";
import { dataClient } from "../packages/web/src/data/fixtures";

describe("web authoring contract fixtures", () => {
  it("exposes source inbox material, versioned skills, and native authoring results", () => {
    const workspace = dataClient.getAuthoringWorkspace("ctx-bayes");

    expect(workspace.sources).toEqual(
      expect.arrayContaining([expect.objectContaining({ status: "normalized", classification: "Authority Set" })])
    );
    expect(workspace.skillAssets.map((asset) => asset.promptKind)).toEqual(
      expect.arrayContaining(["recall", "cloze", "choice"])
    );

    const preview = dataClient.previewAuthoringRun("ctx-bayes", {
      sourceIds: [workspace.sources[0]!.id],
      skillAssetIds: workspace.skillAssets.map((asset) => asset.id),
      languagePolicy: workspace.defaultLanguagePolicy
    });
    expect(preview).toMatchObject({
      sourceChunkCount: 1,
      languagePolicy: {
        sourceLanguage: "en",
        outputLanguage: "en"
      }
    });

    const result = dataClient.startAuthoringRun("ctx-bayes", {
      sourceIds: [workspace.sources[0]!.id],
      skillAssetIds: workspace.skillAssets.map((asset) => asset.id),
      languagePolicy: workspace.defaultLanguagePolicy,
      requestedAt: "2026-05-31T12:30:00.000Z"
    });

    expect(result.candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: "valid", promptFormatPolicy: expect.objectContaining({ primary: "recall" }) }),
        expect.objectContaining({ status: "valid", promptFormatPolicy: expect.objectContaining({ primary: "cloze" }) }),
        expect.objectContaining({ status: "valid", promptFormatPolicy: expect.objectContaining({ primary: "choice" }) }),
        expect.objectContaining({
          status: "rejected",
          validationIssues: expect.arrayContaining([
            expect.objectContaining({ code: "choice_distractor_rationale_required" })
          ])
        })
      ])
    );
    expect(JSON.stringify(result)).not.toContain("schedulerState");

    const rejected = result.candidates.find(candidate => candidate.status === "rejected")!;
    const policy = rejected.promptFormatPolicy!;
    const repaired = dataClient.updateAuthoringCandidate(rejected.id, {
      promptFormatPolicy: {
        ...policy,
        choice: { options: policy.choice!.options.map(option => option.isCorrect ? option : { ...option, rationale: "The direction is reversed." }) }
      }
    });
    expect(repaired).toMatchObject({ status: "valid", validationIssues: [] });

    const discarded = dataClient.discardAuthoringCandidate(result.candidates[1]!.id);
    expect(discarded).toMatchObject({ status: "discarded" });
    expect(dataClient.getAuthoringWorkspace("ctx-bayes").latestRun?.candidates[1]).toEqual(discarded);

    const promptText = "How does Bayes' theorem update the prior?";
    dataClient.updateAuthoringCandidate(result.candidates[0]!.id, { promptText });
    const queued = dataClient.sendAuthoringCandidateToRatification(result.candidates[0]!.id);
    expect(queued).toMatchObject({ promptText, promptFormatPolicy: { recall: { promptText } } });
    expect(dataClient.sendAuthoringCandidateToRatification(result.candidates[0]!.id)).toEqual(queued);
    expect(dataClient.getAuthoringWorkspace("ctx-bayes").latestRun?.candidates[0]).toEqual(queued);
  });
});
