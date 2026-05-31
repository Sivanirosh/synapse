import type { HealthStatus } from "@synapse/contracts";
import { FlashcardRatificationError, type SynapsePersistenceStore } from "@synapse/adapters";

export const serverPackage = {
  name: "@synapse/server",
  owns: "Local process surface"
} as const;

export function createHealthStatus(): HealthStatus {
  return {
    status: "ok",
    app: "synapse"
  };
}

export type RatifyRetrievalFacetRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "ratifyRetrievalFacet">;
  readonly candidateId: string;
  readonly body: {
    readonly ratifiedAt?: string;
  };
};

export function ratifyRetrievalFacetRoute(request: RatifyRetrievalFacetRouteRequest) {
  try {
    const retrievalFacet = request.store.ratifyRetrievalFacet({
      candidateId: request.candidateId,
      ratifiedAt: request.body.ratifiedAt ?? new Date().toISOString()
    });

    return {
      status: 201,
      body: {
        retrievalFacet
      }
    };
  } catch (error) {
    if (error instanceof FlashcardRatificationError) {
      return {
        status: 409,
        body: {
          error: {
            code: "ratification_failed",
            issues: error.issues
          }
        }
      };
    }

    throw error;
  }
}
