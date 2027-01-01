// Opérations récurrentes : rien n'est compté tant que l'échéance n'est pas marquée payée ; calendrier.
const { test, expect } = require("@playwright/test");
const { ouvrir, choisir, plusOptions, toast, sansErreur, categorie, compte, nouvelle } = require("./aide");

async function creerFacture(page, note = "Facture eau") {
  await nouvelle(page);
  await page.fill("#f-amt", "300"); await compte(page);
  await page.fill("#f-note", note);
  await plusOptions(page);
  await choisir(page, "f-rep", "Chaque mois");
  await page.uncheck("#f-paid");
  await page.click('#sheet button[type="submit"]');
}

test("une récurrence non payée n'enregistre pas de dépense", async ({ page }) => {
  await ouvrir(page);
  await creerFacture(page);
  expect(await toast(page)).toContain("Payée");
  expect(await page.evaluate(() => allTx().some(t => t.note === "Facture eau"))).toBe(false);
  expect(await page.evaluate(() => pendingRecs().some(x => x.r.note === "Facture eau"))).toBe(true);
  sansErreur(page);
});

test("marquer payée depuis l'Accueil, puis annuler", async ({ page }) => {
  await ouvrir(page);
  await creerFacture(page);
  await page.evaluate(() => { location.hash = "accueil"; });
  const n = () => page.evaluate(() => allTx().filter(t => t.note === "Facture eau").length);
  await page.locator('[data-act="rec-ok"]', { hasText: "Marquer payée" }).first().click();
  expect(await n()).toBe(1);
  await page.click("#toast-undo");
  expect(await n()).toBe(0);
  sansErreur(page);
});

test("calendrier : points, payée puis impayée", async ({ page }) => {
  await ouvrir(page);
  await creerFacture(page);
  await page.evaluate(() => { location.hash = "operations"; });
  await page.click('[data-act="op-view"][data-v="cal"]');
  const auj = await page.evaluate(() => today());
  const jour = page.locator(`.mc-d[data-d="${auj}"]`);
  // un point « à payer » (dépense) ; les données d'exemple peuvent ajouter un point « à recevoir » le même jour
  await expect(jour.locator(".dt.due.dep")).toHaveCount(1);
  await expect(jour).toHaveAttribute("aria-label", /échéances? à payer/);
  const ligne = page.locator("#view li", { hasText: "Facture eau" });
  await ligne.locator('[data-act="rec-pay"]').click();
  expect(await page.evaluate(() => allTx().some(t => t.note === "Facture eau"))).toBe(true);
  await page.locator("#view li", { hasText: "Facture eau" }).locator('[data-act="rec-unpay"]').click();
  expect(await page.evaluate(() => allTx().some(t => t.note === "Facture eau"))).toBe(false);
  // navigation au clavier dans le calendrier
  await page.focus(".mc-d.sel");
  await page.keyboard.press("ArrowLeft");
  expect(await page.evaluate(() => calDay)).toBe(await page.evaluate(() => addDays(today(), -1)));
  sansErreur(page);
});

test("marquer impayée depuis la fiche d'une opération payée", async ({ page }) => {
  await ouvrir(page);
  const id = await page.evaluate(() => allTx().find(t => t.rec && recDateOf(t)).id);
  await page.evaluate(id => openTx(allTx().find(t => t.id === id)), id);
  await page.click('.paid-box [data-act="rec-unpay"]');
  await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(id => allTx().some(t => t.id === id), id)).toBe(false);
  sansErreur(page);
});

test("mode prélèvement automatique : l'échéance passée est enregistrée seule", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "recurrentes"; });
  await page.click('[data-act="new-rec"]');
  await page.fill("#f-amt", "99");
  await page.fill("#f-note", "Assurance auto"); await categorie(page);
  await page.click("label:has(#f-mode-auto)");
  await page.evaluate(() => { const i = document.getElementById("f-date"); i.value = addDays(today(), -40); });
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => allTx().filter(t => t.note === "Assurance auto").length)).toBeGreaterThanOrEqual(2);
  sansErreur(page);
});

