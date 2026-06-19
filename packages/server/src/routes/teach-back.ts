import { TeachBackError, type SynapsePersistenceStore } from "@synapse/adapters";
import type {
  StartTeachBackAttemptResult,
  SubmitTeachBackExplanationRequest,
  SubmitTeachBackExplanationResult
} from "@synapse/contracts";
import type { RouteResult } from "./study-contexts.ts";

type RouteErrorBody = {
  readonly code: string;
  readonly message: string;
  readonly issues?: readonly {
    readonly field: string;
    readonly code: string;
    readonly message: string;
  }[];
};

export function startTeachBackAttemptRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly reviewCardId: string;
  readonly now: string;
}): RouteResult<StartTeachBackAttemptResult | { readonly error: RouteErrorBody }> {
  try {
    return {
      status: 201,
      body: request.store.startTeachBackAttempt({
        retrievalFacetId: request.reviewCardId,
        startedAt: request.now
      })
    };
  } catch (error) {
    return teachBackRouteError(error);
  }
}

export function submitTeachBackExplanationRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly attemptId: string;
  readonly now: string;
  readonly body: SubmitTeachBackExplanationRequest;
}): RouteResult<SubmitTeachBackExplanationResult | { readonly error: RouteErrorBody }> {
  try {
    return {
      status: 201,
      body: request.store.submitTeachBackExplanation({
        attemptId: request.attemptId,
        explanation: request.body.explanation,
        submittedAt: request.now
      })
    };
  } catch (error) {
    return teachBackRouteError(error);
  }
}

function teachBackRouteError(error: unknown): RouteResult<{ readonly error: RouteErrorBody }> {
  if (error instanceof TeachBackError) {
    const first = error.issues[0];
    const status = first?.code === "not_found" ? 404 : 422;
    return {
      status,
      body: {
        error: {
          code: first?.code === "not_found" ? "teach_back_not_found" : "invalid_teach_back_request",
          message: error.message,
          issues: error.issues
        }
      }
    };
  }

  throw error;
}
