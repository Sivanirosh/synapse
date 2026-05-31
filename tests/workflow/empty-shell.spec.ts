import { expect, test } from "@playwright/test";

test.beforeEach(async () => {
  const response = await fetch("http://127.0.0.1:4184/api/test/reset", { method: "POST" });
  expect(response.ok).toBe(true);
});

test("local API backed review records response, feedback, memory outcome, and insights", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Synapse" })).toBeVisible();
  await expect(page.getByText("Learning truth is served by the local API")).toBeVisible();
  await expect(page.getByLabel("Local model status")).toContainText("Local model live");
  await expect(page.getByText("Bayes revision").first()).toBeVisible();

  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByRole("heading", { name: "Write the answer from memory before revealing the expected answer." })).toBeVisible();
  await expect(page.getByText("Prompt shown")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit answer" })).toBeDisabled();
  await expect(page.getByText(/Posterior is proportional to likelihood times prior/)).toHaveCount(0);

  await page.getByRole("button", { name: "Get a hint" }).click();
  await expect(page.getByText(/Name the key relation first/)).toBeVisible();
  await page.getByLabel("Write your answer").fill("posterior is likelihood times prior");
  await page.getByRole("button", { name: "Submit answer" }).click();

  await expect(page.getByText("Learner response submitted")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Feedback verdict" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Good, next review in/ })).toBeVisible();

  await page.getByRole("button", { name: "Reveal answer" }).click();
  await expect(page.getByText(/Posterior is proportional to likelihood times prior/)).toBeVisible();
  await page.getByRole("button", { name: /^Good, next review in/ }).click();
  await expect(page.getByText(/Memory: Good.*FSRS/)).toBeVisible();
  await page.getByRole("button", { name: /Next card/ }).click();

  await expect(page.getByText(/Fill the missing span/)).toBeVisible();
  await page.getByLabel("Blank 1").fill("P(A | B)");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByRole("heading", { name: "Feedback verdict" })).toBeVisible();

  await page.getByRole("button", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Statistics & Open Learner Model" })).toBeVisible();
  await expect(page.getByLabel("Backend statistics")).toContainText("Reviews");
  await expect(page.getByText("Semantic Memory Index")).toBeVisible();
  await page.getByRole("button", { name: "Rebuild index" }).click();
  await expect(page.getByText(/ready|empty/)).toBeVisible();
});

test("review follow-up Chat Dock is anchored to persisted feedback context", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Study now" }).click();
  await page.getByLabel("Write your answer").fill("posterior is likelihood times prior");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByRole("heading", { name: "Feedback verdict" })).toBeVisible();

  await page.getByRole("button", { name: "Chat follow-up" }).click();
  await expect(page.getByRole("complementary", { name: "Chat Dock" })).toBeVisible();
  await expect(page.getByText("Review follow-up is anchored")).toBeVisible();
  await expect(page.getByText("Answer key", { exact: true })).toBeVisible();

  await page.getByLabel("Chat Dock message").fill("Can you make this misconception into a card?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Proposal requires ratification")).toBeVisible();
  await expect(page.getByText("Approval required")).toBeVisible();
});

test("authoring ingests source, generates candidates, and ratifies before scheduling", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByRole("heading", { name: "Authoring workspace" })).toBeVisible();
  await expect(page.getByText("Lecture 4 - Conditional probability")).toBeVisible();
  await expect(page.getByText("Synapse native Authoring")).toBeVisible();

  await page.getByLabel("New source title").fill("Bayes pasted source");
  await page.getByLabel("Markdown source").fill("Posterior is proportional to likelihood times prior. Evidence normalizes it.");
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Bayes pasted source")).toBeVisible();

  await page.getByRole("button", { name: "Preview run" }).click();
  await expect(page.getByLabel("Authoring preview")).toContainText("eligible chunks");

  await page.getByRole("button", { name: "Start authoring" }).click();
  await expect(page.getByText("Bayes theorem")).toBeVisible();
  await expect(page.getByText("Bayes cloze")).toBeVisible();
  await expect(page.getByText("Bayes MCQ")).toBeVisible();
  await expect(page.getByText("0 rejected")).toBeVisible();

  await page.getByRole("button", { name: "Send to Ratification" }).first().click();
  await expect(page.getByRole("button", { name: "In Ratification queue" })).toBeVisible();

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
