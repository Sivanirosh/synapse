import { randomUUID } from "node:crypto";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest } from "@synapse/domain/model-gateway";

export type AiWorkflowTraceJsonPrimitive = string | number | boolean | null;
export type AiWorkflowTraceJsonValue =
  | AiWorkflowTraceJsonPrimitive
  | AiWorkflowTraceJsonObject
  | readonly AiWorkflowTraceJsonValue[];
export type AiWorkflowTraceJsonObject = {
  readonly [key: string]: AiWorkflowTraceJsonValue;
};

export type AiWorkflowCanonicalRefs = {
  readonly studyContextId?: string;
  readonly promptInstanceId?: string;
  readonly learnerResponseId?: string;
  readonly feedbackJobId?: string;
  readonly feedbackVerdictId?: string;
  readonly retrievalFacetId?: string;
  readonly learningEvidenceIds?: readonly string[];
  readonly statisticsProjectionId?: string;
  readonly [key: string]: string | readonly string[] | undefined;
};

export type AiWorkflowTraceEventType =
  | "replay-started"
  | "replay-completed"
  | "model-task-started"
  | "model-stream-event"
  | "model-task-completed"
  | "validation-result"
  | "repair-attempt"
  | "tool-call"
  | "tool-result"
  | "approval-request"
  | "approval-response"
  | "local-model-error"
  | "efficacy-rubric-result";

export type AiWorkflowTraceEventInput = {
  readonly id?: string;
  readonly type: AiWorkflowTraceEventType;
  readonly recordedAt?: string;
  readonly data?: AiWorkflowTraceJsonObject;
  readonly canonicalRefs?: AiWorkflowCanonicalRefs;
};

export type AiWorkflowTraceEvent = Required<Pick<AiWorkflowTraceEventInput, "id" | "type">> & {
  readonly traceId: string;
  readonly sequence: number;
  readonly recordedAt: string;
  readonly data: AiWorkflowTraceJsonObject;
  readonly canonicalRefs?: AiWorkflowCanonicalRefs;
};

export type AiWorkflowTraceStatus = "completed" | "failed" | "running";

export type AiWorkflowTaskTrace = {
  readonly operation: string;
  readonly model?: string;
  readonly request?: AiWorkflowTraceJsonObject;
};

export type RecordAiWorkflowTraceInput = {
  readonly id?: string;
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly promptVersion?: string;
  readonly task?: AiWorkflowTaskTrace;
  readonly canonicalRefs?: AiWorkflowCanonicalRefs;
  readonly metadata?: AiWorkflowTraceJsonObject;
  readonly status?: AiWorkflowTraceStatus;
  readonly startedAt?: string;
  readonly completedAt?: string;
  readonly events?: readonly AiWorkflowTraceEventInput[];
};

export type AiWorkflowTrace = {
  readonly id: string;
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly promptVersion?: string;
  readonly task?: AiWorkflowTaskTrace;
  readonly canonicalRefs?: AiWorkflowCanonicalRefs;
  readonly metadata: AiWorkflowTraceJsonObject;
  readonly status: AiWorkflowTraceStatus;
  readonly startedAt: string;
  readonly completedAt?: string;
  readonly events: readonly AiWorkflowTraceEvent[];
};

export type AiWorkflowReplayModelTask = {
  readonly operation: string;
  readonly model?: string;
  readonly request: ModelGatewayRequest;
  readonly timeoutMs?: number;
};

export type RecordAiWorkflowReplayFixtureInput = {
  readonly id?: string;
  readonly name?: string;
  readonly sourceTraceId?: string;
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly promptVersion?: string;
  readonly canonicalRefs?: AiWorkflowCanonicalRefs;
  readonly metadata?: AiWorkflowTraceJsonObject;
  readonly modelTask?: AiWorkflowReplayModelTask;
  readonly events?: readonly AiWorkflowTraceEventInput[];
  readonly createdAt?: string;
};

export type AiWorkflowReplayFixture = {
  readonly id: string;
  readonly name?: string;
  readonly sourceTraceId?: string;
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly promptVersion?: string;
  readonly canonicalRefs?: AiWorkflowCanonicalRefs;
  readonly metadata: AiWorkflowTraceJsonObject;
  readonly modelTask?: AiWorkflowReplayModelTask;
  readonly events: readonly AiWorkflowTraceEventInput[];
  readonly createdAt: string;
};

