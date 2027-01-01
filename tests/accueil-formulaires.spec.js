// Accueil simplifié (trois boutons, reste du mois, un seul bandeau) et formulaires harmonisés.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

test("accueil : la vue d'ensemble des comptes est dans l'onglet Comptes, un seul bandeau à la fois", async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator("#view")).not.toContainText("Patrimoine net"); await expect(page.locator(".ban-b")).toHaveCount(0);
  await expect(page.locator("#view .banner")).toHaveCount(1); // un seul bandeau à la fois
  await page.click('#view a[href="#comptes"]');
  await expect(page.locator("#view .kv")).toContainText("Patrimoine net");
  await page.click('[data-act="ban-accs"]'); await expect(page.locator('#sheet input[name="ban"]').first()).toBeVisible();
  sansErreur(page);
});

test("accueil : Dépense, Revenu et Virement ouvrent la saisie du bon type, sans bouton +", async ({ page }) => {
  await ouvrir(page); await expect(page.locator("#fab")).toBeHidden();
  for (const k of ["dep", "rev", "vir"]) { await page.click(`.qa [data-k="${k}"]`); await expect(page.locator("#f-t-" + k)).toBeChecked(); await page.evaluate(() => closeSheet()); }
  await page.evaluate(() => { location.hash = "operations"; }); await expect(page.locator("#fab")).toBeVisible();
  sansErreur(page);
});

test("accueil : « Il vous reste ce mois » suit le budget de toutes les dépenses", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await expect(page.locator(".left")).toHaveCount(0); // pas de budget global : pas d'encadré
  const pose = (limit, amt) => page.evaluate(([limit, amt]) => { S.meta.budgets = [{id: "b-g", cat: "", cur: "MAD", limit}]; putTx({id: "x1", t: "dep", amt, acc: "a-mad", cat: "c-sante", date: today(), note: ""}, "x1"); render(); }, [limit, amt]);
  await pose(300000, 100000);
  const l = page.locator(".left"); await expect(l).toContainText("Il vous reste ce mois"); await expect(l.locator("b")).toHaveText(/^2\s000,00/); await expect(l).toContainText("par jour");
  await page.click(".eye-b"); await expect(l).not.toContainText("000,00"); await expect(l).not.toContainText("par jour"); await page.click(".eye-b");
  await pose(300000, 350000); await expect(l).toContainText("Budget du mois dépassé de"); await expect(l.locator("b")).toHaveText(/^500,00/);
  await l.locator("a").click(); await expect(page.locator("#title")).toHaveText("Budgets");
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
