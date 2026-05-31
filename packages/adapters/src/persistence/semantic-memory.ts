import { createHash } from "node:crypto";
import type {
  JsonObject,
  JsonValue,
  SemanticMemoryIndexRecord,
  SemanticMemoryRecordKind,
  StoredLearningEvent
} from "@synapse/domain";
import type { SynapsePersistenceStore } from "./sqlite-store.ts";

export function buildSemanticMemoryIndexRecords({
  store,
  studyContextId,
  createdAt
}: {
  readonly store: SynapsePersistenceStore;
  readonly studyContextId: string;
  readonly createdAt: string;
}): SemanticMemoryIndexRecord[] {
  const records: SemanticMemoryIndexRecord[] = [];

  for (const source of store.listNormalizedSources(studyContextId)) {
    for (const chunk of store.listSourceChunks(source.id)) {
      records.push({
        id: semanticRecordId("source_chunk", chunk.id, chunk.text),
        studyContextId,
        kind: "source_chunk",
        ownerId: chunk.id,
        text: chunk.text,
        sourceAnchorIds: [source.id],
        createdAt
      });
    }
  }

  for (const facet of store.listScheduledRetrievalFacets(studyContextId)) {
    const answerText = [facet.answerKey.expected, ...(facet.answerKey.acceptedVariants ?? [])]
      .filter((value) => value.trim().length > 0)
      .join(" ");

    if (answerText.length > 0) {
      records.push({
        id: semanticRecordId("answer_key", facet.id, answerText),
        studyContextId,
        kind: "answer_key",
        ownerId: facet.id,
        text: answerText,
        sourceAnchorIds: facet.sourceAnchorIds,
        retrievalFacetId: facet.id,
        createdAt
      });
    }
  }

  for (const event of store.readLearningEvents({ studyContextId })) {
    if (event.type === "LearnerResponseRecorded") {
      const text = learnerResponseText(event.payload.response);
      const learnerResponseId = readJsonString(event.payload.learnerResponseId);

      if (text && learnerResponseId) {
        records.push({
          id: semanticRecordId("learner_response", learnerResponseId, text),
          studyContextId,
          kind: "learner_response",
          ownerId: learnerResponseId,
          text,
          sourceAnchorIds: [],
          retrievalFacetId: readJsonString(event.payload.retrievalFacetId),
          promptInstanceId: readJsonString(event.payload.promptInstanceId),
          learnerResponseId,
          eventSequence: event.sequence,
          createdAt
        });
      }
    }

    if (event.type === "FeedbackVerdictRecorded") {
      const verdictId = readJsonString(event.payload.verdictId);
      const feedbackText = readJsonString(event.payload.feedbackText);
      const sourceAnchorIds = readJsonStringArray(event.payload.sourceAnchorIds);
      const missingPieces = readJsonStringArray(event.payload.missingPieces);
      const misconceptionTags = readJsonStringArray(event.payload.misconceptionTags);

      if (verdictId && feedbackText) {
        records.push({
          id: semanticRecordId("feedback_verdict", verdictId, feedbackText),
          studyContextId,
          kind: "feedback_verdict",
          ownerId: verdictId,
          text: [feedbackText, ...missingPieces, ...misconceptionTags].join(" "),
          sourceAnchorIds,
          retrievalFacetId: readJsonString(event.payload.retrievalFacetId),
          promptInstanceId: readJsonString(event.payload.promptInstanceId),
          learnerResponseId: readJsonString(event.payload.learnerResponseId),
          feedbackVerdictId: verdictId,
          eventSequence: event.sequence,
          createdAt
        });

        for (const tag of misconceptionTags) {
          records.push({
            id: semanticRecordId("misconception_tag", verdictId, tag),
            studyContextId,
            kind: "misconception_tag",
            ownerId: verdictId,
            text: tag,
            sourceAnchorIds,
            retrievalFacetId: readJsonString(event.payload.retrievalFacetId),
            promptInstanceId: readJsonString(event.payload.promptInstanceId),
            learnerResponseId: readJsonString(event.payload.learnerResponseId),
            feedbackVerdictId: verdictId,
            eventSequence: event.sequence,
            createdAt
          });
        }
      }
    }
  }

  return records;
}

export function latestLearningEventSequence(events: readonly StoredLearningEvent[]): number {
  return events.reduce((latest, event) => Math.max(latest, event.sequence), 0);
}

export function tokenizeSemanticText(value: string): readonly string[] {
  const tokens = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length >= 3);

  return [...new Set(tokens)];
}

export function semanticMatchedTerms(queryTerms: readonly string[], text: string): readonly string[] {
  const textTerms = new Set(tokenizeSemanticText(text));
  return queryTerms.filter((term) => textTerms.has(term));
}

export function semanticScore(queryTerms: readonly string[], text: string, matchedTerms: readonly string[]): number {
  if (queryTerms.length === 0) return 1;

  const normalizedText = tokenizeSemanticText(text).join(" ");
  const phraseBonus = normalizedText.includes(queryTerms.join(" ")) ? 2 : 0;
  return matchedTerms.length + phraseBonus;
}

function semanticRecordId(kind: SemanticMemoryRecordKind, ownerId: string, text: string): string {
  return `semantic_${hashSemanticPayload(`${kind}\0${ownerId}\0${text}`).slice(0, 32)}`;
}

function learnerResponseText(value: JsonValue | undefined): string | undefined {
  if (!isJsonObject(value)) return undefined;

  if (value.kind === "text" || value.kind === "transcript") {
    return readJsonString(value.text);
  }

  if (value.kind === "choice") {
    return readJsonString(value.selectedOptionId);
  }

  if (value.kind === "cloze" && Array.isArray(value.answers)) {
    return value.answers
      .map((answer) => (isJsonObject(answer) ? readJsonString(answer.text) : undefined))
      .filter((text): text is string => Boolean(text))
      .join(" ");
  }

  return undefined;
}

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJsonString(value: JsonValue | undefined): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function readJsonStringArray(value: JsonValue | undefined): readonly string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function hashSemanticPayload(payload: string): string {
  return createHash("sha256").update(payload).digest("hex");
}