export type EfficacyRubricId = "feedback-verdict" | "tool-loop" | "local-model-availability" | string;
export type EfficacyEvalOutcome = "pass" | "fail" | "model-unavailable" | "not-run";

export type EfficacyEvalCriterionResult = {
  readonly name: string;
  readonly passed: boolean;
  readonly score?: number;
  readonly notes?: string;
};

export type AiWorkflowEvidenceLink = {
  readonly kind:
    | "trace-event"
    | "tool-call"
    | "feedback-verdict"
    | "learning-evidence"
    | "source"
    | "statistics-projection"
    | string;
  readonly id: string;
  readonly label?: string;
};

export type RecordEfficacyEvalResultInput = {
  readonly id?: string;
  readonly traceId?: string;
  readonly fixtureId?: string;
  readonly rubricId: EfficacyRubricId;
  readonly rubricVersion?: string;
  readonly subject?: {
    readonly kind: string;
    readonly id?: string;
  };
  readonly score: number;
  readonly maxScore?: number;
  readonly passed: boolean;
  readonly outcome?: EfficacyEvalOutcome;
  readonly criteria?: readonly EfficacyEvalCriterionResult[];
  readonly evidenceLinks?: readonly AiWorkflowEvidenceLink[];
  readonly metadata?: AiWorkflowTraceJsonObject;
  readonly recordedAt?: string;
};

export type EfficacyEvalResult = {
  readonly id: string;
  readonly traceId?: string;
  readonly fixtureId?: string;
  readonly rubricId: EfficacyRubricId;
  readonly rubricVersion?: string;
  readonly subject?: {
    readonly kind: string;
    readonly id?: string;
  };
  readonly score: number;
  readonly maxScore: number;
  readonly passed: boolean;
  readonly outcome: EfficacyEvalOutcome;
  readonly criteria: readonly EfficacyEvalCriterionResult[];
  readonly evidenceLinks: readonly AiWorkflowEvidenceLink[];
  readonly metadata: AiWorkflowTraceJsonObject;
  readonly recordedAt: string;
};

export type RunAiWorkflowReplayInput =
  | string
  | {
      readonly fixtureId: string;
      readonly modelGateway?: ModelGateway;
      readonly timeoutMs?: number;
    };

export type AiWorkflowReplayStatus = "completed" | "model-unavailable";

export type AiWorkflowReplayResult = {
  readonly fixtureId: string;
  readonly traceId: string;
  readonly status: AiWorkflowReplayStatus;
  readonly events: readonly AiWorkflowTraceEvent[];
  readonly evalResults: readonly EfficacyEvalResult[];
};

export type AiWorkflowTraceDeleteResult = {
  readonly tracesDeleted: number;
  readonly fixturesDeleted: number;
  readonly evalResultsDeleted: number;
};

export type AiWorkflowTraceStore = {
  readonly recordAiWorkflowTrace: (input: RecordAiWorkflowTraceInput) => AiWorkflowTrace;
  readonly readAiWorkflowTrace: (traceId: string) => AiWorkflowTrace | undefined;
  readonly listAiWorkflowTraces: () => AiWorkflowTrace[];
  readonly deleteAiWorkflowTrace: (traceId: string) => boolean;
  readonly deleteAllAiWorkflowTraceRecords: () => AiWorkflowTraceDeleteResult;
  readonly recordAiWorkflowReplayFixture: (input: RecordAiWorkflowReplayFixtureInput) => AiWorkflowReplayFixture;
  readonly readAiWorkflowReplayFixture: (fixtureId: string) => AiWorkflowReplayFixture | undefined;
  readonly runAiWorkflowReplay: (input: RunAiWorkflowReplayInput) => Promise<AiWorkflowReplayResult>;
  readonly recordEfficacyEvalResult: (input: RecordEfficacyEvalResultInput) => EfficacyEvalResult;
  readonly readEfficacyEvalResults: (filter?: { readonly traceId?: string; readonly fixtureId?: string }) => EfficacyEvalResult[];
};

export type CreateInMemoryAiWorkflowTraceStoreOptions = {
  readonly now?: () => string;
};

export class AiWorkflowTraceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiWorkflowTraceError";
  }
}

