import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const apiPort = Number(process.env.SYNAPSE_PRODUCTION_GATE_API_PORT ?? 4384);
const webPort = Number(process.env.SYNAPSE_PRODUCTION_GATE_WEB_PORT ?? 4393);
const modelPort = Number(process.env.SYNAPSE_PRODUCTION_GATE_MODEL_PORT ?? 4385);
const apiBaseUrl = `http://127.0.0.1:${apiPort}/api`;
const webBaseUrl = `http://127.0.0.1:${webPort}`;
const modelBaseUrl = `http://127.0.0.1:${modelPort}`;
const forbiddenRuntimeContent = [
  "Bayes revision",
  "Lecture 4 - Conditional probability",
  "Conditional probability",
  "Independence",
  "session-fixture",
  "fixture-local-model",
  "local-authoring-fixture"
] as const;

test.describe.configure({ mode: "serial" });

let runtime: ProductionGateRuntime;

test.beforeAll(async () => {
  runtime = await ProductionGateRuntime.start();
});

test.afterAll(async () => {
  await runtime?.stop();
});

test("persistent fixture-disabled runtime survives reload and restart through ratification, review, and statistics", async ({ page }) => {
  await page.goto(webBaseUrl);

  await expectPersistentRuntime();
  await expect(page.getByRole("heading", { name: "Start your first Deck" })).toBeVisible();
  await expectNoForbiddenContent(page);
  await expectNoForbiddenApiContent();

  await page.getByLabel("Deck name").fill("Production Gate Deck");
  await page.getByRole("button", { name: "Create Deck" }).click();
  await expect(page.getByText("Production Gate Deck").first()).toBeVisible();
  await expect(page.getByLabel("Production Gate Deck summary")).toContainText("0 sources");
  await expect(page.getByLabel("Production Gate Deck summary")).toContainText("0 cards");
  await page.getByRole("button", { name: "Open Production Gate Deck" }).click();

  await expect(page.getByRole("heading", { name: /Build (prompts|cards) from (source|Sources)/ })).toBeVisible();
  await page.getByLabel("Title").fill("Retrieval practice source");
  await page.getByLabel("Content").fill(
    "Retrieval practice improves durable memory when learners recall an idea before checking notes. Effortful recall strengthens later access."
  );
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Retrieval practice source")).toBeVisible();

  await page.getByRole("button", { name: /^Cloze / }).click();
  await page.getByRole("button", { name: /^Choice / }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByLabel("Authoring preview")).toContainText(/eligible chunks|Source sections/);
  const authoringRunResponse = page.waitForResponse((response) =>
    response.url().includes("/authoring/runs") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: /Generate (candidates|Draft Cards)/ }).click();
  const authoringResponse = await authoringRunResponse;
  expect(authoringResponse.ok(), await authoringResponse.text()).toBe(true);
  await expect(page.getByText("Retrieval effort")).toBeVisible();
  await expect(page.getByText("1 ready")).toBeVisible();

  await page.getByRole("button", { name: /Send to Ratification|Approve for Review/ }).click();
  await expect(page.getByRole("button", { name: /In Ratification queue|Ready for Review approval/ })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByText("Retrieval practice source")).toBeVisible();
  await expect(page.getByText("Retrieval effort")).toBeVisible();
  await expect(page.getByRole("button", { name: /In Ratification queue|Ready for Review approval/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Ratify card|Add to Review/ })).toBeVisible();

  await page.getByRole("button", { name: /Ratify card|Add to Review/ }).click();
  await expect(page.getByRole("button", { name: /Ratified|Review Card ready/ })).toBeVisible();

  await page.getByRole("button", { name: "Home" }).click();
  await expect(page.getByText("Production Gate Deck").first()).toBeVisible();
  await expect(page.getByText("1 card due")).toBeVisible();
  await page.getByRole("button", { name: "Study now" }).click();

  await expect(page.getByRole("heading", { name: "What does effortful recall strengthen after retrieval practice?" })).toBeVisible();
  await expect(page.getByText("Retrieval effort · Recall")).toBeVisible();
  await page.getByLabel("Write your answer").fill("Effortful recall before checking notes strengthens later access.");
  runtime.modelMode = "slow-feedback";
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByText("Reading your answer against the source")).toBeVisible();
  await expect(page.getByText("Still reading the source")).toBeVisible({ timeout: 14_000 });
  await page.getByRole("button", { name: /Good, next review/i }).click();
  await page.getByRole("button", { name: "Finish session" }).click();
  await expect(page.getByText("1 card reviewed")).toBeVisible();

  runtime.modelMode = "normal";
  await runtime.restartApp();
  await page.goto(webBaseUrl);

  await expectPersistentRuntime();
  await expect(page.getByText("Production Gate Deck").first()).toBeVisible();
  await expect(page.getByLabel("Production Gate Deck summary")).toContainText("1 source");
  await expect(page.getByLabel("Production Gate Deck summary")).toContainText("1 card");
  await expect(page.getByLabel("Production Gate Deck summary")).toContainText("0 due");
  await expectNoForbiddenContent(page);

  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText(/Nothing Due here/i)).toBeVisible();

  await page.getByRole("button", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Insights" })).toBeVisible();
  await expect(page.getByLabel("Deck Insights")).toContainText("Reviews");
  await expect(page.getByLabel("Deck Insights")).toContainText("1");
  await expect(page.getByText("Review history: 1 memory ratings, 0 prompt flags.")).toBeVisible();

  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByText("Retrieval practice source")).toBeVisible();
  await expect(page.getByText("Retrieval effort")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review Card ready" })).toBeVisible();
  await expect(page.getByText("Generation history")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft Cards" })).toBeVisible();

  await expectOneCardOneMemoryOutcomeInvariant();
  await expectNoForbiddenApiContent();
});

