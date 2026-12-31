// Dépenses prévisionnelles : enregistrées sans être comptées, puis marquées payées à la main.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, plusOptions, toast, sansErreur, categorie } = require("./aide");

const solde = page => page.evaluate(() => balance(S.meta.accounts[0]));
const depMois = page => page.evaluate(() => monthFlows(today().slice(0, 7), curF(S.meta.accounts[0].cur)).dep);
/** Saisit une dépense par le formulaire ; jours = décalage de la date par rapport à aujourd'hui. */
async function saisir(page, montant, note, { jours = 0, prev = true } = {}) {
  await page.evaluate(() => { location.hash = "accueil"; }); await page.click("#fab");
  await page.fill("#f-amt", montant); await page.fill("#f-note", note); await categorie(page);
  if (jours) await page.evaluate(n => setDateField("f-date", addDays(today(), n)), jours);
  if (prev) { await plusOptions(page); await page.check("#f-plan"); }
  await page.locator('#sheet button[type="submit"]').click();
  await expect(page.locator("#wrap")).toBeHidden();
}
const ops = page => page.evaluate(() => { location.hash = "operations"; render(); });

test("par défaut une dépense n'est pas prévisionnelle et compte tout de suite", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.click("#fab");
  await expect(page.locator("#f-plan")).not.toBeChecked();
  await expect(page.locator("#plan-hint")).toBeHidden();
  await page.locator('#sheet [data-act="close"]').first().click();
  await saisir(page, "50", "Café", { prev: false });
  expect(await solde(page)).toBe(-5000);
  expect(await page.evaluate(() => rawTx().some(t => "plan" in t))).toBe(false);
  sansErreur(page);
});

test("une prévisionnelle ne compte pas, puis compte une fois payée ; l'annulation la remet en attente", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await saisir(page, "300", "Pneus", { jours: 3 });
  expect(await toast(page)).toContain("Dépense prévisionnelle ajoutée");
  expect(await solde(page)).toBe(0); expect(await depMois(page)).toBe(0);
  // conservée après rechargement
  await page.reload(); await expect(page.locator("#view")).not.toBeEmpty();
  await ops(page);
  const bloc = page.locator("#view .plans");
  await expect(bloc).toContainText("Pneus"); await expect(bloc).toContainText("Prévu le");
  await expect(page.locator("#view .op-sum h2")).toHaveText(/^0/);
  await bloc.locator('.due-ok[data-act="plan-pay"]').click();
  await expect(bloc).toHaveCount(0);
  await expect(page.locator("#tx-list")).toContainText("Pneus");
  expect(await solde(page)).toBe(-30000); expect(await depMois(page)).toBe(30000);
  // payée en avance : elle prend la date du jour
  expect(await page.evaluate(() => allTx()[0].date === today())).toBe(true);
  await page.click("#toast button");
  await expect(bloc).toContainText("Pneus"); expect(await solde(page)).toBe(0);
  sansErreur(page);
});

test("Accueil, calendrier et prévisions l'annoncent", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await saisir(page, "80", "Dentiste", { jours: -2 });
  await saisir(page, "90", "Garage", { jours: 1 });
  await saisir(page, "70", "Cadeau", { jours: 5 });
  await page.evaluate(() => { location.hash = "accueil"; render(); });
  const dues = page.locator("#view .dues");
  await expect(dues).toContainText("Dentiste"); await expect(dues).toContainText("Garage"); await expect(dues).not.toContainText("Cadeau");
  await expect(dues.locator(".due-n")).toHaveText("1 en retard");
  expect(await page.evaluate(() => { const f = forecast(addDays(today(), 10)); return f.end[S.meta.accounts[0].id]; })).toBe(-24000);
  // une dépense en retard payée garde sa date prévue
  await dues.locator('.due-ok[data-act="plan-pay"]').first().click();
  expect(await page.evaluate(() => allTx().map(t => [t.note, t.date === addDays(today(), -2)]))).toEqual([["Dentiste", true]]);
  await page.evaluate(() => { P.opView = "cal"; calDay = addDays(today(), 5); location.hash = "operations"; render(); });
  await expect(page.locator("#view .dues")).toContainText("Cadeau");
  await expect(page.locator("#view .dues")).toContainText("prévisionnelle");
  sansErreur(page);
});

test("modifier : garder prévisionnelle, puis payer depuis la fiche avec le vrai montant", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await saisir(page, "300", "Pneus", { jours: 2 }); await ops(page);
  const ouvrirFiche = async () => { const m = page.locator('#view .plans [data-act="edit-tx"]'); if (!await m.count()) await page.click('#view .plans [data-act="due-x"]'); await m.click(); };
  await ouvrirFiche();
  await expect(page.locator("#f-plan")).toBeChecked();
  await page.fill("#f-amt", "320"); await page.locator('#sheet button[type="submit"]').click();
  expect(await page.evaluate(() => planTx().map(t => t.amt))).toEqual([32000]);
  await ouvrirFiche();
  await page.fill("#f-amt", "315"); await page.click('[data-act="plan-pay-form"]');
  await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => [planTx().length, allTx().length])).toEqual([0, 1]);
  expect(await solde(page)).toBe(-31500);
  sansErreur(page);
});

test("proposée seulement pour une dépense qui ne se répète pas", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.click("#fab");
  await plusOptions(page); await page.check("#f-plan"); await expect(page.locator("#f-rep")).toHaveCount(0);
  await page.uncheck("#f-plan"); await expect(page.locator("#f-rep")).toHaveCount(1);
  await page.locator('label:has(#f-t-rev)').click();
  await expect(page.locator("#f-plan")).toHaveCount(0);
  sansErreur(page);
});

test("répartie : une seule ligne, payée d'un coup ; le compte utilisé ne peut pas être supprimé", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => {
    openTx(null, "dep"); const c = cats("dep"), a = S.meta.accounts[0].id;
    Object.assign(draft, {plan: true, split: true, note: "Courses", parts: [{amtS: "40", cat: c[0].id, acc: a}, {amtS: "60", cat: c[1].id, acc: a}]});
    renderTx(); saveTx();
  });
  expect(await page.evaluate(() => [planTx().length, allTx().length])).toEqual([2, 0]);
  await ops(page);
  await expect(page.locator("#view .plans .due")).toHaveCount(1);
  await expect(page.locator("#view .plans .amt")).toContainText("100,00");
  await page.evaluate(() => { openAcc(S.meta.accounts[0]); });
  await page.click('#sheet [data-act="del-acc"]');
  await expect(page.locator("#f-err")).toContainText("Ce compte est utilisé");
  await page.locator('#sheet [data-act="close"]').first().click();
  await page.click('#view .plans .due-ok');
  expect(await page.evaluate(() => [planTx().length, allTx().length])).toEqual([0, 2]);
  expect(await solde(page)).toBe(-10000);
  sansErreur(page);
});