export const AI_WORKFLOW_TRACE_SOURCE_GROUNDING = [
  "~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/persistence.md",
  "~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/memory.md",
  "~/.opensrc/repos/github.com/midday-ai/ai-sdk-tools/main/packages/devtools/README.md",
  "~/.opensrc/repos/github.com/midday-ai/ai-sdk-tools/main/packages/agents/README.md",
  "~/.opensrc/repos/github.com/assistant-ui/assistant-ui/main/packages/assistant-stream/README.md",
  "~/.opensrc/repos/github.com/continuedev/continue/main/skills/cn-check/SKILL.md",
  "~/.opensrc/repos/github.com/continuedev/continue/main/extensions/cli/src/commands/checks.ts",
  "~/.opensrc/repos/github.com/continuedev/continue/main/extensions/cli/src/stream/handleToolCalls.ts",
  "~/.opensrc/repos/github.com/continuedev/continue/main/extensions/cli/src/services/ToolPermissionService.ts",
  "~/.opensrc/repos/github.com/continuedev/continue/main/gui/src/util/toolCallState.ts",
  "~/.opensrc/repos/github.com/continuedev/continue/main/docs/checks/reference.mdx"
] as const;

const DEFAULT_REPLAY_TIMEOUT_MS = 20_000;

export function createInMemoryAiWorkflowTraceStore(
  options: CreateInMemoryAiWorkflowTraceStoreOptions = {}
): AiWorkflowTraceStore {
  const traces = new Map<string, AiWorkflowTrace>();
  const fixtures = new Map<string, AiWorkflowReplayFixture>();
  const evalResults = new Map<string, EfficacyEvalResult>();
  const now = () => options.now?.() ?? new Date().toISOString();

  function recordAiWorkflowTrace(input: RecordAiWorkflowTraceInput): AiWorkflowTrace {
    const traceId = input.id ?? randomUUID();
    const events = (input.events ?? []).map((event, index) => normalizeTraceEvent(traceId, index, event, now));
    const trace: AiWorkflowTrace = removeUndefinedObjectFields({
      id: traceId,
      workflowId: requireNonEmpty(input.workflowId, "workflowId"),
      studyContextId: input.studyContextId,
      promptVersion: input.promptVersion,
      task: input.task ? cloneSerializable(input.task) : undefined,
      canonicalRefs: input.canonicalRefs ? normalizeCanonicalRefs(input.canonicalRefs) : undefined,
      metadata: normalizeJsonObject(input.metadata),
      status: input.status ?? inferTraceStatus(events),
      startedAt: input.startedAt ?? now(),
      completedAt: input.completedAt,
      events
    });

    traces.set(trace.id, trace);
    return cloneSerializable(trace);
  }

  function appendTraceEvent(traceId: string, input: AiWorkflowTraceEventInput): AiWorkflowTraceEvent {
    const trace = traces.get(traceId);

    if (!trace) {
      throw new AiWorkflowTraceError(`AI workflow trace ${traceId} does not exist`);
    }

    const event = normalizeTraceEvent(traceId, trace.events.length, input, now);
    const status = event.type === "local-model-error" ? "failed" : trace.status;
    const nextTrace: AiWorkflowTrace = {
      ...trace,
      status,
      events: [...trace.events, event]
    };

    traces.set(traceId, nextTrace);
    return cloneSerializable(event);
  }

  function recordEfficacyEvalResult(input: RecordEfficacyEvalResultInput): EfficacyEvalResult {
    const result: EfficacyEvalResult = removeUndefinedObjectFields({
      id: input.id ?? randomUUID(),
      traceId: input.traceId,
      fixtureId: input.fixtureId,
      rubricId: requireNonEmpty(input.rubricId, "rubricId"),
      rubricVersion: input.rubricVersion,
      subject: input.subject ? cloneSerializable(input.subject) : undefined,
      score: requireFiniteNumber(input.score, "score"),
      maxScore: input.maxScore ?? 1,
      passed: input.passed,
      outcome: input.outcome ?? (input.passed ? "pass" : "fail"),
      criteria: cloneSerializable(input.criteria ?? []),
      evidenceLinks: cloneSerializable(input.evidenceLinks ?? []),
      metadata: normalizeJsonObject(input.metadata),
      recordedAt: input.recordedAt ?? now()
    });

    evalResults.set(result.id, result);

    if (result.traceId && traces.has(result.traceId)) {
      appendTraceEvent(result.traceId, {
        type: "efficacy-rubric-result",
        recordedAt: result.recordedAt,
        data: {
          evalResultId: result.id,
          rubricId: result.rubricId,
          outcome: result.outcome,
          passed: result.passed,
          score: result.score,
          maxScore: result.maxScore
        },
        canonicalRefs: evidenceLinksToCanonicalRefs(result.evidenceLinks)
      });
    }

    return cloneSerializable(result);
  }

  function recordAiWorkflowReplayFixture(input: RecordAiWorkflowReplayFixtureInput): AiWorkflowReplayFixture {
    const fixture: AiWorkflowReplayFixture = removeUndefinedObjectFields({
      id: input.id ?? randomUUID(),
      name: input.name,
      sourceTraceId: input.sourceTraceId,
      workflowId: requireNonEmpty(input.workflowId, "workflowId"),
      studyContextId: input.studyContextId,
      promptVersion: input.promptVersion,
      canonicalRefs: input.canonicalRefs ? normalizeCanonicalRefs(input.canonicalRefs) : undefined,
      metadata: normalizeJsonObject(input.metadata),
      modelTask: input.modelTask ? cloneSerializable(input.modelTask) : undefined,
      events: cloneSerializable(input.events ?? []),
      createdAt: input.createdAt ?? now()
    });

    fixtures.set(fixture.id, fixture);
    return cloneSerializable(fixture);
  }

  async function runAiWorkflowReplay(input: RunAiWorkflowReplayInput): Promise<AiWorkflowReplayResult> {
    const replayInput = typeof input === "string" ? { fixtureId: input } : input;
    const fixture = fixtures.get(replayInput.fixtureId);

    if (!fixture) {
      throw new AiWorkflowTraceError(`AI workflow replay fixture ${replayInput.fixtureId} does not exist`);
    }

    const trace = recordAiWorkflowTrace({
      workflowId: fixture.workflowId,
      studyContextId: fixture.studyContextId,
      promptVersion: fixture.promptVersion,
      canonicalRefs: fixture.canonicalRefs,
      metadata: {
        ...fixture.metadata,
        replayFixtureId: fixture.id,
        sourceTraceId: fixture.sourceTraceId ?? null
      },
      task: fixture.modelTask
        ? {
            operation: fixture.modelTask.operation,
            model: fixture.modelTask.model ?? fixture.modelTask.request.model,
            request: cloneSerializable(fixture.modelTask.request) as unknown as AiWorkflowTraceJsonObject
          }
        : undefined,
      status: "running",
      events: [
        {
          type: "replay-started",
          data: {
            fixtureId: fixture.id,
            sourceTraceId: fixture.sourceTraceId ?? null
          }
        },
        ...fixture.events
      ]
    });

    const replayEvalResults: EfficacyEvalResult[] = [];

    if (fixture.modelTask) {
      const model = fixture.modelTask.model ?? fixture.modelTask.request.model;
      const timeoutMs = replayInput.timeoutMs ?? fixture.modelTask.timeoutMs ?? fixture.modelTask.request.timeoutMs ?? DEFAULT_REPLAY_TIMEOUT_MS;
      const taskStartedAt = Date.now();

      appendTraceEvent(trace.id, {
        type: "model-task-started",
        data: {
          operation: fixture.modelTask.operation,
          model,
          promptVersion: fixture.promptVersion ?? null,
          request: cloneSerializable({
            ...fixture.modelTask.request,
            model,
            timeoutMs
          }) as unknown as AiWorkflowTraceJsonObject
        }
      });

      try {
        if (!replayInput.modelGateway) {
          throw new ModelGatewayError("model_unavailable", "Model Gateway is not configured for replay");
        }

        const response = await withTimeout(
          replayInput.modelGateway.run({
            ...fixture.modelTask.request,
            model,
            timeoutMs
          }),
          timeoutMs
        );

        for (const chunk of response.chunks) {
          appendTraceEvent(trace.id, {
            type: "model-stream-event",
            data: {
              operation: fixture.modelTask.operation,
              chunk: cloneSerializable(chunk) as unknown as AiWorkflowTraceJsonObject
            }
          });
        }

        appendTraceEvent(trace.id, {
          type: "model-task-completed",
          data: {
            operation: fixture.modelTask.operation,
            responseId: response.id,
            model: response.model,
            finishReason: response.finishReason,
            latencyMs: Date.now() - taskStartedAt,
            text: response.text
          }
        });

        const availabilityEval = recordEfficacyEvalResult({
          traceId: trace.id,
          fixtureId: fixture.id,
          rubricId: "local-model-availability",
          score: 1,
          maxScore: 1,
          passed: true,
          outcome: "pass",
          criteria: [
            {
              name: "replay_model_returned",
              passed: true,
              score: 1,
              notes: "Replay model task returned before timeout."
            }
          ]
        });
        replayEvalResults.push(availabilityEval);

        appendTraceEvent(trace.id, {
          type: "replay-completed",
          data: {
            fixtureId: fixture.id,
            status: "completed"
          }
        });

        return {
          fixtureId: fixture.id,
          traceId: trace.id,
          status: "completed",
          events: readAiWorkflowTrace(trace.id)!.events,
          evalResults: replayEvalResults
        };
      } catch (error) {
        const modelError = classifyModelReplayError(error);
        const errorEvent = appendTraceEvent(trace.id, {
          type: "local-model-error",
          data: {
            operation: fixture.modelTask.operation,
            model,
            code: modelError.code,
            message: modelError.message,
            latencyMs: Date.now() - taskStartedAt
          }
        });
        const availabilityEval = recordEfficacyEvalResult({
          traceId: trace.id,
          fixtureId: fixture.id,
          rubricId: "local-model-availability",
          score: 0,
          maxScore: 1,
          passed: false,
          outcome: "model-unavailable",
          criteria: [
            {
              name: "replay_model_returned",
              passed: false,
              score: 0,
              notes: modelError.message
            }
          ],
          evidenceLinks: [
            {
              kind: "trace-event",
              id: errorEvent.id,
              label: "local model replay error"
            }
          ],
          metadata: {
            modelErrorCode: modelError.code
          }
        });
        replayEvalResults.push(availabilityEval);

        appendTraceEvent(trace.id, {
          type: "replay-completed",
          data: {
            fixtureId: fixture.id,
            status: "model-unavailable"
          }
        });

        return {
          fixtureId: fixture.id,
          traceId: trace.id,
          status: "model-unavailable",
          events: readAiWorkflowTrace(trace.id)!.events,
          evalResults: replayEvalResults
        };
      }
    }

    appendTraceEvent(trace.id, {
      type: "replay-completed",
      data: {
        fixtureId: fixture.id,
        status: "completed"
      }
    });

    return {
      fixtureId: fixture.id,
      traceId: trace.id,
      status: "completed",
      events: readAiWorkflowTrace(trace.id)!.events,
      evalResults: []
    };
  }

  function readAiWorkflowTrace(traceId: string): AiWorkflowTrace | undefined {
    const trace = traces.get(traceId);
    return trace ? cloneSerializable(trace) : undefined;
  }

  function readAiWorkflowReplayFixture(fixtureId: string): AiWorkflowReplayFixture | undefined {
    const fixture = fixtures.get(fixtureId);
    return fixture ? cloneSerializable(fixture) : undefined;
  }

  return {
    recordAiWorkflowTrace,
    readAiWorkflowTrace,
    listAiWorkflowTraces() {
      return [...traces.values()].map(cloneSerializable);
    },
    deleteAiWorkflowTrace(traceId: string) {
      const deleted = traces.delete(traceId);

      for (const [evalResultId, result] of evalResults) {
        if (result.traceId === traceId) {
          evalResults.delete(evalResultId);
        }
      }

      return deleted;
    },
    deleteAllAiWorkflowTraceRecords() {
      const result = {
        tracesDeleted: traces.size,
        fixturesDeleted: fixtures.size,
        evalResultsDeleted: evalResults.size
      };

      traces.clear();
      fixtures.clear();
      evalResults.clear();

      return result;
    },
    recordAiWorkflowReplayFixture,
    readAiWorkflowReplayFixture,
    runAiWorkflowReplay,
    recordEfficacyEvalResult,
    readEfficacyEvalResults(filter = {}) {
      return [...evalResults.values()]
        .filter((result) => !filter.traceId || result.traceId === filter.traceId)
        .filter((result) => !filter.fixtureId || result.fixtureId === filter.fixtureId)
        .map(cloneSerializable);
    }
  };
}

