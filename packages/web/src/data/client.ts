import { createBrowserDemoDataClient } from "./browserDemo";
import { fixtureDataClient } from "./fixtures";
import { createHttpDataClient } from "./http";
import type { DataClient } from "./types";

const env = (import.meta as unknown as { readonly env?: Record<string, string | undefined> }).env;

export const dataClient: DataClient = createDataClientFromEnv(env);

export function createDataClientFromEnv(envValues: Record<string, string | undefined> | undefined): DataClient {
  const configuredBaseUrl = resolveConfiguredBaseUrl(envValues);
  if (configuredBaseUrl) return createHttpDataClient(configuredBaseUrl);
  if (envValues?.VITE_SYNAPSE_DATA_SOURCE === "browser") return createBrowserDemoDataClient();
  if (envValues?.VITE_SYNAPSE_DATA_SOURCE === "fixture") return fixtureDataClient;
  return createUnavailableDataClient();
}

function resolveConfiguredBaseUrl(envValues: Record<string, string | undefined> | undefined): string | undefined {
  return envValues?.VITE_SYNAPSE_API_BASE_URL ??
    (envValues?.VITE_SYNAPSE_DATA_SOURCE === "http" ? "http://127.0.0.1:4184/api" : undefined);
}

function createUnavailableDataClient(): DataClient {
  const message = "Synapse API base URL is not configured. Start the app with pnpm dev or set VITE_SYNAPSE_API_BASE_URL. Static demos require VITE_SYNAPSE_DATA_SOURCE=browser or fixture.";
  const fail = async () => {
    throw new Error(message);
  };

  return {
    getHealth: fail,
    getStorageInfo: fail,
    createStorageBackup: fail,
    restoreStorageBackup: fail,
    resetStorage: fail,
    getLocalModels: fail,
    importLocalModel: fail,
    scanLocalModels: fail,
    selectLocalModel: fail,
    deleteLocalModel: fail,
    openLocalModelFolder: fail,
    getLocalModelRuntime: fail,
    startLocalModelRuntime: fail,
    stopLocalModelRuntime: fail,
    restartLocalModelRuntime: fail,
    checkLocalModelRuntime: fail,
    checkLocalModel: fail,
    getModelConnection: fail,
    updateModelConnection: fail,
    getDashboard: fail,
    createDeck: fail,
    renameDeck: fail,
    archiveDeck: fail,
    listDeckReviewCards: fail,
    getReviewCard: fail,
    listContexts: fail,
    getContext: fail,
    updateStudyContextLanguage: fail,
    getReviewQueue: fail,
    startReviewSession: fail,
    submitLearnerResponse: fail,
    startFeedbackJob: fail,
    getFeedbackJob: fail,
    submitMemoryOutcome: fail,
    submitCalibrationOutcome: fail,
    startTeachBackAttempt: fail,
    getLatestTeachBackAttempt: fail,
    submitTeachBackExplanation: fail,
    completeTeachBackAttempt: fail,
    proposeTeachBackGapCandidate: fail,
    getAuthoringWorkspace: fail,
    addSourceToInbox: fail,
    listVersionedSkillAssets: fail,
    listAuthoringRecipeProviders: fail,
    previewAuthoringRun: fail,
    startAuthoringRun: fail,
    discardAuthoringCandidate: fail,
    sendAuthoringCandidateToRatification: fail,
    ratifyRetrievalFacet: fail,
    openContextChatThread: fail,
    startReviewFollowUpThread: fail,
    sendChatDockTurn: fail,
    sendChatTurn: fail,
    getInsights: fail,
    rebuildSemanticMemory: fail,
    routeVoiceTranscript: fail
  };
}

export type { DataClient } from "./types";
