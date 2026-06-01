import { afterEach, describe, expect, it, vi } from "vitest";
import { createHttpDataClient } from "../packages/web/src/data/http.ts";

describe("web data client Deck lifecycle", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls the public Study Context Deck lifecycle routes", async () => {
    const calls: readonly { readonly url: string; readonly init: RequestInit }[] = [];
    const responses = new Map<string, unknown>([
      ["POST http://127.0.0.1:4184/api/study-contexts", {
        deck: {
          id: "deck-1",
          name: "Bayes revision",
          mode: "personal",
          studyLanguage: "en",
          status: "active",
          sourceCount: 0,
          cardCount: 0,
          dueCount: 0,
          due: 0,
          facets: 0,
          retention: 0
        }
      }],
      ["PATCH http://127.0.0.1:4184/api/study-contexts/deck-1", {
        deck: {
          id: "deck-1",
          name: "Bayes exam prep",
          mode: "personal",
          studyLanguage: "en",
          status: "active",
          sourceCount: 0,
          cardCount: 0,
          dueCount: 0,
          due: 0,
          facets: 0,
          retention: 0
        }
      }],
      ["POST http://127.0.0.1:4184/api/study-contexts/deck-1/archive", {
        deck: {
          id: "deck-1",
          name: "Bayes exam prep",
          mode: "personal",
          studyLanguage: "en",
          status: "archived",
          sourceCount: 0,
          cardCount: 0,
          dueCount: 0,
          due: 0,
          facets: 0,
          retention: 0
        }
      }],
      ["GET http://127.0.0.1:4184/api/decks/deck-1/review-cards?q=bayes&promptFormat=recall&due=due&sort=concept", {
        deck: {
          id: "deck-1",
          name: "Bayes exam prep",
          mode: "personal",
          studyLanguage: "en",
          status: "active",
          sourceCount: 1,
          cardCount: 1,
          dueCount: 1,
          due: 1,
          facets: 1,
          retention: 0
        },
        cards: [
          {
            id: "card-1",
            deckId: "deck-1",
            conceptId: "concept-1",
            conceptLabel: "Bayes theorem",
            promptFormats: ["recall"],
            primaryPromptFormat: "recall",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKeySummary: "Posterior is proportional to likelihood times prior.",
            sourceAnchorIds: ["source-1"],
            scheduler: {
              state: "New",
              due: "2026-05-31T12:00:00.000Z",
              reps: 0,
              lapses: 0,
              stability: null,
              difficulty: null
            },
            ratifiedAt: "2026-05-31T12:00:00.000Z"
          }
        ],
        total: 1,
        query: {
          q: "bayes",
          promptFormat: "recall",
          due: "due",
          sort: "concept"
        }
      }],
      ["GET http://127.0.0.1:4184/api/review-cards/card-1", {
        card: {
          id: "card-1",
          deckId: "deck-1",
          conceptId: "concept-1",
          conceptLabel: "Bayes theorem",
          promptFormats: ["recall"],
          primaryPromptFormat: "recall",
          expectedRecall: "Posterior is proportional to likelihood times prior.",
          answerKeySummary: "Posterior is proportional to likelihood times prior.",
          sourceAnchorIds: ["source-1"],
          scheduler: {
            state: "New",
            due: "2026-05-31T12:00:00.000Z",
            reps: 0,
            lapses: 0,
            stability: null,
            difficulty: null
          },
          ratifiedAt: "2026-05-31T12:00:00.000Z"
        }
      }]
    ]);

    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      const payload = responses.get(`${init.method ?? "GET"} ${url}`);
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }));

    const client = createHttpDataClient("http://127.0.0.1:4184/api");

    await expect(client.createDeck({ name: "Bayes revision", studyLanguage: "en" })).resolves.toMatchObject({
      id: "deck-1",
      name: "Bayes revision"
    });
    await expect(client.renameDeck("deck-1", "Bayes exam prep")).resolves.toMatchObject({
      id: "deck-1",
      name: "Bayes exam prep"
    });
    await expect(client.archiveDeck("deck-1")).resolves.toMatchObject({
      id: "deck-1",
      status: "archived"
    });
    await expect(client.listDeckReviewCards("deck-1", {
      q: "bayes",
      promptFormat: "recall",
      due: "due",
      sort: "concept"
    })).resolves.toMatchObject({
      cards: [
        expect.objectContaining({
          id: "card-1",
          conceptLabel: "Bayes theorem"
        })
      ],
      total: 1
    });
    await expect(client.getReviewCard("card-1")).resolves.toMatchObject({
      id: "card-1",
      deckId: "deck-1"
    });

    expect(calls.map((call) => `${call.init.method} ${call.url}`)).toEqual([
      "POST http://127.0.0.1:4184/api/study-contexts",
      "PATCH http://127.0.0.1:4184/api/study-contexts/deck-1",
      "POST http://127.0.0.1:4184/api/study-contexts/deck-1/archive",
      "GET http://127.0.0.1:4184/api/decks/deck-1/review-cards?q=bayes&promptFormat=recall&due=due&sort=concept",
      "GET http://127.0.0.1:4184/api/review-cards/card-1"
    ]);
  });
});
