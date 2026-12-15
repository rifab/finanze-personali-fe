import { expect, test } from "@playwright/test";

test("moduli, date native e safe area restano nella viewport mobile", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email").fill("mobile@example.test");
  await page.getByLabel("Password").fill("password-e2e");
  await page.getByRole("button", { name: "Accedi" }).click();
  await page.getByRole("button", { name: "Movimenti", exact: true }).click();
  await page.getByRole("button", { name: "Nuovo movimento" }).click();

  const date = page.getByLabel("Data");
  await expect(date).toHaveAttribute("type", "date");
  await date.fill("2026-12-09");
  const metrics = await page.evaluate(() => ({
    viewport: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    dialogWidth: document.querySelector('[role="dialog"]')?.getBoundingClientRect().width,
    dateWidth: document.querySelector('input[type="date"]')?.getBoundingClientRect().width
  }));
  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.dialogWidth).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.dateWidth).toBeGreaterThan(0);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Scartare le modifiche?" })).toBeVisible();
  await page.getByRole("button", { name: "Scarta modifiche" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".mobile-bottom-nav")).toBeVisible();
});
