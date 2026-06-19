import { LearningCopilotTutorError, TeachBackError, generateTeachBackQuestion, generateTeachBackSummary, type SynapsePersistenceStore } from "@synapse/adapters";
import type {
  CompleteTeachBackAttemptResult,
  GetLatestTeachBackAttemptResult,
  StartTeachBackAttemptResult,
  SubmitTeachBackExplanationRequest,
  SubmitTeachBackExplanationResult,
  TeachBackGapCandidateResult
} from "@synapse/contracts";
import type { ModelGateway } from "@synapse/domain/model-gateway";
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

export function getLatestTeachBackAttemptRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly reviewCardId: string;
}): RouteResult<GetLatestTeachBackAttemptResult> {
  return {
    status: 200,
    body: {
      attempt: request.store.getLatestTeachBackAttemptForRetrievalFacet(request.reviewCardId)
    }
  };
}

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

export async function submitTeachBackExplanationRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly modelGateway: ModelGateway;
  readonly attemptId: string;
  readonly now: string;
  readonly body: SubmitTeachBackExplanationRequest;
}): Promise<RouteResult<SubmitTeachBackExplanationResult | { readonly error: RouteErrorBody }>> {
  try {
    const attempt = request.store.getTeachBackAttempt(request.attemptId);
    const explanation = typeof request.body.explanation === "string" ? request.body.explanation.trim() : "";
    const question = attempt && attempt.status !== "turn_cap_reached" && attempt.turns.at(-1)?.role !== "learner" && explanation.length > 0
      ? await generateTeachBackQuestion({
        store: request.store,
        modelGateway: request.modelGateway,
        attempt,
        learnerExplanation: explanation,
        requestedAt: request.now
      })
      : undefined;

    return {
      status: 201,
      body: request.store.submitTeachBackExplanation({
        attemptId: request.attemptId,
        explanation,
        submittedAt: request.now,
        ...(question ? {
          questionSource: {
            text: question.question,
            answerWithheld: question.answerWithheld,
            fallback: question.fallback,
            ...(question.fallbackReason ? { fallbackReason: question.fallbackReason } : {}),
            ...(question.modelResponseId ? { modelResponseId: question.modelResponseId } : {}),
            ...(question.model ? { model: question.model } : {})
          }
        } : {})
      })
    };
  } catch (error) {
    return teachBackRouteError(error);
  }
}

export async function completeTeachBackAttemptRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly modelGateway: ModelGateway;
  readonly attemptId: string;
  readonly now: string;
}): Promise<RouteResult<CompleteTeachBackAttemptResult | { readonly error: RouteErrorBody }>> {
  try {
    const attempt = request.store.getTeachBackAttempt(request.attemptId);

    if (attempt?.summary) {
      return {
        status: 200,
        body: {
          attempt,
          summary: attempt.summary
        }
      };
    }

    if (!attempt) {
      return {
        status: 404,
        body: {
          error: {
            code: "teach_back_not_found",
            message: "Teach-back attempt does not exist",
            issues: [{ field: "attemptId", code: "not_found", message: "Teach-back attempt does not exist" }]
          }
        }
      };
    }

    const summary = await generateTeachBackSummary({
      store: request.store,
      modelGateway: request.modelGateway,
      attempt,
      requestedAt: request.now
    });

    return {
      status: 201,
      body: request.store.completeTeachBackAttempt({
        attemptId: request.attemptId,
        summary,
        completedAt: request.now
      })
    };
  } catch (error) {
    return teachBackRouteError(error);
  }
}

export function proposeTeachBackGapCandidateRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly attemptId: string;
  readonly now: string;
}): RouteResult<TeachBackGapCandidateResult | { readonly error: RouteErrorBody }> {
  try {
    return {
      status: 201,
      body: request.store.proposeTeachBackGapCandidate({
        attemptId: request.attemptId,
        proposedAt: request.now
      })
    };
  } catch (error) {
    return teachBackRouteError(error);
  }
}

function teachBackRouteError(error: unknown): RouteResult<{ readonly error: RouteErrorBody }> {
  if (error instanceof TeachBackError || error instanceof LearningCopilotTutorError) {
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
