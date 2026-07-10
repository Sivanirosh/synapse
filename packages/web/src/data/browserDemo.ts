import {
  DEEPSEEK_MODEL_BASE_URL,
  DEEPSEEK_MODEL_NAME,
  DEEPSEEK_MODEL_PROVIDER_NAME
} from "@synapse/contracts";
import type {
  AnswerKey,
  AnswerKeySourceQuote,
  AuthoringCandidate,
  AuthoringRecipeProviderCapability,
  AuthoringRun,
  AuthoringRunPreview,
  AuthoringRunResult,
  AuthoringSkillAsset,
  ChatDockThread,
  ChatTurnEvent,
  ChatTurnResponse,
  ChoicePromptOption,
  ClozePromptSpec,
  CreateDeckRequest,
  DeleteLocalModelRequest,
  DeleteLocalModelResult,
  FeedbackJob,
  FeedbackVerdict,
  HealthStatus,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LearnerResponse,
  LearnerResponsePayload,
  LocalModelHealthStatus,
  LocalModelLibrary,
  LocalModelRuntimeStatus,
  ModelConnectionConfig,
  OpenLocalModelFolderResult,
  PreviewAuthoringRunRequest,
  PromptFormat,
  PromptFormatPolicy,
  PromptInstance,
  PromptInstanceBase,
  ReviewCardListResponse,
  ReviewCardQuery,
  ReviewCardSummary,
  ScanLocalModelLibraryResult,
  StartAuthoringRunRequest,
  StartLocalModelRuntimeRequest,
  SubmitTeachBackExplanationResult,
  TeachBackAttempt,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
import type {
  AuthoringSourceItem,
  AuthoringWorkspaceState,
  ChatDockOpenResult,
  Dashboard,
  ReviewCard,
  ReviewFollowUpLaunch,
  StudyContextSummary
} from "./model";
import { fixtureDataClient } from "./fixtures";
import type { DataClient, FeedbackJobSnapshot, InsightsView, ReviewSessionView, VoiceTranscriptRouteResult } from "./types";

const STORAGE_KEY = "synapse.browser-demo.v1";
const RENDERED_AT = "2026-05-31T12:00:00.000Z";
const DEFAULT_MODEL_CONNECTION: ModelConnectionConfig = {
  source: "api",
  runtime: "openai-compatible",
  providerName: DEEPSEEK_MODEL_PROVIDER_NAME,
  baseUrl: DEEPSEEK_MODEL_BASE_URL,
  model: DEEPSEEK_MODEL_NAME,
  temperature: 0.2,
  timeoutMs: 60000,
  apiKeyConfigured: false
};

type BrowserDemoStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type BrowserDemoFetch = typeof fetch;

type BrowserAuthoringSource = AuthoringSourceItem & {
  readonly body?: string;
};

type FeedbackJobRecord = {
  readonly feedbackJob: FeedbackJob;
  readonly verdict?: FeedbackVerdict;
};

type BrowserDemoState = {
  readonly version: 1;
  readonly modelConnection: ModelConnectionConfig;
  readonly modelApiKey?: string;
  readonly decks: readonly StudyContextSummary[];
  readonly sources: readonly BrowserAuthoringSource[];
  readonly cards: readonly ReviewCard[];
  readonly latestAuthoringRuns: Record<string, AuthoringRunResult>;
  readonly reviewedCardIds: Record<string, readonly string[]>;
  readonly learnerResponses: Record<string, LearnerResponse>;
  readonly feedbackJobs: Record<string, FeedbackJobRecord>;
  readonly teachBackAttempts: Record<string, TeachBackAttempt>;
  readonly chatThreads: Record<string, ChatDockThread>;
  readonly recent: readonly string[];
};

export type BrowserDemoDataClientOptions = {
  readonly storage?: BrowserDemoStorage;
  readonly fetch?: BrowserDemoFetch;
  readonly now?: () => string;
};

export function createBrowserDemoDataClient(options: BrowserDemoDataClientOptions = {}): DataClient {
  const storage = options.storage ?? resolveBrowserStorage();
  const fetcher = options.fetch ?? resolveFetch();
  const now = options.now ?? (() => new Date().toISOString());
  let state = loadState(storage);

  function save(nextState: BrowserDemoState) {
    state = nextState;
    storage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  }

  function reset() {
    state = seedBrowserDemoState();
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function updateState(mutator: (current: BrowserDemoState) => BrowserDemoState) {
    save(mutator(state));
  }

  function modelConnection(): ModelConnectionConfig {
    return {
      ...state.modelConnection,
      apiKeyConfigured: Boolean(state.modelApiKey)
    };
  }

  async function runModelText(input: {
    readonly messages: readonly BrowserModelMessage[];
    readonly responseFormat?: "json";
    readonly maxTokens?: number;
  }): Promise<BrowserModelResult> {
    return callOpenAiCompatibleModel({
      connection: modelConnection(),
      apiKey: state.modelApiKey,
      fetcher,
      messages: input.messages,
      responseFormat: input.responseFormat,
      maxTokens: input.maxTokens
    });
  }

  function dashboard(): Dashboard {
    const decks = activeDecks(state).map((deck) => decorateDeck(state, deck));
    const dueTotal = decks.reduce((total, deck) => total + deck.dueCount, 0);
    return {
      dueTotal,
      primaryContextId: decks[0]?.id ?? "",
      stats: [
        { key: "due", label: "Due now", value: String(dueTotal) },
        { key: "decks", label: "Decks", value: String(decks.length) },
        { key: "cards", label: "Review Cards", value: String(decks.reduce((total, deck) => total + deck.cardCount, 0)) },
        { key: "model", label: "Model", value: modelConnection().apiKeyConfigured ? "BYOK" : "Not set" }
      ],
      contexts: decks,
      decks,
      recent: state.recent
    };
  }

  function getDeck(deckId: string): StudyContextSummary {
    const deck = state.decks.find((item) => item.id === deckId && item.status !== "archived");
    if (!deck) throw new Error("Deck does not exist");
    return decorateDeck(state, deck);
  }

  function getCards(deckId: string): readonly ReviewCard[] {
    return state.cards.filter((card) => card.promptInstance.studyContextId === deckId);
  }

  function getDueCards(deckId: string): readonly ReviewCard[] {
    const reviewed = new Set(state.reviewedCardIds[deckId] ?? []);
    return getCards(deckId).filter((card) => !reviewed.has(card.facetId));
  }

  function openContextChatThread(studyContextId: string, notice?: string): ChatDockOpenResult {
    const deck = getDeck(studyContextId);
    const thread: ChatDockThread = {
      id: `context_${studyContextId}`,
      mode: "context_only",
      studyContextId,
      title: `${deck.name} chat`,
      openedAt: now()
    };
    updateState((currentState) => ({
      ...currentState,
      chatThreads: {
        ...currentState.chatThreads,
        [thread.id]: thread
      }
    }));
    return { ok: true, thread, notice };
  }

  return {
    getHealth(): HealthStatus {
      return {
        status: "ok",
        app: "synapse",
        runtime: {
          databaseMode: "injected",
          databasePath: "browser:localStorage",
          demoMode: true,
          modelSource: modelConnection().source,
          modelRuntime: modelConnection().runtime
        }
      };
    },
    getStorageInfo(): StorageInfo {
      return {
        runtime: {
          databaseMode: "injected",
          databasePath: "browser:localStorage",
          demoMode: true,
          modelSource: modelConnection().source,
          modelRuntime: modelConnection().runtime
        },
        health: {
          status: "ok",
          checkedAt: now(),
          databaseMode: "injected",
          databasePath: "browser:localStorage",
          dataDirectory: "Browser localStorage",
          defaultBackupDirectory: "Browser localStorage",
          dataPresent: true,
          writable: true,
          sqliteIntegrity: "not_checked"
        }
      };
    },
    createStorageBackup(): StorageBackupResult {
      const createdAt = now();
      return {
        directory: "browser:localStorage",
        manifestPath: "browser:localStorage/synapse-browser-demo.json",
        databasePath: "browser:localStorage",
        manifest: {
          format: "synapse.sqlite-backup",
          schemaVersion: 1,
          appVersion: "browser-demo",
          createdAt,
          database: {
            mode: "persistent",
            sourcePath: "browser:localStorage",
            fileName: "synapse.sqlite",
            sizeBytes: JSON.stringify(state).length,
            sha256: "browser-demo"
          },
          integrity: {
            algorithm: "sha256",
            sqliteIntegrity: "ok",
            checkedAt: createdAt
          },
          rebuildable: {
            semanticMemoryIndex: true,
            statisticsProjections: true
          }
        }
      };
    },
    restoreStorageBackup(_input: StorageRestoreRequest): StorageBackupResult {
      throw new Error("Browser demo restore is not available from GitHub Pages.");
    },
    resetStorage(input: StorageResetRequest) {
      if (input.mode === "all" && input.confirmation !== "RESET ALL LOCAL DATA") {
        throw new Error("Reset confirmation is required.");
      }
      if (input.mode === "demo" && input.confirmation !== "RESET DEMO DATA") {
        throw new Error("Reset confirmation is required.");
      }
      reset();
      return {
        ok: true as const,
        storage: browserStorageInfo(modelConnection(), now())
      };
    },
    getLocalModels(): LocalModelLibrary {
      return {
        modelDirectory: "Browser BYOK",
        models: []
      };
    },
    importLocalModel(_file: File, _options: ImportLocalModelOptions = {}): ImportLocalModelResult {
      throw new Error("GGUF import requires the local Synapse API. Use API mode for the browser demo.");
    },
    scanLocalModels(): ScanLocalModelLibraryResult {
      return {
        localModels: {
          modelDirectory: "Browser BYOK",
          models: []
        },
        modelConnection: modelConnection(),
        registeredCount: 0,
        missingCount: 0
      };
    },
    selectLocalModel(_modelId: string): ImportLocalModelResult {
      throw new Error("Local model selection requires the local Synapse API.");
    },
    deleteLocalModel(_modelId: string, _input: DeleteLocalModelRequest): DeleteLocalModelResult {
      return {
        localModels: {
          modelDirectory: "Browser BYOK",
          models: []
        },
        modelConnection: modelConnection()
      };
    },
    openLocalModelFolder(): OpenLocalModelFolderResult {
      throw new Error("Opening the local model folder requires the local Synapse API.");
    },
    getLocalModelRuntime(): LocalModelRuntimeStatus {
      return {
        status: "stopped",
        managed: false,
        runtime: "llama.cpp",
        baseUrl: "browser:byok",
        port: 0,
        checkedAt: now()
      };
    },
    startLocalModelRuntime(_input: StartLocalModelRuntimeRequest = {}): LocalModelRuntimeStatus {
      throw new Error("The browser demo cannot start a local model runtime.");
    },
    stopLocalModelRuntime(): LocalModelRuntimeStatus {
      return browserLocalModelRuntime(now());
    },
    restartLocalModelRuntime(_input: StartLocalModelRuntimeRequest = {}): LocalModelRuntimeStatus {
      return browserLocalModelRuntime(now());
    },
    checkLocalModelRuntime(): LocalModelRuntimeStatus {
      return browserLocalModelRuntime(now());
    },
    async checkLocalModel(): Promise<LocalModelHealthStatus> {
      const startedAt = performanceNow();
      if (modelConnection().source !== "api") {
        return {
          status: "unavailable",
          checkedAt: now(),
          latencyMs: 0,
          errorMessage: "Browser demo model calls require API mode in Settings."
        };
      }
      if (!state.modelApiKey) {
        return {
          status: "unavailable",
          checkedAt: now(),
          latencyMs: 0,
          errorMessage: "Add a browser demo API key in Settings before using model features."
        };
      }

      try {
        const result = await runModelText({
          messages: [
            { role: "system", content: "Reply with a short health-check acknowledgement." },
            { role: "user", content: "Synapse browser demo health check." }
          ],
          maxTokens: 32
        });
        return {
          status: "available",
          checkedAt: now(),
          latencyMs: Math.max(1, Math.round(performanceNow() - startedAt)),
          model: result.model,
          finishReason: "stop",
          responseText: result.text
        };
      } catch (error) {
        return {
          status: "unavailable",
          checkedAt: now(),
          latencyMs: Math.max(1, Math.round(performanceNow() - startedAt)),
          errorMessage: error instanceof Error ? error.message : "Browser model check failed"
        };
      }
    },
    getModelConnection(): ModelConnectionConfig {
      return modelConnection();
    },
    updateModelConnection(input: UpdateModelConnectionRequest): ModelConnectionConfig {
      const current = modelConnection();
      const nextSource = input.source ?? current.source;
      const nextRuntime = nextSource === "api" ? "openai-compatible" : input.runtime ?? current.runtime;
      updateState((currentState) => {
        const nextApiKey = input.apiKey === undefined
          ? (nextSource === "local" && current.source === "api" ? undefined : currentState.modelApiKey)
          : input.apiKey.trim() || undefined;

        return {
          ...currentState,
          modelConnection: {
            source: nextSource,
            runtime: nextRuntime,
            providerName: input.providerName ?? (nextSource === "api" ? DEEPSEEK_MODEL_PROVIDER_NAME : nextRuntime),
            baseUrl: input.baseUrl ?? current.baseUrl,
            model: input.model ?? current.model,
            temperature: input.temperature ?? current.temperature,
            timeoutMs: input.timeoutMs ?? current.timeoutMs,
            apiKeyConfigured: Boolean(nextApiKey)
          },
          modelApiKey: nextApiKey
        };
      });
      return modelConnection();
    },
    getDashboard(): Dashboard {
      return dashboard();
    },
    createDeck(input: CreateDeckRequest): StudyContextSummary {
      const name = input.name.trim();
      if (!name) throw new Error("Deck name is required");
      const id = uniqueId("ctx", slugify(name), state.decks.map((deck) => deck.id));
      const createdAt = now();
      const deck: StudyContextSummary = {
        id,
        name,
        mode: "personal",
        studyLanguage: input.studyLanguage ?? "en",
        description: input.description,
        status: "active",
        sourceCount: 0,
        cardCount: 0,
        dueCount: 0,
        lastStudiedAt: undefined,
        createdAt,
        updatedAt: createdAt,
        due: 0,
        facets: 0,
        retention: 0
      };
      updateState((currentState) => ({
        ...currentState,
        decks: [...currentState.decks, deck],
        recent: [`Created deck ${deck.name}`, ...currentState.recent].slice(0, 6)
      }));
      return deck;
    },
    renameDeck(id: string, name: string): StudyContextSummary {
      let renamed: StudyContextSummary | undefined;
      updateState((currentState) => ({
        ...currentState,
        decks: currentState.decks.map((deck) => {
          if (deck.id !== id) return deck;
          renamed = { ...deck, name, updatedAt: now() };
          return renamed;
        })
      }));
      if (!renamed) throw new Error("Deck does not exist");
      return decorateDeck(state, renamed);
    },
    archiveDeck(id: string): StudyContextSummary {
      let archived: StudyContextSummary | undefined;
      updateState((currentState) => ({
        ...currentState,
        decks: currentState.decks.map((deck) => {
          if (deck.id !== id) return deck;
          archived = { ...deck, status: "archived", archivedAt: now(), updatedAt: now() };
          return archived;
        })
      }));
      if (!archived) throw new Error("Deck does not exist");
      return archived;
    },
    listDeckReviewCards(deckId: string, query: ReviewCardQuery = {}): ReviewCardListResponse {
      const deck = getDeck(deckId);
      const reviewed = new Set(state.reviewedCardIds[deckId] ?? []);
      const search = query.q?.trim().toLocaleLowerCase();
      const allCards = getCards(deckId).map((card) => toReviewCardSummary(card, reviewed.has(card.facetId)));
      const cards = allCards
        .filter((card) => {
          if (query.promptFormat && query.promptFormat !== "all" && !card.promptFormats.includes(query.promptFormat)) return false;
          if (query.due === "due" && !isCardDue(card, now())) return false;
          if (query.due === "not-due" && isCardDue(card, now())) return false;
          if (!search) return true;
          return [
            card.conceptLabel,
            card.expectedRecall,
            card.answerKeySummary,
            ...card.sourceAnchorIds
          ].some((value) => value.toLocaleLowerCase().includes(search));
        })
        .sort((left, right) => {
          if (query.sort === "concept") return left.conceptLabel.localeCompare(right.conceptLabel);
          if (query.sort === "due") return left.scheduler.due.localeCompare(right.scheduler.due);
          return left.ratifiedAt.localeCompare(right.ratifiedAt);
        });
      return {
        deck,
        cards,
        total: allCards.length,
        query
      };
    },
    getReviewCard(reviewCardId: string): ReviewCardSummary {
      const card = state.cards.find((item) => item.facetId === reviewCardId);
      if (!card) throw new Error("Review Card does not exist");
      const reviewed = new Set(state.reviewedCardIds[card.promptInstance.studyContextId] ?? []);
      return toReviewCardSummary(card, reviewed.has(card.facetId));
    },
    listContexts(): readonly StudyContextSummary[] {
      return dashboard().contexts;
    },
    getContext(id: string): StudyContextSummary | undefined {
      const deck = state.decks.find((item) => item.id === id && item.status !== "archived");
      return deck ? decorateDeck(state, deck) : undefined;
    },
    updateStudyContextLanguage(id: string, studyLanguage: string): StudyContextSummary {
      let updated: StudyContextSummary | undefined;
      updateState((currentState) => ({
        ...currentState,
        decks: currentState.decks.map((deck) => {
          if (deck.id !== id) return deck;
          updated = { ...deck, studyLanguage, updatedAt: now() };
          return updated;
        })
      }));
      if (!updated) throw new Error("Deck does not exist");
      return decorateDeck(state, updated);
    },
    getReviewQueue(contextId: string): readonly ReviewCard[] {
      return getDueCards(contextId);
    },
    startReviewSession(contextId: string): ReviewSessionView {
      const card = getDueCards(contextId)[0];
      if (!card) throw new Error("No due Review Cards");
      return {
        session: {
          id: `session_${contextId}_${Date.now()}`,
          studyContextId: contextId,
          promptInstanceId: card.promptInstance.id
        },
        card,
        dueTotal: getDueCards(contextId).length
      };
    },
    submitLearnerResponse(sessionId: string, promptInstanceId: string, response: LearnerResponsePayload): LearnerResponse {
      const card = state.cards.find((item) => item.promptInstance.id === promptInstanceId);
      if (!card) throw new Error("Prompt Instance does not exist");
      const learnerResponse: LearnerResponse = {
        id: `learner_${Date.now()}`,
        sessionId,
        promptInstanceId,
        retrievalFacetId: card.facetId,
        studyContextId: card.promptInstance.studyContextId,
        payload: response,
        submittedAt: now()
      };
      updateState((currentState) => ({
        ...currentState,
        learnerResponses: {
          ...currentState.learnerResponses,
          [learnerResponse.id]: learnerResponse
        }
      }));
      return learnerResponse;
    },
    startFeedbackJob(sessionId: string, learnerResponseId: string): FeedbackJob {
      const learnerResponse = state.learnerResponses[learnerResponseId];
      if (!learnerResponse) throw new Error("Learner Response does not exist");
      const card = state.cards.find((item) => item.promptInstance.id === learnerResponse.promptInstanceId);
      if (!card) throw new Error("Review Card does not exist");
      const job: FeedbackJob = {
        id: `feedback_${Date.now()}`,
        sessionId,
        promptInstanceId: learnerResponse.promptInstanceId,
        learnerResponseId,
        retrievalFacetId: card.facetId,
        studyContextId: card.promptInstance.studyContextId,
        status: "pending",
        createdAt: now(),
        updatedAt: now()
      };
      updateState((currentState) => ({
        ...currentState,
        feedbackJobs: {
          ...currentState.feedbackJobs,
          [job.id]: { feedbackJob: job }
        }
      }));
      void completeFeedbackJob({
        job,
        card,
        learnerResponse,
        runModelText,
        updateState,
        now
      });
      return job;
    },
    getFeedbackJob(jobId: string): FeedbackJobSnapshot {
      const record = state.feedbackJobs[jobId];
      if (!record) throw new Error("Feedback Job does not exist");
      return record;
    },
    submitMemoryOutcome(sessionId: string, promptInstanceId: string, _rating: "Again" | "Hard" | "Good" | "Easy") {
      const card = state.cards.find((item) => item.promptInstance.id === promptInstanceId);
      if (!card) throw new Error("Review Card does not exist");
      const deckId = card.promptInstance.studyContextId;
      updateState((currentState) => {
        const reviewed = new Set(currentState.reviewedCardIds[deckId] ?? []);
        reviewed.add(card.facetId);
        return {
          ...currentState,
          reviewedCardIds: {
            ...currentState.reviewedCardIds,
            [deckId]: [...reviewed]
          },
          decks: currentState.decks.map((deck) =>
            deck.id === deckId ? { ...deck, lastStudiedAt: now(), updatedAt: now() } : deck
          )
        };
      });
      return { sessionId, promptInstanceId };
    },
    submitCalibrationOutcome(sessionId: string, promptInstanceId: string, outcome: string) {
      return { sessionId, promptInstanceId, outcome };
    },
    startTeachBackAttempt(reviewCardId: string): TeachBackAttempt {
      const card = state.cards.find((item) => item.facetId === reviewCardId);
      if (!card) throw new Error("Review Card does not exist");
      const existing = Object.values(state.teachBackAttempts).reverse().find((attempt: TeachBackAttempt) => attempt.retrievalFacetId === reviewCardId);
      if (existing && existing.status !== "turn_cap_reached") return existing;
      const attempt: TeachBackAttempt = {
        id: `teach_back_${reviewCardId}`,
        studyContextId: card.promptInstance.studyContextId,
        retrievalFacetId: card.facetId,
        answerKey: card.promptInstance.answerKey,
        sourceAnchorIds: card.promptInstance.references.sourceAnchorIds,
        status: "awaiting_explanation",
        prompt: "Explain this Review Card to a curious beginner. I will ask one question if anything is unclear.",
        createdAt: now(),
        updatedAt: now(),
        turns: []
      };
      updateState((currentState) => ({
        ...currentState,
        teachBackAttempts: { ...currentState.teachBackAttempts, [attempt.id]: attempt }
      }));
      return attempt;
    },
    getLatestTeachBackAttempt(reviewCardId: string): TeachBackAttempt | undefined {
      return Object.values(state.teachBackAttempts).reverse().find((attempt: TeachBackAttempt) => attempt.retrievalFacetId === reviewCardId);
    },
    submitTeachBackExplanation(attemptId: string, explanation: string): SubmitTeachBackExplanationResult {
      const attempt = state.teachBackAttempts[attemptId];
      if (!attempt) throw new Error("Teach-back attempt does not exist");
      if (attempt.status === "turn_cap_reached") throw new Error("Teach-back turn cap reached");
      if (attempt.status === "completed") throw new Error("Teach-back attempt already completed");
      const assistantQuestionCount = attempt.turns.filter((turn) => turn.role === "assistant").length;
      const learnerTurn = {
        id: `${attemptId}_learner_${attempt.turns.length + 1}`,
        role: "learner" as const,
        kind: "explanation" as const,
        text: explanation.trim(),
        createdAt: now()
      };
      const assistantQuestion = {
        id: `${attemptId}_assistant_${assistantQuestionCount + 1}`,
        role: "assistant" as const,
        kind: "candid_question" as const,
        text: assistantQuestionCount === 0
          ? "Can you give a concrete example and explain why your explanation would still work there?"
          : `Can you repair that with one more concrete detail (${assistantQuestionCount + 1})?`,
        createdAt: now()
      };
      const nextAttempt: TeachBackAttempt = {
        ...attempt,
        status: assistantQuestionCount + 1 >= 3 ? "turn_cap_reached" : "question_asked",
        turns: [...attempt.turns, learnerTurn, assistantQuestion],
        updatedAt: now()
      };
      updateState((currentState) => ({
        ...currentState,
        teachBackAttempts: { ...currentState.teachBackAttempts, [attempt.id]: nextAttempt }
      }));
      return {
        attempt: nextAttempt,
        learnerTurn,
        assistantQuestion
      };
    },
    completeTeachBackAttempt(attemptId: string) {
      const attempt = state.teachBackAttempts[attemptId];
      if (!attempt) throw new Error("Teach-back attempt does not exist");
      if (attempt.summary) return { attempt, summary: attempt.summary };
      const createdAt = now();
      const summary = {
        id: `${attemptId}_summary`,
        explainedWell: ["You explained the core idea in your own words."],
        missingPieces: ["Tie the explanation back to the Answer Key before rating memory."],
        misconceptionTags: ["needs-answer-key-link"],
        sourceAnchorIds: attempt.sourceAnchorIds,
        suggestedMemoryOutcome: "Hard" as const,
        summaryText: "You made a grounded Teach-back attempt. The suggested Memory outcome is advisory only; choose your own rating below.",
        model: {
          responseId: `${attemptId}_summary_model`,
          model: "browser-demo-teach-back-summary"
        },
        createdAt
      };
      const completedAttempt: TeachBackAttempt = {
        ...attempt,
        status: "completed",
        summary,
        updatedAt: createdAt
      };
      updateState((currentState) => ({
        ...currentState,
        teachBackAttempts: { ...currentState.teachBackAttempts, [attempt.id]: completedAttempt }
      }));
      return { attempt: completedAttempt, summary };
    },
    proposeTeachBackGapCandidate(attemptId: string) {
      const attempt = state.teachBackAttempts[attemptId];
      if (!attempt?.summary) throw new Error("Teach-back summary required before proposing a gap card");
      const missingPiece = attempt.summary.missingPieces[0] ?? "Review the missing Teach-back gap.";
      return {
        attempt,
        candidate: {
          id: `${attemptId}_gap_candidate`,
          conceptId: `concept_${attempt.retrievalFacetId}`,
          studyContextId: attempt.studyContextId,
          expectedRecall: missingPiece,
          answerKey: {
            expected: missingPiece,
            sourceAnchorIds: attempt.summary.sourceAnchorIds
          },
          promptFormatPolicy: {
            primary: "recall" as const,
            alternates: [],
            recall: { promptText: "What gap did Teach-back identify for this Review Card?" }
          },
          sourceAnchorIds: attempt.summary.sourceAnchorIds,
          status: "candidate" as const,
          createdAt: now()
        },
        reason: "gap found during Teach-back",
        readyForRatification: true
      };
    },
    getAuthoringWorkspace(studyContextId: string): AuthoringWorkspaceState {
      return buildAuthoringWorkspace(state, studyContextId);
    },
    addSourceToInbox(studyContextId: string, input: { readonly title?: string; readonly body: string; readonly contentType?: "text/plain" | "text/markdown" }): AuthoringSourceItem {
      getDeck(studyContextId);
      const createdAt = now();
      const source: BrowserAuthoringSource = {
        id: uniqueId("src", slugify(input.title ?? "pasted-source"), state.sources.map((item) => item.id)),
        studyContextId,
        title: input.title?.trim() || "Pasted source",
        body: input.body,
        contentType: input.contentType ?? "text/markdown",
        status: "normalized",
        sourceLanguage: "en",
        chunkCount: Math.max(1, Math.ceil(input.body.length / 1400)),
        classification: "Authority Set",
        updatedAt: createdAt
      };
      updateState((currentState) => ({
        ...currentState,
        sources: [...currentState.sources, source],
        decks: currentState.decks.map((deck) =>
          deck.id === studyContextId
            ? { ...deck, sourceCount: deck.sourceCount + 1, updatedAt: createdAt }
            : deck
        )
      }));
      return source;
    },
    listVersionedSkillAssets(): readonly AuthoringSkillAsset[] {
      return browserAuthoringSkillAssets();
    },
    listAuthoringRecipeProviders(): readonly AuthoringRecipeProviderCapability[] {
      return browserAuthoringProviders(modelConnection().apiKeyConfigured);
    },
    previewAuthoringRun(studyContextId: string, input: PreviewAuthoringRunRequest): AuthoringRunPreview {
      return previewAuthoringRun(state, studyContextId, input);
    },
    async startAuthoringRun(studyContextId: string, input: StartAuthoringRunRequest): Promise<AuthoringRunResult> {
      const preview = previewAuthoringRun(state, studyContextId, input);
      const result = await generateAuthoringRun({
        preview,
        requestedAt: input.requestedAt,
        runModelText,
        state,
        now
      });
      updateState((currentState) => ({
        ...currentState,
        latestAuthoringRuns: {
          ...currentState.latestAuthoringRuns,
          [studyContextId]: result
        }
      }));
      return result;
    },
    discardAuthoringCandidate(candidateId: string): AuthoringCandidate {
      return updateCandidate(state, updateState, candidateId, (candidate) => ({
        ...candidate,
        status: "discarded",
        statusUpdatedAt: now()
      }));
    },
    sendAuthoringCandidateToRatification(candidateId: string): AuthoringCandidate {
      return updateCandidate(state, updateState, candidateId, (candidate) => {
        if (candidate.status === "queued_for_ratification" || candidate.status === "ratified") return candidate;
        return {
          ...candidate,
          status: "queued_for_ratification",
          statusUpdatedAt: now(),
          ratificationCandidateId: `ratify_${candidate.id}`
        };
      });
    },
    ratifyRetrievalFacet(candidateId: string) {
      const candidate = findCandidateByRatificationId(state, candidateId);
      if (!candidate) throw new Error("Ratification Candidate does not exist");
      const run = Object.values(state.latestAuthoringRuns).find((item) =>
        item.candidates.some((runCandidate) => runCandidate.id === candidate.id)
      );
      if (!run) throw new Error("Authoring Run does not exist");
      const studyContextId = run.run.studyContextId;
      const deck = getDeck(studyContextId);
      const source = state.sources.find((item) => candidate.sourceAnchorIds.includes(item.id));
      const card = candidateToReviewCard(candidate, {
        deck,
        source,
        now: now()
      });
      updateState((currentState) => ({
        ...currentState,
        cards: currentState.cards.some((item) => item.facetId === card.facetId)
          ? currentState.cards
          : [...currentState.cards, card],
        decks: currentState.decks.map((item) =>
          item.id === studyContextId
            ? {
                ...item,
                cardCount: item.cardCount + 1,
                dueCount: item.dueCount + 1,
                facets: item.facets + 1,
                due: item.due + 1,
                updatedAt: now()
              }
            : item
        ),
        latestAuthoringRuns: updateRunCandidate(currentState.latestAuthoringRuns, candidate.id, {
          ...candidate,
          status: "ratified",
          statusUpdatedAt: now()
        }),
        recent: [`Ratified ${candidate.conceptLabel} in ${deck.name}`, ...currentState.recent].slice(0, 6)
      }));
      return { candidateId, reviewCardId: card.facetId };
    },
    openContextChatThread,
    startReviewFollowUpThread(input: ReviewFollowUpLaunch): ChatDockOpenResult {
      if (!input.feedbackVerdictId || !input.learnerResponsePayload) {
        const contextThread = openContextChatThread(input.studyContextId);
        return {
          ok: false,
          thread: contextThread.thread,
          errorCode: "feedback_verdict_required",
          notice: "A Feedback Verdict is required before review follow-up chat can open."
        };
      }
      const verdict = Object.values(state.feedbackJobs).find((record) => record.verdict?.id === input.feedbackVerdictId)?.verdict;
      const card = state.cards.find((item) => item.promptInstance.studyContextId === input.studyContextId && item.facetId === verdict?.retrievalFacetId);
      if (!verdict || !card || !input.sessionId) {
        const contextThread = openContextChatThread(input.studyContextId);
        return {
          ok: false,
          thread: contextThread.thread,
          errorCode: "missing_review_anchor",
          notice: "The Review follow-up anchor is stale. Opening context chat instead."
        };
      }
      const learnerResponse: LearnerResponse = {
        id: verdict.learnerResponseId,
        sessionId: input.sessionId,
        promptInstanceId: card.promptInstance.id,
        retrievalFacetId: card.facetId,
        studyContextId: input.studyContextId,
        payload: input.learnerResponsePayload,
        submittedAt: now()
      };
      const thread: ChatDockThread = {
        id: `review_${input.sessionId}_${verdict.id}`,
        mode: "review_follow_up",
        studyContextId: input.studyContextId,
        title: "Review follow-up",
        openedAt: now(),
        anchor: {
          sessionId: input.sessionId,
          promptInstance: card.promptInstance,
          answerKey: card.promptInstance.answerKey,
          learnerResponse,
          feedbackVerdict: verdict,
          sourceAnchorIds: verdict.sourceAnchorIds
        }
      };
      updateState((currentState) => ({
        ...currentState,
        chatThreads: {
          ...currentState.chatThreads,
          [thread.id]: thread
        }
      }));
      return { ok: true, thread };
    },
    async sendChatDockTurn(thread: ChatDockThread, userTurn: string): Promise<ChatTurnResponse> {
      return sendBrowserChatTurn({
        state,
        thread,
        userTurn,
        runModelText
      });
    },
    async sendChatTurn(studyContextId: string, userTurn: string): Promise<ChatTurnResponse> {
      const opened = openContextChatThread(studyContextId);
      return sendBrowserChatTurn({
        state,
        thread: opened.thread,
        userTurn,
        runModelText
      });
    },
    getInsights(studyContextId: string): InsightsView {
      try {
        return fixtureDataClient.getInsights(studyContextId) as InsightsView;
      } catch {
        const deck = getDeck(studyContextId);
        return {
          statistics: {
            studyContextId,
            dueCount: deck.dueCount,
            reviewVolume: Math.max(1, deck.cardCount),
            observedRetention: { remembered: Math.round(deck.retention * deck.cardCount), total: Math.max(1, deck.cardCount), rate: deck.retention },
            calibrationRate: { calibrationOutcomes: 0, totalReviewOutcomes: Math.max(1, deck.cardCount), rate: 0 },
            weakRetrievalFacets: [],
            memoryRatings: {
              total: Math.max(1, deck.cardCount),
              again: { count: 0, pct: 0 },
              hard: { count: 0, pct: 0 },
              good: { count: Math.max(1, deck.cardCount), pct: 100 },
              easy: { count: 0, pct: 0 }
            },
            signalCounts: { critical: 0, declining: 0, improving: 0 },
            teachBackGaps: []
          },
          openLearnerModel: {
            studyContextId,
            concepts: getCards(studyContextId).slice(0, 8).map((card) => ({
              conceptId: card.promptInstance.references.conceptId,
              label: card.concept,
              masteryScore: 0.62,
              ratifiedFacetCount: 1,
              evidenceTraceIds: {
                memory: [card.facetId],
                calibration: [],
                efficacy: [],
                scopeConfidence: []
              }
            }))
          },
          semanticIndex: {
            studyContextId,
            status: "ready",
            recordCount: getCards(studyContextId).length,
            lastSequence: getCards(studyContextId).length,
            rebuiltAt: now()
          }
        };
      }
    },
    rebuildSemanticMemory(studyContextId: string) {
      return { studyContextId, status: "ready" };
    },
    routeVoiceTranscript(input: {
      readonly target: "review" | "chat" | "teach-back";
      readonly text: string;
      readonly sessionId?: string;
      readonly promptInstanceId?: string;
      readonly threadId?: string;
      readonly studyContextId?: string;
      readonly attemptId?: string;
    }): VoiceTranscriptRouteResult {
      return {
        status: "routed",
        target: input.target,
        transcriptId: `transcript_${Date.now()}`,
        sessionId: input.sessionId,
        promptInstanceId: input.promptInstanceId,
        threadId: input.threadId,
        studyContextId: input.studyContextId,
        attemptId: input.attemptId
      };
    }
  };
}

function seedBrowserDemoState(): BrowserDemoState {
  const fixtureDashboard = fixtureDataClient.getDashboard() as Dashboard;
  const decks = cloneJson<readonly StudyContextSummary[]>(fixtureDashboard.contexts);
  const sources = decks.flatMap((deck) => {
    try {
      const workspace = fixtureDataClient.getAuthoringWorkspace(deck.id) as AuthoringWorkspaceState;
      return workspace.sources.map((source): BrowserAuthoringSource => ({
        ...source,
        body: defaultSourceBody(source)
      }));
    } catch {
      return [];
    }
  });
  const cards = decks.flatMap((deck) => {
    try {
      const queue = fixtureDataClient.getReviewQueue(deck.id) as readonly ReviewCard[];
      return queue.map((card) => normalizeSeedCard(card, deck.id));
    } catch {
      return [];
    }
  });
  return {
    version: 1,
    modelConnection: DEFAULT_MODEL_CONNECTION,
    decks,
    sources,
    cards,
    latestAuthoringRuns: {},
    reviewedCardIds: {},
    learnerResponses: {},
    feedbackJobs: {},
    teachBackAttempts: {},
    chatThreads: {},
    recent: fixtureDashboard.recent
  };
}

function loadState(storage: BrowserDemoStorage): BrowserDemoState {
  const stored = storage.getItem(STORAGE_KEY);
  if (!stored) return seedBrowserDemoState();
  try {
    const parsed = JSON.parse(stored) as BrowserDemoState;
    if (parsed.version !== 1) return seedBrowserDemoState();
    return {
      ...seedBrowserDemoState(),
      ...parsed,
      modelConnection: {
        ...DEFAULT_MODEL_CONNECTION,
        ...parsed.modelConnection,
        apiKeyConfigured: Boolean(parsed.modelApiKey)
      }
    };
  } catch {
    return seedBrowserDemoState();
  }
}

function resolveBrowserStorage(): BrowserDemoStorage {
  try {
    if (globalThis.localStorage) return globalThis.localStorage;
  } catch {
    // Fall through to memory storage.
  }
  return createMemoryStorage();
}

function createMemoryStorage(): BrowserDemoStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    }
  };
}

