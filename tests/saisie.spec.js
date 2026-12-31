// Saisie d'opérations : catégories et sous-catégories, compte, modèles, suggestions, étiquettes, photo, alerte de budget.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, choisir, toast, sansErreur, PNG, categorie, compte } = require("./aide");

test("ajouter une dépense dans une sous-catégorie", async ({ page }) => {
  await ouvrir(page);
  const avant = await page.evaluate(() => allTx().length);
  await page.click("#fab");
  await page.fill("#f-amt", "85,50");
  await page.click("#f-cat-btn");
  await page.click('#pick [data-v="c-alim"]');                       // sous-menu Alimentation
  await page.locator("#pick [role=option]", { hasText: "Restaurant" }).click();
  await expect(page.locator("#f-cat-btn")).toContainText("Restaurant");
  await expect(page.locator("#f-cat-btn")).toBeFocused();
  await page.fill("#f-note", "Déjeuner"); await compte(page);
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#wrap")).toBeHidden();
  const t = await page.evaluate(() => allTx().find(t => t.note === "Déjeuner"));
  expect(t).toMatchObject({ t: "dep", amt: 8550, cat: "c-alim-rest", date: await page.evaluate(() => today()) });
  expect(await page.evaluate(() => allTx().length)).toBe(avant + 1);
  sansErreur(page);
});

test("montant obligatoire : message d'erreur et focus", async ({ page }) => {
  await ouvrir(page);
  await page.click("#fab");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).not.toBeEmpty();
  await expect(page.locator("#f-amt")).toBeFocused();
  sansErreur(page);
});

test("dépense : aucune catégorie au départ, et impossible d'enregistrer sans en choisir une", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.click("#fab");
  const btn = page.locator("#f-cat-btn"), envoyer = () => page.click('#sheet button[type="submit"]');
  await expect(btn).toContainText("Choisir"); await expect(btn).toHaveAttribute("aria-label", "Catégorie : Choisir");
  await page.fill("#f-amt", "30"); await envoyer();
  await expect(page.locator("#f-err")).toHaveText("Choisissez une catégorie."); await expect(btn).toBeFocused();
  await expect(btn).toHaveAttribute("aria-invalid", "true");
  expect(await page.evaluate(() => allTx().length)).toBe(0);
  // ni modèle sans catégorie
  await page.evaluate(() => saveTemplate()); expect(await page.evaluate(() => TPL().length)).toBe(0);
  // la ligne vide n'est pas proposée ; le choix efface l'erreur
  await btn.click(); await expect(page.locator("#pick [role=option]", { hasText: "Choisir" })).toHaveCount(0);
  await page.locator("#pick [role=option]", { hasText: "Santé" }).first().click();
  if (await page.locator('#pick [data-act="pick-back"]').count()) await page.locator("#pick [role=option]").first().click();
  await expect(btn).toContainText("Santé"); await expect(page.locator("#f-err")).toBeEmpty();
  // changer de type redemande le choix, pour un revenu comme pour une dépense
  await page.locator("label:has(#f-t-rev)").click(); await expect(btn).toContainText("Choisir"); await envoyer(); await expect(page.locator("#f-err")).toHaveText("Choisissez une catégorie.");
  await page.locator("label:has(#f-t-dep)").click(); await expect(btn).toContainText("Choisir");
  await categorie(page, "c-sante"); await envoyer(); await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => allTx().map(t => t.cat))).toEqual(["c-sante"]);
  sansErreur(page);
});

