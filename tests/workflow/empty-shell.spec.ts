import { expect, test, type Locator } from "@playwright/test";

const apiBaseUrl = `http://127.0.0.1:${process.env.SYNAPSE_WORKFLOW_API_PORT ?? 4284}/api`;

test.beforeEach(async () => {
  const response = await fetch(`${apiBaseUrl}/test/reset`, { method: "POST" });
  expect(response.ok).toBe(true);
});

test("empty Home creates, opens, and persists a learner Deck", async ({ page }) => {
  await archiveAllDecks();
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Start your first Deck" })).toBeVisible();
  await expect(page.getByText("Bayes revision")).toHaveCount(0);

  await page.getByLabel("Deck name").fill("Bayes revision");
  await page.getByRole("button", { name: "Create Deck" }).click();
  await expect(page.getByText("Bayes revision").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "You're caught up" })).toBeVisible();

  await page.getByRole("button", { name: "Add material" }).click();
  await expect(page.getByRole("heading", { name: "Build cards from Sources" })).toBeVisible();
  await page.getByRole("button", { name: "Home" }).click();

  await page.reload();
  await page.getByRole("button", { name: "Decks", exact: true }).click();
  await expect(page.getByText("Bayes revision").first()).toBeVisible();

  await archiveAllDecks();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Start your first Deck" })).toBeVisible();
  await expect(page.getByText("Bayes revision")).toHaveCount(0);
});

test("Decks and Authoring create learner Decks when no Deck exists", async ({ page }) => {
  await archiveAllDecks();
  await page.goto("/");

  await page.getByRole("button", { name: "Decks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No Decks yet" })).toBeVisible();
  await page.locator(".decks-screen").getByLabel("Deck name").fill("Decks panel deck");
  await page.locator(".decks-screen").getByRole("button", { name: "Create Deck" }).click();
  await expect(page.getByRole("button", { name: /Decks panel deck/ })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".deck-create--rail").getByLabel("Deck name").fill("Decks rail deck");
  await page.locator(".deck-create--rail").getByRole("button", { name: "Create Deck" }).click();
  await expect(page.getByRole("button", { name: /Decks rail deck/ })).toHaveAttribute("aria-pressed", "true");

  await archiveAllDecks();
  await page.reload();
  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByRole("heading", { name: "No Decks yet" })).toBeVisible();
  await page.locator(".authoring-page").getByLabel("Deck name").fill("Authoring first deck");
  await page.locator(".authoring-page").getByRole("button", { name: "Create Deck" }).click();
  await expect(page.getByRole("heading", { name: "Build cards from Sources" })).toBeVisible();
  await expect(page.locator(".authoring-hero")).toContainText("Authoring first deck");
  await page.locator(".authoring-deck-create").getByLabel("Deck name").fill("Authoring header deck");
  await page.locator(".authoring-deck-create").getByRole("button", { name: "Create Deck" }).click();
  await expect(page.locator(".authoring-hero")).toContainText("Authoring header deck");
});

async function archiveAllDecks() {
  const response = await fetch(`${apiBaseUrl}/study-contexts`);
  expect(response.ok).toBe(true);
  const body = await response.json() as { readonly decks?: readonly { readonly id: string }[] };
  for (const deck of body.decks ?? []) {
    const archive = await fetch(`${apiBaseUrl}/study-contexts/${deck.id}/archive`, { method: "POST" });
    expect(archive.ok).toBe(true);
  }
}

test("Review keeps a rejected answer editable until retry succeeds", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Study now" }).click();
  const editor = page.getByLabel("Write your answer");
  const submit = page.getByRole("button", { name: "Submit answer" });
  const answer = "posterior is likelihood times prior";
  await editor.fill(answer);
  await page.route("**/learner-response", route => route.abort(), { times: 1 });
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("Try submitting again");
  await expect(editor).toBeEditable();
  await expect(editor).toHaveValue(answer);
  await expect(page.getByRole("button", { name: /^Good/ })).toHaveCount(0);
  await expect(page.getByText(/Your answer was kept/)).toHaveCount(0);

  const retry = page.waitForRequest("**/learner-response");
  await submit.click();
  expect((await retry).postDataJSON().response.text).toBe(answer);
  await expect(page.getByText("Rating suggestion ready")).toBeVisible();
});

