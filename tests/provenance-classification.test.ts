import { describe, expect, it } from "vitest";
import { ProvenanceClassificationError, createInMemoryLearningEvidenceStore } from "@synapse/adapters";

function addNormalizedSource(mode: "personal" | "course-exam") {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: `${mode} context`,
    mode,
    studyLanguage: "en"
  });
  const entry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/plain",
    body: "Source material."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: entry.id
  });

  return { store, source: normalized.source! };
}

describe("Provenance Ledger source classification", () => {
  it("classifies personal Study Context sources as Authority Set by default", () => {
    const { store, source } = addNormalizedSource("personal");

    expect(store.getSourceClassification(source.id)).toMatchObject({
      sourceId: source.id,
      studyContextId: source.studyContextId,
      classification: "authority_set",
      defaulted: true
    });
  });

  it("leaves course/exam sources unclassified until the ledger classifies them", () => {
    const { store, source } = addNormalizedSource("course-exam");

    expect(store.getSourceClassification(source.id)).toMatchObject({
      sourceId: source.id,
      classification: "unclassified",
      defaulted: true
    });

    expect(
      store.classifySource({
        sourceId: source.id,
        classification: "authority_set"
      })
    ).toMatchObject({
      sourceId: source.id,
      classification: "authority_set",
      defaulted: false
    });

    expect(
      store.classifySource({
        sourceId: source.id,
        classification: "learner_added_exam_scope"
      })
    ).toMatchObject({
      sourceId: source.id,
      classification: "learner_added_exam_scope",
      defaulted: false
    });

    expect(
      store.classifySource({
        sourceId: source.id,
        classification: "learner_overlay"
      })
    ).toMatchObject({
      sourceId: source.id,
      classification: "learner_overlay",
      defaulted: false
    });
  });

  it("rejects unsupported classification paths through the Provenance Ledger", () => {
    const { store, source } = addNormalizedSource("personal");

    expect(() =>
      store.classifySource({
        sourceId: source.id,
        classification: "learner_added_exam_scope"
      })
    ).toThrow(ProvenanceClassificationError);

    expect(() =>
      store.classifySource({
        sourceId: "11111111-1111-4111-8111-111111111111",
        classification: "authority_set"
      })
    ).toThrow(ProvenanceClassificationError);
  });
});
