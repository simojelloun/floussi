// Prévisions : l'IA apprend les habitudes sur l'appareil (js/habitudes.js) et les ajoute à ce qui est déjà prévu.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

/** Remplace les opérations par `jours` jours de vie quotidienne : courses chaque samedi (600), café un jour sur deux (20), salaire le 5 et Internet le 8, saisis à la main. */
const remplir = (page, jours, o = {}) => page.evaluate(([jours, o]) => {
  const a = S.meta.accounts[0].id, t = today(); S.months = {}; S.meta.accounts[0].initial = o.initial ?? 1000000; let i = 0;
  const add = (date, k, amt, cat, note) => putTx({id: "h" + i++, t: k, amt, acc: a, cat, note, date});
  for (let n = jours; n >= 1; n--) {
    const d = addDays(t, -n), j = +d.slice(8), w = hbN(d) % 7;
    if (w === 2) add(d, "dep", 60000, "c-alim", "Courses"); if (n % 2) add(d, "dep", 2000, "c-lois", "");
    if (o.regulier && j === 5) add(d, "rev", 900000, "r-sal", "Salaire"); if (o.regulier && j === 20) add(d, "dep", 29900, "c-fact", "Internet");
  }
  touch("meta"); render();
}, [jours, o]);
const voir = page => page.evaluate(() => { P.fold = {...P.fold, fc: true, fcia: true}; fcH = "30"; location.hash = "accueil"; render(); });
const h30 = page => page.evaluate(() => { const hz = addDays(today(), 30), f = smartForecast(hz), c = S.meta.accounts[0].cur, x = f.ia && f.ia.cur[c];
  return {x: x && {exp: x.exp, lo: x.lo, hi: x.hi, tests: x.tests, mae: x.mae}, regs: f.ia ? f.ia.regs.map(e => [e.x.note, e.date, e.x.amt]) : [], fin: f.end[S.meta.accounts[0].id], debut: f.start[S.meta.accounts[0].id], sans: forecast(hz).end[S.meta.accounts[0].id], wait: f.ia && f.ia.wait}; });

test("les dépenses du quotidien sont estimées, avec une fourchette et la précision mesurée", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200);
  const r = await h30(page); // 30 jours : 4 à 5 samedis (2 400 à 3 000) et 15 cafés (300)
  expect(r.x.exp).toBeGreaterThan(250000); expect(r.x.exp).toBeLessThan(330000);
  expect(r.x.lo).toBeLessThan(r.x.exp); expect(r.x.hi).toBeGreaterThan(r.x.exp); expect(r.x.tests).toBeGreaterThan(10);
  expect(Math.abs(r.fin - (r.debut - r.x.exp))).toBeLessThan(5); expect(r.sans).toBe(r.debut);
  await voir(page); const bloc = page.locator('#view [data-fold="fc"]');
  await expect(bloc).toContainText("Sans doute entre"); await expect(bloc).toContainText("Dépenses du quotidien"); await expect(bloc).toContainText("Alimentation"); await expect(bloc).toContainText("L'IA s'est testée sur");
  // l'interrupteur revient à ce qui est déjà prévu, et le choix est gardé
  await bloc.locator("#fc-ia").uncheck(); await expect(bloc).not.toContainText("Sans doute entre"); await expect(page.locator("#fc-ia")).toBeFocused();
  await page.reload(); expect(await page.evaluate(() => P.fcIA)).toBe(false);
  sansErreur(page);
});

test("salaire et facture jamais déclarés sont reconnus, sans doublon avec une récurrence", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200, { regulier: true });
  let r = await h30(page);
  expect(r.regs.map(x => [x[0], x[1].slice(8), x[2]]).sort((a, b) => b[2] - a[2])).toEqual([["Salaire", "05", 900000], ["Internet", "20", 29900]]);
  await page.evaluate(() => { S.meta.recurring.push({id: "rs", t: "rev", amt: 900000, acc: S.meta.accounts[0].id, cat: "r-sal", note: "Salaire", unit: "m", every: 1, start: addDays(today(), 20), end: "", k: 0, mode: "manual", paused: false}); touch("meta"); });
  r = await h30(page); expect(r.regs.map(x => x[0])).toEqual(["Internet"]);
  sansErreur(page);
});

