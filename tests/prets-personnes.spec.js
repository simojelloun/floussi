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
