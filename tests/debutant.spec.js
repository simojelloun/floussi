// Appli plus simple pour débuter : premier lancement guidé, Accueil allégé, écrans vides sans filtres inutiles.
const { test, expect } = require("@playwright/test");
const { ouvrir, choisir, sansErreur, categorie, nouvelle } = require("./aide");
const GRATUIT = { wp: "" };

test("premier lancement : la devise et deux montants suffisent, rien n'est créé avant « Commencer »", async ({ page }) => {
  await ouvrir(page, "fr", GRATUIT);
  await page.click('[data-act="start"]');
  await page.click('#sheet [data-act="close"]');
  expect(await page.evaluate(() => demo)).toBe(true);
  await page.click('[data-act="start"]');
  await page.fill("#st-cash", "abc"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).not.toBeEmpty();
  expect(await page.evaluate(() => demo)).toBe(true);
  await choisir(page, "st-cur", "Euro");
  await page.fill("#st-cash", "250"); await page.fill("#st-bank", "1800,50"); await page.click('#sheet button[type="submit"]');
  const attendu = { base: "EUR", devises: ["EUR"], comptes: [["EUR", 25000], ["EUR", 180050]] };
  const lire = () => page.evaluate(() => ({ base: base(), devises: S.meta.currencies.map(c => c.code), comptes: S.meta.accounts.map(a => [a.cur, a.initial]) }));
  expect(await lire()).toEqual(attendu);
  await expect(page.locator("#title")).toHaveText("CozyMoney");
  await page.reload(); await expect(page.locator("#view .steps")).toBeVisible();
  expect(await lire()).toEqual(attendu);
  sansErreur(page);
});

test("premiers pas : la carte suit l'avancement, puis disparaît", async ({ page }) => {
  await ouvrir(page, "fr", GRATUIT);
  await page.click('[data-act="start"]'); await page.fill("#st-cash", "500"); await page.click('#sheet button[type="submit"]');
  const carte = page.locator("#view .steps");
  await expect(carte.locator(".ok")).toHaveCount(1);
  await expect(page.locator('#view [data-fold], #view .banner')).toHaveCount(0); // rien d'autre à déplier ni à lire
  await carte.locator('[data-act="new-tx"]').click();
  await page.fill("#f-amt", "20"); await categorie(page); await page.click('#sheet button[type="submit"]');
  await expect(carte.locator(".ok")).toHaveCount(2);
  await page.evaluate(() => { S.meta.budgets.push({ id: "b1", cat: "c-alim", cur: base(), limit: 10000 }); touch("meta"); render(); });
  await expect(carte).toHaveCount(0);
  sansErreur(page);
});

test("« Masquer » retire les premiers pas pour de bon", async ({ page }) => {
  await ouvrir(page, "fr", GRATUIT);
  await page.click('[data-act="start"]'); await page.click('#sheet button[type="submit"]');
  await page.click('[data-act="steps-off"]'); await expect(page.locator("#view .steps")).toHaveCount(0);
  await page.reload(); await expect(page.locator("#view .acards")).toBeVisible();
  await expect(page.locator("#view .steps")).toHaveCount(0);
  sansErreur(page);
});

test("écrans vides : une phrase et un bouton, dans les 4 langues, sans débordement", async ({ page }) => {
  for (const lang of ["fr", "en", "es", "ar"]) {
    await ouvrir(page, lang, GRATUIT);
    await page.click('[data-act="start"]'); await page.click('#sheet button[type="submit"]');
    for (const e of ["operations", "stats", "prets", "budgets", "comptes", "accueil"]) {
      await page.evaluate(h => { location.hash = h; }, e);
      await expect(page.locator("#view .filters, #view .seg")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), lang + " " + e).toBeLessThanOrEqual(0);
    }
    await page.evaluate(() => { location.hash = "stats"; });
    await page.click('#view [data-act="new-tx"]'); await expect(page.locator("#f-amt")).toBeVisible();
    sansErreur(page);
  }
});

test("prévisions repliées sur une ligne, dépliées d'office si un compte va passer en négatif", async ({ page }) => {
  await ouvrir(page);
  const f = page.locator('#view [data-fold="fc"]');
  await expect(f).not.toHaveAttribute("open", "");
  await f.locator("summary").first().click(); await expect(f.locator(".fc")).toBeVisible();
  await page.evaluate(() => { delete P.fold; S.meta.accounts[0].initial = -9e7; flowsDirty(); render(); });
  await expect(f).toHaveAttribute("open", ""); await expect(f.locator("summary").first()).toContainText("Attention");
  sansErreur(page);
});

test("montant caché : la ligne des prévisions l'est aussi ; le remboursement n'est expliqué que s'il est saisi", async ({ page }) => {
  await ouvrir(page);
  await page.click(".ledger .eye-b");
  await expect(page.locator('#view [data-fold="fc"] summary').first()).toContainText("••••");
  await nouvelle(page); await expect(page.locator("#f-neg")).toBeHidden();
  await page.fill("#f-amt", "50"); await page.click('[data-act="neg"]'); await expect(page.locator("#f-neg")).toBeVisible();
  sansErreur(page);
});
