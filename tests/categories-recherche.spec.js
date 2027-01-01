// Réglages › Catégories : chercher une catégorie ou une sous-catégorie par son nom.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

const prepare = page => page.evaluate(() => {
  const c = (id, name, parent = "", kind = "dep") => ({ id, name, kind, parent, icon: "📦", color: "#2a78d6" });
  S.meta.categories.unshift(c("k-m", "Ménage"), c("k-s", "Savon zébré", "k-m"), c("k-b", "Balais", "k-m"), c("k-r", "Prime zébrée", "", "rev"));
  putTx({ id: "o1", t: "dep", acc: S.meta.accounts[0].id, cat: "k-s", date: today(), amt: 1000, note: "note o1" });
  touch("meta"); catFold(["k-m"], false); location.hash = "categories"; catKind = "dep"; render();
});
const noms = page => page.locator("#cat-res li[data-cat]").evaluateAll(l => l.map(x => x.dataset.cat));

test("chercher sans accents, dans les sous-catégories même pliées, et dans l'autre type", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  const q = page.locator("#cat-q"), avant = (await noms(page)).length;
  await q.click(); await q.pressSequentially("ZEBRE");
  await expect(q).toBeFocused(); await expect(q).toHaveValue("ZEBRE");
  expect(await noms(page)).toEqual(["k-m", "k-s"]);
  await expect(page.locator("#cat-res .drag, #cat-res .cat-f")).toHaveCount(0);
  await expect(page.locator("#live")).toHaveText("1 résultat");
  // le nom de la catégorie principale montre aussi ses sous-catégories
  await q.fill("menage"); expect(await noms(page)).toEqual(["k-m", "k-b", "k-s"]);
  // l'autre type est proposé
  await q.fill("prime zeb"); await expect(page.locator("#cat-res .empty")).toHaveText("Aucun résultat");
  await page.click('#cat-res [data-act="catkind"]'); expect(await noms(page)).toEqual(["k-r"]); await expect(q).toHaveValue("prime zeb");
  // champ vidé : la liste complète revient, avec son pliage
  await page.click('.seg [data-act="catkind"][data-v="dep"]'); await q.fill("");
  expect((await noms(page)).length).toBe(avant); await expect(page.locator('[data-act="cat-fold"][data-id="k-m"]')).toHaveAttribute("aria-expanded", "false");
  sansErreur(page);
});

test("la recherche reste au retour des opérations, et s'efface en quittant l'écran ou en ajoutant une catégorie", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  const q = page.locator("#cat-q");
  await q.fill("savon"); await q.press("Enter"); await expect(q).not.toBeFocused();
  await page.click('[data-act="cat-ops"][data-id="k-s"]'); await expect(page.locator("#tx-list")).toContainText("note o1");
  await page.click("#hback"); await expect(q).toHaveValue("savon"); expect(await noms(page)).toEqual(["k-m", "k-s"]);
  await page.click('[data-act="new-cat"]'); await page.fill("#f-name", "Jardin"); await page.click('#sheet button[type="submit"]');
  await expect(q).toHaveValue(""); await expect(page.locator("#cat-res li", { hasText: "Jardin" })).toBeVisible();
  await q.fill("savon"); await page.click("#hback"); await page.click('#view a[href="#categories"]'); await expect(q).toHaveValue("");
  sansErreur(page);
});

test("ordre alphabétique, favorites en haut, ici et pendant la saisie ; ordre à la main au choix", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  await page.evaluate(() => { S.meta.categories.push({ id: "k-e", name: "Éveil", kind: "dep", parent: "", icon: "📦", color: "#2a78d6" }); touch("meta"); render(); });
  const tops = () => page.locator("#cat-res ul.cats > li").evaluateAll(l => l.map(x => x.querySelector(".t b").firstChild.textContent.trim()));
  const abc = await tops(); expect(abc).toEqual([...abc].sort((a, b) => a.localeCompare(b, "fr"))); expect(abc).toContain("Éveil");
  // favorite : en haut, retenue, et première dans la liste de la saisie (jamais choisie d'office pour une dépense)
  const etoile = page.locator('[data-act="cat-fav"][data-id="k-m"]');
  await etoile.click(); await expect(etoile).toHaveAttribute("aria-pressed", "true"); await expect(etoile).toBeFocused();
  expect((await tops())[0]).toBe("Ménage");
  await page.evaluate(() => openTx(null, "dep"));
  await expect(page.locator("#f-cat-btn")).toBeVisible(); await expect(page.locator("#f-cat-v")).toHaveCount(0); await page.click("#f-cat-btn");
  await expect(page.locator("#pick [role=option]").first()).toContainText("Ménage"); await page.evaluate(() => closePick(true));
  await page.evaluate(() => closeSheet());
  // ordre à la main : les poignées reviennent, la favorite reste devant
  await page.uncheck("#cat-az"); await expect(page.locator("#cat-res .cat-s")).toHaveCount(0); expect((await tops())[0]).toBe("Ménage"); expect((await tops()).at(-1)).toBe("Éveil");
  await page.locator('.drag[data-drag="k-e"]').press("ArrowUp"); expect((await tops()).at(-2)).toBe("Éveil");
  await page.click('.drag[data-drag="k-e"]'); await page.click('[data-act="mv-cat"][data-v="first"]'); await page.evaluate(() => closeSheet());
  expect((await tops()).slice(0, 2)).toEqual(["Ménage", "Éveil"]);
  await page.locator('.drag[data-drag="k-e"]').press("ArrowUp"); expect((await tops()).slice(0, 2)).toEqual(["Ménage", "Éveil"]);
  // depuis la fiche de la catégorie
  await page.click('[data-act="edit-cat"][data-id="k-m"]'); await expect(page.locator("#f-fav")).toBeChecked(); await page.uncheck("#f-fav"); await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => "fav" in cat("k-m"))).toBe(false);
  await page.check("#cat-az"); expect(await tops()).toEqual(abc);
  sansErreur(page);
});