async function expectPersistentRuntime() {
  const health = await getJson<{
    readonly runtime: {
      readonly databaseMode: string;
      readonly demoMode: boolean;
      readonly databasePath?: string;
      readonly modelRuntime?: string;
    };
  }>(`${apiBaseUrl}/health`);

  expect(health.runtime.databaseMode).toBe("persistent");
  expect(health.runtime.demoMode).toBe(false);
  expect(health.runtime.databasePath).toContain("production-readiness-");
}

async function expectNoForbiddenContent(page: Page) {
  const body = await page.locator("body").innerText();
  for (const forbidden of forbiddenRuntimeContent) {
    expect(body).not.toContain(forbidden);
  }
}

async function expectNoForbiddenApiContent() {
  const [dashboard, contexts] = await Promise.all([
    getJson(`${apiBaseUrl}/dashboard`),
    getJson(`${apiBaseUrl}/contexts`)
  ]);
  const apiText = JSON.stringify({ dashboard, contexts });
  for (const forbidden of forbiddenRuntimeContent) {
    expect(apiText).not.toContain(forbidden);
  }
}

async function expectOneCardOneMemoryOutcomeInvariant() {
  const dashboard = await getJson<{
    readonly contexts: readonly {
      readonly id: string;
      readonly name: string;
      readonly sourceCount: number;
      readonly cardCount: number;
      readonly dueCount: number;
    }[];
  }>(`${apiBaseUrl}/dashboard`);
  expect(dashboard.contexts).toHaveLength(1);
  const deck = dashboard.contexts[0]!;
  expect(deck).toMatchObject({
    name: "Production Gate Deck",
    sourceCount: 1,
    cardCount: 1,
    dueCount: 0
  });

  const [workspace, insights] = await Promise.all([
    getJson<{
      readonly workspace: {
        readonly sources: readonly unknown[];
        readonly latestRun?: {
          readonly candidates: readonly { readonly status: string; readonly conceptLabel: string }[];
          readonly createdConceptIds: readonly string[];
        };
      };
    }>(`${apiBaseUrl}/contexts/${deck.id}/authoring-workspace`),
    getJson<{
      readonly statistics: { readonly reviewVolume: number; readonly dueCount: number };
      readonly openLearnerModel: {
        readonly concepts: readonly {
          readonly ratifiedFacetCount: number;
          readonly evidenceTraceIds: { readonly memory: readonly string[]; readonly calibration: readonly string[] };
        }[];
      };
    }>(`${apiBaseUrl}/contexts/${deck.id}/insights`)
  ]);

  expect(workspace.workspace.sources).toHaveLength(1);
  expect(workspace.workspace.latestRun?.createdConceptIds).toHaveLength(1);
  expect(workspace.workspace.latestRun?.candidates).toEqual([
    expect.objectContaining({ status: "ratified", conceptLabel: "Retrieval effort" })
  ]);
  expect(insights.statistics).toMatchObject({ reviewVolume: 1, dueCount: 0 });
  expect(insights.openLearnerModel.concepts).toHaveLength(1);
  expect(insights.openLearnerModel.concepts[0]).toMatchObject({
    ratifiedFacetCount: 1,
    evidenceTraceIds: expect.objectContaining({
      memory: expect.arrayContaining([expect.any(String)]),
      calibration: []
    })
  });
  expect(insights.openLearnerModel.concepts[0]!.evidenceTraceIds.memory).toHaveLength(1);
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  expect(response.ok).toBe(true);
  return await response.json() as T;
}

