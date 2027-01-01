// Statistiques › Par mois : courbe des économies et des pertes.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

const voir = page => page.evaluate(() => { location.hash = "stats"; statView = "months"; render(); });

test("économies et pertes par mois : montants justes, mois touché, plein écran", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { const m = shiftMonth(today().slice(0, 7), -2), a = S.meta.accounts[0]; // un mois franchement à perte
    (S.months[m] = S.months[m] || {items: []}).items.push({id: "perte", t: "dep", amt: 9000000, acc: a.id, cat: "c-alim", date: m + "-10", note: ""}); flowsDirty(); });
  await voir(page);
  const r = await page.evaluate(() => { const F = statF(), s = savingsSeries(F); return {n: s.length, ok: s.every(p => { const f = flowsBetween(p.m + "-01", lastDay(p.m), F); return p.v === f.rev - f.dep; }), i: s.findIndex(p => p.m === shiftMonth(today().slice(0, 7), -2)), loss: s.slice(0, -1).filter(p => p.v < 0).length, now: s[s.length - 1].now}; });
  expect(r.n).toBeGreaterThan(2); // même quand la période est d'un seul mois
  expect(r.ok && r.now).toBe(true);
  await expect(page.locator("#view .svm")).toHaveCount(r.n);
  expect(await page.locator("#view .fsw").evaluateAll(l => l.map(x => x.dataset.fs))).toEqual(["save", "months"]); // la courbe avant les barres
  await page.locator("#view .svm").nth(r.i).click();
  await expect(page.locator("#sav-cap")).toContainText("Pertes");
  await expect(page.locator("#sav-cap b")).toHaveClass(/neg/);
  await expect(page.locator("#view")).toContainText(`${r.loss} sur ${r.n - 1}`);
  await expect(page.locator("#view .sv-now").first()).toBeAttached(); // mois en cours en pointillé
  await page.click('[data-act="fs"][data-k="save"]');
  await expect(page.locator("#fs-t")).toHaveText("Économies et pertes par mois");
  await expect(page.locator("#fs .svm")).toHaveCount(r.n);
  sansErreur(page);
});

test("un seul mois d'opérations : un message à la place de la courbe", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { const m = today().slice(0, 7); for (const k of Object.keys(S.months)) if (k !== m) delete S.months[k]; flowsDirty(); });
  await voir(page);
  await expect(page.locator("#view")).toContainText("dès que vous aurez des opérations sur deux mois");
  await expect(page.locator("#view .svm")).toHaveCount(0);
  sansErreur(page);
});

test("version gratuite : la courbe reste dans Premium, comme les barres par mois", async ({ page }) => {
  await ouvrir(page, "fr", {wp: ""});
  await voir(page);
  await expect(page.locator("#view .svm")).toHaveCount(0);
  sansErreur(page);
});
