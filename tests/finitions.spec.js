// Finitions d'interface : sélecteurs ancrés en bas, message d'annulation, champs du code, montants en arabe, zones tactiles.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur, nouvelle } = require("./aide");

test("un sélecteur s'ouvre collé au bas de l'écran, pas au milieu", async ({ page }) => {
  await ouvrir(page);
  await nouvelle(page); await page.click("#f-cat-btn");
  await expect(page.locator("#pick .pk")).toBeVisible();
  // (on laisse finir l'animation d'ouverture)
  await expect.poll(() => page.evaluate(() => { const b = document.querySelector("#pick .pk").getBoundingClientRect(); return Math.round(innerHeight - b.bottom) + "/" + Math.round(b.left); })).toBe("0/0");
  sansErreur(page);
});

test("le message d'annulation utilise la largeur de l'écran", async ({ page }) => {
  await ouvrir(page);
  await page.locator(".due-ok").first().click();
  const t = page.locator("#toast"); await expect(t).toBeVisible();
  const r = await t.evaluate(e => { const b = e.getBoundingClientRect(); return {w: b.width, g: b.left, d: innerWidth - b.right, h: b.height}; });
  expect(r.w).toBeGreaterThan(280); expect(r.g).toBeGreaterThanOrEqual(16); expect(r.d).toBeGreaterThanOrEqual(16);
  expect(r.h).toBeLessThan(70); // deux lignes au plus, au lieu de cinq
  await expect(page.locator("#toast-undo")).toBeVisible();
  sansErreur(page);
});

test("les champs du code de verrouillage ont le style des autres champs", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "verrouillage"; });
  await page.locator("#view .btn").first().click();
  const s = await page.locator('#sheet input[type="password"]').first().evaluate(e => { const c = getComputedStyle(e); return {r: parseFloat(c.borderRadius), h: e.getBoundingClientRect().height}; });
  expect(s.r).toBeGreaterThan(8); expect(s.h).toBeGreaterThanOrEqual(44);
  sansErreur(page);
});

test("en arabe, chaque montant d'une phrase reste groupé avec sa devise", async ({ page }) => {
  await ouvrir(page, "ar");
  await page.evaluate(() => { location.hash = "budgets"; });
  const l = page.locator('#view [data-act="edit-budget"] > small').first();
  await expect(l.locator("bdi.num")).toHaveCount(3); // dépensé, plafond, pourcentage
  // la phrase suit le sens de l'arabe : le montant dépensé (premier dans le texte) est à droite du plafond
  const x = await l.locator(".phr").first().evaluate(e => [...e.querySelectorAll("bdi")].map(b => b.getBoundingClientRect().left));
  expect(x[0]).toBeGreaterThan(x[1]);
  await page.evaluate(() => { location.hash = "prets"; });
  await expect(page.locator('#view [data-act="loan"] small bdi.num').first()).toBeVisible();
  sansErreur(page);
});

test("bilan : les tuiles tiennent dans leur cadre", async ({ page }) => {
  for (const lang of ["fr", "es"]) {
    await ouvrir(page, lang);
    await page.evaluate(() => { location.hash = "bilan"; });
    await expect(page.locator("#view .tiles .tile")).toHaveCount(3);
    const deb = await page.evaluate(() => [...document.querySelectorAll("#view .tiles .tile *:not(.sr)")].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0).length);
    expect(deb, lang).toBe(0);
  }
  sansErreur(page);
});

test("les petits liens et boutons se touchent sur 44 px de haut", async ({ page }) => {
  await ouvrir(page);
  // 8 px au-dessus et en dessous du lien « Gérer les comptes », on touche encore le lien
  const hit = await page.evaluate(() => { const e = document.querySelector('#view .sec-h a[href="#comptes"]'); e.scrollIntoView({block: "center"}); const r = e.getBoundingClientRect(), x = r.x + r.width / 2;
    return [document.elementFromPoint(x, r.y - 8), document.elementFromPoint(x, r.bottom + 8)].map(t => t === e); });
  expect(hit).toEqual([true, true]);
  await page.evaluate(() => { location.hash = "apparence"; });
  const h = await page.locator("#view .seg label > span").first().evaluate(e => e.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(39.5);
  sansErreur(page);
});

test("l'écran Comptes montre le solde de chaque compte, sans le solde de départ, qui reste dans la fiche du compte", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "comptes"; });
  const li = page.locator(".accs li"); await expect(li.first()).toBeVisible();
  await expect(li.first().locator(".amt")).not.toBeEmpty();
  await expect(page.locator(".accs")).not.toContainText("Solde de départ");
  for (const b of await li.locator(".row").all()) expect(await b.getAttribute("aria-label")).not.toContain("solde de départ");
  // le montant est sur la même ligne que le nom, à droite
  const p = await li.first().locator(".row").evaluate(e => { const n = e.querySelector(".t").getBoundingClientRect(), m = e.querySelector(".amt").getBoundingClientRect(); return {ecart: Math.abs((n.top + n.bottom) / 2 - (m.top + m.bottom) / 2), apres: m.left >= n.right}; });
  expect(p.ecart).toBeLessThan(4); expect(p.apres).toBe(true);
  await li.first().locator(".row").click();
  await expect(page.locator("#f-init")).toBeVisible();
  sansErreur(page);
});

test("icônes des catégories en couleur franche : fond de la couleur, dessin blanc (foncé sur le jaune)", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "categories"; });
  const lire = id => page.evaluate(id => { const c = cat(id), t = document.createElement("div"); t.innerHTML = chipHtml(c); document.getElementById("view").appendChild(t);
    const el = t.firstChild, cs = getComputedStyle(el), r = {bg: cs.backgroundImage, ink: cs.color, cc: el.style.getPropertyValue("--cc")}; t.remove(); return r; }, id);
  const alim = await lire("c-alim"), fact = await lire("c-fact");
  expect(alim.cc).toBe(await page.evaluate(() => cat("c-alim").color));
  expect(alim.bg).toContain("gradient");
  expect(alim.ink).toBe("rgb(255, 255, 255)");
  expect(fact.ink).not.toBe("rgb(255, 255, 255)"); // jaune : le blanc ne se lirait pas
  // une couleur qui n'est pas un code « #rrggbb » ne casse rien
  expect(await page.evaluate(() => [chipInk("var(--accent)"), chipInk(""), chipInk("#ffffff"), chipInk("#000000")])).toEqual(["", "", ";--ci:#2b2410", ""]);
  // les budgets par catégorie portent l'icône de leur catégorie
  await page.evaluate(() => { location.hash = "budgets"; });
  await expect(page.locator(".budget .h b .chip.ic").first()).toBeVisible();
  sansErreur(page);
});