test("filtrer les récurrences par compte", async ({ page }) => {
  await ouvrir(page);
  // salle de sport (a-mad) et cours (a-esp) viennent de l'exemple ; on ajoute un virement a-mad vers a-ep et une facture à payer sur a-esp
  await page.evaluate(() => {
    const d = addDays(today(), -2), b = {unit: "m", every: 1, start: d, end: "", k: 0, mode: "manual", paused: false};
    S.meta.recurring.push({...b, id: "rc-vir", t: "vir", amt: 50000, acc: "a-mad", to: "a-ep", cat: "", note: "Vers épargne"}, {...b, id: "rc-eau", t: "dep", amt: 20000, acc: "a-esp", cat: "c-lois-sport", note: "Facture eau"});
    location.hash = "recurrentes";
  });
  const lignes = page.locator('#view [data-act="edit-rec"].row'), aPayer = page.locator("#view .dues");
  const compte = id => page.evaluate(id => acc(id).name, id);
  await expect(lignes).toHaveCount(4);
  // seuls les comptes qui ont une récurrence sont proposés
  expect(await page.locator("#rec-acc option").evaluateAll(l => l.map(o => o.value).sort())).toEqual(["", "a-ep", "a-esp", "a-mad"]);

  await choisir(page, "rec-acc", await compte("a-esp"));
  await expect(lignes).toHaveCount(2);
  await expect(page.locator("#view .rec-h h2")).toHaveText("2 récurrences");
  await expect(aPayer).toContainText("Facture eau");
  await expect(aPayer).not.toContainText("Vers épargne");

  // une nouvelle récurrence part du compte affiché
  await page.click('[data-act="new-rec"]');
  await expect(page.locator("#f-acc")).toHaveValue("a-esp");
  await page.keyboard.press("Escape");

  // le virement se trouve aussi sous le compte qui reçoit
  await choisir(page, "rec-acc", await compte("a-ep"));
  await expect(lignes).toHaveCount(1);
  await expect(lignes).toContainText("Vers épargne");

  // plus de récurrence sur ce compte : le filtre retombe sur « Tous les comptes »
  await page.evaluate(() => { S.meta.recurring = S.meta.recurring.filter(r => r.id !== "rc-vir"); render(); });
  await expect(lignes).toHaveCount(3);
  await expect(page.locator("#rec-acc")).toHaveValue("");

  // un seul compte utilisé : pas de filtre
  await page.evaluate(() => { S.meta.recurring = S.meta.recurring.filter(r => r.acc === "a-mad"); render(); });
  await expect(lignes).toHaveCount(1);
  await expect(page.locator("#rec-acc")).toHaveCount(0);
  sansErreur(page);
});

test("total des récurrences, ramené au mois et selon le compte choisi", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => {
    const b = {unit: "m", every: 1, start: today(), end: "", k: 0, mode: "manual", paused: false, cat: "c-lois-sport", t: "dep"};
    // exemple : salle de sport 300 DH par mois (a-mad), cours +1 200 DH par mois (a-esp)
    S.meta.recurring.push({...b, id: "an", amt: 120000, acc: "a-mad", unit: "y", note: "Assurance"},      // 100 par mois
      {...b, id: "tri", amt: 30000, acc: "a-mad", every: 3, note: "Eau"},                                  // 100 par mois
      {...b, id: "pause", amt: 999900, acc: "a-mad", paused: true, note: "En pause"},
      {...b, id: "fini", amt: 888800, acc: "a-mad", start: addDays(today(), -90), end: addDays(today(), -30), note: "Finie"},
      {...b, id: "vir", t: "vir", amt: 777700, acc: "a-mad", to: "a-ep", cat: "", note: "Épargne"});
    location.hash = "recurrentes";
  });
  const tot = page.locator("#rec-tot"), lu = () => page.evaluate(() => { const x = recTotals(recList()); return [x.dep, x.rev, x.cur]; });
  expect(await lu()).toEqual([50000, 120000, "MAD"]);
  const det = page.locator("#rec-det"), notes = page.locator("#rec-notes");
  await expect(det).toContainText("−500,00");
  await expect(det).toContainText("+1 200,00".replace(" ", await page.evaluate(() => fmtN(120000, "MAD")[1])));
  await expect(tot).toContainText("+700,00");
  await expect(notes).toContainText("Les virements ne sont pas comptés.");

  await choisir(page, "rec-acc", await page.evaluate(() => acc("a-esp").name));
  expect(await lu()).toEqual([0, 120000, "MAD"]);
  await expect(tot).toContainText("+1");
  await expect(det).toHaveCount(0);
  await expect(notes).toHaveCount(0);

  // que des virements sur ce compte : pas de total
  await choisir(page, "rec-acc", await page.evaluate(() => acc("a-ep").name));
  await expect(tot).toHaveCount(0);

  // chaque semaine : 52,18 semaines par an ; compte en euros seul : total en euros ; avec les autres : converti
  await page.evaluate(() => { S.meta.recurring.push({id: "eur", t: "dep", amt: 1200, acc: "a-eur", cat: "c-lois-sport", note: "Marché", unit: "w", every: 1, start: today(), end: "", k: 0, mode: "manual", paused: false}); recAcc = "a-eur"; render(); });
  expect(await lu()).toEqual([5218, 0, "EUR"]);
  await page.evaluate(() => { recAcc = ""; render(); });
  expect((await lu())[0]).toBe(await page.evaluate(() => Math.round(50000 + conv(1200, "EUR", "MAD") * 365.25 / 84)));
  await expect(notes).toContainText("Montants convertis en");
  sansErreur(page);
});
