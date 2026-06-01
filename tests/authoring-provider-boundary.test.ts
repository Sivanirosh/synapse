import { describe, expect, it } from "vitest";
import type { AuthoringRecipeProvider } from "@synapse/domain";
import {
  AuthoringRecipeProviderError,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  createNativeAuthoringRecipeProvider,
  listAuthoringRecipeProviderCapabilities,
  runAuthoringRecipeProvider
} from "@synapse/adapters";

function createAuthoringSource() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const inboxEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/markdown",
    body: "# Bayes\n\nPosterior is proportional to likelihood times prior."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: inboxEntry.id
  });

  return { store, context, source: normalized.source!, chunks: normalized.chunks };
}

describe("Authoring Recipe Provider boundary", () => {
  it("keeps the native provider available when no external providers are installed", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const quote = {
      sourceId: source.id,
      sourceChunkId: chunks[0]!.id,
      quote: "Posterior is proportional to likelihood times prior."
    };
    const nativeProvider = createNativeAuthoringRecipeProvider({
      store,
      modelGateway: createDeterministicModelGateway({
        id: "native-provider-model-1",
        model: "local-authoring",
        text: JSON.stringify({
          candidates: [
	            {
	              conceptLabel: "Bayes theorem",
	              promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
	              expectedRecall: "Posterior is proportional to likelihood times prior.",
	              answerKey: {
	                expected: "Posterior is proportional to likelihood times prior.",
	                sourceQuotes: [quote]
	              },
	              promptFormatPolicy: {
	                primary: "recall",
	                alternates: [],
	                recall: {
	                  promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
	                }
	              },
	              sourceAnchorIds: [source.id],
	              sourceChunkIds: [chunks[0]!.id],
	              sourceQuotes: [quote]
	            }
          ]
        })
      })
    });

    expect(listAuthoringRecipeProviderCapabilities()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "native.synapse-authoring",
          availability: { status: "available" },
          license: expect.objectContaining({ strongerCopyleft: false })
        })
      ])
    );

    await expect(
      runAuthoringRecipeProvider(nativeProvider, {
        studyContextId: context.id,
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:30:00.000Z"
      })
    ).resolves.toMatchObject({
      providerId: "native.synapse-authoring",
      candidates: [expect.objectContaining({ status: "valid" })]
    });
  });

  it("blocks stronger-copyleft optional providers by policy", async () => {
    const blockedProvider: AuthoringRecipeProvider = {
      capability: {
        id: "external.blocked-provider",
        title: "Blocked provider",
        execution: "local",
        supportedContentTypes: ["text/markdown"],
        promptFormats: ["recall"],
        license: {
          spdx: "AGPL-3.0-only",
          strongerCopyleft: true,
          implementationRequired: true,
          note: "Not allowed in Synapse core."
        },
        availability: { status: "available" }
      },
      async generate() {
        throw new Error("Blocked provider should not run");
      }
    };

    expect(listAuthoringRecipeProviderCapabilities([blockedProvider])[1]).toMatchObject({
      availability: {
        status: "blocked_by_policy"
      }
    });

    await expect(
      runAuthoringRecipeProvider(blockedProvider, {
        studyContextId: "ctx",
        sourceIds: ["source"],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:30:00.000Z"
      })
    ).rejects.toEqual(expect.objectContaining({ code: "provider_license_blocked" }));
  });

  it("rejects invalid optional provider output before Ratification", async () => {
    const invalidProvider: AuthoringRecipeProvider = {
      capability: {
        id: "external.invalid-provider",
        title: "Invalid provider",
        execution: "local",
        supportedContentTypes: ["text/markdown"],
        promptFormats: ["recall"],
        license: {
          spdx: "MIT",
          strongerCopyleft: false,
          implementationRequired: false,
          note: "Fake test provider."
        },
        availability: { status: "available" }
      },
      async generate() {
        return {
          providerId: "external.other-provider",
          candidates: []
        } as never;
      }
    };

    await expect(
      runAuthoringRecipeProvider(invalidProvider, {
        studyContextId: "ctx",
        sourceIds: ["source"],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:30:00.000Z"
      })
    ).rejects.toBeInstanceOf(AuthoringRecipeProviderError);

    await expect(
      runAuthoringRecipeProvider(invalidProvider, {
        studyContextId: "ctx",
        sourceIds: ["source"],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:30:00.000Z"
      })
    ).rejects.toEqual(expect.objectContaining({ code: "provider_output_invalid" }));
  });
});
