// Onglet Rapports : créer, rouvrir, modifier, supprimer un rapport personnalisé, et limite de la version gratuite.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur, toast } = require("./aide");

const total = page => page.locator(".rp-sum").getAttribute("data-count").then(Number);
const attendu = (page, kind, ids) => page.evaluate(([kind, ids]) => { const r = repCur(), R = repRange(r), F = repF(r); return allTx().filter(t => t.t === kind && t.date >= R.from && t.date <= R.to && (!ids.length || ids.includes(t.cat) || ids.includes(topOf(t.cat)))).reduce((s, t) => s + conv(t.amt, acc(t.acc).cur, F.out), 0); }, [kind, ids]);
const ouvrirOnglet = async page => { await page.click('nav.tabs [href="#rapports"]'); await expect.poll(() => page.evaluate(() => tab)).toBe("rapports"); };

const tuile = (page, id) => page.locator(`label.rp-tile:has(input[value="${id}"])`);

test("créer un rapport en touchant une catégorie et une période ; le nom et l'icône se remplissent ; il est gardé", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { demo = false; S.meta.reports = []; touch("meta"); });
  await ouvrirOnglet(page);
  await expect(page.locator("#fab")).toBeHidden();
  await page.click('[data-act="rep-new"]');
  await expect(page.locator("#rp-name")).toHaveValue("Toutes mes dépenses");
  await expect(page.locator(".rp-subs:visible")).toHaveCount(0);
  await tuile(page, "c-trans").click();
  await expect(page.locator("#rp-name")).toHaveValue("Transport");
  await expect(page.locator(".rp-subs:visible")).toHaveCount(1);
  await page.click('label:has(#rp-per-q)');
  await page.click(".rp-opt > summary"); await page.locator("#rp-b-week").check();
  await page.click('#sheet button[type="submit"]');
  expect(await toast(page)).toContain("Transport");
  expect(await page.evaluate(() => { const r = repCur(); return [r.cats, r.icon === cat("c-trans").icon, r.color === cat("c-trans").color]; })).toEqual([["c-trans"], true, true]);
  const v = await total(page); expect(v).toBeGreaterThan(0); expect(v).toBe(await attendu(page, "dep", ["c-trans"]));
  await expect(page.locator("#view .rp-bars button")).toHaveCount(3);
  // une seule catégorie : le camembert et la liste montrent ses sous-catégories, de couleurs différentes
  const parts = await page.evaluate(() => new Set([...document.querySelectorAll("#view .donut .arc")].map(x => x.dataset.id)).size); expect(parts).toBe(2);
  await expect(page.locator("#view .rank")).toHaveCount(2);
  expect(await page.evaluate(() => new Set([...document.querySelectorAll("#view .rank")].map(x => x.style.getPropertyValue("--cc"))).size)).toBe(2);
  await expect(page.locator("#view .wk")).toHaveCount(1);
  // Stats garde ses propres choix, même après le détail d'une catégorie
  const n = await page.evaluate(() => { const r = repCur(), R = repRange(r); return allTx().filter(t => t.t === "dep" && topOf(t.cat) === "c-trans" && t.date >= R.from && t.date <= R.to).length; });
  await page.locator("#view .rank").first().click(); await expect(page.locator("#sheet .cap").first()).toContainText(String(n)); await page.click('#sheet [data-act="close"]');
  expect(await page.evaluate(() => [preset, statKind, statCats.size, range.from === presetRange("month").from, statForce])).toEqual(["month", "dep", 0, true, null]);
  await page.reload(); await expect(page.locator(".rp-t h2")).toHaveText("Transport");
  expect(await total(page)).toBe(v);
  sansErreur(page);
});

test("toucher un mois montre ce mois, le toucher encore ou quitter l'onglet revient à la période", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  const v = await total(page), avant = await page.evaluate(() => { const m = shiftMonth(today().slice(0, 7), -1); return flowsBetween(m + "-01", lastDay(m), repF(repCur())).dep; });
  await page.locator("#view .rp-bars button").nth(1).click();
  expect(await total(page)).toBe(avant); expect(avant).not.toBe(v);
  await page.locator('#view .rp-bars [aria-pressed="true"]').click(); expect(await total(page)).toBe(v);
  await page.locator("#view .rp-bars button").nth(1).click(); await page.click('nav.tabs [href="#stats"]'); await expect.poll(() => page.evaluate(() => tab)).toBe("stats");
  await ouvrirOnglet(page); expect(await total(page)).toBe(v);
  sansErreur(page);
});

test("barres : 12 mois visibles, les plus anciens en glissant, et leur somme est le total sur la période", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { const r = S.meta.reports[0]; for (let i = 3; i < 20; i++) putTx({id: "v" + i, t: "dep", amt: 100000 + i * 1000, acc: "a-mad", cat: "c-alim", note: "", date: shiftMonth(today().slice(0, 7), -i) + "-10"}); r.per = {p: "q"}; });
  await ouvrirOnglet(page);
  const b = page.locator("#view .rp-bars button"); await expect(b).toHaveCount(20); await expect(page.locator("#view .rp-bars button.on")).toHaveCount(3);
  const vus = () => page.evaluate(() => { const c = document.querySelector("#view .rp-bars"), z = c.getBoundingClientRect(); return [...c.children].map((x, i) => [i, x.getBoundingClientRect()]).filter(([, x]) => x.left > z.left - 2 && x.right < z.right + 2).map(x => x[0]); });
  expect(await vus()).toEqual([...Array(12).keys()]);
  await page.evaluate(() => { document.querySelector("#view .rp-bars").scrollLeft = -9999; }); expect((await vus()).pop()).toBe(19);
  await b.nth(19).click(); expect(await total(page)).toBe(119000); expect((await vus()).pop()).toBe(19);
  await b.nth(19).click();
  const s = await page.evaluate(() => { const r = repCur(), F = repF(r), m = repMonths(r, F).d.filter(x => x.on).reduce((a, x) => a + x.v, 0); return m; }); expect(s).toBe(await total(page));
  sansErreur(page);
});

