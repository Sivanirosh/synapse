export const domainPackage = {
  name: "@synapse/domain",
  owns: "Learning truth"
} as const;

export type LearningEvidenceCategory =
  | "memory"
  | "calibration"
  | "efficacy"
  | "source"
  | "provenance"
  | "ratification"
  | "overlay";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export type JsonObject = { readonly [key: string]: JsonValue };

export type LearningEventInput = {
  readonly id?: string;
  readonly type: string;
  readonly category: LearningEvidenceCategory;
  readonly aggregateId: string;
  readonly studyContextId?: string;
  readonly payload: JsonObject;
  readonly occurredAt?: string;
  readonly causationId?: string;
  readonly correlationId?: string;
};

export type StoredLearningEvent = Required<Pick<LearningEventInput, "id" | "occurredAt">> &
  Omit<LearningEventInput, "id" | "occurredAt"> & {
    readonly sequence: number;
    readonly payloadHash: string;
    readonly recordedAt: string;
  };
