// Prêts : solde par personne (ce qu'elle vous doit moins ce que vous lui devez).
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

test("solde par personne : prêts et emprunts regroupés par nom", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    S.meta.loans = [];
    const a = S.meta.accounts.find(x => x.cur === "MAD").id, d = today();
    const mk = (person, kind, amt, back) => { const l = {id: uid(), person, kind, cur: "MAD", due: "", note: ""}; S.meta.loans.push(l);
      putTx({id: uid(), t: "pret", loan: l.id, mv: "base", dir: kind === "lent" ? "out" : "in", amt, acc: a, cat: "", date: d, note: ""});
      if (back) putTx({id: uid(), t: "pret", loan: l.id, mv: "back", dir: kind === "lent" ? "in" : "out", amt: back, acc: a, cat: "", date: d, note: ""}); };
    mk("Karim", "lent", 200000, 50000);   // me doit 1 500
    mk("karim ", "borrowed", 60000);       // je lui dois 600 → net 900 en ma faveur
    mk("Salma", "borrowed", 300000);       // je lui dois 3 000
    mk("Omar", "lent", 100000, 100000);    // remboursé : absent
    location.hash = "prets"; render();
    return loanPeople().map(p => [p.name, p.net.MAD]);
  });
  expect(r).toEqual([["Salma", -300000], ["Karim", 90000]]);
  const rows = page.locator("#view .pp");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("vous doit");
  await expect(rows.nth(1)).toContainText("900,00");
  await expect(rows.nth(1)).toContainText("emprunté");
  await expect(rows.nth(0)).toContainText("vous lui devez");
  await page.click('[data-act="loanfilter"][data-v="done"]');
  await expect(page.locator("#view .pp")).toHaveCount(0);
  sansErreur(page);
});

const jeu = page => page.evaluate(() => {
  S.meta.loans = [];
  const a = S.meta.accounts.find(x => x.cur === "MAD").id;
  window.mk = (person, kind, amt, date) => { const l = {id: uid(), person, kind, cur: "MAD", due: "", note: ""}; S.meta.loans.push(l);
    putTx({id: uid(), t: "pret", loan: l.id, mv: "base", dir: kind === "lent" ? "out" : "in", amt, acc: a, cat: "", date, note: ""}); return l.id; };
  window.solde = () => balAt(acc(a), "9999-12-31");
});

test("rembourser depuis le solde d'une personne : réparti du plus ancien au plus récent", async ({ page }) => {
  await ouvrir(page); await jeu(page);
  const ids = await page.evaluate(() => { const r = [mk("Karim", "lent", 100000, addDays(today(), -30)), mk("Karim", "lent", 50000, addDays(today(), -5))]; location.hash = "prets"; render(); return r; });
  const avant = await page.evaluate(() => solde());
  await page.click('#view [data-act="settle"]');
  await expect(page.locator("#f-amt")).toHaveValue("1500,00");
  await page.fill("#f-amt", "1200");
  await page.click('#sheet button[type="submit"]'); await expect(page.locator("#wrap")).toBeHidden();
  const r = await page.evaluate(ids => ({rests: ids.map(i => loanState(loan(i)).rest), s: solde()}), ids);
  expect(r.rests).toEqual([0, 30000]); expect(r.s - avant).toBe(120000);
  // trop : refusé
  await page.click('#view [data-act="settle"]'); await page.fill("#f-amt", "999"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toContainText("dépasse");
  sansErreur(page);
});

test("prêt et emprunt avec la même personne : régler le solde compense tout", async ({ page }) => {
  await ouvrir(page); await jeu(page);
  const ids = await page.evaluate(() => { const r = [mk("Salma", "lent", 100000, today()), mk("Salma", "borrowed", 40000, today())]; location.hash = "prets"; render(); return r; });
  const avant = await page.evaluate(() => solde());
  await page.click('#view [data-act="settle"]');
  await expect(page.locator("#f-amt")).toHaveValue("600,00");
  await page.click('#sheet button[type="submit"]'); await expect(page.locator("#wrap")).toBeHidden();
  const r = await page.evaluate(ids => ({done: ids.map(i => loanState(loan(i)).done), s: solde()}), ids);
  expect(r.done).toEqual([true, true]); expect(r.s - avant).toBe(60000);
  await expect(page.locator("#view .pp")).toHaveCount(0);
  sansErreur(page);
});

test("annuler un remboursement sans le supprimer, puis le rétablir", async ({ page }) => {
  await ouvrir(page); await jeu(page);
  const id = await page.evaluate(() => { const i = mk("Omar", "lent", 100000, today()); const a = S.meta.accounts.find(x => x.cur === "MAD").id;
    putTx({id: "rb1", t: "pret", loan: i, mv: "remb", dir: "in", amt: 30000, acc: a, cat: "", date: today(), note: "Premier"}); location.hash = "prets"; render(); return i; });
  const plein = await page.evaluate(() => solde());
  await page.evaluate(id => { const l = loan(id); openMove(l, "remb", allTx().find(t => t.id === "rb1")); }, id);
  await page.click('[data-act="move-off"]');
  let r = await page.evaluate(id => ({rest: loanState(loan(id)).rest, s: solde(), vu: allTx().some(t => t.id === "rb1"), garde: rawTx().some(t => t.id === "rb1" && t.off)}), id);
  expect(r).toEqual({rest: 100000, s: plein - 30000, vu: false, garde: true});
  await expect(page.locator("#sheet .off-row")).toContainText("300,00");
  await page.click('#sheet [data-act="move-on"]');
  r = await page.evaluate(id => ({rest: loanState(loan(id)).rest, s: solde(), off: rawTx().some(t => t.off)}), id);
  expect(r).toEqual({rest: 70000, s: plein, off: false});
  await expect(page.locator("#sheet .off-row")).toHaveCount(0);
  sansErreur(page);
});

test("toucher une personne ouvre le détail de ses prêts, emprunts et remboursements", async ({ page }) => {
  await ouvrir(page); await jeu(page);
  await page.evaluate(() => { const a = S.meta.accounts.find(x => x.cur === "MAD").id;
    const i = mk("Karim", "lent", 200000, addDays(today(), -20)); mk("karim", "borrowed", 60000, addDays(today(), -10));
    putTx({id: "rk1", t: "pret", loan: i, mv: "remb", dir: "in", amt: 50000, acc: a, cat: "", date: addDays(today(), -2), note: ""});
    const j = mk("Karim", "lent", 10000, addDays(today(), -40)); putTx({id: "rk2", t: "pret", loan: j, mv: "remb", dir: "in", amt: 10000, acc: a, cat: "", date: addDays(today(), -30), note: ""});
    location.hash = "prets"; render(); });
  await page.click('#view [data-act="person"]');
  const sh = page.locator("#sheet");
  await expect(sh.locator("#sheet-title")).toContainText("Karim");
  await expect(sh.locator(".kv")).toContainText("2 100,00");      // prêté : 2 000 + 100
  await expect(sh.locator(".kv")).toContainText("600,00");        // reçu : 500 + 100, emprunté : 600
  await expect(sh.locator(".kv .strong")).toContainText("900,00"); // 1 500 − 600
  await expect(sh.locator('[data-act="loan"]')).toHaveCount(3);    // 2 en cours, 1 remboursé
  await expect(sh.locator(".rows .row, .rows li").filter({ hasText: "Remboursement" })).not.toHaveCount(0);
  await sh.locator('[data-act="settle"]').click();
  await expect(page.locator("#f-amt")).toHaveValue("900,00");
  sansErreur(page);
});
