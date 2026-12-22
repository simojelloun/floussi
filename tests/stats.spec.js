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

test("Statistiques : les commandes du graphique tiennent sur une ligne", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; });
  const tops = await page.evaluate(() => [...document.querySelectorAll(".stat-bar > *")].map(e => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2)));
  expect(tops.length).toBe(3); expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
  await page.click('[data-act="catview"][data-v="pie"]');
  await expect(page.locator("#view .donut")).toBeVisible();
  await expect(page.locator('[data-act="catview"][data-v="pie"]')).toHaveAttribute("aria-pressed", "true");
  sansErreur(page);
});
