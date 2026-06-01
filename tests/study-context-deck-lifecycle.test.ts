import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  StudyContextValidationError,
  createInMemoryLearningEvidenceStore,
  createLearningEvidenceStore
} from "@synapse/adapters";

describe("Study Context Deck lifecycle store", () => {
  it("creates learner-facing Decks without creating source, facet, Scheduler, or Learning evidence state", () => {
    const store = createInMemoryLearningEvidenceStore();

    const deck = store.createStudyContextDeck({
      name: "Bayes revision",
      studyLanguage: "en"
    });

    expect(deck).toMatchObject({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    expect(store.listStudyContexts()).toEqual([deck]);
    expect(store.listSourceInboxEntries(deck.id)).toEqual([]);
    expect(store.listNormalizedSources(deck.id)).toEqual([]);
    expect(store.listConcepts(deck.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(deck.id)).toEqual([]);
    expect(store.readLearningEvents({ studyContextId: deck.id })).toEqual([]);
  });

  it("renames and archives Decks while keeping archived Decks out of the default list", () => {
    const store = createInMemoryLearningEvidenceStore();
    const deck = store.createStudyContextDeck({
      name: "Bayes revision",
      studyLanguage: "en"
    });

    const renamed = store.renameStudyContextDeck({
      studyContextId: deck.id,
      name: "Bayes exam prep"
    });

    expect(renamed).toMatchObject({
      id: deck.id,
      name: "Bayes exam prep"
    });
    expect(renamed.updatedAt >= deck.updatedAt).toBe(true);
    expect(store.listStudyContexts().map((context) => context.name)).toEqual(["Bayes exam prep"]);

    const archived = store.archiveStudyContextDeck({
      studyContextId: deck.id
    });

    expect(archived.id).toBe(deck.id);
    expect(archived.archivedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(store.getStudyContext(deck.id)).toBeUndefined();
    expect(store.listStudyContexts()).toEqual([]);
  });

  it("rejects empty and duplicate active Deck names with structured errors", () => {
    const store = createInMemoryLearningEvidenceStore();
    const first = store.createStudyContextDeck({
      name: "Bayes revision",
      studyLanguage: "en"
    });

    expect(() => store.createStudyContextDeck({ name: " ", studyLanguage: "en" })).toThrow(StudyContextValidationError);
    expect(() => store.createStudyContextDeck({ name: " bayes revision ", studyLanguage: "en" })).toThrow(StudyContextValidationError);
    expect(() => store.renameStudyContextDeck({ studyContextId: first.id, name: " " })).toThrow(StudyContextValidationError);

    store.archiveStudyContextDeck({ studyContextId: first.id });
    expect(store.createStudyContextDeck({ name: "Bayes revision", studyLanguage: "en" }).name).toBe("Bayes revision");
  });

  it("reloads renamed and archived Deck state from local persistence", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "synapse-deck-lifecycle-"));
    const databasePath = path.join(root, "synapse.sqlite");

    try {
      const firstStore = createLearningEvidenceStore(databasePath);
      const active = firstStore.createStudyContextDeck({
        name: "Bayes revision",
        studyLanguage: "en"
      });
      const archived = firstStore.createStudyContextDeck({
        name: "Old deck",
        studyLanguage: "fr"
      });
      firstStore.renameStudyContextDeck({
        studyContextId: active.id,
        name: "Bayes exam prep"
      });
      firstStore.archiveStudyContextDeck({
        studyContextId: archived.id
      });

      const secondStore = createLearningEvidenceStore(databasePath);

      expect(secondStore.listStudyContexts().map((context) => context.name)).toEqual(["Bayes exam prep"]);
      expect(secondStore.getStudyContext(archived.id)).toBeUndefined();
      expect(secondStore.getStudyContext(active.id)).toMatchObject({
        id: active.id,
        name: "Bayes exam prep"
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
