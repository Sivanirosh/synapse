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
});
