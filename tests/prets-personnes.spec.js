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
  // le solde par personne n'apparaît que s'il regroupe plusieurs prêts : Karim (2), pas Salma (1 seul emprunt, sa ligne dit déjà tout)
  const rows = page.locator("#view .pp");
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toContainText("vous doit");
  await expect(rows.nth(0)).toContainText("900,00");
  await expect(rows.nth(0)).toContainText("emprunté");
  // la ligne de l'emprunt de Salma porte le reste et son bouton « Rembourser »
  const salma = page.locator("#view li.ln", { hasText: "Salma" });
  await expect(salma).toContainText("3 000,00"); await expect(salma.locator('[data-act="move"][data-mv="remb"]')).toHaveText("Rembourser");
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
  // il ne reste qu'un prêt : le solde par personne disparaît, le remboursement se fait depuis la ligne du prêt. Trop : refusé
  await expect(page.locator('#view [data-act="settle"]')).toHaveCount(0);
  await page.click('#view [data-act="move"][data-mv="remb"]'); await page.fill("#f-amt", "999"); await page.click('#sheet button[type="submit"]');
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

test("« On me doit » et « Je dois » : prêts et emprunts d'une même personne se compensent, devise par devise", async ({ page }) => {
  await ouvrir(page); await jeu(page);
  await page.evaluate(() => {
    mk("Karim", "borrowed", 100000, today()); mk("karim ", "lent", 40000, today());   // je lui dois 600 net
    mk("Salma", "borrowed", 20000, today());                                          // je lui dois 200
    mk("Omar", "lent", 50000, today()); mk("Omar", "borrowed", 50000, today());       // quittes : ne compte nulle part
    mk("Nadia", "lent", 30000, today());                                              // me doit 300
    const i = mk("Karim", "lent", 7000, today()); loan(i).cur = "EUR";                // autre devise : pas compensée
    location.hash = "prets"; render(); });
  expect(await page.evaluate(() => loanNets())).toEqual({lent: {MAD: 30000, EUR: 7000}, bor: {MAD: 80000}});
  const tiles = page.locator("#view .tiles.two").first().locator(".tile");
  await expect(tiles.nth(0)).toContainText("300,00"); await expect(tiles.nth(0)).toContainText("70,00");
  await expect(tiles.nth(1)).toContainText("800,00"); await expect(tiles.nth(1)).not.toContainText("1 700,00");
  // l'onglet Comptes montre les mêmes totaux
  await page.evaluate(() => { location.hash = "comptes"; render(); });
  await expect(page.locator("#view .kv div", { hasText: "Vous devez" })).toContainText("800,00");
  sansErreur(page);
});

test("plier et déplier les prêts, les emprunts et le solde par personne : l'état est retenu", async ({ page }) => {
  await ouvrir(page); await jeu(page);
  await page.evaluate(() => { mk("Karim", "lent", 100000, today()); mk("Karim", "lent", 50000, today()); mk("Salma", "borrowed", 30000, today()); location.hash = "prets"; render(); });
  const bloc = k => page.locator(`#view details[data-fold="${k}"]`);
  // tout est déplié au départ, avec le nombre de lignes à côté du titre
  for (const [k, n] of [["ln-people", 1], ["ln-lent", 2], ["ln-borrowed", 1]]) { await expect(bloc(k)).toHaveAttribute("open", ""); await expect(bloc(k).locator("summary .fx")).toHaveText(String(n)); }
  await bloc("ln-lent").locator("summary").click();
  await expect(bloc("ln-lent").locator("li.ln").first()).toBeHidden();
  await expect(bloc("ln-borrowed").locator("li.ln")).toBeVisible();
  // l'état survit à un changement d'écran et à un nouvel affichage
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("carnet-prefs")).fold["ln-lent"])).toBe(false);
  await page.evaluate(() => { location.hash = "accueil"; }); await expect(page.locator("#title")).toHaveText("CozyMoney");
  await page.evaluate(() => { location.hash = "prets"; }); await expect(bloc("ln-lent")).toBeVisible();
  await expect(bloc("ln-lent").locator("li.ln").first()).toBeHidden();
  await bloc("ln-lent").locator("summary").click();
  await expect(bloc("ln-lent").locator("li.ln")).toHaveCount(2); await expect(bloc("ln-lent").locator("li.ln").first()).toBeVisible();
  sansErreur(page);
});
