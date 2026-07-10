import type {
  AnswerKey,
  AnswerKeySourceQuote,
  AuthoringSkillAsset,
  AuthoringValidationIssue,
  JsonObject,
  JsonValue,
  PromptFormat,
  PromptFormatPolicy,
  SourceChunk
} from "@synapse/domain";
import type { ModelGateway } from "@synapse/domain/model-gateway";
import { generateQuestionCandidateWithModelGateway } from "./model-gateway.ts";

export type ParsedAuthoringCandidate = {
  readonly conceptLabel?: string;
  readonly promptText?: string;
  readonly expectedRecall?: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy?: PromptFormatPolicy;
  readonly sourceAnchorIds?: readonly string[];
  readonly sourceChunkIds?: readonly string[];
  readonly sourceQuotes?: readonly AnswerKeySourceQuote[];
};

type AuthoringGenerationTask = {
  readonly id: string;
  readonly sessionId: string;
  readonly sourceChunk: SourceChunk;
  readonly sourceQuote?: string;
  readonly skillAsset: AuthoringSkillAsset;
  readonly promptKind: PromptFormat;
};

export type AuthoringDraftCardGenerationResult = {
  readonly task: AuthoringGenerationTask;
  readonly candidate: ParsedAuthoringCandidate;
  readonly modelResponseId?: string;
  readonly validationIssues: readonly AuthoringValidationIssue[];
};

export type AuthoringDraftCardGenerationSummary = {
  readonly sourceChunkCount: number;
  readonly selectedSkillCount: number;
  readonly eligibleTaskCount: number;
  readonly taskCount: number;
};

export type GenerateAuthoringDraftCardsInput = {
  readonly runId: string;
  readonly modelGateway: ModelGateway;
  readonly model: string;
  readonly languagePolicy: JsonObject;
  readonly studyContextId: string;
  readonly sourceIds: readonly string[];
  readonly sourceChunks: readonly SourceChunk[];
  readonly skillAssets: readonly AuthoringSkillAsset[];
};

export type GenerateAuthoringDraftCardsResult = {
  readonly summary: AuthoringDraftCardGenerationSummary;
  readonly results: readonly AuthoringDraftCardGenerationResult[];
  readonly modelResponseIds: readonly string[];
};

/**
 * Generates one run's Draft Card candidates from selected sources.
 *
 * Interface contract:
 * - Targets roughly one Draft Card per eligible source chunk. When a tiny source
 *   has fewer chunks than selected card types, it still samples each selected type
 *   once so the learner can compare formats.
 * - Selected skill assets guide prompt-form variety; they do not multiply large
 *   source packs by chunk × type.
 * - All model-shape normalization and validation happens here. Callers receive
 *   either a valid candidate or a rejected candidate with stable validation issues;
 *   callers must not run additional Authoring model validation.
 */
export async function generateAuthoringDraftCards(
  input: GenerateAuthoringDraftCardsInput
): Promise<GenerateAuthoringDraftCardsResult> {
  const tasks = createAuthoringGenerationTasks({
    runId: input.runId,
    skillAssets: input.skillAssets,
    sourceChunks: input.sourceChunks
  });
  const sourceText = input.sourceChunks.map((chunk) => chunk.text).join("\n\n");
  const results: AuthoringDraftCardGenerationResult[] = [];

  for (const task of tasks) {
    results.push(await generateAuthoringDraftCard(input, task, sourceText));
  }

  return {
    summary: {
      sourceChunkCount: input.sourceChunks.length,
      selectedSkillCount: input.skillAssets.length,
      eligibleTaskCount: tasks.length,
      taskCount: tasks.length
    },
    results,
    modelResponseIds: uniqueStrings(results.flatMap((result) => result.modelResponseId ? [result.modelResponseId] : []))
  };
}

function createAuthoringGenerationTasks(input: {
  readonly runId: string;
  readonly skillAssets: readonly AuthoringSkillAsset[];
  readonly sourceChunks: readonly SourceChunk[];
}): readonly AuthoringGenerationTask[] {
  if (input.sourceChunks.length === 0 || input.skillAssets.length === 0) return [];

  const targetCount = Math.max(input.sourceChunks.length, input.skillAssets.length);
  return Array.from({ length: targetCount }, (_, index): AuthoringGenerationTask => {
    const sourceChunk = input.sourceChunks[index % input.sourceChunks.length]!;
    const skillAsset = input.skillAssets[index % input.skillAssets.length]!;

    return {
      id: `task_${index + 1}`,
      sessionId: `${input.runId}:${sourceChunk.id}:${skillAsset.id}:${index + 1}`,
      sourceChunk,
      sourceQuote: readAuthoringTaskQuote(sourceChunk.text),
      skillAsset,
      promptKind: skillAsset.promptKind
    };
  });
}