test("local API backed review records response, feedback, memory outcome, and insights", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Synapse" })).toBeVisible();
  await expect(page.getByLabel("Local model status")).toContainText("Local model live");
  await expect(page.getByText("Bayes revision").first()).toBeVisible();

  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByRole("heading", { name: "Write the answer from memory." })).toBeVisible();
  await expect(page.getByText("Answer first")).toBeVisible();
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
  await expect(page.getByLabel("Deck Insights")).toBeVisible();
  await expect(page.getByLabel("Deck Insights")).toContainText("Reviews");
  const { primaryContextId } = await (await fetch(`${apiBaseUrl}/dashboard`)).json();
  const { openLearnerModel } = await (await fetch(`${apiBaseUrl}/contexts/${primaryContextId}/insights`)).json();
  expect(openLearnerModel.concepts).toContainEqual(expect.objectContaining({
    label: "Bayes theorem",
    efficacyEvidenceCounts: expect.objectContaining({ hint: 1, socratic_question: 1, answer_reveal: 0 })
  }));
  await page.getByText("Developer Diagnostics").click();
  await expect(page.getByText("Semantic Memory Index")).toBeVisible();
  await page.getByRole("button", { name: "Rebuild index" }).click();
  await expect(page.getByText(/ready|empty/)).toBeVisible();
});

test("changing model endpoints clears an unsaved provider key", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByText("Advanced Provider Settings").click();
  const key = page.getByLabel("API key", { exact: true });
  await key.fill("test-only");
  await page.getByLabel("Base URL").fill("http://127.0.0.1:11434");
  await expect(key).toHaveValue("");
});

test("Decks tab browses and filters all Review Cards", async ({ page }) => {
  await page.setViewportSize({ width: 1170, height: 715 });
  await page.goto("/");

  await page.getByRole("button", { name: "Decks", exact: true }).click();
  await expect(page.getByText("Decks - Library")).toBeVisible();
  await expect(page.getByText("This Source could not be added.")).toHaveCount(0);
  await expectNoOverlap(page.locator(".main-filters"), page.locator(".col-peek"));
  await expect(page.getByRole("button", { name: /Bayes revision/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Review Cards")).toContainText("Bayes theorem");
  await expect(page.getByLabel("Review Cards")).toContainText("Conditional probability");
  await expect(page.getByLabel("Review Cards")).toContainText("Independence");

  await page.getByRole("button", { name: /Bayes theorem/ }).click();
  await expect(page.getByLabel("Review Card detail")).toContainText("Posterior is proportional to likelihood times prior.");
  await expect(page.getByLabel("Review Card detail")).toContainText("Sources");

  await page.getByLabel("Search cards").fill("conditional");
  await expect(page.getByLabel("Review Cards")).toContainText("Conditional probability");
  await expect(page.getByLabel("Review Cards")).not.toContainText("Bayes theorem");

  const { primaryContextId } = await (await fetch(`${apiBaseUrl}/dashboard`)).json();
  const { session } = await (await fetch(`${apiBaseUrl}/contexts/${primaryContextId}/review/sessions`, { method: "POST" })).json();
  const result = await fetch(`${apiBaseUrl}/review/sessions/${session.id}/calibration-outcome`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ promptInstanceId: session.promptInstanceId, outcome: "Bad prompt" })
  });
  expect(result.ok).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Decks", exact: true }).click();
  await expect(page.getByRole("button", { name: /Bayes revision/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Review Cards")).toContainText("Bayes theorem");
  await expect(page.locator(".card-row").filter({ hasText: "Bayes theorem" })).not.toHaveClass(/is-due/);
});

async function expectNoOverlap(first: Locator, second: Locator) {
  const [firstBox, secondBox] = await Promise.all([first.boundingBox(), second.boundingBox()]);
  expect(firstBox).not.toBeNull();
  expect(secondBox).not.toBeNull();
  const a = firstBox!;
  const b = secondBox!;
  const overlaps = !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
  expect(overlaps).toBe(false);
}

test("review feedback conversation is anchored to persisted feedback context", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Study now" }).click();
  await page.getByLabel("Write your answer").fill("posterior is likelihood times prior");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByText(/Good core relation/)).toBeVisible();
  await expect(page.getByText("Why was this missing?")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByText(/Good core relation/)).toBeVisible();
  await expect(page.getByLabel("Write your answer")).toHaveCount(0);

  await page.getByLabel("Review feedback message").fill("Can you make this misconception into a card?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/read this Deck/i)).toBeVisible();
  await expect(page.getByText("Draft Card idea", { exact: true })).toBeVisible();
  await expect(page.getByText("Approval required")).toBeVisible();
});

test("review mode keeps chat separate until a feedback verdict exists", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByText("Answer first")).toBeVisible();
  await expect(page.getByLabel("Review feedback conversation")).toHaveCount(0);
  await expect(page.getByLabel("Open chat dock")).toHaveCount(0);

  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Study chat" })).toBeVisible();
  await page.getByLabel("Chat composer").fill("Hey");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/read this Deck/)).toBeVisible();
});

