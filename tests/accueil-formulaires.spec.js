// Accueil allégé (une ligne « Tous les comptes », un seul bandeau) et formulaires harmonisés.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

test("accueil : une ligne « Tous les comptes » avec le total, qui se déplie sur les comptes et la vue d'ensemble", async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator('.fold[data-fold="overview"]')).toHaveCount(0);
  const l = page.locator('.fold[data-fold="accounts"]');
  await expect(l.locator("summary .fx")).toContainText("DH");
  await l.locator("summary").click();
  await expect(l.locator('[data-act="acc-ops"]')).toHaveCount(await page.evaluate(() => S.meta.accounts.length));
  await expect(l).toContainText("Patrimoine net");
  await expect(page.locator("#view .banner")).toHaveCount(1); // un seul bandeau à la fois
  sansErreur(page);
});

test("formulaires : segments sur toute la largeur et aide repliée", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "prets"; });
  const aide = page.locator("#view details.how").first();
  await expect(aide.locator(".hint")).toBeHidden();
  await aide.locator("summary").click(); await expect(aide.locator(".hint")).toBeVisible();
  await page.click('[data-act="new-loan"]');
  const r = await page.locator("#sheet .seg").first().evaluate(s => [s.getBoundingClientRect().width, s.parentElement.getBoundingClientRect().width, ...[...s.children].map(c => c.getBoundingClientRect().width)]);
  expect(r[0]).toBeGreaterThan(r[1] * 0.9); expect(Math.abs(r[2] - r[3])).toBeLessThan(2);
  sansErreur(page);
});

test("analyse : des icônes au trait, plus d'émojis", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; });
  await page.click('[data-act="statview"][data-v="more"]');
  await expect(page.locator(".ana-menu .chip.ic svg").first()).toBeVisible();
  await expect(page.locator(".ana-menu .chip.emo")).toHaveCount(0);
  sansErreur(page);
});
