import { describe, expect, it } from "vitest";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

describe("Review Card Deck Library routes", () => {
  it("lists searchable Review Cards for a Deck and opens card detail", async () => {
    const api = createSynapseLocalApi({
      databasePath: ":memory:",
      seedDemoData: false,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      now: "2026-05-31T12:00:00.000Z"
    });
    const seeded = seedReviewCard(api);

    const decks = await getJson<{ readonly decks: readonly { readonly id: string; readonly cardCount: number }[] }>(api, "/api/decks");
    expect(decks.decks).toEqual([
      expect.objectContaining({
        id: seeded.deckId,
        cardCount: 1
      })
    ]);

    const list = await getJson<{
      readonly deck: { readonly id: string };
      readonly cards: readonly {
        readonly id: string;
        readonly conceptLabel: string;
        readonly promptFormats: readonly string[];
        readonly answerKeySummary: string;
        readonly sourceAnchorIds: readonly string[];
        readonly scheduler: { readonly state: string; readonly reps: number };
      }[];
      readonly total: number;
    }>(api, `/api/decks/${seeded.deckId}/review-cards?q=posterior&promptFormat=choice&due=due&sort=concept`);

    expect(list.deck.id).toBe(seeded.deckId);
    expect(list.total).toBe(1);
    expect(list.cards).toEqual([
      expect.objectContaining({
        id: seeded.reviewCardId,
        conceptLabel: "Bayes theorem",
        promptFormats: ["recall", "choice"],
        answerKeySummary: "Posterior is proportional to likelihood times prior.",
        sourceAnchorIds: [seeded.sourceId],
        scheduler: expect.objectContaining({
          state: "New",
          reps: 0
        })
      })
    ]);

    const noMatches = await getJson<{ readonly cards: readonly unknown[]; readonly total: number }>(
      api,
      `/api/decks/${seeded.deckId}/review-cards?q=conditional`
    );
    expect(noMatches.cards).toEqual([]);
    expect(noMatches.total).toBe(1);

    const detail = await getJson<{ readonly card: { readonly id: string; readonly deckId: string } }>(
      api,
      `/api/review-cards/${seeded.reviewCardId}`
    );
    expect(detail.card).toMatchObject({
      id: seeded.reviewCardId,
      deckId: seeded.deckId
    });
  });

  it("returns explicit Deck Library route errors", async () => {
    const api = createSynapseLocalApi({
      databasePath: ":memory:",
      seedDemoData: false,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
    });
    const seeded = seedReviewCard(api);

    const invalid = await api.handle(new Request(`http://127.0.0.1/api/decks/${seeded.deckId}/review-cards?promptFormat=essay`));
    expect(invalid.status).toBe(422);
    expect(await invalid.json()).toMatchObject({
      error: {
        code: "invalid_review_card_query"
      }
    });

    const missingDeck = await api.handle(new Request("http://127.0.0.1/api/decks/missing/review-cards"));
    expect(missingDeck.status).toBe(404);
    expect(await missingDeck.json()).toMatchObject({
      error: {
        code: "deck_not_found"
      }
    });

    const missingCard = await api.handle(new Request("http://127.0.0.1/api/review-cards/missing"));
    expect(missingCard.status).toBe(404);
    expect(await missingCard.json()).toMatchObject({
      error: {
        code: "review_card_not_found"
      }
    });
  });
});

function seedReviewCard(api: ReturnType<typeof createSynapseLocalApi>) {
  const deck = api.store.createStudyContextDeck({
    name: "Bayes revision",
    studyLanguage: "en"
  });
  const inbox = api.store.addSourceInboxEntry({
    studyContextId: deck.id,
    title: "Bayes notes",
    body: "Posterior is proportional to likelihood times prior.",
    contentType: "text/markdown"
  });
  const normalized = api.store.normalizeSourceInboxEntry({ sourceInboxEntryId: inbox.id }).source;
  if (!normalized) throw new Error("Fixture source failed to normalize");
  api.store.promoteSourceToAuthority({ sourceId: normalized.id });
  const concept = api.store.createConcept({
    studyContextId: deck.id,
    seed: "Bayes theorem"
  });
  const candidate = api.store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall: "Posterior is proportional to likelihood times prior.",
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior.",
      acceptedVariants: ["Posterior equals likelihood times prior up to normalization."],
      sourceAnchorIds: [normalized.id]
    },
    promptFormatPolicy: {
      primary: "recall",
      alternates: ["choice"],
      choice: {
        options: [
          {
            id: "correct",
            text: "Posterior is proportional to likelihood times prior.",
            isCorrect: true,
            rationale: "This matches the expected recall."
          },
          {
            id: "reverse",
            text: "Prior is proportional to likelihood times posterior.",
            isCorrect: false,
            rationale: "This reverses the update direction."
          }
        ]
      }
    },
    sourceAnchorIds: [normalized.id]
  });
  const facet = api.store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt: "2026-05-31T12:00:00.000Z"
  });

  return {
    deckId: deck.id,
    sourceId: normalized.id,
    reviewCardId: facet.id
  };
}

async function getJson<T>(api: ReturnType<typeof createSynapseLocalApi>, path: string): Promise<T> {
  const response = await api.handle(new Request(`http://127.0.0.1${path}`));
  expect(response.status).toBe(200);
  return await response.json() as T;
}
