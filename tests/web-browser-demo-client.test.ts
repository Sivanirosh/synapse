import { describe, expect, it, vi } from "vitest";
import { createBrowserDemoDataClient } from "../packages/web/src/data/browserDemo";

describe("browser demo data client", () => {
  it("persists deck mutations in browser storage", async () => {
    const storage = createTestStorage();
    const client = createBrowserDemoDataClient({ storage, fetch: createModelFetch("ok") });

    const deck = await client.createDeck({ name: "Customer demo", studyLanguage: "en" });
    expect((await client.getDashboard()).contexts.map((context) => context.name)).toContain("Customer demo");

    const reloaded = createBrowserDemoDataClient({ storage, fetch: createModelFetch("ok") });
    expect((await reloaded.getDashboard()).contexts.map((context) => context.id)).toContain(deck.id);
  });

  it("stores the BYOK key only in browser state and uses it for model checks", async () => {
    const storage = createTestStorage();
    const calls: readonly { readonly url: string; readonly init: RequestInit }[] = [];
    const client = createBrowserDemoDataClient({
      storage,
      fetch: vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return jsonResponse({
          id: "chatcmpl-health",
          model: "demo-model",
          choices: [{ message: { content: "synapse-browser-ok" } }]
        });
      }) as unknown as typeof fetch
    });

    expect(await client.getModelConnection()).toMatchObject({
      source: "api",
      apiKeyConfigured: false
    });

    await client.updateModelConnection({
      source: "api",
      providerName: "openai-compatible",
      baseUrl: "https://api.example.test/v1",
      model: "demo-model",
      apiKey: "customer-key"
    });

    expect(await client.getModelConnection()).toMatchObject({
      source: "api",
      model: "demo-model",
      apiKeyConfigured: true
    });
    expect(JSON.stringify(await client.getModelConnection())).not.toContain("customer-key");

    await expect(client.checkLocalModel()).resolves.toMatchObject({
      status: "available",
      model: "demo-model"
    });
    expect(calls[0]?.url).toBe("https://api.example.test/v1/chat/completions");
    expect((calls[0]?.init.headers as Record<string, string>).authorization).toBe("Bearer customer-key");
  });

  it("generates Draft Cards with the browser model and ratifies them into Decks", async () => {
    const storage = createTestStorage();
    const client = createBrowserDemoDataClient({
      storage,
      fetch: createModelFetch(JSON.stringify({
        candidates: [
          {
            conceptLabel: "Browser BYOK",
            promptKind: "recall",
            promptText: "Where is the model API key stored in the static demo?",
            expectedRecall: "The key is entered by the customer and stored in their browser state.",
            sourceQuote: "Key stays in browser storage.",
          }
        ]
      }))
    });
    await client.updateModelConnection({ apiKey: "customer-key", model: "demo-model" });

    const deck = await client.createDeck({ name: "BYOK walkthrough", studyLanguage: "en" });
    const source = await client.addSourceToInbox(deck.id, {
      title: "Browser demo notes",
      body: "Key stays in browser storage. The static demo calls an OpenAI-compatible API directly.",
      contentType: "text/markdown"
    });
    const workspace = await client.getAuthoringWorkspace(deck.id);
    const recall = workspace.skillAssets.find((asset) => asset.promptKind === "recall")!;
    const run = await client.startAuthoringRun(deck.id, {
      sourceIds: [source.id],
      skillAssetIds: [recall.id],
      languagePolicy: workspace.defaultLanguagePolicy,
      requestedAt: "2026-06-01T12:00:00.000Z"
    });

    expect(run.candidates[0]).toMatchObject({
      status: "valid",
      conceptLabel: "Browser BYOK"
    });

    const promptText = "Where does the demo keep the API key?";
    const expectedRecall = "In browser storage.";
    await client.updateAuthoringCandidate(run.candidates[0]!.id, { promptText, expectedRecall });
    const queued = await client.sendAuthoringCandidateToRatification(run.candidates[0]!.id);
    await client.ratifyRetrievalFacet(queued.ratificationCandidateId!);
    const reopened = createBrowserDemoDataClient({ storage });
    expect((await reopened.startReviewSession(deck.id)).card.promptInstance).toMatchObject({
      promptText, expectedRecall, answerKey: { expected: expectedRecall }
    });

    expect(await client.listDeckReviewCards(deck.id)).toMatchObject({
      cards: [
        expect.objectContaining({
          conceptLabel: "Browser BYOK",
          primaryPromptFormat: "recall"
        })
      ],
      total: 1
    });
  });

  it("falls back when browser Review feedback providers reject JSON response_format", async () => {
    const storage = createTestStorage();
    const calls: Array<{ readonly body: Record<string, unknown> }> = [];
    const client = createBrowserDemoDataClient({
      storage,
      fetch: vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        calls.push({ body });
        const messages = body.messages as Array<{ readonly role: string; readonly content: string }>;
        const system = messages.find((message) => message.role === "system")?.content ?? "";

        if (system.includes("judge a flashcard answer") && body.response_format) {
          return jsonResponse(
            { error: { message: "response_format json_object is not supported for this model" } },
            { status: 400 }
          );
        }

        if (system.includes("judge a flashcard answer")) {
          return jsonResponse({
            id: "chatcmpl-feedback",
            model: "demo-model",
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    correctness: "correct",
                    feedbackText: "The response matches the expected answer.",
                    missingPieces: [],
                    misconceptionTags: [],
                    suggestedMemoryOutcome: "Good"
                  })
                }
              }
            ]
          });
        }

        return jsonResponse({
          id: "chatcmpl-authoring",
          model: "demo-model",
          choices: [
            {
              message: {
                content: JSON.stringify({
                  candidates: [
                    {
                      conceptLabel: "Browser BYOK",
                      promptKind: "recall",
                      promptText: "Where is the model API key stored in the static demo?",
                      expectedRecall: "The key is entered by the customer and stored in their browser state.",
                      sourceQuote: "Key stays in browser storage."
                    }
                  ]
                })
              }
            }
          ]
        });
      }) as unknown as typeof fetch
    });
    await client.updateModelConnection({ apiKey: "customer-key", model: "demo-model" });

    const deck = await client.createDeck({ name: "BYOK feedback", studyLanguage: "en" });
    const source = await client.addSourceToInbox(deck.id, {
      title: "Browser demo notes",
      body: "Key stays in browser storage.",
      contentType: "text/markdown"
    });
    const workspace = await client.getAuthoringWorkspace(deck.id);
    const recall = workspace.skillAssets.find((asset) => asset.promptKind === "recall")!;
    const run = await client.startAuthoringRun(deck.id, {
      sourceIds: [source.id],
      skillAssetIds: [recall.id],
      languagePolicy: workspace.defaultLanguagePolicy,
      requestedAt: "2026-06-01T12:00:00.000Z"
    });
    const queued = await client.sendAuthoringCandidateToRatification(run.candidates[0]!.id);
    await client.ratifyRetrievalFacet(queued.ratificationCandidateId!);

    const session = await client.startReviewSession(deck.id);
    const response = await client.submitLearnerResponse(session.session.id, session.card.promptInstance.id, {
      kind: "text",
      text: "The key is stored in browser state."
    });
    const job = await client.startFeedbackJob(session.session.id, response.id);
    const completed = await waitForFeedbackJob(client, job.id);

    expect(completed.feedbackJob.status).toBe("completed");
    expect(completed.verdict).toMatchObject({
      correctness: "correct",
      feedbackText: "The response matches the expected answer."
    });
    const feedbackCalls = calls.filter((call) =>
      JSON.stringify(call.body.messages).includes("judge a flashcard answer")
    );
    expect(feedbackCalls.map((call) => Boolean(call.body.response_format))).toEqual([true, false]);
  });
});

function createTestStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear() {
      items.clear();
    },
    getItem(key: string) {
      return items.get(key) ?? null;
    },
    key(index: number) {
      return [...items.keys()][index] ?? null;
    },
    removeItem(key: string) {
      items.delete(key);
    },
    setItem(key: string, value: string) {
      items.set(key, value);
    }
  };
}

function createModelFetch(content: string): typeof fetch {
  return vi.fn(async () => jsonResponse({
    id: "chatcmpl-demo",
    model: "demo-model",
    choices: [{ message: { content } }]
  })) as unknown as typeof fetch;
}

async function waitForFeedbackJob(
  client: ReturnType<typeof createBrowserDemoDataClient>,
  jobId: string
) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const snapshot = await client.getFeedbackJob(jobId);
    if (snapshot.feedbackJob.status !== "pending") return snapshot;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return client.getFeedbackJob(jobId);
}

function jsonResponse(payload: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...init.headers }
  });
}
