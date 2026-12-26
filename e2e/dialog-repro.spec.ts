import { expect, test } from "@playwright/test";

test("dialog: opens with fields, closes via X, Cancel and Escape", async ({ page }) => {
  await page.goto("/dialog-repro");
  await page.getByRole("button", { name: "Open dialog" }).click();
  await expect(page.getByLabel(/Name/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByLabel(/Name/)).toBeHidden({ timeout: 3000 });

  await page.getByRole("button", { name: "Open dialog" }).click();
  await expect(page.getByLabel(/Name/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel(/Name/)).toBeHidden({ timeout: 3000 });

  await page.getByRole("button", { name: "Open dialog" }).click();
  await expect(page.getByLabel(/Name/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel(/Name/)).toBeHidden({ timeout: 3000 });
});
