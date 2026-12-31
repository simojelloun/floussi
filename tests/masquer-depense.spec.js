// Statistiques : masquer une dépense exceptionnelle dans « Par catégorie » (camembert et classement), sans rien supprimer.
const { test, expect } = require("@playwright/test");
const { ouvrir, menuStats, sansErreur } = require("./aide");

test("masquer puis réafficher une dépense dans le camembert", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; statView = "cat"; catView = "pie"; statKind = "dep"; render(); });
  const avant = await page.locator(".donut #dn-1").textContent();
  const nbOps = await page.evaluate(() => allTx().length);
  await menuStats(page, '[data-act="stat-hide"]');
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
  await page.mouse.move(0, 0); // sinon la souris survole une part du camembert, qui affiche alors son détail
  await expect(page.locator(".hide-bar")).toHaveCount(0);
  await expect(page.locator(".donut #dn-1")).toHaveText(avant);
  sansErreur(page);
});

test("en arabe, le panneau s'ouvre sans erreur", async ({ page }) => {
  await ouvrir(page, "ar");
  await page.evaluate(() => { location.hash = "stats"; statView = "cat"; catView = "pie"; render(); });
  await menuStats(page, '[data-act="stat-hide"]');
  await page.locator('#sheet input[name="sh"]').first().check();
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator(".hide-bar")).toBeVisible();
  sansErreur(page);
});

test("masquer une catégorie entière, le temps de la visite", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; statView = "cat"; catView = "pie"; statKind = "dep"; render(); });
  const avant = await page.locator(".donut #dn-1").textContent();
  const nbRangs = await page.locator(".rank").count();
  await menuStats(page, '[data-act="stat-hide"]');
  const premiere = page.locator('#sheet input[name="shc"]').first();
  const c = await premiere.getAttribute("value");
  await premiere.check();
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator(".hide-bar")).toContainText("1 catégorie masquée");
  await expect(page.locator(`.rank[data-id="${c}"]`)).toHaveCount(0);
  const attendu = await page.evaluate(c => { const F = statF(), ids = new Set(statOps(F).filter(t => topOf(t.cat) === c).map(t => t.id)); return compact(flowsBetween(range.from, range.to, F, ids).dep); }, c);
  await expect(page.locator(".donut #dn-1")).toHaveText(attendu);
  expect(attendu).not.toBe(avant);
  // la case reste cochée en rouvrant le panneau
  await page.click('.hide-bar [data-act="stat-hide"]');
  await expect(page.locator(`#sheet input[name="shc"][value="${c}"]`)).toBeChecked();
  await page.click('#sheet button[type="submit"]');
  await page.click('[data-act="stat-unhide"]');
  await page.mouse.move(0, 0); // sinon la souris survole une part du camembert, qui affiche alors son détail
  await expect(page.locator(".hide-bar")).toHaveCount(0);
  await expect(page.locator(".donut #dn-1")).toHaveText(avant);
  await expect(page.locator(".rank")).toHaveCount(nbRangs);
  sansErreur(page);
});
