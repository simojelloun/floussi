// Statistiques, bilans et année en résumé : compter ou non les prêts et emprunts.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

const chiffres = page => page.evaluate(() => {
  const m = today().slice(0, 7), y = m.slice(0, 4), F = statF(), v = t => conv(t.amt, acc(t.acc).cur, F.out);
  const pr = (a, b, dir) => allTx().filter(t => t.t === "pret" && t.dir === dir && t.date >= a && t.date <= b).reduce((s, t) => s + v(t), 0);
  const q = (a, b) => { const f = flowsBetween(a, b, F); return {rev: f.rev, dep: f.dep, in: pr(a, b, "in"), out: pr(a, b, "out")}; };
  const p = shiftMonth(m, -1), R = yearRecap(+p.slice(0, 4), F);
  return {mois: q(m + "-01", lastDay(m)), avant: q(p + "-01", lastDay(p)), an: q(p.slice(0, 4) + "-01-01", p.slice(0, 4) + "-12-31"), recap: {rev: R.rev, dep: R.dep},
    budget: budgetState({cat: "", cur: "MAD", limit: 100}, p).spent, accueil: monthFlows(p, curF("MAD")).dep};
});

test("prêts comptés ou non : mois, année, catégorie, budgets inchangés, choix gardé", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; statPer("prev"); render(); });
  await expect(page.locator("#st-loans")).not.toBeChecked();
  await expect(page.locator('#view .rank[data-id="~pret"]')).toHaveCount(0);
  const sans = await chiffres(page);
  expect(sans.avant.out).toBeGreaterThan(0); expect(sans.mois.in).toBeGreaterThan(0);
  await page.click("#st-loans");
  const avec = await chiffres(page);
  for (const k of ["mois", "avant", "an"]) {
    expect(avec[k].rev).toBe(sans[k].rev + sans[k].in);
    expect(avec[k].dep).toBe(sans[k].dep + sans[k].out);
  }
  expect(avec.recap).toEqual({rev: avec.an.rev, dep: avec.an.dep});
  expect(avec.budget).toBe(sans.budget); expect(avec.accueil).toBe(sans.accueil); // ni les budgets ni l'Accueil
  // la catégorie « Prêts et emprunts » et son détail, avec le vrai intitulé
  await page.click('#view .rank[data-id="~pret"]');
  await expect(page.locator("#sheet")).toContainText("Prêt à Youssef");
  await page.click('#sheet [data-act="cat-ops"]');
  await expect(page.locator("#title")).toHaveText("Opérations");
  expect(await page.evaluate(() => filter + "|" + opCat)).toBe("pret|");
  await expect(page.locator("#view")).toContainText("Prêt à Youssef");
  // gardé après fermeture de l'appli, et repris dans le bilan
  await page.reload();
  await page.evaluate(() => { location.hash = "bilan"; });
  await expect(page.locator("#st-loans")).toBeChecked();
  await expect(page.locator("#view")).toContainText("Les prêts et emprunts sont comptés");
  await page.click('[data-act="bilmode"][data-v="y"]');
  await expect(page.locator("#st-loans")).toBeChecked();
  await page.click("#st-loans");
  await expect(page.locator("#view")).not.toContainText("Les prêts et emprunts sont comptés");
  sansErreur(page);
});

test("toutes les vues s'affichent avec les prêts comptés ; sans prêt, pas de réglage", async ({ page }) => {
  await ouvrir(page, "ar", {statLoan: true});
  for (const v of ["cat", "bal", "months", "more"]) { await page.evaluate(v => { location.hash = "stats"; statPer("prev"); statView = v; render(); }, v); await expect(page.locator("#st-loans")).toBeChecked(); }
  for (const k of ["save", "chg", "when", "where", "fixed", "src"]) { await page.evaluate(k => { anaSel = k; render(); }, k); await expect(page.locator("#view .ana-t")).toBeVisible(); }
  await page.evaluate(() => { location.hash = "annee"; });
  await expect(page.locator("#st-loans")).toBeChecked();
  await page.evaluate(() => { for (const m of Object.values(S.months)) m.items = m.items.filter(t => t.t !== "pret"); flowsDirty(); location.hash = "stats"; });
  await expect(page.locator("#view .stat-v")).toBeVisible();
  await expect(page.locator("#st-loans")).toHaveCount(0);
  sansErreur(page);
});
