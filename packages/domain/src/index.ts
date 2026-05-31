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
export type JsonArray = readonly JsonValue[];
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;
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

export type LearningEvidenceProjection<TState extends JsonObject = JsonObject> = {
  readonly name: string;
  readonly initialState: () => TState;
  readonly apply: (state: TState, event: StoredLearningEvent) => TState;
};

export type ProjectionCheckpoint<TState extends JsonObject = JsonObject> = {
  readonly name: string;
  readonly lastSequence: number;
  readonly state: TState;
  readonly rebuiltAt: string;
};

export type StudyContextMode = "personal" | "course-exam";

export type CreateStudyContextInput = {
  readonly id?: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
};

export type StudyContext = {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type SourceInboxContentType = "text/plain" | "text/markdown";

export type AddSourceInboxEntryInput = {
  readonly id?: string;
  readonly studyContextId: string;
  readonly contentType: SourceInboxContentType;
  readonly title?: string;
  readonly body: string;
};

export type SourceInboxEntry = {
  readonly id: string;
  readonly studyContextId: string;
  readonly contentType: SourceInboxContentType;
  readonly title?: string;
  readonly body: string;
  readonly bodyHash: string;
  readonly characterCount: number;
  readonly createdAt: string;
};

export type NormalizeSourceInboxEntryInput = {
  readonly sourceInboxEntryId: string;
  readonly maxChunkCharacters?: number;
};

export type NormalizedSourceRecord = {
  readonly id: string;
  readonly sourceInboxEntryId: string;
  readonly studyContextId: string;
  readonly contentType: SourceInboxContentType;
  readonly title?: string;
  readonly fingerprint: string;
  readonly normalizedText: string;
  readonly characterCount: number;
  readonly createdAt: string;
};

export type SourceChunk = {
  readonly id: string;
  readonly sourceId: string;
  readonly sequence: number;
  readonly headingPath: readonly string[];
  readonly text: string;
  readonly fingerprint: string;
  readonly startOffset?: number;
  readonly endOffset?: number;
  readonly createdAt: string;
};

export type SourceIngestError = {
  readonly id: string;
  readonly sourceInboxEntryId: string;
  readonly code: string;
  readonly message: string;
  readonly createdAt: string;
};

export type SourceNormalizationResult = {
  readonly source?: NormalizedSourceRecord;
  readonly chunks: readonly SourceChunk[];
  readonly errors: readonly SourceIngestError[];
};

export type SourceClassificationValue =
  | "authority_set"
  | "learner_added_exam_scope"
  | "learner_overlay"
  | "unclassified";

export type SourceClassification = {
  readonly sourceId: string;
  readonly studyContextId: string;
  readonly classification: SourceClassificationValue;
  readonly defaulted: boolean;
  readonly classifiedAt?: string;
};

export type ClassifySourceInput = {
  readonly sourceId: string;
  readonly classification: SourceClassificationValue;
};

export type PromoteSourceInput = {
  readonly sourceId: string;
};

export type SourceAuthorityEligibility = {
  readonly sourceId: string;
  readonly studyContextId: string;
  readonly classification: SourceClassificationValue;
  readonly eligible: boolean;
  readonly reason?: string;
};
