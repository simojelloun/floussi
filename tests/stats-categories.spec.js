// Statistiques : limiter les chiffres et les graphiques à une ou plusieurs catégories.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

const somme = (page, ids) => page.evaluate(ids => { const F = statF(true); return allTx().filter(t => t.t === "dep" && t.date >= range.from && t.date <= range.to && (ids.includes(t.cat) || ids.includes(topOf(t.cat)))).reduce((s, t) => s + conv(t.amt, acc(t.acc).cur, F.out), 0); }, ids);
const tuile = page => page.locator('.tile[data-v="dep"] b').getAttribute("data-count").then(Number);
const coche = (page, id) => page.locator(`#sheet input[name="sc"][value="${id}"]`);
const aller = (page, v = "cat") => page.evaluate(v => { location.hash = "stats"; statPer("prev"); statView = v; render(); }, v);

test("deux catégories choisies : tuiles, classement, part, puis retour à toutes", async ({ page }) => {
  await ouvrir(page);
  await aller(page);
  await expect(page.locator("#st-cats")).toHaveText("Toutes les catégories");
  const tout = await tuile(page), nb = await page.locator("#view .rank").count();
  expect(nb).toBeGreaterThan(2);
  await page.click("#st-cats");
  await coche(page, "c-alim").check();
  await coche(page, "c-trans").check();
  await page.click('#sheet button[type="submit"]');
  const att = await somme(page, ["c-alim", "c-trans"]);
  expect(att).toBeGreaterThan(0); expect(att).toBeLessThan(tout);
  expect(await tuile(page)).toBe(att);
  await expect(page.locator("#view .rank")).toHaveCount(2);
  await expect(page.locator(".tiles")).toContainText("Part des dépenses");
  await expect(page.locator(".tiles")).toContainText(Math.round(att / tout * 100) + "%");
  // le choix vaut pour toutes les vues, et nulle part ailleurs
  await aller(page, "months");
  await expect(page.locator("#view")).not.toContainText("Économies et pertes par mois");
  await expect(page.locator("#view table.mini th[scope=col]")).toHaveCount(3);
  await aller(page, "bal");
  await expect(page.locator("#view")).toContainText("le choix de catégories ne le change pas");
  await aller(page, "more");
  await expect(page.locator(".ana-menu")).toContainText("Chiffres clés");
  await page.evaluate(() => { bilM = range.from.slice(0, 7); location.hash = "bilan"; });
  await expect(page.locator(".bilan")).toBeVisible();
  expect(await page.evaluate(() => !!statF().cats)).toBe(false);
  await aller(page);
  await page.click('[data-act="stat-cats-off"]');
  await expect(page.locator("#view .rank")).toHaveCount(nb);
  expect(await tuile(page)).toBe(tout);
  sansErreur(page);
});

test("sous-catégories : cocher la catégorie les coche, en décocher une garde les autres", async ({ page }) => {
  await ouvrir(page);
  await aller(page);
  await page.click("#st-cats");
  await coche(page, "c-alim").check();
  const subs = page.locator('#sheet input[data-up="c-alim"]');
  expect(await subs.count()).toBeGreaterThan(1);
  await expect(coche(page, "c-alim-rest")).toBeChecked();
  await coche(page, "c-alim-marche").uncheck();
  await expect(coche(page, "c-alim")).not.toBeChecked();
  await expect(coche(page, "c-alim-rest")).toBeChecked();
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#st-cats b")).toHaveText("Restaurant");
  expect(await tuile(page)).toBe(await somme(page, ["c-alim-rest"]));
  // « Toutes les catégories » dans le panneau
  await page.click("#st-cats");
  await page.click('#sheet [data-act="sc-none"]');
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#st-cats")).toHaveText("Toutes les catégories");
  sansErreur(page);
});

test("une catégorie de revenus affiche les revenus ; une catégorie fusionnée suit ; masquée, elle réapparaît", async ({ page }) => {
  await ouvrir(page);
  await aller(page);
  await page.click("#st-cats");
  const rev = await page.evaluate(() => [...document.querySelectorAll('#sheet input[name="sc"]')].map(x => x.value).find(v => cat(v).kind === "rev"));
  await coche(page, rev).check();
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => statKind)).toBe("rev");
  await expect(page.locator(".tiles")).toContainText("Part des revenus");
  const r = await page.evaluate(() => {
    statHideCat.add("c-trans"); statCatSet(["c-trans"]); const masquee = statHideCat.has("c-trans");
    mergeCats(["c-trans"], "c-alim"); render(); return {masquee, kind: statKind, ids: statCatIds()};
  });
  expect(r).toEqual({masquee: false, kind: "dep", ids: ["c-alim"]});
  sansErreur(page);
});

for (const [lang, style] of [["ar", "fissa"], ["en", "classic"], ["es", "classic"]]) test(`${lang} ${style} : le panneau et le résumé s'affichent`, async ({ page }) => {
  await ouvrir(page, lang, {style});
  await aller(page);
  await page.click("#st-cats");
  await coche(page, "c-alim").check();
  await page.click('#sheet button[type="submit"]');
  for (const v of ["cat", "bal", "months", "more"]) { await aller(page, v); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  sansErreur(page);
});
