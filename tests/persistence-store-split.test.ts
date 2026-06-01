import { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  createLearningEvidenceStore,
  type SynapsePersistenceStore
} from "@synapse/adapters";
import type { LearningEvidenceProjection } from "@synapse/domain";

const ratifiedAt = "2026-01-02T08:30:00.000Z";
const reviewAt = "2026-01-02T08:31:00.000Z";
const followUpReviewAt = "2026-01-02T08:32:00.000Z";

const publicStoreMethods = [
  "appendLearningEvent",
  "readLearningEvents",
  "rebuildProjection",
  "getProjectionCheckpoint",
  "createStudyContext",
  "getStudyContext",
  "listStudyContexts",
  "updateStudyContextLanguage",
  "addSourceInboxEntry",
  "listSourceInboxEntries",
  "normalizeSourceInboxEntry",
  "listNormalizedSources",
  "listSourceChunks",
  "listSourceIngestErrors",
  "getSourceClassification",
  "classifySource",
  "getAuthorityEligibility",
  "promoteSourceToAuthority",
  "promoteSourceToLearnerAddedExamScope",
  "createConcept",
  "listConcepts",
  "proposeRetrievalFacet",
  "listFacetCandidates",
  "ratifyRetrievalFacet",
  "listScheduledRetrievalFacets",
  "startReviewSession",
  "currentPrompt",
  "getActivePromptContext",
  "submitMemoryOutcome",
  "submitCalibrationOutcome",
  "submitLearnerResponse",
  "getLearnerResponse",
  "startFeedbackJob",
  "getFeedbackJob",
  "getFeedbackVerdict",
  "getFeedbackJobContext",
  "recordFeedbackVerdict",
  "markFeedbackJobFailed",
  "getStudyContextStatistics",
  "rebuildStatistics",
  "getOpenLearnerModel",
  "rebuildOpenLearnerModel",
  "rebuildSemanticMemoryIndex",
  "querySemanticMemoryIndex",
  "getSemanticIndexStatus",
  "deleteSemanticMemoryIndex",
  "listVersionedSkillAssets",
  "previewAuthoringRun",
  "startAuthoringRun",
  "getAuthoringRun",
  "getLatestAuthoringRun",
  "listAuthoringCandidates",
  "sendCandidateToRatification"
] as const;

type CountProjectionState = {
  readonly total: number;
  readonly types: readonly string[];
};

const countProjection: LearningEvidenceProjection<CountProjectionState> = {
  name: "syn-025.compatibility-count",
  initialState: () => ({
    total: 0,
    types: []
  }),
  apply: (state, event) => ({
    total: state.total + 1,
    types: [...state.types, event.type]
  })
};

function expectPublicStoreCompatibility(store: SynapsePersistenceStore) {
  const runtimeStore = store as unknown as Record<string, unknown>;

  for (const method of publicStoreMethods) {
    expect(runtimeStore[method], method).toEqual(expect.any(Function));
  }
}

