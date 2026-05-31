import { expect, test } from "@playwright/test";

test("first-run shell renders without a selected Study Context", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Synapse" })).toBeVisible();
  await expect(page.getByText("No Study Context selected.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Chat" })).toBeVisible();
  await expect(page.getByText("Grounded answer")).toBeVisible();
  await expect(page.getByText("Proposal draft")).toBeVisible();
  await expect(page.getByText("Approval required")).toBeVisible();
  await expect(page.getByText("Scaffolded tutor turn")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Voice" })).toBeVisible();
  await expect(page.getByText("Transcript ready")).toBeVisible();
  await expect(page.getByText("Permission denied")).toBeVisible();
  await expect(page.getByText("Device unavailable")).toBeVisible();

  await page.getByRole("button", { name: "Create Study Context" }).click();
  await expect(page.getByText("Personal Study Context created")).toBeVisible();

  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Source normalized")).toBeVisible();

  await page.getByRole("button", { name: "Accept Retrieval Facet" }).click();
  await expect(page.getByText("Ratification accepted")).toBeVisible();
  await expect(page.getByText("Ratification pending")).toBeVisible();
  await expect(page.getByText("Ratification declined")).toBeVisible();

  await page.getByRole("button", { name: "Ask scaffolded help" }).click();
  await expect(page.getByText("Direct answer withheld")).toBeVisible();

  await page.getByRole("button", { name: "Record Calibration" }).click();
  await expect(page.getByText("Calibration recorded")).toBeVisible();

  await page.getByRole("button", { name: "Record Memory" }).click();
  await expect(page.getByText("Memory outcome Good")).toBeVisible();
  await expect(page.getByText("FSRS reps 1")).toBeVisible();
  await expect(page.getByText("Statistics updated")).toBeVisible();
  await expect(page.getByText("Open Learner Model updated")).toBeVisible();
  await expect(page.getByText("Backend confirmed")).toBeVisible();
  await expect(page.getByText("Provenance ineligible")).toBeVisible();
});