async function generateAuthoringDraftCard(
  input: GenerateAuthoringDraftCardsInput,
  task: AuthoringGenerationTask,
  sourceText: string
): Promise<AuthoringDraftCardGenerationResult> {
  try {
    const response = await generateQuestionCandidateWithModelGateway(input.modelGateway, {
      model: input.model,
      promptKind: task.promptKind,
      sourceText,
      sourceChunk: toAuthoringSourceChunkPayload(task.sourceChunk),
      sourceQuote: task.sourceQuote,
      languagePolicy: input.languagePolicy,
      skillAsset: toAuthoringModelSkillAsset(task.skillAsset),
      sessionId: task.sessionId,
      metadata: {
        studyContextId: input.studyContextId,
        sourceIds: input.sourceIds,
        sourceChunks: input.sourceChunks.map(toAuthoringSourceChunkPayload),
        taskId: task.id,
        sessionId: task.sessionId,
        promptKind: task.promptKind
      }
    });
    const candidate = normalizeAuthoringDraftCandidate(response.value.candidate as unknown as ParsedAuthoringCandidate);
    const validationIssues = validateAuthoringDraftCandidate(candidate, input.sourceIds, input.sourceChunks);

    logAuthoringModelDebug("authoring.question_candidate", {
      taskId: task.id,
      sessionId: task.sessionId,
      promptKind: task.promptKind,
      modelResponseId: response.id,
      model: response.model,
      candidate: candidate as unknown as JsonValue,
      validationIssues: validationIssues as unknown as JsonValue
    });

    return {
      task,
      candidate,
      modelResponseId: response.id,
      validationIssues
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logAuthoringModelDebug("authoring.question_candidate_rejected", {
      taskId: task.id,
      sessionId: task.sessionId,
      promptKind: task.promptKind,
      error: message
    });

    return {
      task,
      candidate: createRejectedQuestionTaskCandidate(task),
      validationIssues: [
        {
          field: "modelOutput",
          code: "invalid_model_output",
          message
        }
      ]
    };
  }
}

function createRejectedQuestionTaskCandidate(task: AuthoringGenerationTask): ParsedAuthoringCandidate {
  return {
    conceptLabel: readAuthoringTaskConceptLabel(task.sourceChunk),
    expectedRecall: "",
    promptFormatPolicy: {
      primary: task.promptKind,
      alternates: []
    },
    sourceAnchorIds: [task.sourceChunk.sourceId],
    sourceChunkIds: [task.sourceChunk.id]
  };
}

function readAuthoringTaskQuote(text: string): string | undefined {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return undefined;

  const sentence = normalized.match(/^.{24,240}?[.!?](?=\s|$)/s)?.[0]?.trim();
  return sentence ?? normalized.slice(0, 220).trim();
}

function readAuthoringTaskConceptLabel(chunk: SourceChunk): string {
  const heading = chunk.headingPath.at(-1)?.trim();
  if (heading) return heading;
  return `Source section ${chunk.sequence}`;
}

function toAuthoringSourceChunkPayload(chunk: SourceChunk): JsonObject {
  return removeUndefinedObjectFields({
    id: chunk.id,
    sourceId: chunk.sourceId,
    sequence: chunk.sequence,
    headingPath: chunk.headingPath as unknown as JsonValue,
    text: chunk.text,
    startOffset: chunk.startOffset,
    endOffset: chunk.endOffset
  }) as JsonObject;
}

function toAuthoringModelSkillAsset(asset: AuthoringSkillAsset): JsonObject {
  return removeUndefinedObjectFields({
    id: asset.id,
    version: asset.version,
    promptKind: asset.promptKind,
    title: asset.title,
    description: asset.description,
    instruction: asset.instruction,
    outputSchemaName: asset.outputSchemaName,
    positiveExample: asset.positiveExample,
    negativeExample: asset.negativeExample
  }) as JsonObject;
}

export function normalizeAuthoringDraftCandidate(candidate: ParsedAuthoringCandidate): ParsedAuthoringCandidate {
  const promptText = readAuthoringPromptText(candidate);
  if (!candidate.promptFormatPolicy) {
    return {
      ...candidate,
      promptText
    };
  }

  const primary = candidate.promptFormatPolicy.primary;

  return {
    ...candidate,
    promptText,
    answerKey: candidate.answerKey
      ? {
          ...candidate.answerKey,
          sourceQuotes: normalizeAnswerKeySourceQuotes(candidate.answerKey.sourceQuotes ?? candidate.sourceQuotes)
        }
      : candidate.answerKey,
    promptFormatPolicy: {
      ...candidate.promptFormatPolicy,
      ...(primary === "recall" && promptText
        ? {
            recall: {
              promptText
            }
          }
        : {}),
      // Authoring skill selection requests separate primary prompt forms. Do not
      // let model-invented alternates make an otherwise valid card invalid.
      alternates: []
    },
    sourceChunkIds: normalizeStringArray(candidate.sourceChunkIds),
    sourceQuotes: normalizeAnswerKeySourceQuotes(candidate.sourceQuotes ?? candidate.answerKey?.sourceQuotes)
  };
}

function readAuthoringPromptText(candidate: ParsedAuthoringCandidate): string | undefined {
  const direct = typeof candidate.promptText === "string" ? candidate.promptText.trim() : "";
  if (direct) return direct;

  const recallPrompt = candidate.promptFormatPolicy?.recall?.promptText;
  return typeof recallPrompt === "string" && recallPrompt.trim().length > 0 ? recallPrompt.trim() : undefined;
}

export function validateAuthoringDraftCandidate(
  candidate: ParsedAuthoringCandidate,
  sourceIds: readonly string[],
  sourceChunks: readonly SourceChunk[] = []
): AuthoringValidationIssue[] {
  const issues: AuthoringValidationIssue[] = [];

  if (!candidate.conceptLabel || !candidate.expectedRecall || !candidate.answerKey?.expected || !candidate.promptFormatPolicy) {
    issues.push({
      field: "candidate",
      code: "invalid_model_output",
      message: "Generated candidate requires concept label, expected recall, Answer Key, and Prompt format policy"
    });
  }

  if (candidate.conceptLabel && candidate.expectedRecall && conceptLabelDuplicatesAnswer(candidate)) {
    issues.push({
      field: "candidate.conceptLabel",
      code: "concept_label_duplicates_answer",
      message: "Generated prompt needs a concept or question label, not the expected answer text"
    });
  }

  const primary = candidate.promptFormatPolicy && isPromptFormat(candidate.promptFormatPolicy.primary)
    ? candidate.promptFormatPolicy.primary
    : undefined;
  const promptText = readAuthoringPromptText(candidate);

  if (primary === "recall" && !promptText) {
    issues.push({
      field: "candidate.promptText",
      code: "prompt_text_required",
      message: "Recall candidates require a learner-facing promptText separate from the expected answer"
    });
  }

  if (promptText && candidate.expectedRecall && promptDisclosesAnswer(promptText, candidate.expectedRecall, candidate.answerKey?.expected)) {
    issues.push({
      field: "candidate.promptText",
      code: "prompt_discloses_answer",
      message: "Generated promptText must ask for retrieval without disclosing the expected answer"
    });
  }

  if (!candidate.sourceAnchorIds?.length || candidate.sourceAnchorIds.some((sourceId) => !sourceIds.includes(sourceId))) {
    issues.push({
      field: "candidate.sourceAnchorIds",
      code: "source_required",
      message: "Generated candidate must cite selected source anchors"
    });
  }

  issues.push(...validateGeneratedSourceQuotes(candidate, sourceIds, sourceChunks));

  const policy = candidate.promptFormatPolicy;

  if (primary === "choice") {
    const options = policy?.choice?.options ?? [];
    const hasCorrect = options.some((option) => option.isCorrect);
    const distractorsHaveRationales = options
      .filter((option) => !option.isCorrect)
      .every((option) => typeof option.rationale === "string" && option.rationale.trim().length > 0);

    if (!hasCorrect || !distractorsHaveRationales) {
      issues.push({
        field: "candidate.promptFormatPolicy.choice.options",
        code: "choice_distractor_rationale_required",
        message: "Choice prompts require one correct option and rationales for every distractor"
      });
    }
  }

  if (primary === "cloze") {
    const cloze = policy?.cloze;
    const validSpans = cloze?.spans.every(
      (span) =>
        Number.isInteger(span.start) &&
        Number.isInteger(span.end) &&
        span.start >= 0 &&
        span.end > span.start &&
        span.end <= cloze.text.length &&
        cloze.text.slice(span.start, span.end) === span.answer
    );

    if (!cloze || !validSpans) {
      issues.push({
        field: "candidate.promptFormatPolicy.cloze.spans",
        code: "invalid_cloze_span",
        message: "Cloze spans must point to exact text ranges"
      });
    }
  }

  return issues;
}

function conceptLabelDuplicatesAnswer(candidate: ParsedAuthoringCandidate): boolean {
  const conceptLabel = normalizeComparableAuthoringText(candidate.conceptLabel);
  if (!conceptLabel) return false;

  const answerTexts = [candidate.expectedRecall, candidate.answerKey?.expected];
  return answerTexts.some((answerText) => normalizeComparableAuthoringText(answerText) === conceptLabel);
}

function promptDisclosesAnswer(promptText: string, expectedRecall: string | undefined, answerKeyExpected: string | undefined): boolean {
  const prompt = normalizeComparableAuthoringText(promptText);
  if (!prompt) return false;

  const answerTexts = [expectedRecall, answerKeyExpected]
    .map(normalizeComparableAuthoringText)
    .filter((value) => value.length >= 12);

  return answerTexts.some((answer) => prompt === answer || prompt.includes(answer));
}

function validateGeneratedSourceQuotes(
  candidate: ParsedAuthoringCandidate,
  sourceIds: readonly string[],
  sourceChunks: readonly SourceChunk[]
): AuthoringValidationIssue[] {
  const issues: AuthoringValidationIssue[] = [];
  const quotes = normalizeAnswerKeySourceQuotes(candidate.sourceQuotes ?? candidate.answerKey?.sourceQuotes);
  if (!quotes || quotes.length === 0) {
    issues.push({
      field: "candidate.sourceQuotes",
      code: "source_quote_required",
      message: "Generated candidates require at least one exact source quote"
    });
    return issues;
  }

  const chunksById = new Map(sourceChunks.map((chunk) => [chunk.id, chunk]));
  const chunksBySourceId = new Map<string, SourceChunk[]>();

  for (const chunk of sourceChunks) {
    chunksBySourceId.set(chunk.sourceId, [...(chunksBySourceId.get(chunk.sourceId) ?? []), chunk]);
  }

  for (const [index, quote] of quotes.entries()) {
    if (!sourceIds.includes(quote.sourceId)) {
      issues.push({
        field: `candidate.sourceQuotes[${index}].sourceId`,
        code: "source_required",
        message: "Source quote must cite a selected source"
      });
      continue;
    }

    const candidateChunks = quote.sourceChunkId
      ? [chunksById.get(quote.sourceChunkId)].filter((chunk): chunk is SourceChunk => Boolean(chunk))
      : chunksBySourceId.get(quote.sourceId) ?? [];
    const quoteText = quote.quote.trim();
    const found = candidateChunks.some((chunk) => chunk.sourceId === quote.sourceId && chunk.text.includes(quoteText));

    if (!found) {
      issues.push({
        field: `candidate.sourceQuotes[${index}].quote`,
        code: "source_quote_not_in_source",
        message: "Source quote must appear exactly in the cited source chunk"
      });
    }
  }

  return issues;
}

function normalizeComparableAuthoringText(value: string | undefined): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().toLocaleLowerCase() : "";
}