async function withDatabasePath<T>(run: (databasePath: string) => Promise<T> | T): Promise<T> {
  const root = await mkdtemp(path.join(tmpdir(), "synapse-persistence-split-"));
  const databasePath = path.join(root, "synapse.sqlite");

  try {
    return await run(databasePath);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function seedWorkflow(store: SynapsePersistenceStore) {
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const inboxEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/markdown",
    body: "# Bayes\n\nPosterior is proportional to likelihood times prior. P(E) normalizes the posterior."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: inboxEntry.id
  });
  const source = normalized.source!;
  const quote = {
    sourceId: source.id,
    sourceChunkId: normalized.chunks[0]!.id,
    quote: "P(E) normalizes the posterior."
  };

  await store.startAuthoringRun({
    modelGateway: createDeterministicModelGateway({
      id: "authoring-model-syn-025",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
	          {
	            conceptLabel: "Bayes normalizer",
	            promptText: "What does P(E) do in Bayes theorem?",
	            expectedRecall: "P(E) normalizes the posterior.",
	            answerKey: {
	              expected: "P(E) normalizes the posterior.",
	              sourceQuotes: [quote]
	            },
	            promptFormatPolicy: {
	              primary: "recall",
	              alternates: [],
	              recall: {
	                promptText: "What does P(E) do in Bayes theorem?"
	              }
	            },
	            sourceAnchorIds: [source.id],
	            sourceChunkIds: [normalized.chunks[0]!.id],
	            sourceQuotes: [quote]
	          }
        ]
      })
    }),
    studyContextId: context.id,
    sourceIds: [source.id],
    skillAssetIds: ["builtin.recall-from-source"],
    languagePolicy: {
      sourceLanguage: "en",
      outputLanguage: "en"
    },
    requestedAt: "2026-01-02T08:29:00.000Z"
  });

  const firstConcept = store.createConcept({
    studyContextId: context.id,
    seed: "Bayes theorem"
  });
  const firstCandidate = store.proposeRetrievalFacet({
    conceptId: firstConcept.id,
    expectedRecall: "What does P(E) do in Bayes theorem?",
    answerKey: {
      expected: "P(E) normalizes the posterior.",
      acceptedVariants: ["It is the evidence normalizer."]
    },
    sourceAnchorIds: [source.id]
  });
  const firstFacet = store.ratifyRetrievalFacet({
    candidateId: firstCandidate.id,
    ratifiedAt
  });

  const secondConcept = store.createConcept({
    studyContextId: context.id,
    seed: "Bayes posterior"
  });
  const secondCandidate = store.proposeRetrievalFacet({
    conceptId: secondConcept.id,
    expectedRecall: "How is the posterior related to likelihood and prior?",
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior."
    },
    sourceAnchorIds: [source.id]
  });
  const secondFacet = store.ratifyRetrievalFacet({
    candidateId: secondCandidate.id,
    ratifiedAt
  });

  const session = store.startReviewSession({
    studyContextId: context.id,
    now: reviewAt
  });
  const response = store.submitLearnerResponse({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    response: {
      kind: "text",
      text: "It uses likelihood times prior, but I forgot the evidence normalizer."
    },
    submittedAt: "2026-01-02T08:31:10.000Z"
  });
  const job = store.startFeedbackJob({
    sessionId: session.session.id,
    learnerResponseId: response.learnerResponse.id,
    requestedAt: "2026-01-02T08:31:11.000Z"
  });
  const completedJob = store.recordFeedbackVerdict({
    jobId: job.id,
    verdict: {
      correctness: "partial",
      missingPieces: ["Mention P(E) as the evidence normalizer."],
      misconceptionTags: ["normalizer-omitted"],
      sourceAnchorIds: [source.id],
      suggestedMemoryOutcome: "Hard",
      feedbackText: "Good relation, but the evidence normalizer is missing.",
      model: {
        responseId: "feedback-model-syn-025",
        model: "local-feedback-judge"
      },
      createdAt: "2026-01-02T08:31:12.000Z"
    }
  });

  store.submitMemoryOutcome({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    rating: "Hard",
    reviewedAt: "2026-01-02T08:31:20.000Z"
  });
  store.rebuildStatistics({
    studyContextId: context.id,
    now: "2026-01-02T08:31:30.000Z"
  });
  store.rebuildOpenLearnerModel({
    studyContextId: context.id,
    now: "2026-01-02T08:31:30.000Z"
  });
  store.rebuildProjection(countProjection);
  store.rebuildSemanticMemoryIndex({
    studyContextId: context.id,
    rebuiltAt: "2026-01-02T08:31:40.000Z"
  });

  return {
    context,
    source,
    firstFacet,
    secondFacet,
    firstSession: session.session,
    firstPromptInstance: session.promptInstance,
    learnerResponse: response.learnerResponse,
    verdictId: completedJob.verdictId!
  };
}

function sqliteAll<T extends Record<string, unknown>>(databasePath: string, sql: string): T[] {
  const database = new DatabaseSync(databasePath);

  try {
    return database.prepare(sql).all() as T[];
  } finally {
    database.close();
  }
}

function sqliteCount(databasePath: string, sql: string): number {
  const row = sqliteAll<{ count: number }>(databasePath, sql)[0];
  return row?.count ?? 0;
}

