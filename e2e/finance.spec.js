import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function login(page) {
  await page.goto("/");
  await page.getByLabel("Email").fill("test@example.test");
  await page.getByLabel("Password").fill("password-e2e");
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page.getByRole("heading", { name: "Panoramica" })).toBeVisible();
}

test("accesso, movimento, trasferimento, errore con retry e pianificazione", async ({ page }) => {
  await login(page);

  await page.getByRole("button", { name: "Movimenti", exact: true }).click();
  await page.getByRole("button", { name: "Nuovo movimento" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Data", { exact: true }).fill("2026-12-09");
  await dialog.getByLabel("Importo in euro").fill("35.40");
  await dialog.getByLabel("Categoria", { exact: true }).fill("Casa");
  await dialog.getByLabel("Beneficiario").fill("Negozio test");
  await dialog.getByRole("button", { name: "Salva movimento" }).click();
  await expect(page.getByRole("status")).toContainText("Movimento salvato");
  await expect(page.getByText("Negozio test")).toBeVisible();

  await page.getByRole("button", { name: "Sposta fondi" }).click();
  await page.getByLabel("Importo da spostare in euro").fill("100");
  await page.getByRole("button", { name: "Salva spostamento" }).click();
  await expect(page.getByRole("status")).toContainText("Fondi spostati");

  await page.evaluate(() => window.__financeE2e.failNextTransaction());
  await page.getByRole("button", { name: "Nuovo movimento" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Importo in euro").fill("12");
  await dialog.getByLabel("Categoria", { exact: true }).fill("Retry test");
  await dialog.getByRole("button", { name: "Salva movimento" }).click();
  await expect(page.getByRole("alert")).toContainText("Richiesta scaduta");
  await expect(dialog.getByLabel("Categoria", { exact: true })).toHaveValue("Retry test");
  await page.getByRole("button", { name: "Riprova" }).click();
  await expect(page.getByRole("status")).toContainText("Movimento salvato");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Pianificazioni", exact: true }).click();
  await page.getByRole("button", { name: /Nuova pianificazione/ }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill("Affitto E2E");
  await dialog.getByLabel("Importo pianificato in euro").fill("750");
  await dialog.getByLabel("Categoria", { exact: true }).fill("Casa");
  await dialog.getByLabel("Prima scadenza").fill("2026-12-15");
  await dialog.getByRole("button", { name: /Salva pianificazione/ }).click();
  await expect(page.getByRole("status")).toContainText("Pianificazione salvata");
  await expect(page.getByText("Affitto E2E")).toBeVisible();
});

test("esporta un backup con checksum e ripristina un file storico", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Dati e backup", exact: true }).click();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Scarica backup" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const exported = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(exported.schemaVersion).toBe(2);
  expect(exported.checksum).toMatch(/^sha256:[a-f0-9]{64}$/);

  const legacy = {
    schemaVersion: 1,
    exportedAt: "2026-12-09T10:00:00.000Z",
    accounts: [{ id: "conto-backup", name: "Conto dal backup", type: "current", currency: "EUR", initialBalance: 20 }],
    transactions: [], schedules: [], imports: []
  };
  await page.getByLabel("File backup JSON").setInputFiles({ name: "backup-v1.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacy)) });
  await expect(page.getByRole("dialog")).toContainText("migrato dallo schema 1");
  await page.getByRole("button", { name: "Unisci backup" }).click();
  await expect(page.getByRole("status")).toContainText("Backup unito");
});

test("il focus del modale resta intrappolato e torna al comando di apertura", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Movimenti", exact: true }).click();
  const trigger = page.getByRole("button", { name: "Nuovo movimento" });
  await trigger.focus();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("select").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("panoramica e modale non presentano violazioni WCAG A/AA rilevabili", async ({ page }) => {
  await login(page);
  const pageResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(pageResults.violations).toEqual([]);

  await page.getByRole("button", { name: "Movimenti", exact: true }).click();
  await page.getByRole("button", { name: "Nuovo movimento" }).click();
  const dialogResults = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(dialogResults.violations).toEqual([]);
});