const defaultAiWorkflowTraceStore = createInMemoryAiWorkflowTraceStore();

export function recordAiWorkflowTrace(input: RecordAiWorkflowTraceInput): AiWorkflowTrace {
  return defaultAiWorkflowTraceStore.recordAiWorkflowTrace(input);
}

export function readAiWorkflowTrace(traceId: string): AiWorkflowTrace | undefined {
  return defaultAiWorkflowTraceStore.readAiWorkflowTrace(traceId);
}

export function recordAiWorkflowReplayFixture(input: RecordAiWorkflowReplayFixtureInput): AiWorkflowReplayFixture {
  return defaultAiWorkflowTraceStore.recordAiWorkflowReplayFixture(input);
}

export function runAiWorkflowReplay(input: RunAiWorkflowReplayInput): Promise<AiWorkflowReplayResult> {
  return defaultAiWorkflowTraceStore.runAiWorkflowReplay(input);
}

export function recordEfficacyEvalResult(input: RecordEfficacyEvalResultInput): EfficacyEvalResult {
  return defaultAiWorkflowTraceStore.recordEfficacyEvalResult(input);
}

export function deleteAllAiWorkflowTraceRecords(): AiWorkflowTraceDeleteResult {
  return defaultAiWorkflowTraceStore.deleteAllAiWorkflowTraceRecords();
}