test("repairing a rejected Choice uses the learner's rationale", async ({ page, request }) => {
  const { primaryContextId } = await (await request.get(`${apiBaseUrl}/dashboard`)).json();
  const context = `${apiBaseUrl}/contexts/${primaryContextId}`;
  const { workspace } = await (await request.get(`${context}/authoring-workspace`)).json();
  const { result } = await (await request.post(`${context}/authoring/runs`, { data: {
    sourceIds: [workspace.sources[0].id],
    skillAssetIds: ["builtin.choice-from-source"],
    languagePolicy: workspace.defaultLanguagePolicy
  } })).json();
  const { id, promptFormatPolicy } = result.candidates[0];
  delete promptFormatPolicy.choice.options[1].rationale;
  const url = `${apiBaseUrl}/authoring/candidates/${id}`;
  const rejected = await request.patch(url, { data: { promptFormatPolicy } });
  expect((await rejected.json()).candidate.status).toBe("rejected");

  await page.goto("/");
  await page.getByRole("button", { name: "Authoring" }).click();
  await page.getByRole("button", { name: "Repair Draft Card" }).click();
  const rationale = "The source gives a specific formula for the posterior.";
  const field = page.getByLabel(/Why is this option incorrect/);
  await expect(field).toBeVisible();
  await field.fill(rationale);
  const saved = page.waitForResponse(response => response.url() === url && response.request().method() === "PATCH");
  await page.getByRole("button", { name: "Save changes" }).click();
  const { candidate } = await (await saved).json();
  expect(candidate.status).toBe("valid");
  expect(candidate.promptFormatPolicy.choice.options[1].rationale).toBe(rationale);
});

test("authoring ingests source, generates candidates, and ratifies before scheduling", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByRole("heading", { name: "Build cards from Sources" })).toBeVisible();
  await expect(page.getByText("Lecture 4 - Conditional probability")).toBeVisible();
  await page.getByText("Developer Diagnostics").first().click();
  await expect(page.getByText("Synapse native Authoring")).toBeVisible();

  await page.locator(".authoring-deck-create").getByLabel("Deck name").fill("Edited drafts");
  await page.locator(".authoring-deck-create").getByRole("button", { name: "Create Deck" }).click();
  await expect(page.getByText("Lecture 4 - Conditional probability")).toHaveCount(0);
  await page.getByLabel("Title").fill("Bayes pasted source");
  await page.getByLabel("Content").fill("# Bayes theorem\nPosterior is proportional to likelihood times prior. Evidence normalizes it.");
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Bayes pasted source")).toBeVisible();

  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByLabel("Authoring preview")).toContainText("Source sections");

  await page.route("**/api/contexts/*/authoring/runs", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3_200));
    await route.continue();
  });
  await page.getByRole("button", { name: "Generate Draft Cards" }).click();
  const generationProgress = page.getByRole("status", { name: "Generation progress" });
  await expect(generationProgress).toContainText("Model is generating Draft Cards");
  await expect(generationProgress).toContainText("3 atomic tasks");
  await expect(generationProgress).toContainText("Waiting for the local model to finish", { timeout: 4_000 });
  await expect(page.getByText("Bayes theorem", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Bayes (theorem )?cloze/).first()).toBeVisible();
  await expect(page.getByText(/Bayes (theorem )?(choice|MCQ)/).first()).toBeVisible();
  await expect(page.getByText("3 ready")).toBeVisible();
  await expect(page.getByText("0 rejected")).toBeVisible();

  const recall = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Bayes theorem", exact: true }) });
  const prompt = "How does Bayes theorem relate the posterior to the prior?";
  await recall.getByRole("button", { name: "Edit Draft Card" }).click();
  await recall.getByLabel("Learner prompt").fill(prompt);
  await page.route("**/authoring/candidates/*", route => route.abort(), { times: 1 });
  const save = recall.getByRole("button", { name: "Save changes" });
  await save.click();
  await expect(recall.getByRole("alert")).toBeVisible();
  await expect(recall.getByLabel("Learner prompt")).toHaveValue(prompt);
  await expect(recall.getByRole("button", { name: "Approve for Review" })).toBeDisabled();
  await save.click();
  await expect(recall.getByText(prompt)).toBeVisible();

  await page.getByRole("button", { name: "Discard Draft Card" }).last().click();
  await expect(page.getByText("2 ready")).toBeVisible();
  await expect(page.getByText("1 discarded")).toBeVisible();

  await recall.getByRole("button", { name: "Approve for Review" }).click();
  await expect(page.getByRole("button", { name: "Ready for Review approval" })).toBeVisible();
  await page.getByRole("button", { name: "Add to Review" }).first().click();
  await expect(page.getByRole("button", { name: "Review Card ready" })).toBeVisible();

  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("heading", { name: prompt })).toBeVisible();
});

test("chat tab and voice transcript routing use backend runtime seams", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Study chat" })).toBeVisible();
  await page.getByLabel("Chat composer").fill("Turn this misconception into a card");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/read this Deck/)).toBeVisible();
  await expect(page.getByText("Draft Card idea", { exact: true })).toBeVisible();
  await expect(page.getByText("Approval required", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy response" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Regenerate response" })).toBeVisible();

  await page.getByRole("button", { name: "Route voice transcript" }).click();
  await expect(page.getByText("Voice routed to chat")).toBeVisible();
});
