import { expect, test } from "@playwright/test";

// Redesigned shell (Variant B "study desk"). This supersedes the storyboard
// gallery spec. It asserts the new first-run shell plus the Review-loop
// pedagogical invariants on real (fixture-driven) interactions. The full
// create -> source -> ratify -> stats MVP acceptance returns once the capture
// loop and the local HTTP transport land (see docs/frontend-redesign-plan.md).

test("first-run shell and the review loop's core invariants", async ({ page }) => {
  await page.goto("/");

  // Shell + Home (Study Desk).
  await expect(page.getByRole("heading", { name: "Synapse" })).toBeVisible();
  await expect(page.getByText("Study desk")).toBeVisible();
  await expect(page.getByText("Bayes revision").first()).toBeVisible();

  // Enter the review loop.
  await page.getByRole("button", { name: "Study now" }).click();
  await expect(page.getByText("How does the posterior relate to the likelihood and the prior?")).toBeVisible();

  // The answer is withheld before any scaffold.
  await expect(page.getByText("Prompt shown")).toBeVisible();
  await expect(page.getByText(/proportional to the likelihood times the prior/)).toHaveCount(0);

  // The tutor nudges with a hint first, still not the answer.
  await page.getByRole("button", { name: "Get a hint" }).click();
  await expect(page.getByText(/You multiply the prior by one thing/)).toBeVisible();
  await expect(page.getByText(/proportional to the likelihood times the prior/)).toHaveCount(0);

  // Reveal shows the expected recall.
  await page.getByRole("button", { name: "Reveal answer" }).click();
  await expect(page.getByText("Rating pending")).toBeVisible();
  await expect(page.getByText(/proportional to the likelihood times the prior/)).toBeVisible();

  // Memory outcome surfaces the FSRS next interval.
  await page.getByRole("button", { name: /^Good, next review in/ }).click();
  await expect(page.getByText("Outcome selected")).toBeVisible();
  await expect(page.getByText(/Memory: Good.*FSRS/)).toBeVisible();

  // Calibration is visibly separate from memory and never penalises the schedule.
  await expect(page.getByText(/never change your memory schedule/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Outside scope" })).toBeVisible();

  // Advance to the next due card.
  await page.getByRole("button", { name: /Next card/ }).click();
  await expect(page.getByText("Define P(A | B) in terms of joint and marginal probability.")).toBeVisible();
  await expect(page.getByText(/proportional to the likelihood times the prior/)).toHaveCount(0);
});