function resolveFetch(): BrowserDemoFetch {
  if (typeof globalThis.fetch === "function") return globalThis.fetch.bind(globalThis);
  throw new Error("Browser demo model calls require fetch.");
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function activeDecks(state: BrowserDemoState): readonly StudyContextSummary[] {
  return state.decks.filter((deck) => deck.status !== "archived");
}

function browserStorageInfo(connection: ModelConnectionConfig, checkedAt: string): StorageInfo {
  return {
    runtime: {
      databaseMode: "injected",
      databasePath: "browser:localStorage",
      demoMode: true,
      modelSource: connection.source,
      modelRuntime: connection.runtime
    },
    health: {
      status: "ok",
      checkedAt,
      databaseMode: "injected",
      databasePath: "browser:localStorage",
      dataDirectory: "Browser localStorage",
      defaultBackupDirectory: "Browser localStorage",
      dataPresent: true,
      writable: true,
      sqliteIntegrity: "not_checked"
    }
  };
}

function browserLocalModelRuntime(checkedAt: string): LocalModelRuntimeStatus {
  return {
    status: "stopped",
    managed: false,
    runtime: "llama.cpp",
    baseUrl: "browser:byok",
    port: 0,
    checkedAt
  };
}

function decorateDeck(state: BrowserDemoState, deck: StudyContextSummary): StudyContextSummary {
  const reviewed = new Set(state.reviewedCardIds[deck.id] ?? []);
  const dueReviewed = state.cards.filter((card) => card.promptInstance.studyContextId === deck.id && reviewed.has(card.facetId)).length;
  const due = Math.max(0, deck.dueCount - dueReviewed);
  return {
    ...deck,
    due,
    dueCount: due
  };
}

function defaultSourceBody(source: AuthoringSourceItem): string {
  if (source.id === "src-prob-lecture-4") {
    return "The posterior is proportional to the likelihood times the prior. Conditional probability compares P(A and B) with P(B).";
  }
  if (source.id === "src-prob-lecture-5") {
    return "Events A and B are independent when P(A and B) = P(A) * P(B).";
  }
  if (source.id === "src-cfa-derivatives") {
    return "A derivative is a financial instrument whose value is derived from an underlying asset.";
  }
  return `${source.title}. Use this source as the authority for generated study cards.`;
}

function normalizeSeedCard(card: ReviewCard, studyContextId: string): ReviewCard {
  if (card.promptInstance.studyContextId === studyContextId) return cloneJson(card);
  const promptInstance = {
    ...card.promptInstance,
    studyContextId,
    references: {
      ...card.promptInstance.references,
      retrievalFacetId: card.facetId
    },
    scopeAnchor: {
      ...card.promptInstance.scopeAnchor,
      retrievalFacetId: card.facetId
    }
  } as PromptInstance;
  return {
    ...cloneJson(card),
    promptInstance
  };
}

function isCardDue(card: ReviewCardSummary, now: string): boolean {
  return new Date(card.scheduler.due).getTime() <= new Date(now).getTime();
}

function toReviewCardSummary(card: ReviewCard, reviewed: boolean): ReviewCardSummary {
  const dueDate = reviewed ? addDays(new Date(), 7).toISOString() : dueToIso(card.fsrs.due);
  return {
    id: card.facetId,
    deckId: card.promptInstance.studyContextId,
    conceptId: card.promptInstance.references.conceptId,
    conceptLabel: card.concept,
    promptFormats: [card.promptInstance.promptKind],
    primaryPromptFormat: card.promptInstance.promptKind,
    expectedRecall: card.promptInstance.expectedRecall,
    answerKeySummary: card.promptInstance.answerKey.expected,
    sourceAnchorIds: card.promptInstance.scopeAnchor.sourceAnchorIds,
    scheduler: {
      state: reviewed ? "Review" : card.fsrs.state,
      due: dueDate,
      lastReview: reviewed ? new Date().toISOString() : undefined,
      reps: card.fsrs.reps + (reviewed ? 1 : 0),
      lapses: card.fsrs.lapses,
      stability: card.fsrs.stability,
      difficulty: card.fsrs.difficulty
    },
    ratifiedAt: card.promptInstance.renderedAt
  };
}

function dueToIso(value: string): string {
  if (value === "today") return RENDERED_AT;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? RENDERED_AT : parsed.toISOString();
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function buildAuthoringWorkspace(state: BrowserDemoState, studyContextId: string): AuthoringWorkspaceState {
  return {
    sources: state.sources.filter((source) => source.studyContextId === studyContextId),
    skillAssets: browserAuthoringSkillAssets(),
    providerCapabilities: browserAuthoringProviders(Boolean(state.modelApiKey)),
    defaultLanguagePolicy: {
      sourceLanguage: "en",
      outputLanguage: "en"
    },
    latestPreview: state.latestAuthoringRuns[studyContextId]
      ? {
          studyContextId,
          sourceIds: state.latestAuthoringRuns[studyContextId]!.run.sourceIds,
          languagePolicy: state.latestAuthoringRuns[studyContextId]!.run.languagePolicy,
          skillAssets: browserAuthoringSkillAssets().filter((asset) =>
            state.latestAuthoringRuns[studyContextId]!.run.skillAssetRefs.some((ref) => ref.id === asset.id)
          ),
          sourceChunkCount: state.sources.filter((source) =>
            state.latestAuthoringRuns[studyContextId]!.run.sourceIds.includes(source.id)
          ).reduce((total, source) => total + source.chunkCount, 0)
        }
      : undefined,
    latestRun: state.latestAuthoringRuns[studyContextId],
    candidates: state.latestAuthoringRuns[studyContextId]?.candidates ?? []
  };
}

function browserAuthoringSkillAssets(): readonly AuthoringSkillAsset[] {
  return [
    {
      id: "builtin.recall-from-source",
      version: "2026-05-31.1",
      promptKind: "recall",
      title: "Recall from source",
      description: "Generate direct written-answer prompts grounded in selected chunks.",
      developerEditable: true
    },
    {
      id: "builtin.cloze-from-source",
      version: "2026-05-31.1",
      promptKind: "cloze",
      title: "Cloze from source",
      description: "Generate fillable spans for exact formulas and definitions.",
      developerEditable: true
    },
    {
      id: "builtin.choice-from-source",
      version: "2026-05-31.1",
      promptKind: "choice",
      title: "Choice from source",
      description: "Generate MCQ candidates with grounded distractor rationales.",
      developerEditable: true
    }
  ];
}

function browserAuthoringProviders(apiKeyConfigured: boolean): readonly AuthoringRecipeProviderCapability[] {
  return [
    {
      id: "browser.byok-authoring",
      title: "Browser BYOK Authoring",
      execution: "cloud",
      supportedContentTypes: ["text/plain", "text/markdown"],
      promptFormats: ["recall", "cloze", "choice"],
      license: {
        spdx: "Provider terms",
        strongerCopyleft: false,
        implementationRequired: false,
        note: "Runs from the browser against the learner-configured OpenAI-compatible API."
      },
      availability: apiKeyConfigured
        ? { status: "available" }
        : { status: "unavailable", reason: "Configure an API key in Settings." }
    }
  ];
}

function previewAuthoringRun(state: BrowserDemoState, studyContextId: string, input: PreviewAuthoringRunRequest): AuthoringRunPreview {
  const selectedSources = state.sources.filter((source) => source.studyContextId === studyContextId && input.sourceIds.includes(source.id));
  const selectedSkills = browserAuthoringSkillAssets().filter((asset) => input.skillAssetIds.includes(asset.id));
  if (!input.languagePolicy) throw new Error("Authoring language policy is required");
  return {
    studyContextId,
    sourceIds: selectedSources.map((source) => source.id),
    languagePolicy: input.languagePolicy,
    skillAssets: selectedSkills,
    sourceChunkCount: selectedSources.reduce((total, source) => total + source.chunkCount, 0)
  };
}

async function generateAuthoringRun(input: {
  readonly preview: AuthoringRunPreview;
  readonly requestedAt: string;
  readonly runModelText: (input: { readonly messages: readonly BrowserModelMessage[]; readonly responseFormat?: "json"; readonly maxTokens?: number }) => Promise<BrowserModelResult>;
  readonly state: BrowserDemoState;
  readonly now: () => string;
}): Promise<AuthoringRunResult> {
  const sourceText = input.state.sources
    .filter((source) => input.preview.sourceIds.includes(source.id))
    .map((source) => `Source ${source.id}: ${source.title}\n${source.body ?? defaultSourceBody(source)}`)
    .join("\n\n");
  const skillList = input.preview.skillAssets.map((skill) => skill.promptKind).join(", ");
  const result = await input.runModelText({
    responseFormat: "json",
    maxTokens: 1800,
    messages: [
      {
        role: "system",
        content: [
          "You generate Synapse Draft Cards from source material.",
          "Return only JSON with a candidates array.",
          "Each candidate must include conceptLabel, promptText, expectedRecall, promptKind, and sourceQuote.",
          "promptKind must be one of recall, cloze, choice.",
          "For choice, include choices with text, isCorrect, and rationale."
        ].join(" ")
      },
      {
        role: "user",
        content: [
          `Requested prompt kinds: ${skillList}.`,
          `Language policy: ${input.preview.languagePolicy.sourceLanguage} to ${input.preview.languagePolicy.outputLanguage}.`,
          "Source material:",
          sourceText
        ].join("\n")
      }
    ]
  });
  const parsed = parseAuthoringModelOutput(result.text);
  const runId = `authoring_${Date.now()}`;
  const candidates = input.preview.skillAssets.map((skill, index) => {
    const raw = parsed[index] ?? parsed.find((item) => item.promptKind === skill.promptKind) ?? parsed[0];
    return modelCandidateToAuthoringCandidate(raw, {
      runId,
      promptKind: skill.promptKind,
      index,
      preview: input.preview,
      source: input.state.sources.find((source) => input.preview.sourceIds.includes(source.id)),
      modelResponseId: result.id,
      createdAt: input.now()
    });
  });
  const run: AuthoringRun = {
    id: runId,
    studyContextId: input.preview.studyContextId,
    sourceIds: input.preview.sourceIds,
    languagePolicy: input.preview.languagePolicy,
    skillAssetRefs: input.preview.skillAssets.map((asset) => ({ id: asset.id, version: asset.version })),
    status: candidates.some((candidate) => candidate.status === "rejected") ? "completed_with_rejections" : "completed",
    requestedAt: input.requestedAt,
    completedAt: input.now(),
    modelResponseId: result.id,
    generationTraceId: `browser_${runId}`
  };
  return {
    run,
    candidates,
    createdConceptIds: candidates
      .filter((candidate) => candidate.status === "valid")
      .map((candidate) => `${candidate.id}_concept`)
  };
}

type ParsedAuthoringCandidate = {
  readonly conceptLabel?: string;
  readonly promptText?: string;
  readonly expectedRecall?: string;
  readonly promptKind?: PromptFormat;
  readonly sourceQuote?: string;
  readonly choices?: readonly {
    readonly text?: string;
    readonly isCorrect?: boolean;
    readonly rationale?: string;
  }[];
};

function parseAuthoringModelOutput(text: string): readonly ParsedAuthoringCandidate[] {
  const value = parseModelJson(text);
  const candidates = readObject(value)?.candidates;
  if (!Array.isArray(candidates)) return [];
  return candidates.filter((item): item is ParsedAuthoringCandidate => Boolean(item && typeof item === "object"));
}

function modelCandidateToAuthoringCandidate(raw: ParsedAuthoringCandidate | undefined, input: {
  readonly runId: string;
  readonly promptKind: PromptFormat;
  readonly index: number;
  readonly preview: AuthoringRunPreview;
  readonly source?: BrowserAuthoringSource;
  readonly modelResponseId: string;
  readonly createdAt: string;
}): AuthoringCandidate {
  const promptKind = input.promptKind;
  const sourceId = input.source?.id ?? input.preview.sourceIds[0] ?? "browser-source";
  const conceptLabel = raw?.conceptLabel?.trim() || fallbackConceptLabel(input.source, input.index);
  const expectedRecall = raw?.expectedRecall?.trim() || raw?.sourceQuote?.trim() || "Review the selected source and recall the core relationship.";
  const promptText = raw?.promptText?.trim() || `What should you remember about ${conceptLabel}?`;
  const sourceQuote = raw?.sourceQuote?.trim() || expectedRecall;
  const sourceQuotes: readonly AnswerKeySourceQuote[] = [{
    sourceId,
    sourceChunkId: `${sourceId}#chunk-1`,
    quote: sourceQuote
  }];
  const answerKey: AnswerKey = {
    expected: expectedRecall,
    acceptedVariants: [],
    rubric: ["Matches the source-backed idea", "Avoids unsupported additions"],
    sourceAnchorIds: [sourceId],
    sourceQuotes
  };
  const policy = promptFormatPolicy(promptKind, {
    promptText,
    expectedRecall,
    choices: raw?.choices
  });
  const validationIssues = raw && raw.conceptLabel && raw.expectedRecall && raw.promptText
    ? []
    : [{
        field: "model_output",
        code: "invalid_model_output" as const,
        message: "The model output was incomplete; review this Draft Card before approval."
      }];
  return {
    id: `${input.runId}_${promptKind}_${input.index + 1}`,
    runId: input.runId,
    status: validationIssues.length > 0 ? "rejected" : "valid",
    statusUpdatedAt: input.createdAt,
    conceptLabel,
    promptText,
    expectedRecall,
    answerKey,
    promptFormatPolicy: policy,
    sourceAnchorIds: [sourceId],
    sourceChunkIds: [`${sourceId}#chunk-1`],
    sourceQuotes,
    modelResponseId: input.modelResponseId,
    generationTraceId: `browser_trace_${input.runId}_${input.index + 1}`,
    validationIssues,
    createdAt: input.createdAt
  };
}

function fallbackConceptLabel(source: BrowserAuthoringSource | undefined, index: number): string {
  if (!source) return `Source concept ${index + 1}`;
  return source.title.replace(/\.(md|txt)$/i, "").slice(0, 72) || `Source concept ${index + 1}`;
}

function promptFormatPolicy(promptKind: PromptFormat, input: {
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly choices?: readonly {
    readonly text?: string;
    readonly isCorrect?: boolean;
    readonly rationale?: string;
  }[];
}): PromptFormatPolicy {
  if (promptKind === "cloze") {
    return {
      primary: "cloze",
      alternates: ["recall"],
      recall: { promptText: input.promptText },
      cloze: makeClozeSpec(input.expectedRecall)
    };
  }
  if (promptKind === "choice") {
    return {
      primary: "choice",
      alternates: ["recall"],
      recall: { promptText: input.promptText },
      choice: {
        options: normalizeChoiceOptions(input.expectedRecall, input.choices)
      }
    };
  }
  return {
    primary: "recall",
    alternates: ["cloze", "choice"],
    recall: { promptText: input.promptText }
  };
}

function makeClozeSpec(text: string): ClozePromptSpec {
  const answer = text.split(/\s+/).find((word) => word.replace(/[^A-Za-z0-9]/g, "").length > 4) ?? text.split(/\s+/)[0] ?? text;
  const start = Math.max(0, text.indexOf(answer));
  return {
    text,
    spans: [{
      id: "span_1",
      start,
      end: start + answer.length,
      answer
    }]
  };
}

function normalizeChoiceOptions(expectedRecall: string, choices: ParsedAuthoringCandidate["choices"]): readonly ChoicePromptOption[] {
  const normalized = (choices ?? [])
    .filter((choice) => choice.text?.trim())
    .slice(0, 4)
    .map((choice, index): ChoicePromptOption => ({
      id: `choice_${index + 1}`,
      text: choice.text!.trim(),
      isCorrect: Boolean(choice.isCorrect),
      rationale: choice.rationale
    }));
  if (normalized.some((choice) => choice.isCorrect)) return normalized;
  return [
    { id: "correct", text: expectedRecall, isCorrect: true, rationale: "Matches the source-backed answer." },
    { id: "near", text: "A related but incomplete statement from the same topic.", isCorrect: false, rationale: "It does not capture the expected recall." },
    { id: "reverse", text: "The relationship is reversed.", isCorrect: false, rationale: "It reverses the direction of the explanation." }
  ];
}

function updateCandidate(
  state: BrowserDemoState,
  updateState: (mutator: (current: BrowserDemoState) => BrowserDemoState) => void,
  candidateId: string,
  mutator: (candidate: AuthoringCandidate) => AuthoringCandidate
): AuthoringCandidate {
  const candidate = Object.values(state.latestAuthoringRuns)
    .flatMap((run) => run.candidates)
    .find((item) => item.id === candidateId);
  if (!candidate) throw new Error("Authoring Candidate does not exist");
  const next = mutator(candidate);
  updateState((currentState) => ({
    ...currentState,
    latestAuthoringRuns: updateRunCandidate(currentState.latestAuthoringRuns, candidateId, next)
  }));
  return next;
}

function updateRunCandidate(
  runs: Record<string, AuthoringRunResult>,
  candidateId: string,
  candidate: AuthoringCandidate
): Record<string, AuthoringRunResult> {
  return Object.fromEntries(Object.entries(runs).map(([studyContextId, run]) => [
    studyContextId,
    {
      ...run,
      candidates: run.candidates.map((item) => item.id === candidateId ? candidate : item)
    }
  ]));
}

function findCandidateByRatificationId(state: BrowserDemoState, ratificationCandidateId: string): AuthoringCandidate | undefined {
  return Object.values(state.latestAuthoringRuns)
    .flatMap((run) => run.candidates)
    .find((candidate) => candidate.ratificationCandidateId === ratificationCandidateId || candidate.id === ratificationCandidateId);
}

function candidateToReviewCard(candidate: AuthoringCandidate, input: {
  readonly deck: StudyContextSummary;
  readonly source?: BrowserAuthoringSource;
  readonly now: string;
}): ReviewCard {
  const promptKind = candidate.promptFormatPolicy?.primary ?? "recall";
  const promptInstance = promptInstanceFromCandidate(candidate, {
    deck: input.deck,
    promptKind,
    now: input.now
  });
  return {
    facetId: `facet_${candidate.id}`,
    concept: candidate.conceptLabel,
    promptInstance,
    source: input.source?.title ?? "Browser demo source",
    classification: "Authority Set",
    fsrs: {
      state: "New",
      reps: 0,
      lapses: 0,
      stability: null,
      difficulty: null,
      due: "today"
    },
    scaffold: [
      { move: "hint", text: `Focus on the source-backed idea: ${candidate.conceptLabel}.` },
      { move: "socratic_question", text: "What relationship or distinction is the prompt testing?" },
      { move: "worked_example", text: candidate.expectedRecall },
      { move: "answer_reveal", text: candidate.expectedRecall }
    ],
    feedbackScenario: {
      result: "failed",
      deterministic: {
        kind: "not_available",
        correctness: "unjudged",
        feedbackText: "Browser BYOK feedback has not judged this response yet."
      },
      job: {
        id: `job_${candidate.id}`,
        sessionId: "browser-demo-session",
        promptInstanceId: promptInstance.id,
        learnerResponseId: `learner_${candidate.id}`,
        retrievalFacetId: `facet_${candidate.id}`,
        studyContextId: input.deck.id,
        status: "failed",
        createdAt: input.now,
        updatedAt: input.now,
        failedAt: input.now,
        errorCode: "not_run",
        errorMessage: "Feedback has not run yet."
      }
    },
    intervals: { Again: "<10m", Hard: "1d", Good: "4d", Easy: "10d" }
  };
}

function promptInstanceFromCandidate(candidate: AuthoringCandidate, input: {
  readonly deck: StudyContextSummary;
  readonly promptKind: PromptFormat;
  readonly now: string;
}): PromptInstance {
  const sourceAnchorIds = candidate.sourceAnchorIds;
  const base: PromptInstanceBase = {
    id: `prompt_${candidate.id}`,
    renderer: "deterministic",
    promptKind: input.promptKind,
    retrievalFacetId: `facet_${candidate.id}`,
    studyContextId: input.deck.id,
    promptText: candidate.promptText ?? candidate.promptFormatPolicy?.recall?.promptText ?? `Recall ${candidate.conceptLabel}.`,
    expectedRecall: candidate.expectedRecall,
    answerKey: candidate.answerKey ?? {
      expected: candidate.expectedRecall,
      sourceAnchorIds
    },
    references: {
      retrievalFacetId: `facet_${candidate.id}`,
      candidateId: candidate.id,
      conceptId: `concept_${candidate.id}`,
      sourceAnchorIds
    },
    scopeAnchor: {
      kind: "retrieval-facet",
      retrievalFacetId: `facet_${candidate.id}`,
      sourceAnchorIds
    },
    renderedAt: input.now
  };
  if (input.promptKind === "cloze") {
    return {
      ...base,
      promptKind: "cloze",
      cloze: candidate.promptFormatPolicy?.cloze ?? makeClozeSpec(candidate.expectedRecall)
    };
  }
  if (input.promptKind === "choice") {
    return {
      ...base,
      promptKind: "choice",
      choices: candidate.promptFormatPolicy?.choice?.options ?? normalizeChoiceOptions(candidate.expectedRecall, undefined)
    };
  }
  return {
    ...base,
    promptKind: "recall"
  };
}

async function completeFeedbackJob(input: {
  readonly job: FeedbackJob;
  readonly card: ReviewCard;
  readonly learnerResponse: LearnerResponse;
  readonly runModelText: (input: { readonly messages: readonly BrowserModelMessage[]; readonly responseFormat?: "json"; readonly maxTokens?: number }) => Promise<BrowserModelResult>;
  readonly updateState: (mutator: (current: BrowserDemoState) => BrowserDemoState) => void;
  readonly now: () => string;
}) {
  try {
    const result = await input.runModelText({
      responseFormat: "json",
      maxTokens: 800,
      messages: [
        {
          role: "system",
          content: [
            "You judge a flashcard answer for Synapse.",
            "Return JSON with correctness, feedbackText, missingPieces, misconceptionTags, and suggestedMemoryOutcome.",
            "correctness must be correct, partial, incorrect, or unjudgeable.",
            "suggestedMemoryOutcome must be Again, Hard, Good, or Easy."
          ].join(" ")
        },
        {
          role: "user",
          content: [
            `Prompt: ${input.card.promptInstance.promptText}`,
            `Expected answer: ${input.card.promptInstance.expectedRecall}`,
            `Learner response: ${learnerResponseText(input.learnerResponse.payload)}`
          ].join("\n")
        }
      ]
    });
    const verdict = feedbackVerdictFromModel({
      text: result.text,
      modelResult: result,
      job: input.job,
      card: input.card,
      now: input.now()
    });
    const completedJob: FeedbackJob = {
      ...input.job,
      status: "completed",
      verdictId: verdict.id,
      updatedAt: input.now(),
      completedAt: input.now()
    };
    input.updateState((currentState) => ({
      ...currentState,
      feedbackJobs: {
        ...currentState.feedbackJobs,
        [input.job.id]: { feedbackJob: completedJob, verdict }
      }
    }));
  } catch (error) {
    const failedJob: FeedbackJob = {
      ...input.job,
      status: "failed",
      updatedAt: input.now(),
      failedAt: input.now(),
      errorCode: "browser_model_failed",
      errorMessage: error instanceof Error ? error.message : "Browser model feedback failed"
    };
    input.updateState((currentState) => ({
      ...currentState,
      feedbackJobs: {
        ...currentState.feedbackJobs,
        [input.job.id]: { feedbackJob: failedJob }
      }
    }));
  }
}

function feedbackVerdictFromModel(input: {
  readonly text: string;
  readonly modelResult: BrowserModelResult;
  readonly job: FeedbackJob;
  readonly card: ReviewCard;
  readonly now: string;
}): FeedbackVerdict {
  const value = readObject(parseModelJson(input.text));
  const correctness = readCorrectness(value?.correctness);
  return {
    id: `verdict_${input.job.id}`,
    jobId: input.job.id,
    sessionId: input.job.sessionId,
    promptInstanceId: input.job.promptInstanceId,
    learnerResponseId: input.job.learnerResponseId,
    retrievalFacetId: input.job.retrievalFacetId,
    studyContextId: input.job.studyContextId,
    correctness,
    missingPieces: readStringArray(value?.missingPieces),
    misconceptionTags: readStringArray(value?.misconceptionTags),
    sourceAnchorIds: input.card.promptInstance.scopeAnchor.sourceAnchorIds,
    suggestedMemoryOutcome: readMemoryOutcome(value?.suggestedMemoryOutcome, correctness),
    feedbackText: typeof value?.feedbackText === "string" && value.feedbackText.trim()
      ? value.feedbackText.trim()
      : fallbackFeedbackText(correctness),
    model: {
      responseId: input.modelResult.id,
      model: input.modelResult.model
    },
    createdAt: input.now
  };
}

function learnerResponseText(payload: LearnerResponsePayload): string {
  if (payload.kind === "choice") return `Selected option: ${payload.selectedOptionId}`;
  if (payload.kind === "cloze") return payload.answers.map((answer) => `${answer.spanId}: ${answer.text}`).join("; ");
  return payload.text;
}

function readCorrectness(value: unknown): FeedbackVerdict["correctness"] {
  if (value === "correct" || value === "partial" || value === "incorrect" || value === "unjudgeable") return value;
  return "unjudgeable";
}

function readMemoryOutcome(value: unknown, correctness: FeedbackVerdict["correctness"]): FeedbackVerdict["suggestedMemoryOutcome"] {
  if (correctness === "incorrect") return "Again";
  if (value === "Again" || value === "Hard" || value === "Good" || value === "Easy") return value;
  if (correctness === "correct") return "Good";
  if (correctness === "partial") return "Hard";
  return undefined;
}

function fallbackFeedbackText(correctness: FeedbackVerdict["correctness"]): string {
  if (correctness === "correct") return "This matches the expected answer.";
  if (correctness === "partial") return "This is partly correct, but it misses some expected detail.";
  if (correctness === "incorrect") return "This does not match the expected answer yet.";
  return "The model could not judge this answer confidently.";
}

async function sendBrowserChatTurn(input: {
  readonly state: BrowserDemoState;
  readonly thread: ChatDockThread;
  readonly userTurn: string;
  readonly runModelText: (input: { readonly messages: readonly BrowserModelMessage[]; readonly responseFormat?: "json"; readonly maxTokens?: number }) => Promise<BrowserModelResult>;
}): Promise<ChatTurnResponse> {
  const deck = input.state.decks.find((item) => item.id === input.thread.studyContextId);
  const cards = input.state.cards
    .filter((card) => card.promptInstance.studyContextId === input.thread.studyContextId)
    .slice(0, 8)
    .map((card) => `- ${card.concept}: ${card.promptInstance.expectedRecall}`)
    .join("\n");
  const anchor = input.thread.anchor;
  const result = await input.runModelText({
    maxTokens: 900,
    messages: [
      {
        role: "system",
        content: [
          "You are Synapse, a concise study copilot.",
          "Ground answers in the provided demo deck context.",
          "You may propose study cards, but do not claim to directly mutate the scheduler."
        ].join(" ")
      },
      {
        role: "user",
        content: [
          `Deck: ${deck?.name ?? input.thread.studyContextId}`,
          cards ? `Review cards:\n${cards}` : "Review cards: none yet.",
          anchor ? `Review follow-up anchor:\nPrompt: ${anchor.promptInstance.promptText}\nExpected: ${anchor.answerKey.expected}\nLearner: ${learnerResponseText(anchor.learnerResponse.payload)}\nVerdict: ${anchor.feedbackVerdict.feedbackText}` : "",
          `Learner asks: ${input.userTurn}`
        ].filter(Boolean).join("\n\n")
      }
    ]
  });
  const events: ChatTurnEvent[] = [{
    kind: "grounded-response",
    text: result.text.trim() || "I could not produce a grounded response."
  }];
  if (/\b(card|save|turn|make|draft)\b/i.test(input.userTurn)) {
    events.push({
      kind: "proposal",
      toolName: "retrievalFacet.propose",
      mutationClass: "proposal",
      result: {
        proposal: {
          title: "Possible Draft Card",
          scheduled: false,
          requiresRatification: true
        }
      }
    });
  }
  return {
    studyContextId: input.thread.studyContextId,
    threadId: input.thread.id,
    checkpointId: `checkpoint_${Date.now()}`,
    events
  };
}

type BrowserModelMessage = {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
};

type BrowserModelResult = {
  readonly id: string;
  readonly model: string;
  readonly text: string;
};

async function callOpenAiCompatibleModel(input: {
  readonly connection: ModelConnectionConfig;
  readonly apiKey?: string;
  readonly fetcher: BrowserDemoFetch;
  readonly messages: readonly BrowserModelMessage[];
  readonly responseFormat?: "json";
  readonly maxTokens?: number;
}): Promise<BrowserModelResult> {
  if (input.connection.source !== "api") {
    throw new Error("Browser demo model calls require API mode.");
  }
  if (!input.apiKey) {
    throw new Error("Add an API key in Settings to use browser BYOK model calls.");
  }
  const url = `${input.connection.baseUrl.replace(/\/+$/, "")}/chat/completions`;

  let payload = await postBrowserChatCompletion(input, url, true);
  if (!payload.response.ok && shouldRetryWithoutJsonResponseFormat(input.responseFormat, payload)) {
    payload = await postBrowserChatCompletion(
      {
        ...input,
        messages: [
          ...input.messages,
          {
            role: "system",
            content: "Return only valid JSON text. Do not wrap the JSON in Markdown fences."
          }
        ]
      },
      url,
      false
    );
  }

  if (!payload.response.ok) {
    throw new Error(payload.errorMessage);
  }
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Model response did not include message content.");
  return {
    id: payload.id ?? `browser_model_${Date.now()}`,
    model: payload.model ?? input.connection.model,
    text: content
  };
}

type BrowserChatCompletionPayload = {
  readonly id?: string;
  readonly model?: string;
  readonly error?: { readonly message?: string };
  readonly choices?: readonly {
    readonly message?: { readonly content?: string | null };
    readonly finish_reason?: string;
  }[];
};

async function postBrowserChatCompletion(
  input: {
    readonly connection: ModelConnectionConfig;
    readonly apiKey?: string;
    readonly fetcher: BrowserDemoFetch;
    readonly messages: readonly BrowserModelMessage[];
    readonly responseFormat?: "json";
    readonly maxTokens?: number;
  },
  url: string,
  includeJsonResponseFormat: boolean
): Promise<BrowserChatCompletionPayload & { readonly response: Response; readonly errorMessage: string }> {
  const response = await input.fetcher(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${input.apiKey}`
    },
    body: JSON.stringify({
      model: input.connection.model,
      messages: input.messages,
      temperature: input.connection.temperature ?? 0.2,
      max_tokens: input.maxTokens ?? 700,
      ...(input.responseFormat === "json" && includeJsonResponseFormat ? { response_format: { type: "json_object" } } : {})
    })
  });
  const text = await response.text();
  const payload = parseBrowserChatCompletionPayload(text);
  return {
    ...payload,
    response,
    errorMessage: payload.error?.message ??
      (text.trim() ? text.trim().slice(0, 500) : `Model request failed with HTTP ${response.status}`)
  };
}

function parseBrowserChatCompletionPayload(text: string): BrowserChatCompletionPayload {
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as BrowserChatCompletionPayload;
  } catch {
    return {};
  }
}

function shouldRetryWithoutJsonResponseFormat(
  responseFormat: "json" | undefined,
  payload: BrowserChatCompletionPayload & { readonly response: Response; readonly errorMessage: string }
): boolean {
  if (responseFormat !== "json" || payload.response.ok) return false;
  if (![400, 404, 422].includes(payload.response.status)) return false;
  return /response[_ -]?format|json[_ -]?object|json mode|unsupported.*json|not support.*json/i.test(payload.errorMessage);
}

function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return {};
    try {
      return JSON.parse(match[0]);
    } catch {
      return {};
    }
  }
}

function readObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function readStringArray(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "deck";
}

function uniqueId(prefix: string, slug: string, existing: readonly string[]): string {
  const base = `${prefix}-${slug}`;
  if (!existing.includes(base)) return base;
  let index = 2;
  while (existing.includes(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

function performanceNow(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