test("sous-catégorie, nom écrit à la main gardé, revenus, suppression annulée", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  await expect(page.locator(".rp-t h2")).toHaveText("Courses et loisirs");
  expect(await total(page)).toBe(await attendu(page, "dep", ["c-alim", "c-lois"]));
  await page.click('[data-act="rep-edit"]');
  await tuile(page, "c-lois").click(); await page.locator('label.rp-pill:has(input[value="c-alim-rest"])').click();
  await expect(page.locator("#rp-name")).toHaveValue("Courses et loisirs");
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => repCur().cats)).toEqual(["c-alim-rest"]); expect(await total(page)).toBe(await attendu(page, "dep", ["c-alim-rest"]));
  await page.click('[data-act="rep-edit"]'); await expect(tuile(page, "c-alim").locator("input")).toBeChecked(); await expect(page.locator('input[value="c-alim-rest"]')).toBeChecked();
  await page.locator("label:has(#rp-kind-rev)").click(); await page.click(".rp-opt > summary");
  for (const b of ["months", "pie", "cats", "big"]) await page.locator("#rp-b-" + b).uncheck();
  await page.click('#sheet button[type="submit"]');
  expect(await total(page)).toBe(await attendu(page, "rev", []));
  await expect(page.locator("#view .rank, #view .rp-bars, #view .donut")).toHaveCount(0);
  await page.click('[data-act="rep-edit"]'); await page.click('[data-act="rep-del"]'); await page.click('#sheet button[type="submit"]');
  await expect(page.locator('[data-act="rep-new"]')).toHaveText(/Créer mon rapport/);
  await page.click("#toast button"); await expect(page.locator(".rp-t h2")).toHaveText("Courses et loisirs");
  sansErreur(page);
});

test("toucher une part du camembert déplie ses sous-catégories, la toucher encore la replie", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  const parts = () => page.evaluate(() => new Set([...document.querySelectorAll("#view .donut .arc")].map(x => x.dataset.id)).size);
  const toucher = id => page.evaluate(id => document.querySelector(`#view .donut .arc[data-id="${id}"] path`).dispatchEvent(new MouseEvent("click", {bubbles: true})), id);
  const n = await parts(); await expect(page.locator(".rp-sub")).toHaveCount(0);
  await toucher("c-alim");
  const att = await page.evaluate(() => { const r = repCur(), R = repRange(r), f = flowsBetween(R.from, R.to, repF(r)); return repSubs("c-alim", f.byCat).map(x => fmt(x[1], "MAD")); });
  expect(att.length).toBeGreaterThan(1); await expect(page.locator(".rp-sub li")).toHaveCount(att.length);
  await expect(page.locator(".rp-sub b").first()).toHaveText(att[0]); expect(await parts()).toBe(n - 1 + att.length);
  await expect(page.locator("#wrap")).toBeHidden();
  await toucher(await page.evaluate(() => document.querySelector('#view .donut .arc[data-id^="c-alim"]').dataset.id));
  await expect(page.locator(".rp-sub")).toHaveCount(0); expect(await parts()).toBe(n);
  // sans sous-catégorie : le détail s'ouvre
  await page.evaluate(() => { const r = repCur(); r.cats = ["c-log", "c-alim"]; render(); }); await toucher("c-log");
  await expect(page.locator("#sheet")).toContainText("Logement");
  sansErreur(page);
});

test("dates au choix, catégorie fusionnée suivie, catégories disparues signalées", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  const r = await page.evaluate(() => {
    const x = REPORTS()[0]; x.cats = ["c-trans"]; mergeCats(["c-trans"], "c-alim"); const suivi = repCats(x);
    x.per = {p: "custom", from: shiftMonth(today().slice(0, 7), -1) + "-10", to: today()}; render();
    const s = document.querySelectorAll("#view .rp-bars button").length; x.cats = ["inconnue"]; render(); return {suivi, s};
  });
  expect(r).toEqual({suivi: ["c-alim"], s: 3});
  await expect(page.locator("#view")).toContainText("n'existent plus"); await expect(page.locator(".rp-sum")).toHaveCount(0);
  sansErreur(page);
});

test("beaucoup de catégories : les plus utilisées d'abord, « Toutes » montre le reste", async ({ page }) => {
  await ouvrir(page); await ouvrirOnglet(page);
  await page.evaluate(() => { for (let i = 0; i < 20; i++) S.meta.categories.push({id: "x" + i, kind: "dep", name: "Autre " + i, parent: "", icon: "📦", color: "#2a78d6"}); });
  await page.click('[data-act="rep-new"]'); const t = page.locator('[data-kind="dep"] label.rp-tile:visible');
  await expect(t).toHaveCount(11); await page.click('[data-kind="dep"] .rp-more'); await expect(t).toHaveCount(30);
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
