import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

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

describe("Provenance Ledger authority eligibility and promotion", () => {
  it("answers authority-bound eligibility from source classification", () => {
    const { store, source } = addNormalizedSource("personal");

    expect(store.getAuthorityEligibility(source.id)).toMatchObject({
      sourceId: source.id,
      classification: "authority_set",
      eligible: true
    });
  });

  it("promotes source-backed course material to Authority Set through explicit action", () => {
    const { store, source } = addNormalizedSource("course-exam");

    expect(store.getAuthorityEligibility(source.id)).toMatchObject({
      eligible: false,
      classification: "unclassified",
      reason: "source_not_authority"
    });

    const promoted = store.promoteSourceToAuthority({
      sourceId: source.id
    });

    expect(promoted).toMatchObject({
      classification: "authority_set",
      defaulted: false
    });
    expect(store.getAuthorityEligibility(source.id)).toMatchObject({
      eligible: true,
      classification: "authority_set"
    });
    expect(store.readLearningEvents()).toEqual([
      expect.objectContaining({
        type: "SourcePromotedToAuthority",
        category: "provenance",
        aggregateId: source.id
      })
    ]);
  });

  it("labels learner-declared promotion as learner-added exam scope, not course-core authority", () => {
    const { store, source } = addNormalizedSource("course-exam");

    const promoted = store.promoteSourceToLearnerAddedExamScope({
      sourceId: source.id
    });

    expect(promoted).toMatchObject({
      classification: "learner_added_exam_scope",
      defaulted: false
    });
    expect(store.getAuthorityEligibility(source.id)).toMatchObject({
      eligible: false,
      classification: "learner_added_exam_scope",
      reason: "learner_added_exam_scope_not_authority"
    });
  });

  it("keeps overlay-only material out of authority-bound eligibility", () => {
    const { store, source } = addNormalizedSource("course-exam");

    store.classifySource({
      sourceId: source.id,
      classification: "learner_overlay"
    });

    expect(store.getAuthorityEligibility(source.id)).toMatchObject({
      eligible: false,
      classification: "learner_overlay",
      reason: "learner_overlay_not_authority"
    });
    expect(store.readLearningEvents().filter((event) => event.type === "SourcePromotedToAuthority")).toEqual([]);
  });
});
