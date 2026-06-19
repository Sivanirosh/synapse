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
  await expect(page.getByRole("button", { name: "Explain it to me" })).toHaveCount(0);
  await expect(page.getByLabel("Teach-back practice")).toHaveCount(0);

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
  await expect(page.getByText("Recurring explanation gaps")).toBeVisible();
  await expect(page.getByText(/not a mastery score/)).toBeVisible();
  await expect(page.getByText("No recurring Teach-back explanation gaps yet.")).toBeVisible();
  await page.getByText("Developer Diagnostics").click();
  await expect(page.getByText("Semantic Memory Index")).toBeVisible();
  await page.getByRole("button", { name: "Rebuild index" }).click();
  await expect(page.getByText(/ready|empty/)).toBeVisible();
});

test("Teach-back tab practices a Review Card outside Review", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Teach-back" }).click();
  await expect(page.getByRole("heading", { name: "Teach-back" })).toBeVisible();
  await expect(page.getByText("Practice explaining one Review Card without changing the Scheduler.")).toBeVisible();
  await expect(page.getByLabel("Teach-back cards")).toContainText("Bayes theorem");

  await page.getByRole("button", { name: /Bayes theorem/ }).click();
  await expect(page.getByRole("heading", { name: "Bayes theorem" })).toBeVisible();
  await page.getByRole("button", { name: "Start Teach-back" }).click();
  await expect(page.getByText("Explain this Review Card to a curious beginner. I will ask one question if anything is unclear.")).toBeVisible();
  await page.getByLabel("Teach-back explanation").fill("Bayes updates a prior belief after evidence arrives.");
  await page.getByRole("button", { name: "Send explanation" }).click();
  await expect(page.getByText(/Can you give a concrete example/)).toHaveCount(1);
  await expect(page.getByText(/Posterior is proportional to likelihood times prior/)).toHaveCount(0);
  await page.getByLabel("Teach-back explanation").fill("Evidence makes some outcomes more plausible than the prior alone.");
  await page.getByRole("button", { name: "Send explanation" }).click();
  await expect(page.getByText(/Can you give a concrete example/)).toHaveCount(2);
  await page.getByLabel("Teach-back explanation").fill("For a medical test, a positive result changes the prior chance of disease.");
  await page.getByRole("button", { name: "Send explanation" }).click();
  await expect(page.getByText(/Can you give a concrete example/)).toHaveCount(3);
  await expect(page.getByText(/Teach-back practice is capped here/)).toBeVisible();
  await page.getByRole("button", { name: "Create Teach-back summary" }).click();
  await expect(page.getByText("Teach-back summary")).toBeVisible();
  await expect(page.getByText(/advisory only/)).toBeVisible();
  await page.getByRole("button", { name: "Send gap to Ratification" }).click();
  await expect(page.getByText(/Gap sent to Ratification/)).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Teach-back" }).click();
  await page.getByRole("button", { name: /Bayes theorem/ }).click();
  await expect(page.getByText(/Can you give a concrete example/)).toHaveCount(3);
  await expect(page.getByText("Teach-back summary")).toBeVisible();
  await expect(page.getByText(/advisory only/)).toBeVisible();

  await page.getByRole("button", { name: "Insights" }).click();
  await expect(page.getByText("Recurring explanation gaps")).toBeVisible();
  await expect(page.getByText(/not a mastery score/)).toBeVisible();
  await expect(page.getByText("Name how the posterior relates likelihood to the prior.")).toBeVisible();
  await expect(page.getByText(/Teach-back evidence source/)).toBeVisible();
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

  await page.reload();
  await page.getByRole("button", { name: "Decks", exact: true }).click();
  await expect(page.getByRole("button", { name: /Bayes revision/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Review Cards")).toContainText("Bayes theorem");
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

test("authoring ingests source, generates candidates, and ratifies before scheduling", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Authoring" }).click();
  await expect(page.getByRole("heading", { name: "Build cards from Sources" })).toBeVisible();
  await expect(page.getByText("Lecture 4 - Conditional probability")).toBeVisible();
  await page.getByText("Developer Diagnostics").first().click();
  await expect(page.getByText("Synapse native Authoring")).toBeVisible();

  await page.getByLabel("Title").fill("Bayes pasted source");
  await page.getByLabel("Content").fill("Posterior is proportional to likelihood times prior. Evidence normalizes it.");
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

  await page.getByRole("button", { name: "Discard Draft Card" }).first().click();
  await expect(page.getByText("2 ready")).toBeVisible();
  await expect(page.getByText("1 discarded")).toBeVisible();

  await page.getByRole("button", { name: "Approve for Review" }).first().click();
  await expect(page.getByRole("button", { name: "Ready for Review approval" })).toBeVisible();
  await page.getByRole("button", { name: "Add to Review" }).first().click();
  await expect(page.getByRole("button", { name: "Review Card ready" })).toBeVisible();

  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText(/Write the answer from memory|Fill the missing span|Choose the best answer/)).toBeVisible();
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