function normalizeStringArray(values: readonly string[] | undefined): readonly string[] | undefined {
  if (!Array.isArray(values)) return undefined;

  const normalized = uniqueStrings(values.map((value) => (typeof value === "string" ? value.trim() : "")).filter(Boolean));
  return normalized.length > 0 ? normalized : undefined;
}

function normalizeAnswerKeySourceQuotes(values: readonly AnswerKeySourceQuote[] | undefined): readonly AnswerKeySourceQuote[] | undefined {
  if (!Array.isArray(values)) return undefined;

  const normalized = values
    .map((value): AnswerKeySourceQuote | undefined => {
      if (!value || typeof value !== "object") return undefined;
      const quoteValue = value as Partial<AnswerKeySourceQuote>;
      const sourceId = typeof quoteValue.sourceId === "string" ? quoteValue.sourceId.trim() : "";
      const sourceChunkId = typeof quoteValue.sourceChunkId === "string" ? quoteValue.sourceChunkId.trim() : "";
      const quote = typeof quoteValue.quote === "string" ? quoteValue.quote.trim() : "";
      const startOffset = typeof quoteValue.startOffset === "number" && Number.isFinite(quoteValue.startOffset)
        ? quoteValue.startOffset
        : undefined;
      const endOffset = typeof quoteValue.endOffset === "number" && Number.isFinite(quoteValue.endOffset)
        ? quoteValue.endOffset
        : undefined;

      if (!sourceId || !quote) return undefined;

      return removeUndefinedObjectFields({
        sourceId,
        sourceChunkId: sourceChunkId || undefined,
        quote,
        startOffset,
        endOffset
      }) as AnswerKeySourceQuote;
    })
    .filter((value): value is AnswerKeySourceQuote => Boolean(value));

  return normalized.length > 0 ? normalized : undefined;
}

function isPromptFormat(value: unknown): value is PromptFormat {
  return value === "recall" || value === "cloze" || value === "choice";
}

function uniqueStrings<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function removeUndefinedObjectFields<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, nested]) => nested !== undefined)) as Partial<T>;
}

function logAuthoringModelDebug(event: string, payload: JsonObject) {
  if (process.env.SYNAPSE_AUTHORING_DEBUG !== "1") return;

  console.info(`[synapse.authoring] ${event}`, JSON.stringify(payload));
}
