import { expect, test } from "@playwright/test";

const apiBaseUrl = `http://127.0.0.1:${process.env.SYNAPSE_WORKFLOW_API_PORT ?? 4284}/api`;

test.beforeEach(async () => {
  const response = await fetch(`${apiBaseUrl}/test/reset`, { method: "POST" });
  expect(response.ok).toBe(true);
});

test("local API backed review records response, feedback, memory outcome, and insights", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Synapse" })).toBeVisible();
  await expect(page.getByText("Learning truth is served by the local API")).toBeVisible();
  await expect(page.getByLabel("Local model status")).toContainText("Local model live");
  await expect(page.getByText("Bayes revision").first()).toBeVisible();

  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByRole("heading", { name: "Write the answer from memory." })).toBeVisible();
  await expect(page.getByText("Prompt shown")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit answer" })).toBeDisabled();
  await expect(page.getByText(/Posterior is proportional to likelihood times prior/)).toHaveCount(0);

  await page.getByRole("button", { name: "Get a hint" }).click();
  await expect(page.getByText(/Name the key relation first/)).toBeVisible();
  await page.getByRole("button", { name: "Go one step deeper" }).click();
  await expect(page.getByText(/Which term updates the prior/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Reveal worked answer" })).toHaveCount(0);
  await expect(page.getByText(/Posterior is proportional to likelihood times prior/)).toHaveCount(0);
  await page.getByLabel("Write your answer").fill("posterior is likelihood times prior");
  await page.getByRole("button", { name: "Submit answer" }).click();

  await expect(page.getByText("Rating suggestion ready")).toBeVisible();
  await expect(page.getByText(/Good core relation/)).toBeVisible();
  await expect(page.getByText("Suggested rating: Hard")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept Hard" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Good/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reveal answer" })).toHaveCount(0);

  await page.getByRole("button", { name: "Override" }).click();
  await expect(page.getByRole("button", { name: "Bad prompt" })).toHaveCount(0);
  await page.getByRole("button", { name: "Prompt problem?" }).click();
  await expect(page.getByRole("button", { name: "Bad prompt" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Good/ })).toBeVisible();
  await page.getByRole("button", { name: /^Good/ }).click();
  await expect(page.getByText(/Your rating: Good/)).toBeVisible();
  await page.getByRole("button", { name: /Next card/ }).click();

  await expect(page.getByText(/Fill the missing span/)).toBeVisible();
  await page.getByLabel("Blank 1").fill("P(A | B)");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByText(/Grounded tutor/)).toBeVisible();

  await page.getByRole("button", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Statistics & Open Learner Model" })).toBeVisible();
  await expect(page.getByLabel("Backend statistics")).toContainText("Reviews");
  await expect(page.getByText("Semantic Memory Index")).toBeVisible();
  await page.getByRole("button", { name: "Rebuild index" }).click();
  await expect(page.getByText(/ready|empty/)).toBeVisible();
});

test("review feedback conversation is anchored to persisted feedback context", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Study now" }).click();
  await page.getByLabel("Write your answer").fill("posterior is likelihood times prior");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByText(/Good core relation/)).toBeVisible();
  await expect(page.getByText("Why was this missing?")).toBeVisible();

  await page.getByLabel("Review feedback message").fill("Can you make this misconception into a card?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/read this Study Context/i)).toBeVisible();
  await expect(page.getByText("Proposal", { exact: true })).toBeVisible();
  await expect(page.getByText("Ratification required")).toBeVisible();
});

test("review mode keeps chat separate until a feedback verdict exists", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByText("Prompt shown")).toBeVisible();
  await expect(page.getByLabel("Review feedback conversation")).toHaveCount(0);
  await expect(page.getByLabel("Open chat dock")).toHaveCount(0);

  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Study-context chat" })).toBeVisible();
  await page.getByLabel("Chat composer").fill("Hey");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/read this Study Context/)).toBeVisible();
});

test("authoring ingests source, generates candidates, and ratifies before scheduling", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByRole("heading", { name: "Build prompts from source" })).toBeVisible();
  await expect(page.getByText("Lecture 4 - Conditional probability")).toBeVisible();
  await page.getByText("Provider boundary").click();
  await expect(page.getByText("Synapse native Authoring")).toBeVisible();

  await page.getByLabel("Title").fill("Bayes pasted source");
  await page.getByLabel("Content").fill("Posterior is proportional to likelihood times prior. Evidence normalizes it.");
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Bayes pasted source")).toBeVisible();

  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByLabel("Authoring preview")).toContainText("eligible chunks");

  await page.getByRole("button", { name: "Generate candidates" }).click();
  await expect(page.getByText("Bayes theorem")).toBeVisible();
  await expect(page.getByText("Bayes cloze")).toBeVisible();
  await expect(page.getByText("Bayes MCQ")).toBeVisible();
  await expect(page.getByText("0 rejected")).toBeVisible();

  await page.getByRole("button", { name: "Send to Ratification" }).first().click();
  await expect(page.getByRole("button", { name: "In Ratification queue" })).toBeVisible();
  await page.getByRole("button", { name: "Ratify card" }).first().click();
  await expect(page.getByRole("button", { name: "Ratified" })).toBeVisible();

  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText(/Write the answer from memory|Fill the missing span|Choose the best answer/)).toBeVisible();
});

test("chat tab and voice transcript routing use backend runtime seams", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Study-context chat" })).toBeVisible();
  await page.getByLabel("Chat composer").fill("What should I review next?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/read this Study Context/)).toBeVisible();

  await page.getByRole("button", { name: "Route voice transcript" }).click();
  await expect(page.getByText("Voice routed to chat")).toBeVisible();
});
