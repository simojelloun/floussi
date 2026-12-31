// Recherche, étiquettes, statistiques, bilan, devise d'affichage.
const { test, expect } = require("@playwright/test");
const { ouvrir, choisir, sansErreur } = require("./aide");

test("recherche par libellé et par montant", async ({ page }) => {
  await ouvrir(page);
  const t = await page.evaluate(() => allTx().find(t => t.t === "dep" && t.note));
  await page.evaluate(() => { P.opView = "list"; location.hash = "operations"; render(); });
  // la recherche s'ouvre avec la loupe (elle ne prend plus de place tant qu'on ne s'en sert pas)
  await expect(page.locator("#q")).toHaveCount(0);
  await page.click('[data-act="op-search"]');
  await expect(page.locator("#q")).toBeFocused();
  await page.fill("#q", t.note);
  await expect(page.locator(".srch-info b")).toContainText("résultat");
  await page.fill("#q", (t.amt / 100).toFixed(2));
  await expect(page.locator("#tx-list .row").first()).toBeVisible();
  sansErreur(page);
});

test("statistiques : devise d'affichage choisie", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; });
  await page.click('[data-act="stat-accs"]');
  await choisir(page, "sa-cur", "Euro");
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => statF().out)).toBe("EUR");
  await page.evaluate(() => { statView = "more"; anaSel = "chg"; render(); });
  await expect(page.locator("#view .sec-h", { hasText: "Dépenses cumulées" })).toBeVisible();
  sansErreur(page);
});

test("bilan du mois et impression", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "bilan"; window.__imp = 0; window.print = () => { window.__imp++; }; });
  await expect(page.locator("#view .tiles")).toBeVisible();
  await page.click('[data-act="print"]');
  expect(await page.evaluate(() => window.__imp)).toBeGreaterThan(0);
  sansErreur(page);
});

test("Opérations : loupe, bascule calendrier et filtre de compte en pastille", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "operations"; });
  const n = await page.locator("#tx-list .row").count();
  // fermer la recherche efface le filtre
  await page.click('[data-act="op-search"]'); await page.fill("#q", "zzzz introuvable");
  await expect(page.locator("#tx-list .row")).toHaveCount(0);
  await page.click('[data-act="op-search"]');
  await expect(page.locator("#q")).toHaveCount(0);
  await expect(page.locator("#tx-list .row")).toHaveCount(n);
  await expect(page.locator('[data-act="op-search"]')).toBeFocused();
  // le nombre d'opérations et le raccourci vers les récurrentes sont visibles
  await expect(page.locator(".op-sum h2")).toContainText("opération");
  await expect(page.locator('.op-sum a[href="#recurrentes"]')).toBeVisible();
  // un seul bouton bascule entre la liste et le calendrier
  await page.click('[data-act="op-view"]');
  await expect(page.locator(".mcal")).toBeVisible();
  await expect(page.locator('[data-act="op-view"]')).toBeFocused();
  await page.click('[data-act="op-view"]');
  await expect(page.locator("#tx-list")).toBeVisible();
  // la pastille du compte est mise en avant quand un compte est choisi
  await page.click("#op-acc-pk"); await page.locator("#pick [role=option]").nth(1).click();
  await expect(page.locator(".opf .accsel")).toHaveClass(/on/);
  sansErreur(page);
});

test("Statistiques : vues et menu ⋯ sur une ligne, barres ou camembert dans le menu", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; });
  await expect(page.locator("#view .stat-bar")).toHaveCount(0);
  const mil = await page.evaluate(() => [...document.querySelectorAll(".stat-v > *")].map(e => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  expect(mil.length).toBe(2); expect(Math.abs(mil[0] - mil[1])).toBeLessThan(4);
  await page.click("#stat-more");
  await expect(page.locator('#stat-mm [data-v="bars"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#stat-mm")).toBeHidden(); await expect(page.locator("#stat-more")).toBeFocused();
  await page.click("#stat-more"); await page.click("#title");
  await expect(page.locator("#stat-mm")).toBeHidden();
  await page.click("#stat-more"); await page.click('#stat-mm [data-v="pie"]');
  await expect(page.locator("#view .donut")).toBeVisible();
  await expect(page.locator("#stat-mm")).toBeHidden(); await expect(page.locator("#stat-more")).toBeFocused();
  await expect(page.locator('#stat-mm [data-v="pie"]')).toHaveAttribute("aria-pressed", "true");
  sansErreur(page);
});

for (const style of ["classic", "fissa"]) test(`Statistiques : toucher Revenus ou Dépenses change le graphique (${style})`, async ({ page }) => {
  await ouvrir(page, "fr", { style });
  await page.evaluate(() => { location.hash = "stats"; });
  const rev = page.locator('#view .car .tb[data-v="rev"]'), dep = page.locator('#view .car .tb[data-v="dep"]');
  await expect(dep).toHaveAttribute("aria-pressed", "true");
  await rev.click();
  await expect(rev).toHaveAttribute("aria-pressed", "true"); await expect(dep).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => [statKind, statView])).toEqual(["rev", "cat"]);
  // depuis une autre vue, le montant ouvre ses catégories
  await page.click('[data-act="statview"][data-v="months"]');
  await expect(page.locator("#stat-more")).toHaveCount(0); await expect(rev).toHaveAttribute("aria-pressed", "false");
  await dep.click();
  expect(await page.evaluate(() => [statKind, statView])).toEqual(["dep", "cat"]);
  await expect(page.locator("#view .rank").first()).toBeVisible();
  sansErreur(page);
});
