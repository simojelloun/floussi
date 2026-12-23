// Corrections issues de l'audit de décembre 2026 : stockage plein, code de verrouillage, import CSV, budgets, « Tout effacer », textes à trous.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

const ajouter = async (page, note) => { await page.click("#fab"); await page.fill("#f-amt", "5"); await page.fill("#f-note", note); await page.click('#sheet button[type="submit"]'); };

test("stockage plein : l'opération saisie n'est pas perdue à la relance", async ({ page }) => {
  await ouvrir(page);
  await commencer(page);
  await ajouter(page, "Avant");
  await page.waitForTimeout(1000);
  // localStorage refuse désormais d'enregistrer les données (stockage plein)
  await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === "carnet-comptes-v1") throw new DOMException("plein", "QuotaExceededError"); return o.call(this, k, v); }; });
  await ajouter(page, "Après stockage plein");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect.poll(() => page.evaluate(() => allTx().some(t => t.note === "Après stockage plein")), { timeout: 5000 }).toBe(true);
  // et localStorage est remis à niveau
  await expect.poll(() => page.evaluate(() => localStorage.getItem("carnet-comptes-v1").includes("Après stockage plein"))).toBe(true);
  sansErreur(page);
});

test("ni localStorage ni IndexedDB : l'appli le dit au lieu d'afficher « Sur cet appareil »", async ({ page }) => {
  await ouvrir(page);
  await commencer(page);
  await page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException("plein", "QuotaExceededError"); }; IDB.set = async () => false; });
  await ajouter(page, "Jamais enregistrée");
  await expect(page.locator("#sync")).toHaveText("Non enregistré");
  sansErreur(page);
});

test("code de verrouillage : les essais ratés survivent au rechargement", async ({ page }) => {
  await ouvrir(page);
  await commencer(page);
  await page.evaluate(() => setPin("1234"));
  await page.reload();
  await expect(page.locator("#lock")).toBeVisible();
  for (let i = 0; i < 5; i++) { for (const k of "9999") await page.keyboard.press(k); await page.waitForTimeout(450); }
  await expect(page.locator("#lock-msg")).toContainText("Trop d'essais");
  await page.reload();
  for (const k of "1234") await page.keyboard.press(k);
  await expect(page.locator("#lock-msg")).toContainText("Trop d'essais");
  await expect(page.locator("#lock")).toBeVisible();
  // une fois l'attente passée, le bon code ouvre et remet le compteur à zéro
  await page.evaluate(() => { lockUntil = 0; });
  for (const k of "1234") await page.keyboard.press(k);
  await expect(page.locator("#lock")).toBeHidden();
  expect(await page.evaluate(() => P.lock.fails)).toBeUndefined();
  sansErreur(page);
});

test("import CSV : formats de dates et de montants", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => ({
    d: [parseDate("31/02/2026"), parseDate("28/02/2026"), parseDate("03/25/2026"), parseDate("03/25/2026", true), parseDate("2026-12-05")],
    n: [parseLoose("1,234,567"), parseLoose("1.234.567"), parseLoose("12.500"), parseLoose("12.500", true), parseLoose("1.234,56"), parseLoose("12,5"), parseLoose("-45.90")],
    us: impFormat([["03/25/2026", "12.50"], ["04/02/2026", "8.00"]], {date: 0, amt: 1, credit: -1, amtTo: -1}),
    fr: impFormat([["25/03/2026", "12.500"], ["02/04/2026", "1.200"]], {date: 0, amt: 1, credit: -1, amtTo: -1}),
    seul: impFormat([["01/02/2026", "1.250"]], {date: 0, amt: 1, credit: -1, amtTo: -1})
  }));
  expect(r.d).toEqual([null, "2026-02-28", null, "2026-03-25", "2026-12-05"]);
  expect(r.n).toEqual([123456700, 123456700, 1250, 1250000, 123456, 1250, -4590]);
  expect(r.us).toEqual({mdy: true, dotTh: false});
  expect(r.fr).toEqual({mdy: false, dotTh: true});
  expect(r.seul).toEqual({mdy: false, dotTh: false});
  sansErreur(page);
});

