// Budgets plus souples : report du reste au mois suivant et budgets sur une période.
const { test, expect } = require("@playwright/test");
const { ouvrir, choisir, sansErreur } = require("./aide");

test("report du reste : le non-dépensé s'ajoute au mois suivant", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    const ym = today().slice(0, 7), prev = shiftMonth(ym, -1);
    const b = {id: "bx", cat: "c-sante", cur: "MAD", limit: 100000};
    const spentPrev = budgetState(b, prev).spent, sans = budgetState(b, ym).lim;
    b.carry = true; b.since = prev;
    const avec = budgetState(b, ym);
    return {sans, carry: avec.carry, lim: avec.lim, attendu: Math.max(0, 100000 - spentPrev)};
  });
  expect(r.sans).toBe(100000);
  expect(r.carry).toBe(r.attendu);
  expect(r.lim).toBe(100000 + r.attendu);
  sansErreur(page);
});

test("créer un budget de période (Ramadan) et un budget mensuel avec report", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { S.meta.budgets = []; location.hash = "budgets"; render(); });
  await page.click('[data-act="new-budget"]');
  await page.check("#f-bk-p", { force: true });
  await expect(page.locator("#bk-p")).toBeVisible();
  await expect(page.locator("#f-lim-lab")).toHaveText("Plafond pour la période");
  await page.fill("#f-bname", "Ramadan");
  await choisir(page, "f-cat", "Toutes les dépenses");
  await page.fill("#f-lim", "5000");
  await page.click('#sheet button[type="submit"]');
  const b = await page.evaluate(() => S.meta.budgets[0]);
  expect(b.per.name).toBe("Ramadan");
  expect(b.cat).toBe("");
  expect(b.per.to > b.per.from).toBe(true);
  await expect(page.locator("#view .sec-h", { hasText: "Budgets sur une période" })).toBeVisible();
  await expect(page.locator("#view .budget.per b", { hasText: "Ramadan" })).toBeVisible();
  // dépenses de la période comptées, toutes catégories
  const sp = await page.evaluate(() => { const b = S.meta.budgets[0]; return [budgetState(b).spent, flowsBetween(b.per.from, b.per.to, curF("MAD")).dep]; });
  expect(sp[0]).toBe(sp[1]);

  await page.evaluate(() => { S.meta.budgets.push({id: "b-m", cat: "c-alim", cur: "MAD", limit: 300000}); render(); });
  await page.click('[data-act="edit-budget"][data-id="b-m"]');
  await expect(page.locator("#bk-m")).toBeVisible();
  await page.check("#f-carry", { force: true });
  await page.click('#sheet button[type="submit"]');
  const m = await page.evaluate(() => S.meta.budgets.find(b => b.id === "b-m"));
  expect(m.carry).toBe(true);
  expect(m.since).toBe(await page.evaluate(() => today().slice(0, 7)));
  sansErreur(page);
});

test("dates de période incohérentes refusées", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { S.meta.budgets = []; location.hash = "budgets"; render(); });
  await page.click('[data-act="new-budget"]');
  await page.check("#f-bk-p", { force: true });
  await page.evaluate(() => { document.getElementById("f-to").value = addDays(today(), -5); });
  await page.fill("#f-lim", "100");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toContainText("date de fin");
  sansErreur(page);
});

for (const lang of ["en", "ar", "es"]) test(`budgets souples en ${lang}`, async ({ page }) => {
  await ouvrir(page, lang, {style: "fissa"});
  await page.evaluate(() => { const t = today(); S.meta.budgets.push({id: "bp", cat: "", cur: "MAD", limit: 500000, per: {name: "Ramadan", from: addDays(t, -3), to: addDays(t, 20)}}); S.meta.budgets[0].carry = true; S.meta.budgets[0].since = shiftMonth(t.slice(0, 7), -2); location.hash = "budgets"; render(); });
  await expect(page.locator("#view .budget.per")).toBeVisible();
  await expect(page.locator("#view .bud-carry").first()).toBeVisible();
  await page.evaluate(() => { location.hash = "accueil"; });
  await expect(page.locator("#view")).not.toBeEmpty();
  sansErreur(page);
});