test("dépense récurrente ou répartie : catégorie obligatoire aussi", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => openRec()); await page.fill("#f-amt", "10"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toHaveText("Choisissez une catégorie.");
  await page.evaluate(() => closeSheet());
  await page.click("#fab"); await page.evaluate(() => { document.getElementById("f-more").open = true; }); await page.check("#f-split");
  await page.fill("#p-amt-0", "60"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toHaveText("Choisissez une catégorie."); await expect(page.locator("#p-cat-0-pk")).toBeFocused();
  await page.click("#p-cat-0-pk"); await page.locator("#pick [role=option]", { hasText: "Divers" }).first().click();
  await expect(page.locator("#f-err")).toBeEmpty(); await compte(page, "a-mad", "p-acc-0"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#wrap")).toBeHidden(); expect(await page.evaluate(() => allTx().map(t => t.cat))).toEqual(["c-div"]);
  sansErreur(page);
});

test("budget et suppression d'une catégorie : rien de choisi d'office non plus", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const envoyer = () => page.click('#sheet button[type="submit"]');
  await page.evaluate(() => openBudget()); await expect(page.locator("#f-cat-pk")).toHaveText("Choisir");
  await page.fill("#f-lim", "100"); await envoyer(); await expect(page.locator("#f-err")).toHaveText("Choisissez une catégorie.");
  expect(await page.evaluate(() => S.meta.budgets.length)).toBe(0);
  await page.click("#f-cat-pk"); await expect(page.locator("#pick [role=option]", { hasText: "Choisir" })).toHaveCount(0);
  await page.locator("#pick [role=option]", { hasText: "Toutes les dépenses" }).click(); await envoyer();
  expect(await page.evaluate(() => S.meta.budgets.map(b => b.cat))).toEqual([""]);
  await page.evaluate(() => { openTx(null, "dep"); }); await page.fill("#f-amt", "5"); await categorie(page, "c-sante"); await envoyer();
  await page.evaluate(() => openCatDelete(cat("c-sante"))); await expect(page.locator("#f-target-pk")).toHaveText("Choisir");
  await envoyer(); await expect(page.locator("#f-err")).toHaveText("Choisissez une autre catégorie."); expect(await page.evaluate(() => !!cat("c-sante"))).toBe(true);
  await page.evaluate(() => { const s = document.getElementById("f-target"); s.value = "c-div"; }); await envoyer();
  expect(await page.evaluate(() => [!!cat("c-sante"), allTx()[0].cat])).toEqual([false, "c-div"]);
  sansErreur(page);
});

test("virement entre deux devises", async ({ page }) => {
  await ouvrir(page);
  await page.click("#fab");
  await page.click("label:has(#f-t-vir)");
  await page.fill("#f-amt", "1000");
  const eur = await page.evaluate(() => S.meta.accounts.find(a => a.cur === "EUR").name);
  await choisir(page, "f-to", eur);
  await expect(page.locator("#f-amt-to")).toBeVisible();
  await page.click('#sheet button[type="submit"]');
  const t = await page.evaluate(() => allTx().filter(t => t.t === "vir").sort((a, b) => b.id.localeCompare(a.id))[0]);
  expect(t.amt).toBe(100000); expect(t.amtTo).toBeGreaterThan(0);
  sansErreur(page);
});

test("modèle, suggestion de libellé, étiquettes et photo", async ({ page }) => {
  await ouvrir(page);
  const note = await page.evaluate(() => allTx().find(t => t.t === "dep" && t.note).note);
  await page.click("#fab");
  await page.fill("#f-note", note.slice(0, 3));
  await expect(page.locator("#f-sug button").first()).toBeVisible();
  await page.locator("#f-sug button").first().click();
  await expect(page.locator("#f-amt")).not.toHaveValue("");
  await page.evaluate(() => { document.getElementById("f-more").open = true; });
  await page.fill("#f-tags", "Voyage été, Famille");
  await page.setInputFiles("#f-photo", { name: "ticket.png", mimeType: "image/png", buffer: PNG });
  await expect(page.locator("#ph-box img")).toBeVisible();
  await page.click("#f-tpl");
  expect(await page.evaluate(() => TPL().length)).toBe(1);
  await page.click('#sheet button[type="submit"]');
  const t = await page.evaluate(() => { const t = allTx().find(t => (t.tags || []).includes("Famille")); return t && { tags: t.tags, ph: t.ph, photo: !!PHOTOS[t.grp || t.id] }; });
  expect(t).toEqual({ tags: ["Voyage été", "Famille"], ph: 1, photo: true });
  // le modèle apparaît sur l'Accueil et pré-remplit le formulaire
  await page.evaluate(() => { location.hash = "accueil"; });
  await page.locator('[data-act="tpl-new"]').first().click();
  await expect(page.locator("#f-tags")).toHaveValue("Voyage été, Famille");
  sansErreur(page);
});

test("alerte quand un budget est dépassé", async ({ page }) => {
  await ouvrir(page);
  const b = await page.evaluate(() => S.meta.budgets[0]);
  await page.click("#fab");
  await page.evaluate(c => { const s = document.getElementById("f-cat"); s.value = c; s.dispatchEvent(new Event("change", { bubbles: true })); }, b.cat);
  await page.fill("#f-amt", String(b.limit / 100)); await compte(page);
  await page.click('#sheet button[type="submit"]');
  expect(await toast(page)).toContain("⚠");
  sansErreur(page);
});

