import { expect, test } from "@playwright/test";

test("first-run shell renders without a selected Study Context", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Synapse" })).toBeVisible();
  await expect(page.getByText("No Study Context selected.")).toBeVisible();
});