function normalizeTraceEvent(
  traceId: string,
  sequence: number,
  input: AiWorkflowTraceEventInput,
  now: () => string
): AiWorkflowTraceEvent {
  return removeUndefinedObjectFields({
    id: input.id ?? randomUUID(),
    traceId,
    sequence,
    recordedAt: input.recordedAt ?? now(),
    type: input.type,
    data: normalizeJsonObject(input.data),
    canonicalRefs: input.canonicalRefs ? normalizeCanonicalRefs(input.canonicalRefs) : undefined
  });
}

function inferTraceStatus(events: readonly AiWorkflowTraceEvent[]): AiWorkflowTraceStatus {
  return events.some((event) => event.type === "local-model-error") ? "failed" : "completed";
}

function normalizeJsonObject(input: AiWorkflowTraceJsonObject | undefined): AiWorkflowTraceJsonObject {
  if (!input) {
    return {};
  }

  return cloneSerializable(input);
}

function normalizeCanonicalRefs(input: AiWorkflowCanonicalRefs): AiWorkflowCanonicalRefs {
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) {
      continue;
    }

    if (typeof value !== "string" && (!Array.isArray(value) || value.some((item) => typeof item !== "string"))) {
      throw new AiWorkflowTraceError(`Canonical reference ${key} must be a string or string array`);
    }
  }

  return removeUndefinedObjectFields(cloneSerializable(input));
}

