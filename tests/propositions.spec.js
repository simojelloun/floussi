// Catégorie proposée d'après les libellés déjà saisis, pendant la saisie et à l'import CSV.
const { test, expect } = require("@playwright/test");
const { ouvrir, compte, sansErreur, nouvelle } = require("./aide");

/** Quelques opérations passées dont l'appli peut apprendre. */
const passe = page => page.evaluate(() => {
  const add = (note, c, n = 1) => { for (let i = 0; i < n; i++) putTx({id: uid() + i, t: "dep", amt: 1000, acc: "a-mad", cat: c, note, date: today()}); };
  add("Marjane Casablanca", "c-alim", 3); add("CARTE 0452 AFRIQUIA RABAT", "c-trans-carb", 2); add("Facture Lydec", "c-fact", 2);
  add("Atlas Voyages", "c-voy"); add("Atlas Voyages", "c-lois"); add("Vrac", "c-div", 3);
});

test("règles : mot du commerce reconnu, rien en cas de doute", async ({ page }) => {
  await ouvrir(page); await passe(page);
  const r = await page.evaluate(() => { const ix = guessIndex("dep"), g = n => guessCat(n, ix); return {
    commerce: g("CARTE 23/12 MARJANE MEKNES 7781"), essence: g("Afriquia"), generique: g("Facture Orange"), ville: g("Pharmazia Casablanca"),
    contraire: g("Marjane Afriquia"), partage: g("Atlas hôtel"), divers: g("Vrac lot 2"), identique: g("vrac"), vide: g(""), revenu: guessCat("Marjane", guessIndex("rev")) }; });
  expect(r).toEqual({ commerce: "c-alim", essence: "c-trans-carb", generique: "", ville: "", contraire: "", partage: "", divers: "", identique: "c-div", vide: "", revenu: "" });
  sansErreur(page);
});

test("saisie : la catégorie suit la note, sauf si on l'a choisie", async ({ page }) => {
  await ouvrir(page); await passe(page);
  await nouvelle(page);
  const btn = page.locator("#f-cat-btn"), val = page.locator("#f-cat-box .fq-h"), avant = await page.evaluate(() => draft.cat);
  await page.fill("#f-note", "Afriquia Agdal");
  await expect(val).toContainText("Carburant"); await expect(val).toContainText("Proposée");
  await expect(page.locator('.ctile[aria-checked="true"]')).toHaveAttribute("aria-label", /proposée d'après vos opérations passées/);
  await page.fill("#f-note", "Inconnu");
  await expect(val).not.toContainText("Proposée"); expect(await page.evaluate(() => draft.cat)).toBe(avant);
  await page.fill("#f-note", "Afriquia Agdal");
  await btn.click(); await page.click('#pick [data-act="pick-back"]');
  await page.locator("#pick [role=option]", { hasText: "Logement" }).first().click();
  await page.fill("#f-note", "Marjane");
  await expect(val).toContainText("Logement"); await expect(val).not.toContainText("Proposée");
  await page.fill("#f-amt", "10"); await compte(page); await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => allTx().find(t => t.note === "Marjane").cat)).toBe("c-log");
  sansErreur(page);
});

test("import CSV : catégories proposées, désactivables, sans remplacer celles du fichier", async ({ page }) => {
  await ouvrir(page); await passe(page);
  await page.evaluate(() => openImport(parseCSV("Date;Libellé;Montant;Catégorie\n02/01/2026;CB MARJANE FES 12;-120,00;\n03/01/2026;Magasin inconnu;-15,00;\n04/01/2026;Marjane;-30,00;Santé")));
  await expect(page.locator("#imp-sum")).toContainText("1 catégorie proposée d'après vos opérations passées");
  await expect(page.locator("#imp-sum li").first()).toContainText("Alimentation");
  const cats = () => page.evaluate(() => computeImport().ready.map(t => t.cat));
  expect(await cats()).toEqual(["c-alim", "c-div", "c-sante"]);
  await page.uncheck("#imp-guess");
  await expect(page.locator("#imp-sum")).not.toContainText("proposée");
  expect(await cats()).toEqual(["c-div", "c-div", "c-sante"]);
  await page.check("#imp-guess"); await page.click("#imp-go");
  await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => allTx().find(t => t.note === "CB MARJANE FES 12"))).toMatchObject({ t: "dep", amt: 12000, cat: "c-alim" });
  sansErreur(page);
});

test("import en arabe : une ligne inconnue va dans « Divers »", async ({ page }) => {
  await ouvrir(page, "ar");
  expect(await page.evaluate(() => { openImport(parseCSV("Date;Libellé;Montant\n03/01/2026;Magasin inconnu;-15,00")); return computeImport().ready[0].cat; })).toBe("c-div");
  sansErreur(page);
});
