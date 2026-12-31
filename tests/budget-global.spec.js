// Budget pour toutes les dépenses du mois : création, part répartie entre les catégories, limite de la version gratuite.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");
const vide = page => page.evaluate(() => { S.meta.budgets = []; location.hash = "budgets"; render(); });

test("fixer un budget pour toutes les dépenses, sans choisir de catégorie", async ({ page }) => {
  await ouvrir(page); await vide(page);
  await page.click('#view [data-act="new-budget-all"]');
  await expect(page.locator("#f-cat-pk")).toBeHidden(); await expect(page.locator("#f-lim")).toBeVisible();
  await page.fill("#f-lim", "14000"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator('#view [data-act="new-budget-all"]')).toHaveCount(0);
  const l = page.locator('#view [data-act="edit-budget"]');
  await expect(l).toHaveCount(1); await expect(l.locator(".h b")).toHaveText("Toutes les dépenses");
  const r = await page.evaluate(() => { const b = S.meta.budgets[0], ym = today().slice(0, 7); return {b, sp: budgetState(b, ym).spent, dep: monthFlows(ym, curF(b.cur)).dep}; });
  expect(r.b).toMatchObject({cat: "", limit: 1400000}); expect(r.b.per).toBeUndefined(); expect(r.sp).toBe(r.dep); expect(r.sp).toBeGreaterThan(0);
  sansErreur(page);
});

test("le budget global n'est pas additionné aux budgets par catégorie", async ({ page }) => {
  await ouvrir(page); await vide(page);
  await page.evaluate(() => { S.meta.budgets = [{id: "a", cat: "c-alim", cur: "MAD", limit: 300000}, {id: "s", cat: "c-alim-rest", cur: "MAD", limit: 50000}, {id: "g", cat: "", cur: "MAD", limit: 1000000}]; render(); });
  const v = page.locator("#view");
  await expect(v).not.toContainText("Total des budgets");
  await expect(v.locator('[data-act="edit-budget"]').first()).toHaveAttribute("data-id", "g");
  const part = async () => (await v.locator(".bud-part").textContent()).replace(/[^\d,.:a-zé ]/gi, "").replace(/ /g, "");
  expect(await part()).toContain("Repartientrelescategories:3000,00".replace("Reparti", "Réparti").replace("categories", "catégories")); // la sous-catégorie est déjà dans Alimentation
  await page.evaluate(() => { S.meta.budgets[2].limit = 200000; render(); });
  await expect(v.locator(".bud-part")).toContainText("dépassent ce plafond");
  await page.evaluate(() => { S.meta.budgets.pop(); render(); });
  await expect(v).toContainText("Total des budgets"); await expect(v.locator('[data-act="new-budget-all"]')).toBeVisible();
  sansErreur(page);
});

test("version gratuite : le budget global est offert en plus des trois budgets", async ({ page }) => {
  await ouvrir(page, "fr", {wp: ""}); await vide(page);
  await page.evaluate(() => { S.meta.budgets = ["c-alim", "c-trans"].map((cat, i) => ({id: "x" + i, cat, cur: "MAD", limit: 1000})); render(); });
  const v = page.locator("#view"), ajout = v.locator('[data-act="new-budget"]');
  await v.locator('[data-act="new-budget-all"]').click(); await page.fill("#f-lim", "9000"); await page.click('#sheet button[type="submit"]');
  await expect(ajout).toBeVisible(); // 2 budgets et le global : il reste une place
  await page.evaluate(() => { S.meta.budgets.push({id: "x2", cat: "", cur: "MAD", limit: 1000, per: {name: "Ramadan", from: today(), to: addDays(today(), 9)}}); render(); });
  await expect(ajout).toHaveCount(0); await expect(v.locator('[data-why="bud"]')).toBeVisible(); // un budget de période compte
  await page.evaluate(() => { S.meta.budgets = S.meta.budgets.filter(b => b.per || b.cat); render(); });
  const g = v.locator('[data-act="new-budget-all"]'); await expect(g).not.toContainText("Premium");
  await g.click(); await page.fill("#f-lim", "8000"); await page.click('#sheet button[type="submit"]');
  await expect.poll(() => page.evaluate(() => S.meta.budgets.length)).toBe(4);
  // en le modifiant, on ne peut pas en faire un quatrième budget de catégorie
  await v.locator('[data-act="edit-budget"]').first().click();
  await expect(page.locator("#f-lim")).toHaveValue(/8.?000/); await expect(page.locator("#f-cat-pk")).toBeHidden();
  await page.fill("#f-lim", "8500"); await page.click('#sheet button[type="submit"]');
  await expect.poll(() => page.evaluate(() => S.meta.budgets.find(isBudAll).limit)).toBe(850000);
  sansErreur(page);
});

for (const lang of ["en", "es", "ar"]) test(`budget global en ${lang}`, async ({ page }) => {
  await ouvrir(page, lang); await page.evaluate(() => { location.hash = "budgets"; });
  await expect(page.locator("#view .bud-part")).toBeVisible();
  await expect(page.locator("#view")).not.toContainText("Réparti");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  sansErreur(page);
});