test("répartir une dépense sur deux lignes", async ({ page }) => {
  await ouvrir(page);
  await page.click("#fab");
  await page.evaluate(() => { document.getElementById("f-more").open = true; });
  await page.check("#f-split");
  await page.fill("#p-amt-0", "60"); await categorie(page, "c-alim", "p-cat-0");
  await page.click('[data-act="part-add"]');
  await page.fill("#p-amt-1", "40");
  await page.fill("#f-note", "Courses partagées");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#wrap")).toBeHidden();
  const g = await page.evaluate(() => allTx().filter(t => t.note === "Courses partagées").map(t => t.amt).sort());
  expect(g).toEqual([4000, 6000]);
  sansErreur(page);
});

test("dépense : compte vide au départ et obligatoire ; revenu et virement gardent le premier compte", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const cpt = page.locator("#f-acc-pk"), envoyer = () => page.click('#sheet button[type="submit"]'), type = t => page.locator(`label:has(#f-t-${t})`).click();
  const premier = await page.evaluate(() => accSorted()[0].name);
  await page.click("#fab"); await expect(cpt).toHaveText("Choisir"); await expect(page.locator(".amt-cur")).toBeEmpty();
  await page.fill("#f-amt", "10"); await page.evaluate(() => { const s = document.getElementById("f-cat"); s.value = "c-sante"; s.dispatchEvent(new Event("change", {bubbles: true})); });
  await envoyer(); await expect(page.locator("#f-err")).toHaveText("Choisissez un compte."); await expect(cpt).toBeFocused();
  expect(await page.evaluate(() => allTx().length)).toBe(0);
  // le compte mis d'office pour un revenu ne reste pas en revenant à une dépense
  await type("rev"); await expect(cpt).toContainText(premier); await type("dep"); await expect(cpt).toHaveText("Choisir");
  await type("vir"); await expect(cpt).toContainText(premier); await type("dep"); await expect(cpt).toHaveText("Choisir");
  // « Choisir » n'est pas proposé dans la liste ; un compte choisi reste quand on change de type
  await cpt.click(); await expect(page.locator("#pick [role=option]", { hasText: "Choisir" })).toHaveCount(0);
  await page.locator("#pick [role=option]", { hasText: "Compte courant Maroc" }).first().click(); await expect(page.locator("#f-err")).toBeEmpty();
  await type("rev"); await type("dep"); await expect(cpt).toContainText("Compte courant Maroc");
  await page.evaluate(() => { const s = document.getElementById("f-cat"); s.value = "c-sante"; s.dispatchEvent(new Event("change", {bubbles: true})); });
  await envoyer(); await expect(page.locator("#wrap")).toBeHidden(); expect(await page.evaluate(() => allTx().map(t => t.acc))).toEqual(["a-mad"]);
  sansErreur(page);
});

test("dépense récurrente, répartie, dictée ou modèle : compte obligatoire aussi", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const envoyer = () => page.click('#sheet button[type="submit"]'), cat = (id, l) => page.evaluate(([id, l]) => { const s = document.getElementById(l); s.value = id; s.dispatchEvent(new Event("change", {bubbles: true})); }, [id, l]);
  await page.evaluate(() => openRec()); await page.fill("#f-amt", "10"); await cat("c-sante", "f-cat"); await envoyer();
  await expect(page.locator("#f-err")).toHaveText("Choisissez un compte."); await page.evaluate(() => closeSheet());
  await page.click("#fab"); await page.evaluate(() => { document.getElementById("f-more").open = true; }); await page.fill("#f-amt", "60"); await cat("c-sante", "f-cat");
  await page.click("#f-tpl"); await expect(page.locator("#f-err")).toHaveText("Choisissez un compte.");
  await page.check("#f-split"); await envoyer(); await expect(page.locator("#f-err")).toHaveText("Choisissez un compte."); await expect(page.locator("#p-acc-0-pk")).toBeFocused();
  await page.evaluate(() => closeSheet());
  await page.click("#fab"); await page.click("#f-dit-b"); await page.fill("#f-dit", "45 dirhams de taxi hier"); await page.keyboard.press("Enter");
  await expect(page.locator("#f-dit-h")).toHaveText("Rempli. Il manque le compte."); await expect(page.locator("#f-acc-pk")).toBeFocused();
  expect(await page.evaluate(() => [allTx().length, TPL().length, S.meta.recurring.length])).toEqual([0, 0, 0]);
  sansErreur(page);
});
