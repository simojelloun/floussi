// Glisser le doigt sur un graphique affiche la date (ou le mois) et le montant du point visé.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** Un vrai doigt (événements tactiles du navigateur) : pose, attend `tenu` ms, passe par chaque point [x, y] (en proportion du graphique) et se lève. */
async function doigt(page, loc, pts, tenu = 0) {
  await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(50);
  const b = await loc.boundingBox(), c = await page.context().newCDPSession(page), at = ([x, y]) => [{ x: b.x + b.width * x, y: b.y + b.height * y }];
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(pts[0]) });
  if (tenu) await page.waitForTimeout(tenu);
  for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 4; k++) await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at([0, 1].map(j => pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * k / 4)) });
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
const stats = (page, vue) => page.evaluate(v => { location.hash = "stats"; route(); statView = v; statPer("year"); render(); }, vue);
const bulle = page => page.locator("#rd-tip");

for (const [lang, style] of [["fr", "classic"], ["ar", "fissa"]]) {
  test(`par mois : revenus et dépenses du mois sous le doigt, sans changer la période (${lang})`, async ({ page }) => {
    await ouvrir(page, lang, { style }); await stats(page, "months");
    const avant = await page.evaluate(() => JSON.stringify(range)), svg = page.locator('#view [data-rd="months"]');
    await doigt(page, svg, [[.3, .5], [.99, .5]]);
    const r = await page.evaluate(() => { const m = range.to.slice(0, 7), f = flowsBetween(m + "-01", lastDay(m), statF()); return [cap1(monthName(m)), fmt(f.rev, statF().out), fmt(f.dep, statF().out)]; });
    for (const t of r) await expect(bulle(page)).toContainText(t);
    expect(await page.evaluate(() => JSON.stringify(range))).toBe(avant);
    const b = await bulle(page).boundingBox(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(390);
    await page.evaluate(() => $("#view").scrollBy(0, 60)); await expect(bulle(page)).toBeHidden();
    sansErreur(page);
  });
}

test("solde et économies : la valeur lue est la bonne, aussi en plein écran", async ({ page }) => {
  await ouvrir(page); await stats(page, "bal");
  await doigt(page, page.locator("#bal"), [[.8, .5], [.02, .5]]);
  const s = await page.evaluate(() => [dm(bal.ser[0].d), fmt(bal.ser[0].v, bal.cur)]);
  for (const t of s) { await expect(bulle(page)).toContainText(t); await expect(page.locator("#bal-cap")).toContainText(t); }
  await page.evaluate(() => { statView = "months"; render(); fsOpen("save"); });
  await expect(bulle(page)).toBeHidden();
  await doigt(page, page.locator('#fs [data-rd="save"]'), [[.9, .5], [.1, .5]]);
  await expect(bulle(page)).toContainText(await page.evaluate(() => cap1(monthName(sav.ser[0].m))));
  await expect(bulle(page)).toContainText(await page.evaluate(() => fmt(Math.abs(sav.ser[0].v), sav.dc)));
  sansErreur(page);
});

test("carrousel : glisser change de graphique, garder le doigt appuyé lit la courbe", async ({ page }) => {
  await ouvrir(page); await stats(page, "cat"); await page.evaluate(() => carGo(document.querySelector(".car-t"), 1, false));
  const svg = page.locator('#view [data-rd="rythme"]');
  await doigt(page, svg, [[.2, .5], [.5, .5]], 350);
  await expect(bulle(page)).toContainText("Période précédente");
  expect(await page.evaluate(() => carI)).toBe(1);
  await doigt(page, svg, [[.8, .5], [.2, .5]]);
  await expect.poll(() => page.evaluate(() => carI)).toBe(2);
  await expect(bulle(page)).toBeHidden();
  sansErreur(page);
});

test("bilan, catégorie et jours de la semaine se lisent aussi ; un simple appui suffit", async ({ page }) => {
  await ouvrir(page); await page.evaluate(() => { location.hash = "stats"; route(); statView = "more"; anaSel = "when"; render(); });
  await doigt(page, page.locator('#view [data-rd="wk2"]'), [[.05, .5]]);
  await expect(bulle(page)).toContainText("Lundi");
  await page.evaluate(() => { location.hash = "bilan"; bilMode = "y"; route(); });
  await doigt(page, page.locator('#view [data-rd="bilan"]'), [[.2, .5], [.6, .5]]);
  await expect(bulle(page)).toContainText("Dépenses");
  await stats(page, "cat"); await page.locator('#view .rank[data-act="cat-detail"]').first().click();
  await doigt(page, page.locator('#sheet [data-rd="ce"]'), [[.3, .5], [.98, .5]]);
  await expect(bulle(page)).toContainText(await page.locator("#ce-v").textContent());
  await expect(bulle(page)).toContainText(await page.evaluate(() => cap1(monthName(today().slice(0, 7)))));
  sansErreur(page);
});

test("version gratuite : l'aperçu flouté ne donne pas ses montants", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "" }); await stats(page, "bal");
  const svg = page.locator('#view .pro-peek [data-rd="bal"]');
  if (await svg.count()) await doigt(page, svg, [[.3, .3], [.7, .3]]);
  await expect(bulle(page)).toBeHidden();
  sansErreur(page);
});
