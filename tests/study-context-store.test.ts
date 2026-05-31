import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  StudyContextValidationError,
  createInMemoryLearningEvidenceStore,
  createLearningEvidenceStore
} from "@synapse/adapters";

describe("Study Context store", () => {
  it("creates a personal Study Context with Study language as context data", () => {
    const store = createInMemoryLearningEvidenceStore();

    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(context).toMatchObject({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    expect(context.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(store.getStudyContext(context.id)).toEqual(context);
    expect(store.listStudyContexts()).toEqual([context]);
  });

  it("reloads Study Contexts from local persistence", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "synapse-study-context-"));
    const databasePath = path.join(root, "synapse.sqlite");

    try {
      const firstStore = createLearningEvidenceStore(databasePath);
      const created = firstStore.createStudyContext({
        name: "Linear algebra",
        mode: "personal",
        studyLanguage: "fr"
      });

      const secondStore = createLearningEvidenceStore(databasePath);

      expect(secondStore.getStudyContext(created.id)).toEqual(created);
      expect(secondStore.listStudyContexts()).toEqual([created]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects invalid creation requests with structured errors and no partial persistence", () => {
    const store = createInMemoryLearningEvidenceStore();

    expect(() =>
      store.createStudyContext({
        name: " ",
        mode: "personal",
        studyLanguage: "en"
      })
    ).toThrow(StudyContextValidationError);

    try {
      store.createStudyContext({
        name: "Valid name",
        mode: "unsupported" as never,
        studyLanguage: "not a language"
      });
    } catch (error) {
      expect(error).toBeInstanceOf(StudyContextValidationError);
      expect((error as StudyContextValidationError).issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "mode",
            code: "unsupported"
          }),
          expect.objectContaining({
            field: "studyLanguage",
            code: "invalid"
          })
        ])
      );
    }

    expect(store.listStudyContexts()).toEqual([]);
  });
});