class ProductionGateRuntime {
  readonly tempDir = mkdtempSync(join(tmpdir(), "synapse-production-readiness-"));
  readonly dbPath = join(this.tempDir, "synapse.sqlite");
  modelMode: "normal" | "slow-feedback" = "normal";
  private apiProcess: ChildProcess | null = null;
  private webProcess: ChildProcess | null = null;
  private modelServer: Server | null = null;

  static async start() {
    const runtime = new ProductionGateRuntime();
    await runtime.startModelServer();
    await runtime.startApp();
    return runtime;
  }

  async restartApp() {
    await this.stopProcess(this.webProcess);
    this.webProcess = null;
    await this.stopProcess(this.apiProcess);
    this.apiProcess = null;
    await this.startApp();
  }

  async stop() {
    await this.stopProcess(this.webProcess);
    await this.stopProcess(this.apiProcess);
    await new Promise<void>((resolve) => this.modelServer?.close(() => resolve()) ?? resolve());
    rmSync(this.tempDir, { recursive: true, force: true });
  }

  private async startApp() {
    this.apiProcess = spawn(process.execPath, ["--experimental-transform-types", "scripts/start-local-api.mjs"], {
      cwd: process.cwd(),
      detached: true,
      env: {
        ...process.env,
        SYNAPSE_API_PORT: String(apiPort),
        SYNAPSE_DB: this.dbPath,
        SYNAPSE_DEMO_DATA: "0",
        SYNAPSE_MODEL_RUNTIME: "llama.cpp",
        SYNAPSE_MODEL_BASE_URL: modelBaseUrl,
        SYNAPSE_MODEL_TIMEOUT_MS: "20000"
      },
      stdio: "pipe"
    });
    pipeProcessOutput(this.apiProcess, "api");
    await waitForOk(`${apiBaseUrl}/health`);

    this.webProcess = spawn(process.execPath, [join(process.cwd(), "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(webPort), "--strictPort"], {
      cwd: join(process.cwd(), "packages/web"),
      detached: true,
      env: {
        ...process.env,
        VITE_SYNAPSE_DATA_SOURCE: "http",
        VITE_SYNAPSE_API_BASE_URL: apiBaseUrl
      },
      stdio: "pipe"
    });
    pipeProcessOutput(this.webProcess, "web");
    await waitForOk(webBaseUrl);
  }

  private async startModelServer() {
    this.modelServer = createServer((request, response) => {
      void this.handleModelRequest(request, response);
    });

    await new Promise<void>((resolve, reject) => {
      this.modelServer!.once("error", reject);
      this.modelServer!.listen(modelPort, "127.0.0.1", () => resolve());
    });
  }

  private async handleModelRequest(request: IncomingMessage, response: ServerResponse) {
    if (request.method !== "POST" || request.url !== "/v1/chat/completions") {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "not found" } }));
      return;
    }

    const rawBody = await readRequestBody(request);
    const body = JSON.parse(rawBody) as {
      readonly model?: string;
      readonly messages?: readonly { readonly role: string; readonly content: unknown }[];
    };
    const model = body.model ?? "local-model";
    const userPayload = readLastJsonUserMessage(body.messages ?? []);
    const promptText = (body.messages ?? []).map((message) => readMessageContent(message.content)).join("\n");
    const isAuthoringRequest =
      model.includes("authoring") ||
      promptText.includes("AuthoringCandidates") ||
      promptText.includes("QuestionCandidate") ||
      readPromptKind(userPayload) !== undefined;
    const isFeedbackRequest = model.includes("feedback") || promptText.includes("Feedback Verdict");

    if (this.modelMode === "slow-feedback" && isFeedbackRequest) {
      await delay(25_000);
    }

    const content = isAuthoringRequest
      ? JSON.stringify(createAuthoringModelResponse(userPayload, rawBody))
      : isFeedbackRequest
        ? JSON.stringify(createFeedbackVerdict(userPayload))
        : "synapse-local-ok";

    const parsedContent = parseJsonOrUndefined(content);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      id: `production_gate_${model}_${Date.now()}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content,
            ...(parsedContent ? { parsed: parsedContent } : {})
          },
          finish_reason: "stop"
        }
      ],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
    }));
  }

  private async stopProcess(processToStop: ChildProcess | null) {
    if (!processToStop || processToStop.exitCode !== null || processToStop.signalCode !== null) return;
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        killProcessGroup(processToStop, "SIGKILL");
        resolve();
      }, 5_000);
      processToStop.once("exit", () => {
        clearTimeout(timeout);
        resolve();
      });
      killProcessGroup(processToStop, "SIGTERM");
    });
  }
}

function killProcessGroup(processToStop: ChildProcess, signal: NodeJS.Signals) {
  if (!processToStop.pid) return;
  try {
    process.kill(-processToStop.pid, signal);
  } catch {
    processToStop.kill(signal);
  }
}

function createAuthoringModelResponse(userPayload: unknown, rawRequestBody: string) {
  const sourceAnchorIds = readSourceAnchorIds(userPayload, rawRequestBody);
  const anchorId = sourceAnchorIds[0] ?? "source_anchor_production_gate";
  const sourceChunk = readFirstSourceChunk(userPayload, sourceAnchorIds);
  const sourceChunkIds = sourceChunk ? [sourceChunk.id] : [];
  const sourceQuotes = sourceChunk
    ? [
        {
          sourceId: sourceChunk.sourceId,
          sourceChunkId: sourceChunk.id,
          quote: "Effortful recall strengthens later access."
        }
      ]
    : [];
  const promptText = "What does effortful recall strengthen after retrieval practice?";

  const candidates = [
    {
      conceptLabel: "Retrieval effort",
      promptText,
      expectedRecall: "Effortful recall before checking notes strengthens later access.",
      answerKey: {
        expected: "Effortful recall before checking notes strengthens later access.",
        acceptedVariants: ["Trying to remember first makes later recall stronger."],
        rubric: ["Names effortful recall", "Mentions stronger later access"],
        sourceAnchorIds: [anchorId],
        sourceQuotes
      },
      promptFormatPolicy: {
        primary: "recall",
        alternates: [],
        recall: {
          promptText
        }
      },
      sourceAnchorIds: [anchorId],
      sourceChunkIds,
      sourceQuotes
    },
    {
      conceptLabel: "Retrieval effort cloze",
      promptText: "Complete the grounded retrieval-practice statement.",
      expectedRecall: "Effortful recall strengthens later access.",
      answerKey: {
        expected: "Effortful recall strengthens later access.",
        sourceAnchorIds: [anchorId],
        sourceQuotes
      },
      promptFormatPolicy: {
        primary: "cloze",
        alternates: [],
        cloze: {
          text: "Effortful recall strengthens later access.",
          spans: [{ id: "later-access", start: 37, end: 49, answer: "later access" }]
        }
      },
      sourceAnchorIds: [anchorId],
      sourceChunkIds,
      sourceQuotes
    },
    {
      conceptLabel: "Retrieval effort choice",
      promptText: "Which statement best matches the retrieval-practice source?",
      expectedRecall: "Effortful recall strengthens later access.",
      answerKey: {
        expected: "Effortful recall strengthens later access.",
        sourceAnchorIds: [anchorId],
        sourceQuotes
      },
      promptFormatPolicy: {
        primary: "choice",
        alternates: [],
        choice: {
          options: [
            {
              id: "correct",
              text: "Effortful recall strengthens later access.",
              isCorrect: true,
              rationale: "This matches the cited source sentence."
            },
            {
              id: "notes-first",
              text: "Checking notes before recall strengthens later access.",
              isCorrect: false,
              rationale: "The source says learners recall before checking notes."
            }
          ]
        }
      },
      sourceAnchorIds: [anchorId],
      sourceChunkIds,
      sourceQuotes
    }
  ];
  const promptKind = readPromptKind(userPayload);
  const candidate = candidates.find((item) => item.promptFormatPolicy.primary === promptKind) ?? candidates[0]!;

  return promptKind ? { candidate } : { candidates };
}

function readPromptKind(value: unknown): "recall" | "cloze" | "choice" | undefined {
  if (!value || typeof value !== "object") return undefined;
  const promptKind = (value as { readonly promptKind?: unknown }).promptKind;
  if (promptKind === "recall" || promptKind === "cloze" || promptKind === "choice") {
    return promptKind;
  }

  return undefined;
}

function readSourceChunk(value: unknown): { readonly id: string; readonly sourceId: string; readonly text: string } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const chunk = (value as { readonly sourceChunk?: unknown }).sourceChunk;
  if (!chunk || typeof chunk !== "object") return undefined;
  const record = chunk as { readonly id?: unknown; readonly sourceId?: unknown; readonly text?: unknown };
  if (typeof record.id !== "string" || typeof record.sourceId !== "string" || typeof record.text !== "string") {
    return undefined;
  }

  return { id: record.id, sourceId: record.sourceId, text: record.text };
}

function createFeedbackVerdict(userPayload: unknown) {
  return {
    correctness: "partial",
    missingPieces: ["Name checking notes as the comparison point."],
    misconceptionTags: ["retrieval-practice"],
    sourceAnchorIds: readFeedbackSourceAnchorIds(userPayload),
    suggestedMemoryOutcome: "Hard",
    feedbackText: "You identified effortful recall and the later access benefit."
  };
}

function readSourceAnchorIds(value: unknown, rawRequestBody: string): string[] {
  const ids = value && typeof value === "object"
    ? (value as { readonly allowedSourceAnchorIds?: unknown }).allowedSourceAnchorIds
    : undefined;
  const parsed = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  if (parsed.length > 0) return parsed;

  const uuidMatches = rawRequestBody.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi) ?? [];
  return [...new Set(uuidMatches)];
}

function readFeedbackSourceAnchorIds(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const answerKey = (value as { readonly answerKey?: { readonly sourceAnchorIds?: unknown } }).answerKey;
  const ids = answerKey?.sourceAnchorIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

function readFirstSourceChunk(
  value: unknown,
  allowedSourceIds: readonly string[]
): { readonly id: string; readonly sourceId: string; readonly text: string } | undefined {
  const atomicChunk = readSourceChunk(value);
  if (atomicChunk) return atomicChunk;

  if (!value || typeof value !== "object") return undefined;
  const sourcePack = (value as { readonly sourcePack?: unknown }).sourcePack;
  if (!Array.isArray(sourcePack)) return undefined;

  for (const item of sourcePack) {
    if (!item || typeof item !== "object") continue;
    const chunk = item as { readonly id?: unknown; readonly sourceId?: unknown; readonly text?: unknown };
    if (typeof chunk.id !== "string" || typeof chunk.sourceId !== "string" || typeof chunk.text !== "string") continue;
    if (allowedSourceIds.length > 0 && !allowedSourceIds.includes(chunk.sourceId)) continue;
    if (!chunk.text.includes("Effortful recall strengthens later access.")) continue;
    return { id: chunk.id, sourceId: chunk.sourceId, text: chunk.text };
  }

  return undefined;
}

function parseJsonOrUndefined(value: string): unknown | undefined {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function readLastJsonUserMessage(messages: readonly { readonly role: string; readonly content: unknown }[]) {
  const message = [...messages].reverse().find((item) => item.role === "user");
  if (!message) return undefined;
  const content = readMessageContent(message.content);
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return undefined;
  }
}

function readMessageContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && typeof (part as { readonly text?: unknown }).text === "string") {
        return (part as { readonly text: string }).text;
      }
      return "";
    }).join("");
  }
  return "";
}

async function readRequestBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function waitForOk(url: string) {
  const deadline = Date.now() + 30_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
      lastError = new Error(`${url} returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(250);
  }
  throw lastError instanceof Error ? lastError : new Error(`${url} did not become ready`);
}

function pipeProcessOutput(processToPipe: ChildProcess, label: string) {
  processToPipe.stdout?.on("data", (chunk) => {
    process.stdout.write(`[${label}] ${chunk}`);
  });
  processToPipe.stderr?.on("data", (chunk) => {
    process.stderr.write(`[${label}] ${chunk}`);
  });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
