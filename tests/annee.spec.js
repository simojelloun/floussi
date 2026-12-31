// « Votre année en résumé » : la carte, les montants cachés, l'image à partager, le bandeau de décembre.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

/** Remplace la feuille de partage du navigateur : on garde le fichier reçu. */
const partageFactice = page => page.evaluate(() => {
  navigator.canShare = () => true;
  navigator.share = async d => { const f = d.files[0]; window.__img = {type: f.type, name: f.name, size: f.size}; };
});

test("la carte reprend les chiffres de l'année et se partage en image", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "annee"; });
  const card = page.locator("#yr-card");
  await expect(card).toBeVisible();
  const R = await page.evaluate(() => yearRecap(yrY, statF()));
  expect(R.nOps).toBeGreaterThan(0);
  await expect(card).toContainText("Plus grosse catégorie");
  await expect(card).toContainText(await page.evaluate(id => catName(id), R.top.id));
  await expect(card).toContainText("Jour le plus dépensier");
  await expect(card.locator(".yr-big b")).toContainText(await page.evaluate(R => NF.format(Math.abs(R.net) / 100), R));
  // montants cachés : plus aucun montant, seulement des pourcentages
  await page.locator("label:has(#yr-hide)").click();
  await expect(card.locator(".yr-io")).toHaveCount(0);
  await expect(card).not.toContainText(await page.evaluate(R => fmt(R.dep, R.dc), R));
  await partageFactice(page);
  await page.click('[data-act="yr-share"]');
  await expect.poll(() => page.evaluate(() => window.__img)).toBeTruthy();
  const img = await page.evaluate(() => window.__img);
  expect(img.type).toBe("image/png");
  expect(img.name).toMatch(/^cozymoney-\d{4}\.png$/);
  expect(img.size).toBeGreaterThan(20000);
  // année précédente : la flèche suivante revient à l'année du départ
  const y0 = await page.evaluate(() => yrY);
  if (await page.locator('[data-act="yr-year"][data-n="-1"]').isEnabled()) {
    await page.click('[data-act="yr-year"][data-n="-1"]');
    expect(await page.evaluate(() => yrY)).toBe(y0 - 1);
  }
  sansErreur(page);
});

for (const [lang, prefs] of [["ar", { style: "fissa", mode: "dark", pro: true }], ["en", { style: "glass" }], ["es", {}]]) {
  test(`résumé de l'année en ${lang}, style ${prefs.style || "classique"}`, async ({ page }) => {
    await ouvrir(page, lang, prefs);
    await page.evaluate(() => { location.hash = "annee"; });
    await expect(page.locator("#yr-card .yr-facts li").first()).toBeVisible();
    await partageFactice(page);
    await page.click('[data-act="yr-share"]');
    await expect.poll(() => page.evaluate(() => window.__img && window.__img.size)).toBeGreaterThan(20000);
    sansErreur(page);
  });
}

test("accès depuis l'Analyse des statistiques", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; statView = "more"; anaSel = ""; render(); });
  await page.locator('a[href="#annee"]').first().click();
  await expect(page).toHaveURL(/#annee/);
  await expect(page.locator("#yr-card")).toBeVisible();
  sansErreur(page);
});

test("bandeau de l'Accueil en décembre, qu'on peut fermer", async ({ page }) => {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message));
  const y = new Date().getFullYear();
  await page.clock.install({ time: new Date(y, 11, 15, 10, 0, 0) });
  await page.goto("/index.html");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("carnet-prefs", JSON.stringify({ lang: "fr", tuto: 1 })); indexedDB.deleteDatabase("flousi"); });
  await page.reload();
  // un seul bandeau à la fois sur l'Accueil : tant que ce sont les données d'exemple, c'est « Commencer » qui est montré
  await expect(page.locator("#view .banner")).toHaveCount(1); await expect(page.locator(".yr-ban")).toHaveCount(0);
  // (le conseil « Sur l'écran d'accueil » de Safari passe avant : on le suppose déjà reporté)
  await page.evaluate(() => { demo = false; P.instSkip = "9999-12-31"; render(); });
  await expect(page.locator("#view .banner")).toHaveCount(1);
  await expect(page.locator(".yr-ban")).toBeVisible();
  await page.click('[data-act="yr-later"]');
  await expect(page.locator(".yr-ban")).toHaveCount(0);
  expect(await page.evaluate(() => P.yrSeen)).toBe(y);
  await page.reload();
  await expect(page.locator("#view")).not.toBeEmpty();
  await expect(page.locator(".yr-ban")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});
