// Votre année en résumé : compter ou non les prêts et emprunts. Même choix dans le bilan de l'année ; nulle part ailleurs.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

const chiffres = page => page.evaluate(() => {
  const y = shiftMonth(today().slice(0, 7), -1).slice(0, 4), a = y + "-01-01", b = y + "-12-31", F = statF(), R = yearRecap(+y, yrF()), f = flowsBetween(a, b, F); yrY = +y;
  const pr = dir => allTx().filter(t => t.t === "pret" && t.dir === dir && t.date >= a && t.date <= b).reduce((s, t) => s + conv(t.amt, acc(t.acc).cur, F.out), 0);
  return {rev: R.rev, dep: R.dep, stats: [f.rev, f.dep], in: pr("in"), out: pr("out")};
});

test("année en résumé : prêts comptés ou non, choix gardé, Stats et bilans inchangés", async ({ page }) => {
  await ouvrir(page);
  const sans = await chiffres(page);
  expect(sans.out).toBeGreaterThan(0); expect([sans.rev, sans.dep]).toEqual(sans.stats);
  await page.evaluate(() => { location.hash = "annee"; });
  await expect(page.locator("#yr-loans")).not.toBeChecked();
  await page.click("#yr-loans");
  const avec = await chiffres(page);
  expect(avec.rev).toBe(sans.rev + sans.in); expect(avec.dep).toBe(sans.dep + sans.out);
  expect(avec.stats).toEqual(sans.stats);
  await expect(page.locator("#view .yr-io")).toContainText(await page.evaluate(v => fmt(v, statF().out), avec.dep));
  await page.reload();
  await expect(page.locator("#yr-loans")).toBeChecked();
  for (const h of ["stats", "bilan"]) { await page.evaluate(h => { location.hash = h; }, h); await expect(page.locator("#view")).not.toContainText("Compter les prêts"); await expect(page.locator("#view")).not.toContainText("Prêts et emprunts"); }
  // bilan de l'année : même choix, vrais intitulés ; le bilan du mois, ouvert juste avant, n'a pas la case
  await page.evaluate(() => { bilY = +shiftMonth(today().slice(0, 7), -1).slice(0, 4); });
  await page.click('[data-act="bilmode"][data-v="y"]');
  await expect(page.locator("#yr-loans")).toBeChecked();
  await expect(page.locator("#view")).toContainText("Prêt à Youssef");
  await expect(page.locator("#view")).toContainText("Les prêts et emprunts sont comptés");
  const dep = page.locator("#view .tile b").nth(1);
  await expect(dep).toHaveAttribute("data-count", String(Math.round(avec.dep)));
  await page.click("#yr-loans");
  await expect(dep).toHaveAttribute("data-count", String(Math.round(sans.dep)));
  await expect(page.locator("#view")).not.toContainText("Prêts et emprunts");
  sansErreur(page);
});

test("aucun prêt : pas de case", async ({ page }) => {
  await ouvrir(page, "ar", {yrLoan: true});
  await page.evaluate(() => { for (const m of Object.values(S.months)) m.items = m.items.filter(t => t.t !== "pret"); flowsDirty(); location.hash = "annee"; });
  await expect(page.locator("#yr-hide, #view .empty").first()).toBeVisible();
  await expect(page.locator("#yr-loans")).toHaveCount(0);
  sansErreur(page);
});
