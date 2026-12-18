// L'œil du bandeau de l'Accueil cache les soldes (bandeau, cartes des comptes) et le choix est gardé.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide.js");

for (const [lang, style] of [["fr", "classic"], ["ar", "fissa"]]) test(`œil du bandeau en ${lang}, style ${style}`, async ({ page }) => {
  await ouvrir(page, lang, { style, pro: { on: 1, life: 1 } });
  const eye = page.locator(".ledger .eye-b");
  await expect(eye).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".ledger")).toContainText(/\d/);
  await eye.click();
  await expect(page.locator(".ledger .eye-b")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ledger .eye-b")).toBeFocused();
  await expect(page.locator(".ledger")).not.toContainText(/\d/);
  await expect(page.locator(".acard b").first()).toHaveText(/^••••/);
  await page.reload();
  await expect(page.locator(".ledger .eye-b")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ledger")).not.toContainText(/\d/);
  await page.locator(".ledger .eye-b").click();
  await expect(page.locator(".ledger")).toContainText(/\d/);
  sansErreur(page);
});
