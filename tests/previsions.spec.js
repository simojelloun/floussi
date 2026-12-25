// Solde prévisionnel : il compte toutes les échéances que l'Accueil annonce (récurrentes, prêts, daret), et seulement celles-là.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

/** Prévision à 20 jours du premier compte, après avoir préparé les données avec `prepare` (exécutée dans la page). */
const prevoir = async (page, prepare) => {
  await page.evaluate(() => { window.__a = S.meta.accounts[0].id;
    window.__rec = (id, j, plus) => ({id, t: "dep", amt: 10000, acc: __a, cat: "c-log", note: id, unit: "m", every: 1, start: addDays(today(), j), end: "", k: 0, mode: "manual", paused: false, ...plus}); });
  await page.evaluate(`(${prepare})(__a, __rec)`);
  return page.evaluate(() => { const a = __a; touch("meta");
  const f = forecast(addDays(today(), 20));
  return {fin: f.end[a], depart: f.start[a], ev: f.ev.map(e => [e.x.id, e.date === today() ? 0 : 1, !!e.late]), neg: Object.keys(f.neg).length}; });
};

test("récurrente : une échéance ignorée ne compte plus, une échéance remise en impayée compte de nouveau", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  // deux échéances en retard (il y a 40 jours et il y a une dizaine de jours)
  let r = await prevoir(page, (a, rec) => { S.meta.recurring = [rec("x", -40)]; });
  expect(r.fin).toBe(-20000);
  r = await prevoir(page, () => { const x = S.meta.recurring[0]; recSkip(x, occ(x, 1)); });
  expect(r.fin).toBe(-10000);
  // payée puis remise en impayée : elle reste à payer, donc elle est prévue
  r = await prevoir(page, (a, rec) => { S.meta.recurring = [rec("y", -5)]; const y = S.meta.recurring[0], d = occ(y, 0); recPay(y, d); recUnpay(y, d); });
  expect(r.fin).toBe(-10000);
  expect(r.ev).toEqual([["r-y-" + await page.evaluate(() => occ(S.meta.recurring[0], 0)), 0, true]]);
  // prélèvement automatique : l'échéance passée est enregistrée seule, elle n'est pas prévue une seconde fois
  r = await prevoir(page, (a, rec) => { S.meta.recurring = [rec("z", -5, {mode: "auto"})]; runAuto(true); });
  expect(r.depart).toBe(-10000); expect(r.fin).toBe(-10000);
  sansErreur(page);
});

test("un emprunt à rendre et un prêt à recevoir avant l'horizon sont prévus, pour le reste dû", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  let r = await prevoir(page, a => {
    S.meta.loans = [{id: "e", kind: "borrowed", person: "Nadia", cur: "MAD", due: addDays(today(), 5), note: ""}, {id: "p", kind: "lent", person: "Karim", cur: "MAD", due: addDays(today(), -3), note: ""},
      {id: "loin", kind: "borrowed", person: "Sara", cur: "MAD", due: addDays(today(), 60), note: ""}, {id: "sans", kind: "borrowed", person: "Ali", cur: "MAD", due: "", note: ""}];
    const mv = (id, loan, m, dir, amt) => putTx({id, t: "pret", loan, mv: m, dir, amt, acc: a, cat: "", date: today(), note: ""});
    mv("e1", "e", "base", "in", 100000); mv("e2", "e", "remb", "out", 30000); mv("p1", "p", "base", "out", 20000); mv("l1", "loin", "base", "in", 5000); mv("s1", "sans", "base", "in", 5000);
  });
  expect(r.depart).toBe(100000 - 30000 - 20000 + 5000 + 5000);
  expect(r.fin).toBe(r.depart - 70000 + 20000);
  expect(r.ev).toEqual([["fc-p", 0, true], ["fc-e", 1, false]]);
  // l'emprunt rend le compte négatif : l'alerte se déclenche
  r = await prevoir(page, a => { putTx({id: "d", t: "dep", amt: 50000, acc: a, cat: "c-alim", date: today(), note: ""}); });
  expect(r.neg).toBe(1);
  await page.evaluate(() => { location.hash = "accueil"; render(); });
  await expect(page.locator('#view [data-fold="fc"] .state.crit').first()).toBeVisible();
  await expect(page.locator('#view [data-fold="fc"]')).toContainText("Remboursement à Nadia");
  sansErreur(page);
});

test("daret : mes cotisations et la cagnotte à recevoir sont prévues, même en retard, une seule fois", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const daret = a => { S.meta.darets = [{id: "dz", name: "Daret", acc: a, amt: 10000, freq: "w1", start: addDays(today(), -7), track: false, got: {}, members: [{name: "Fatima"}, {name: "Moi", me: true}, {name: "Karim"}]}]; };
  // tours : il y a 7 jours (en retard), aujourd'hui (le mien), dans 7 jours
  let r = await prevoir(page, daret);
  expect(r.fin).toBe(-30000 + 30000);
  expect(r.ev.map(e => e[0]).sort()).toEqual(["dp-dz-0", "dp-dz-1", "dp-dz-2", "dr-dz-1"]);
  r = await prevoir(page, () => { const d = daret("dz"); darPay(d, 0); darReceive(d, 1); });
  expect(r.depart).toBe(-10000 + 30000); expect(r.fin).toBe(r.depart - 20000);
  // le filtre de compte de l'écran Opérations ne retire rien aux prévisions
  expect(await page.evaluate(() => { tab = "operations"; opAcc = S.meta.accounts[1].id; const n = forecast(addDays(today(), 20)).ev.length; opAcc = ""; tab = "accueil"; return n; })).toBe(2);
  sansErreur(page);
});