function sqliteUpdateAuthoringCandidate(
  databasePath: string,
  candidateId: string,
  update: (candidate: Record<string, unknown>) => Record<string, unknown>
) {
  const database = new DatabaseSync(databasePath);

  try {
    const row = database
      .prepare("SELECT candidate_json FROM authoring_candidates WHERE id = ?")
      .get(candidateId) as { readonly candidate_json: string } | undefined;

    if (!row) throw new Error(`Authoring candidate ${candidateId} not found`);

    database
      .prepare("UPDATE authoring_candidates SET candidate_json = ? WHERE id = ?")
      .run(JSON.stringify(update(JSON.parse(row.candidate_json) as Record<string, unknown>)), candidateId);
  } finally {
    database.close();
  }
}

function expectNoOrphans(databasePath: string) {
  const orphanQueries = [
    `SELECT COUNT(*) AS count FROM source_inbox_items si LEFT JOIN study_contexts sc ON sc.id = si.study_context_id WHERE sc.id IS NULL`,
    `SELECT COUNT(*) AS count FROM normalized_sources ns LEFT JOIN source_inbox_items si ON si.id = ns.source_inbox_entry_id WHERE si.id IS NULL`,
    `SELECT COUNT(*) AS count FROM source_chunks c LEFT JOIN normalized_sources ns ON ns.id = c.source_id WHERE ns.id IS NULL`,
    `SELECT COUNT(*) AS count FROM concepts c LEFT JOIN study_contexts sc ON sc.id = c.study_context_id WHERE sc.id IS NULL`,
    `SELECT COUNT(*) AS count FROM facet_candidates fc LEFT JOIN concepts c ON c.id = fc.concept_id WHERE c.id IS NULL`,
    `SELECT COUNT(*) AS count FROM retrieval_facets rf LEFT JOIN facet_candidates fc ON fc.id = rf.candidate_id WHERE fc.id IS NULL`,
    `SELECT COUNT(*) AS count FROM facet_scheduler_state fss LEFT JOIN retrieval_facets rf ON rf.id = fss.retrieval_facet_id WHERE rf.id IS NULL`,
    `SELECT COUNT(*) AS count FROM review_sessions rs LEFT JOIN prompt_instances pi ON pi.id = rs.prompt_instance_id WHERE pi.id IS NULL`,
    `SELECT COUNT(*) AS count FROM prompt_instances pi LEFT JOIN review_sessions rs ON rs.id = pi.session_id WHERE rs.id IS NULL`,
    `SELECT COUNT(*) AS count FROM learner_responses lr LEFT JOIN prompt_instances pi ON pi.id = lr.prompt_instance_id WHERE pi.id IS NULL`,
    `SELECT COUNT(*) AS count FROM feedback_jobs fj LEFT JOIN learner_responses lr ON lr.id = fj.learner_response_id WHERE lr.id IS NULL`,
    `SELECT COUNT(*) AS count FROM feedback_verdicts fv LEFT JOIN feedback_jobs fj ON fj.id = fv.job_id WHERE fj.id IS NULL`,
    `SELECT COUNT(*) AS count FROM semantic_memory_index_records sm LEFT JOIN retrieval_facets rf ON rf.id = sm.retrieval_facet_id WHERE sm.retrieval_facet_id IS NOT NULL AND rf.id IS NULL`,
    `SELECT COUNT(*) AS count FROM semantic_memory_index_records sm LEFT JOIN prompt_instances pi ON pi.id = sm.prompt_instance_id WHERE sm.prompt_instance_id IS NOT NULL AND pi.id IS NULL`,
    `SELECT COUNT(*) AS count FROM semantic_memory_index_records sm LEFT JOIN learner_responses lr ON lr.id = sm.learner_response_id WHERE sm.learner_response_id IS NOT NULL AND lr.id IS NULL`,
    `SELECT COUNT(*) AS count FROM semantic_memory_index_records sm LEFT JOIN feedback_verdicts fv ON fv.id = sm.feedback_verdict_id WHERE sm.feedback_verdict_id IS NOT NULL AND fv.id IS NULL`
  ];

  for (const query of orphanQueries) {
    expect(sqliteCount(databasePath, query), query).toBe(0);
  }

  const sourceIds = new Set(
    sqliteAll<{ id: string }>(databasePath, "SELECT id FROM normalized_sources").map((row) => row.id)
  );
  const semanticRows = sqliteAll<{ source_anchor_ids_json: string }>(
    databasePath,
    "SELECT source_anchor_ids_json FROM semantic_memory_index_records"
  );

  for (const row of semanticRows) {
    const sourceAnchorIds = JSON.parse(row.source_anchor_ids_json) as readonly string[];
    for (const sourceAnchorId of sourceAnchorIds) {
      expect(sourceIds.has(sourceAnchorId), sourceAnchorId).toBe(true);
    }
  }
}