test("budgets : le calcul rapide donne les mêmes montants que le calcul direct", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    const ym = today().slice(0, 7);
    S.meta.budgets.forEach(b => { b.carry = true; b.since = shiftMonth(ym, -2); });
    S.meta.budgets.push({id: "bt", cat: "", cur: "MAD", limit: 900000, carry: true, since: shiftMonth(ym, -2)}, {id: "bs", cat: "c-alim-rest", cur: "MAD", limit: 50000});
    flowsDirty();
    const direct = b => { const F = curF(b.cur), c = cat(b.cat), sp = m => { const f = monthFlows(m, F); return (!b.cat ? f.dep : c && !c.parent ? f.byTop.dep[b.cat] : f.byCat[b.cat]) || 0; };
      let carry = 0; if (b.carry) for (let m = b.since; m < ym; m = shiftMonth(m, 1)) carry = Math.max(0, b.limit + carry - sp(m)); return [sp(ym), b.limit + carry]; };
    const avant = S.meta.budgets.map(b => { const s = budgetState(b, ym); return [s.spent, s.lim]; });
    // une nouvelle dépense doit être prise en compte tout de suite
    putTx({id: "zz", t: "dep", amt: 12300, acc: "a-mad", cat: "c-alim-rest", note: "", date: today()});
    const apres = S.meta.budgets.map(b => { const s = budgetState(b, ym); return [s.spent, s.lim]; });
    return {avant, apres, ref: S.meta.budgets.map(direct)};
  });
  expect(r.apres).toEqual(r.ref);
  expect(r.apres).not.toEqual(r.avant);
  sansErreur(page);
});

test("« Tout effacer » supprime aussi les copies de sécurité", async ({ page }) => {
  await ouvrir(page);
  await commencer(page);
  await ajouter(page, "À effacer");
  await expect.poll(() => page.evaluate(async () => ((await IDB.get("snaps")) || []).length), { timeout: 5000 }).toBe(1);
  // une copie d'un jour précédent
  await page.evaluate(async () => { await IDB.set("snap-2026-01-01", JSON.parse(JSON.stringify(S))); await IDB.set("snaps", ["2026-01-01", today()]); snaps = ["2026-01-01", today()];
    await IDB.set("avant-synchro", JSON.parse(JSON.stringify(S))); await IDB.set("avant-mise-a-jour-2026-01-01", JSON.parse(JSON.stringify(S))); });
  await page.goto("/index.html#donnees");
  await page.click('[data-act="reset"]');
  await page.locator('#sheet button[type="submit"]').click();
  await expect.poll(() => page.evaluate(async () => !(await IDB.get("snap-2026-01-01")) && allTx().length === 0), { timeout: 5000 }).toBe(true);
  // la copie du jour repart des données vides
  await expect.poll(() => page.evaluate(async () => (await IDB.keys()).filter(k => String(k).startsWith("avant-")).length), { timeout: 5000 }).toBe(0);
  await expect.poll(() => page.evaluate(async () => { const s = await IDB.get("snap-" + today()); return s ? Object.values(s.months).flatMap(m => m.items).length : -1; }), { timeout: 5000 }).toBe(0);
  sansErreur(page);
});

test("textes à trous : le nom est placé dans la phrase traduite", async ({ page }) => {
  await ouvrir(page, "en");
  expect(await page.evaluate(() => Lf("Supprimer la catégorie « {n} » ?", {n: "Food"}))).toBe("Delete the category “Food”?");
  expect(await page.evaluate(() => Lf("{n} en position {i} sur {t}", {n: "Cash", i: 2, t: 4}))).toBe("Cash in position 2 of 4");
  sansErreur(page);
});

test("le zoom de la page est autorisé par défaut, et le réglage reste modifiable", async ({ page }) => {
  await ouvrir(page);
  expect(await page.getAttribute("#vp", "content")).not.toContain("user-scalable=no");
  await page.goto("/index.html#apparence");
  await page.uncheck("#pzoom");
  await page.reload();
  expect(await page.getAttribute("#vp", "content")).toContain("user-scalable=no");
  sansErreur(page);
});