test("une dépense ordinaire déjà prévue n'est pas comptée deux fois", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200);
  const avant = await h30(page);
  await page.evaluate(() => putTx({id: "p1", t: "dep", plan: 1, amt: 60000, acc: S.meta.accounts[0].id, cat: "c-alim", note: "Grosses courses", date: addDays(today(), 3)}));
  const apres = await h30(page);
  expect(Math.abs(apres.fin - avant.fin)).toBeLessThan(5);
  // la même, déjà payée avec sa date à venir : sortie du solde de départ, toujours pas comptée deux fois
  await page.evaluate(() => { const t = {...planTx()[0]}; delete t.plan; putTx(t, t.id); });
  const payee = await h30(page);
  expect(payee.debut).toBe(avant.debut - 60000); expect(Math.abs(payee.fin - avant.fin)).toBeLessThan(5);
  sansErreur(page);
});

test("un achat exceptionnel ne fausse pas les habitudes", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200);
  const avant = await h30(page);
  await page.evaluate(() => putTx({id: "f1", t: "dep", amt: 1500000, acc: S.meta.accounts[0].id, cat: "c-shop", note: "Réfrigérateur", date: addDays(today(), -10)}));
  expect((await h30(page)).x.exp).toBe(avant.x.exp);
  sansErreur(page);
});

test("alerte avant le découvert, grâce aux habitudes seules", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200, { initial: 0 });
  await page.evaluate(() => { const a = S.meta.accounts[0]; a.initial = -balance(a) + 100000; touch("meta"); });
  await voir(page);
  await expect(page.locator("#view .fc-alert")).toContainText("pourrait passer en négatif vers le");
  sansErreur(page);
});

test("pas assez de recul : l'IA le dit et ne devine rien", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 20);
  const r = await h30(page); expect(r.x).toBeUndefined(); expect(r.wait).toBeGreaterThan(20); expect(r.fin).toBe(r.debut);
  await voir(page); await expect(page.locator('#view [data-fold="fc"]')).toContainText("L'IA apprend vos habitudes");
  sansErreur(page);
});

test("ramadan : l'effet appris l'an dernier est appliqué cette année", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    const T = hbN("2027-02-08"), n = 500, y = new Float64Array(n).fill(10000); // le ramadan 1448 commence vers le 8 février 2027
    for (let i = 0; i < n; i++) if (hbRow(T - n + i)[HB_S0]) y[i] = 16000;
    return hbPredict({t0: T - n, y, ok: new Uint8Array(n).fill(1)}, 15);
  });
  expect(r.fx.map(x => x.k)).toContain("ramadan"); expect(r.pred).toBeGreaterThan(190000); expect(r.pred).toBeLessThan(260000);
});

test("rien ne sort de l'appareil pendant le calcul", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200);
  const envois = []; page.on("request", q => envois.push(q.url()));
  await voir(page); await h30(page); await page.waitForTimeout(300);
  expect(envois.filter(u => !u.startsWith("http://localhost"))).toEqual([]);
});

test("gratuit : l'IA est réservée à Premium", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "" }); await commencer(page); await remplir(page, 200); await voir(page);
  await expect(page.locator("#fc-ia")).toHaveCount(0); expect(await page.evaluate(() => [hbMemo, smartForecast(addDays(today(), 30)).ia])).toEqual([null, null]); // l'IA ne s'exécute pas
  await expect(page.locator('#view [data-fold="fc"]')).toContainText("Une IA, sur votre appareil");
  sansErreur(page);
});

test("les prêts à rendre et la daret restent comptés avec les habitudes", async ({ page }) => {
  await ouvrir(page); await commencer(page); await remplir(page, 200);
  const avant = await h30(page);
  await page.evaluate(() => { const a = S.meta.accounts[0], d = addDays(today(), 10);
    S.meta.loans.push({id: "lh", kind: "borrowed", person: "Nadia", cur: a.cur, due: d, note: ""}); a.initial -= 500000;
    putTx({id: "lh1", t: "pret", loan: "lh", mv: "base", dir: "in", amt: 500000, acc: a.id, cat: "", note: "", date: addDays(today(), -5)}); touch("meta"); });
  const apres = await h30(page);
  expect(apres.debut).toBe(avant.debut); expect(Math.abs(apres.fin - (avant.fin - 500000))).toBeLessThan(5);
  sansErreur(page);
});
