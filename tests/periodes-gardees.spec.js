// Stats et Opérations : la dernière période choisie reste, d'un écran à l'autre et après fermeture de l'appli.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, categorie, toast, sansErreur } = require("./aide");

const etat = page => page.evaluate(() => ({ stats: [preset, range.from, range.to], ops: [opPreset, opRange.from, opRange.to] }));
const aller = (page, h) => page.evaluate(h => { location.hash = h; }, h);
const choisirPeriode = async (page, p) => { await page.click('#view [data-act="period"]'); await page.click(`#sheet [data-act="preset"][data-p="${p}"]`); };
const relancer = async page => { await page.reload(); await expect(page.locator("#view")).not.toBeEmpty(); };

test("la période choisie survit au changement d'écran et au redémarrage, séparément pour chaque écran", async ({ page }) => {
  await ouvrir(page);
  await aller(page, "stats"); await choisirPeriode(page, "year");
  await aller(page, "operations"); await page.click('[data-act="op-month"][data-n="-1"]');
  const avant = await etat(page);
  expect(avant.stats[0]).toBe("year"); expect(avant.ops[0]).toBe("custom");
  await aller(page, "accueil"); await aller(page, "operations");
  expect(await etat(page)).toEqual(avant);
  await relancer(page);
  expect(await etat(page)).toEqual(avant);
  await aller(page, "stats"); await expect(page.locator('#view [data-act="period"]')).toContainText("Cette année");
  // ouvrir un compte ou les opérations d'une catégorie ne change pas la période gardée
  await page.evaluate(() => accOps(S.meta.accounts[0].id)); expect(await etat(page)).toEqual(avant);
  await page.evaluate(() => { opAcc = ""; catOps("c-alim"); }); await expect.poll(async () => (await etat(page)).ops[0]).toBe("all");
  await page.click('[data-act="cat-ops-end"]'); expect(await etat(page)).toEqual(avant);
  sansErreur(page);
});

test("des dates au choix restent telles quelles ; « Ce mois » suit le calendrier", async ({ page }) => {
  await ouvrir(page);
  await commencer(page);
  await page.evaluate(() => { statPer("custom", {from: "2025-02-03", to: "2025-03-04"}); opPer("month"); });
  await page.clock.setFixedTime(new Date(new Date().getFullYear() + 1, 4, 10, 10));
  await page.evaluate(() => render());
  let e = await etat(page); const mai = new Date().getFullYear() + 1 + "-05-01";
  expect(e.ops.slice(0, 2)).toEqual(["month", mai]);
  await relancer(page);
  e = await etat(page);
  expect(e.stats).toEqual(["custom", "2025-02-03", "2025-03-04"]); expect(e.ops.slice(0, 2)).toEqual(["month", mai]);
  sansErreur(page);
});

test("ajouter une opération hors de la période ne change pas la période : le message le dit", async ({ page }) => {
  await ouvrir(page);
  await commencer(page);
  await page.evaluate(() => { touch(...putTx({id: "o1", t: "dep", amt: 500, acc: S.meta.accounts[0].id, cat: "c-alim", date: today()})); render(); });
  await aller(page, "operations"); await choisirPeriode(page, "prev");
  const avant = await etat(page);
  await page.click("#fab"); await page.fill("#f-amt", "12"); await categorie(page); await page.click('#sheet button[type="submit"]');
  await expect.poll(() => toast(page)).toContain("Opération ajoutée. Sa date est hors de la période affichée");
  expect(await etat(page)).toEqual(avant);
  sansErreur(page);
});

test("le mois du calendrier est gardé ; un réglage abîmé ramène au mois en cours", async ({ page }) => {
  await ouvrir(page, "fr", { opView: "cal" });
  await aller(page, "operations"); await page.click('[data-act="calm"][data-n="-1"]');
  const m = await page.evaluate(() => calM);
  await relancer(page); expect(await page.evaluate(() => calM)).toBe(m);
  await page.click('[data-act="cal-today"]'); expect(await page.evaluate(() => P.calM)).toBe("");
  await page.evaluate(() => { P.statPer = {p: "custom", from: "x"}; P.opPer = {p: "zzz"}; P.calM = "abc"; savePrefs(); });
  await relancer(page);
  const e = await etat(page); expect(e.stats[0]).toBe("month"); expect(e.ops[0]).toBe("month");
  sansErreur(page);
});