function evidenceLinksToCanonicalRefs(evidenceLinks: readonly AiWorkflowEvidenceLink[]): AiWorkflowCanonicalRefs | undefined {
  const learningEvidenceIds = evidenceLinks.filter((link) => link.kind === "learning-evidence").map((link) => link.id);
  const feedbackVerdictId = evidenceLinks.find((link) => link.kind === "feedback-verdict")?.id;
  const statisticsProjectionId = evidenceLinks.find((link) => link.kind === "statistics-projection")?.id;

  if (learningEvidenceIds.length === 0 && !feedbackVerdictId && !statisticsProjectionId) {
    return undefined;
  }

  return removeUndefinedObjectFields({
    learningEvidenceIds: learningEvidenceIds.length > 0 ? learningEvidenceIds : undefined,
    feedbackVerdictId,
    statisticsProjectionId
  });
}

function requireNonEmpty(value: string, field: string): string {
  if (value.trim().length === 0) {
    throw new AiWorkflowTraceError(`${field} is required`);
  }

  return value;
}

function requireFiniteNumber(value: number, field: string): number {
  if (!Number.isFinite(value)) {
    throw new AiWorkflowTraceError(`${field} must be finite`);
  }

  return value;
}

function cloneSerializable<T>(value: T): T {
  const serialized = JSON.stringify(value);

  if (serialized === undefined) {
    throw new AiWorkflowTraceError("AI workflow trace value must be JSON serializable");
  }

  return JSON.parse(serialized) as T;
}

function removeUndefinedObjectFields<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeout = setTimeout(() => {
          reject(new ModelGatewayError("timeout", `Replay model task timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

function classifyModelReplayError(error: unknown): { readonly code: string; readonly message: string } {
  if (error instanceof ModelGatewayError) {
    return {
      code: error.code ?? "model_unavailable",
      message: error.message
    };
  }

  if (error instanceof Error) {
    return {
      code: error.message.toLowerCase().includes("timeout") ? "timeout" : "model_unavailable",
      message: error.message
    };
  }

  return {
    code: "model_unavailable",
    message: String(error)
  };
}
