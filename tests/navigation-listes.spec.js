// En-tête des sous-pages, bouton d'ajout unique, lignes des prêts et des budgets.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

test("sous-page : la flèche de retour remplace le logo et le titre tient sur une ligne", async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator("#hback")).toBeHidden();
  await page.evaluate(() => { location.hash = "recurrentes"; });
  const fl = page.locator("#hback");
  await expect(fl).toBeVisible(); await expect(fl).toHaveAttribute("aria-label", "Retour : Opérations");
  await expect(page.locator(".brand .logo")).toBeHidden();
  const t = await page.locator("#title").evaluate(h => ({ l: h.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(h).lineHeight) || 40, sw: h.scrollWidth, cw: h.clientWidth }));
  expect(t.l).toBeLessThan(t.lh * 1.5); expect(t.sw).toBeLessThanOrEqual(t.cw);
  await fl.click();
  await expect(page.locator("#title")).toHaveText("Opérations"); await expect(fl).toBeHidden();
  // un titre long sur un onglet est réduit plutôt que coupé
  await page.evaluate(() => { location.hash = "prets"; });
  const p = await page.locator("#title").evaluate(h => [h.scrollWidth, h.clientWidth]);
  expect(p[0]).toBeLessThanOrEqual(p[1]);
  sansErreur(page);
});

test("récurrentes : pas de bouton +, l'ajout est en fin de liste", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "recurrentes"; });
  await expect(page.locator("#fab")).toBeHidden();
  const b = page.locator('#view [data-act="new-rec"]');
  await expect(b).toHaveClass(/ghost/);
  // liste vide : le bouton devient le bouton principal
  await page.evaluate(() => { S.meta.recurring = []; render(); });
  await expect(b).not.toHaveClass(/ghost/);
  await b.click(); await expect(page.locator("#wrap")).toBeVisible();
  sansErreur(page);
});

test("budgets : le reste est à côté du nom, la pastille seulement en cas d'alerte", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "budgets"; });
  const l = page.locator('#view [data-act="edit-budget"]').first();
  await expect(l.locator(".h .amt")).toContainText("Reste"); await expect(l.locator(".state")).toHaveCount(0);
  await expect(l.locator("> small")).toContainText("%");
  // budget dépassé : la pastille revient et le dépassement est écrit
  await page.evaluate(() => { for (const b of S.meta.budgets) b.limit = 100; render(); });
  await expect(l.locator(".state")).toHaveText("Dépassé"); await expect(l.locator("> small")).toContainText("Dépassement");
  sansErreur(page);
});

test("prêts : une ligne par prêt avec le reste et son bouton de remboursement", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "prets"; });
  const l = page.locator("#view li.ln").first();
  await expect(l.locator(".h .amt")).toContainText("Reste");
  await expect(page.locator("#view .pp")).toHaveCount(0); // un seul prêt par personne dans l'exemple
  await l.locator('[data-act="move"]').click();
  await expect(page.locator("#wrap")).toBeVisible(); await expect(page.locator("#f-amt")).toBeVisible();
  sansErreur(page);
});
