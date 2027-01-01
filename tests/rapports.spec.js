// Onglet Rapports : créer, rouvrir, modifier, supprimer un rapport personnalisé, et limite de la version gratuite.
const { test, expect } = require("@playwright/test");
const { ouvrir, choisir, sansErreur, toast } = require("./aide");

const total = page => page.locator(".rp-tot p.num").getAttribute("data-count").then(Number);
const attendu = (page, kind, ids) => page.evaluate(([kind, ids]) => { const r = repCur(), R = repRange(r), F = repF(r); return allTx().filter(t => t.t === kind && t.date >= R.from && t.date <= R.to && (!ids.length || ids.includes(t.cat) || ids.includes(topOf(t.cat)))).reduce((s, t) => s + conv(t.amt, acc(t.acc).cur, F.out), 0); }, [kind, ids]);
const ouvrirOnglet = async page => { await page.click('nav.tabs [href="#rapports"]'); await expect.poll(() => page.evaluate(() => tab)).toBe("rapports"); };

test("créer un rapport, le retrouver après rechargement, sans toucher aux Stats", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { demo = false; S.meta.reports = []; touch("meta"); });
  await ouvrirOnglet(page);
  await expect(page.locator("#fab")).toBeHidden();
  await page.click('[data-act="rep-new"]');
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toHaveText("Donnez un nom au rapport.");
  await page.fill("#rp-name", "Voiture");
  await choisir(page, "rp-per", "3 derniers mois");
  await page.click(".rp-pick >> nth=0");
  await page.locator('#sheet input[value="c-trans"]').check();
  await expect(page.locator("#rp-cats-l")).toHaveText("Transport");
  await page.locator("#rp-b-week").check();
  await page.click('#sheet button[type="submit"]');
  expect(await toast(page)).toContain("Voiture");
  const v = await total(page); expect(v).toBeGreaterThan(0); expect(v).toBe(await attendu(page, "dep", ["c-trans"]));
  await expect(page.locator("#view .rp-bars > div")).toHaveCount(3);
  await expect(page.locator("#view .rank")).toHaveCount(1);
  await expect(page.locator("#view .wk")).toHaveCount(1);
  expect(await page.evaluate(() => [preset, statKind, statCats.size])).toEqual(["month", "dep", 0]);
  // le détail d'une catégorie suit la période du rapport, et Stats garde la sienne
  const n = await page.evaluate(() => { const r = repCur(), R = repRange(r); return allTx().filter(t => t.t === "dep" && topOf(t.cat) === "c-trans" && t.date >= R.from && t.date <= R.to).length; });
  await page.click("#view .rank"); await expect(page.locator("#sheet .cap").first()).toContainText(String(n)); await page.click('#sheet [data-act="close"]');
  expect(await page.evaluate(() => [preset, range.from === presetRange("month").from, statForce])).toEqual(["month", true, null]);
  await page.reload(); await expect(page.locator(".rp-t h2")).toHaveText("Voiture");
  expect(await total(page)).toBe(v);
  sansErreur(page);
});

test("modifier, passer aux revenus, supprimer puis annuler", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  await expect(page.locator(".rp-t h2")).toHaveText("Courses et loisirs");
  expect(await total(page)).toBe(await attendu(page, "dep", ["c-alim", "c-lois"]));
  await page.click('[data-act="rep-edit"]');
  await page.locator('label:has(#rp-kind-rev)').click();
  await expect(page.locator("#rp-cats-l")).toHaveText("Toutes les catégories");
  for (const b of ["months", "cats", "big"]) await page.locator("#rp-b-" + b).uncheck();
  await page.click('#sheet button[type="submit"]');
  expect(await total(page)).toBe(await attendu(page, "rev", []));
  await expect(page.locator("#view .rank, #view .rp-bars")).toHaveCount(0);
  await page.click('[data-act="rep-edit"]'); await page.click('[data-act="rep-del"]'); await page.click('#sheet button[type="submit"]');
  await expect(page.locator('[data-act="rep-new"]')).toHaveText(/Créer mon rapport/);
  await page.click("#toast button"); await expect(page.locator(".rp-t h2")).toHaveText("Courses et loisirs");
  sansErreur(page);
});

test("dates au choix, catégorie fusionnée suivie, catégories disparues signalées", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  const r = await page.evaluate(() => {
    const x = REPORTS()[0]; x.cats = ["c-trans"]; mergeCats(["c-trans"], "c-alim"); const suivi = repCats(x);
    x.per = {p: "custom", from: shiftMonth(today().slice(0, 7), -1) + "-10", to: today()}; render();
    const s = [...document.querySelectorAll("#view .rp-bars > div")].length; x.cats = ["inconnue"]; render(); return {suivi, s};
  });
  expect(r).toEqual({suivi: ["c-alim"], s: 2});
  await expect(page.locator("#view")).toContainText("n'existent plus"); await expect(page.locator(".rp-tot")).toHaveCount(0);
  sansErreur(page);
});

test("version gratuite : un rapport, le suivant ouvre Premium", async ({ page }) => {
  await ouvrir(page, "fr", {wp: ""}); await ouvrirOnglet(page);
  await expect(page.locator('#view [data-act="rep-new"]')).toHaveCount(0);
  await page.click('#view [data-why="rep"]'); await expect(page.locator("#sheet")).toContainText("limitée à 1 rapport");
  sansErreur(page);
});

for (const lang of ["fr", "en", "es", "ar"]) test(`${lang} : sept onglets sans débordement, même sur un petit écran`, async ({ page }) => {
  for (const style of ["classic", "fissa", "glass"]) {
    await ouvrir(page, lang, {style});
    for (const width of [360, 390]) {
      await page.setViewportSize({width, height: 740}); await ouvrirOnglet(page);
      const pb = await page.evaluate(() => { const a = [...document.querySelectorAll("nav.tabs a")], n = document.querySelector("nav.tabs").getBoundingClientRect(), r = a.map(x => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect(); }).sort((x, y) => x.left - y.left);
        return {n: a.length, out: r.some(x => x.left < n.left - .5 || x.right > n.right + .5), over: r.some((x, i) => i && x.left < r[i - 1].right - .5), w: document.documentElement.scrollWidth > innerWidth}; });
      expect(pb, `${style} ${width}`).toEqual({n: 7, out: false, over: false, w: false});
    }
  }
  sansErreur(page);
});