describe("SYN-025 Persistence Store Implementation Split", () => {
  it("keeps the public SynapsePersistenceStore contract available from the package entrypoint", () => {
    const store: SynapsePersistenceStore = createInMemoryLearningEvidenceStore();

    expectPublicStoreCompatibility(store);
  });

  it("keeps SQLite migrations repeatable when reopening an existing store", async () => {
    await withDatabasePath((databasePath) => {
      const firstStore = createLearningEvidenceStore(databasePath);
      const context = firstStore.createStudyContext({
        name: "Migration compatibility",
        mode: "personal",
        studyLanguage: "en"
      });

      createLearningEvidenceStore(databasePath);
      const reopenedStore = createLearningEvidenceStore(databasePath);

      expect(reopenedStore.getStudyContext(context.id)).toEqual(context);

      const migrations = sqliteAll<{ version: number }>(
        databasePath,
        "SELECT version FROM schema_migrations ORDER BY version ASC"
      ).map((row) => row.version);

      expect(migrations.length).toBeGreaterThanOrEqual(11);
      expect(new Set(migrations).size).toBe(migrations.length);
      expect(migrations).toEqual([...migrations].sort((left, right) => left - right));
    });
  });

  it("rehydrates the latest Authoring run and persists idempotent queue handoff", async () => {
    await withDatabasePath(async (databasePath) => {
      const firstStore = createLearningEvidenceStore(databasePath);
      const context = firstStore.createStudyContext({
        name: "Bayes authoring",
        mode: "personal",
        studyLanguage: "en"
      });
      const inboxEntry = firstStore.addSourceInboxEntry({
        studyContextId: context.id,
        contentType: "text/markdown",
        body: "# Bayes\n\nPosterior is proportional to likelihood times prior."
      });
      const normalized = firstStore.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id });
      const source = normalized.source!;
      const quote = {
        sourceId: source.id,
        sourceChunkId: normalized.chunks[0]!.id,
        quote: "Posterior is proportional to likelihood times prior."
      };
      const preview = firstStore.previewAuthoringRun({
        studyContextId: context.id,
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        }
      });
      expect(createLearningEvidenceStore(databasePath).getLatestAuthoringRun(context.id)).toMatchObject({
        run: {
          status: "previewed",
          sourceIds: preview.sourceIds,
          languagePolicy: preview.languagePolicy
        },
        candidates: []
      });
      const result = await firstStore.startAuthoringRun({
        modelGateway: createDeterministicModelGateway({
          id: "authoring-rehydrate-model-1",
          model: "local-authoring",
          text: JSON.stringify({
            candidates: [
	              {
	                conceptLabel: "Bayes theorem",
	                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
	                expectedRecall: "Posterior is proportional to likelihood times prior.",
	                answerKey: {
	                  expected: "Posterior is proportional to likelihood times prior.",
	                  acceptedVariants: ["Likelihood times prior gives the posterior up to normalization."],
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
	                sourceChunkIds: [normalized.chunks[0]!.id],
	                sourceQuotes: [quote]
	              }
            ]
          })
        }),
        studyContextId: context.id,
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:29:00.000Z"
      });

      expect(result.candidates[0]).toMatchObject({
        status: "valid",
        statusUpdatedAt: "2026-01-02T08:29:00.000Z",
        answerKey: {
          acceptedVariants: ["Likelihood times prior gives the posterior up to normalization."]
        },
        promptFormatPolicy: {
          primary: "recall"
        },
        sourceAnchorIds: [source.id],
        modelResponseId: "authoring-rehydrate-model-1"
      });
      expect(firstStore.listScheduledRetrievalFacets(context.id)).toEqual([]);

      const reloadedStore = createLearningEvidenceStore(databasePath);
      expect(reloadedStore.getLatestAuthoringRun(context.id)).toMatchObject({
        run: {
          id: result.run.id,
          modelResponseId: "authoring-rehydrate-model-1"
        },
        candidates: [
          expect.objectContaining({
            id: result.candidates[0]!.id,
            status: "valid",
            answerKey: result.candidates[0]!.answerKey,
            promptFormatPolicy: result.candidates[0]!.promptFormatPolicy,
            sourceAnchorIds: result.candidates[0]!.sourceAnchorIds,
            validationIssues: []
          })
        ]
      });

      const firstQueued = reloadedStore.sendCandidateToRatification(result.candidates[0]!.id);
      const secondQueued = reloadedStore.sendCandidateToRatification(result.candidates[0]!.id);
      expect(secondQueued).toEqual(firstQueued);
      expect(secondQueued).toMatchObject({
        status: "queued_for_ratification",
        ratificationCandidateId: expect.any(String),
        statusUpdatedAt: expect.any(String)
      });
      expect(reloadedStore.listScheduledRetrievalFacets(context.id)).toEqual([]);

      const restartedStore = createLearningEvidenceStore(databasePath);
      expect(restartedStore.getLatestAuthoringRun(context.id)?.candidates[0]).toEqual(secondQueued);
      expect(restartedStore.listScheduledRetrievalFacets(context.id)).toEqual([]);

      restartedStore.ratifyRetrievalFacet({
        candidateId: secondQueued.ratificationCandidateId!,
        ratifiedAt
      });
      const afterRatificationRestart = createLearningEvidenceStore(databasePath);
      expect(afterRatificationRestart.getLatestAuthoringRun(context.id)?.candidates[0]).toMatchObject({
        id: secondQueued.id,
        status: "ratified",
        statusUpdatedAt: ratifiedAt,
        ratificationCandidateId: secondQueued.ratificationCandidateId
      });
      expect(afterRatificationRestart.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
    });
  });

  it("quarantines stale queued Authoring candidates that fail the current prompt contract", async () => {
    await withDatabasePath(async (databasePath) => {
      const store = createLearningEvidenceStore(databasePath);
      const context = store.createStudyContext({
        name: "Legacy authoring quarantine",
        mode: "personal",
        studyLanguage: "fr"
      });
      const inboxEntry = store.addSourceInboxEntry({
        studyContextId: context.id,
        contentType: "text/markdown",
        body: "# Suisse\n\nLa Confédération suisse s'est construite par une alliance progressive de cantons autonomes."
      });
      const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id });
      const source = normalized.source!;
      const quote = {
        sourceId: source.id,
        sourceChunkId: normalized.chunks[0]!.id,
        quote: "La Confédération suisse s'est construite par une alliance progressive de cantons autonomes."
      };
      const promptText = "Comment la Confédération suisse s'est-elle construite selon la source ?";
      const result = await store.startAuthoringRun({
        modelGateway: createDeterministicModelGateway({
          id: "authoring-legacy-quarantine-model",
          model: "local-authoring",
          text: JSON.stringify({
            candidates: [
              {
                conceptLabel: "Construction confédérale suisse",
                promptText,
                expectedRecall: quote.quote,
                answerKey: {
                  expected: quote.quote,
                  sourceQuotes: [quote]
                },
                promptFormatPolicy: {
                  primary: "recall",
                  alternates: [],
                  recall: {
                    promptText
                  }
                },
                sourceAnchorIds: [source.id],
                sourceChunkIds: [normalized.chunks[0]!.id],
                sourceQuotes: [quote]
              }
            ]
          })
        }),
        studyContextId: context.id,
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "fr",
          outputLanguage: "fr"
        },
        requestedAt: "2026-01-02T08:29:00.000Z"
      });
      const queued = store.sendCandidateToRatification(result.candidates[0]!.id);
      const staleRatificationCandidateId = queued.ratificationCandidateId!;
      store.close();

      sqliteUpdateAuthoringCandidate(databasePath, queued.id, (candidate) => ({
        ...candidate,
        status: "queued_for_ratification",
        conceptLabel: candidate.expectedRecall,
        promptText: undefined,
        answerKey: {
          expected: candidate.expectedRecall,
          sourceAnchorIds: candidate.sourceAnchorIds
        },
        promptFormatPolicy: {
          primary: "recall",
          alternates: []
        },
        sourceChunkIds: undefined,
        sourceQuotes: undefined,
        validationIssues: []
      }));

      const reloaded = createLearningEvidenceStore(databasePath);
      const quarantined = reloaded.getLatestAuthoringRun(context.id)?.candidates[0];

      expect(quarantined).toMatchObject({
        id: queued.id,
        status: "rejected",
        ratificationCandidateId: staleRatificationCandidateId,
        validationIssues: expect.arrayContaining([
          expect.objectContaining({ code: "concept_label_duplicates_answer" }),
          expect.objectContaining({ code: "prompt_text_required" }),
          expect.objectContaining({ code: "source_quote_required" })
        ])
      });
      expect(() => reloaded.sendCandidateToRatification(queued.id)).toThrowError(
        expect.objectContaining({ name: "AuthoringPipelineError" })
      );
      expect(() =>
        reloaded.ratifyRetrievalFacet({
          candidateId: staleRatificationCandidateId,
          ratifiedAt
        })
      ).toThrowError(expect.objectContaining({ name: "FlashcardRatificationError" }));
      expect(reloaded.listScheduledRetrievalFacets(context.id)).toEqual([]);
    });
  });

  it("reloads through the split implementation, rebuilds projections, and avoids orphaned persistence rows", async () => {
    await withDatabasePath(async (databasePath) => {
      const firstStore = createLearningEvidenceStore(databasePath);
      const seeded = await seedWorkflow(firstStore);
      const beforeReloadEvents = firstStore.readLearningEvents({ studyContextId: seeded.context.id });

      const reloadedStore = createLearningEvidenceStore(databasePath);
      expectPublicStoreCompatibility(reloadedStore);
      expect(reloadedStore.getStudyContext(seeded.context.id)).toEqual(seeded.context);
      expect(reloadedStore.getProjectionCheckpoint(countProjection.name)).toMatchObject({
        lastSequence: beforeReloadEvents.at(-1)?.sequence,
        state: {
          total: beforeReloadEvents.length
        }
      });

      const followUp = reloadedStore.startReviewSession({
        studyContextId: seeded.context.id,
        now: followUpReviewAt
      });

      expect(followUp.session.retrievalFacetId).toBe(seeded.secondFacet.id);

      const beforeQueryEvents = reloadedStore.readLearningEvents({ studyContextId: seeded.context.id });
      const beforeQueryScheduler = reloadedStore
        .listScheduledRetrievalFacets(seeded.context.id)
        .map((facet) => ({ id: facet.id, schedulerState: facet.schedulerState }));

      reloadedStore.deleteSemanticMemoryIndex(seeded.context.id);
      const insights = reloadedStore.querySemanticMemoryIndex({
        studyContextId: seeded.context.id,
        query: "normalizer omitted evidence",
        filters: {
          kinds: ["feedback_verdict", "misconception_tag"]
        },
        limit: 5
      });

      expect(insights.status).toMatchObject({
        status: "ready",
        recordCount: expect.any(Number)
      });
      expect(insights.results).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            record: expect.objectContaining({
              ownerId: seeded.verdictId,
              kind: "feedback_verdict"
            })
          })
        ])
      );
      expect(reloadedStore.readLearningEvents({ studyContextId: seeded.context.id })).toEqual(beforeQueryEvents);
      expect(
        reloadedStore
          .listScheduledRetrievalFacets(seeded.context.id)
          .map((facet) => ({ id: facet.id, schedulerState: facet.schedulerState }))
      ).toEqual(beforeQueryScheduler);
      expectNoOrphans(databasePath);
    });
  });
});
