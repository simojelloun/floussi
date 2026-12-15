// Statistiques : masquer une dépense exceptionnelle dans « Par catégorie » (camembert et classement), sans rien supprimer.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

test("masquer puis réafficher une dépense dans le camembert", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; statView = "cat"; catView = "pie"; statKind = "dep"; render(); });
  const avant = await page.locator(".donut #dn-1").textContent();
  const nbOps = await page.evaluate(() => allTx().length);
  await page.click('[data-act="stat-hide"]');
  const premier = page.locator('#sheet input[name="sh"]').first();
  const id = await premier.getAttribute("value");
  await premier.check();
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator(".hide-bar")).toContainText("1 dépense masquée");
  const attendu = await page.evaluate(id => { const F = statF(); return compact(flowsBetween(range.from, range.to, F, new Set([id])).dep); }, id);
  await expect(page.locator(".donut #dn-1")).toHaveText(attendu);
  expect(attendu).not.toBe(avant);
  // rien n'est supprimé, et les tuiles du haut ne changent pas
  expect(await page.evaluate(() => allTx().length)).toBe(nbOps);
  await page.click('[data-act="stat-unhide"]');
  await expect(page.locator(".hide-bar")).toHaveCount(0);
  await expect(page.locator(".donut #dn-1")).toHaveText(avant);
  sansErreur(page);
});

test("en arabe, le panneau s'ouvre sans erreur", async ({ page }) => {
  await ouvrir(page, "ar");
  await page.evaluate(() => { location.hash = "stats"; statView = "cat"; catView = "pie"; render(); });
  await page.click('[data-act="stat-hide"]');
  await page.locator('#sheet input[name="sh"]').first().check();
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator(".hide-bar")).toBeVisible();
  sansErreur(page);
});
