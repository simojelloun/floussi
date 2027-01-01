// Chaque écran s'affiche sans erreur, dans les trois langues, en clair et en sombre.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur, nouvelle } = require("./aide");

for (const lang of ["fr", "en", "es", "ar"]) {
  test(`tous les écrans s'affichent (${lang})`, async ({ page }) => {
    await ouvrir(page, lang);
    const ecrans = await page.evaluate(() => Object.keys(VIEWS));
    expect(ecrans.length).toBeGreaterThan(10);
    for (const e of ecrans) {
      await page.evaluate(e => { location.hash = e; }, e);
      await expect(page.locator("#view"), `écran ${e}`).not.toBeEmpty();
    }
    await page.evaluate(() => { P.opView = "cal"; location.hash = "operations"; render(); });
    await expect(page.locator(".mc-d").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dir)).toBe(lang === "ar" ? "rtl" : "ltr");
    sansErreur(page);
  });
}

test("mode sombre et style verre liquide", async ({ page }) => {
  await ouvrir(page, "fr", { mode: "dark", style: "glass" });
  for (const e of ["accueil", "operations", "stats", "reglages"]) { await page.evaluate(e => { location.hash = e; }, e); await expect(page.locator("#view")).not.toBeEmpty(); }
  // le bouton + n'est pas affiché dans les Réglages ni les Statistiques
  await expect(page.locator("#fab")).toBeHidden();
  await page.evaluate(() => { location.hash = "accueil"; });
  await nouvelle(page); await expect(page.locator("#f-amt")).toBeVisible();
  sansErreur(page);
});

test("les fenêtres s'ouvrent et se ferment au clavier", async ({ page }) => {
  await ouvrir(page);
  await nouvelle(page);
  await expect(page.locator("#f-amt")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#wrap")).toBeHidden();
  sansErreur(page);
});

test("style Majorelle : se choisit dans Apparence et revient au classique", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "apparence"; });
  await page.locator('label:has(#pstyle-fissa)').click();
  await expect(page.locator("html")).toHaveAttribute("data-style", "fissa");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("carnet-prefs")).style)).toBe("fissa");
  for (const e of ["accueil", "operations", "stats"]) { await page.evaluate(e => { location.hash = e; }, e); await expect(page.locator("#view")).not.toBeEmpty(); }
  await page.evaluate(() => { location.hash = "accueil"; });
  await expect(page.locator(".ledger.fis .big").first()).toBeVisible();
  await page.click('.fis-act [data-k="rev"]');
  await expect(page.locator("#f-amt")).toBeVisible();
  await page.keyboard.press("Escape");
  // clic sur une devise du bandeau : opérations du compte (choix du compte s'il y en a plusieurs)
  await page.locator(".fis-col").last().click();
  if (await page.locator("#wrap").isVisible()) await page.locator('#sheet [data-act="acc-ops"]').first().click();
  await expect(page).toHaveURL(/#operations/);
  expect(await page.evaluate(() => !!opAcc && !!acc(opAcc))).toBe(true);
  await page.evaluate(() => { location.hash = "stats"; });
  await expect(page.locator(".fis-save")).toBeVisible();
  await page.evaluate(() => { location.hash = "apparence"; });
  await page.locator('label:has(#pstyle-classic)').click();
  await expect(page.locator("html")).not.toHaveAttribute("data-style", /./);
  sansErreur(page);
});

test("style Majorelle : ses couleurs se choisissent à part de celles du style classique", async ({ page }) => {
  await ouvrir(page, "fr", { style: "fissa", accent: "ocean" });
  await page.evaluate(() => { location.hash = "apparence"; });
  await expect(page.locator("#paccent-majorelle")).toBeChecked();
  await page.locator('label:has(#paccent-jaune)').click();
  expect(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("carnet-prefs")); return [p.fAccent, p.accent, getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()]; })).toEqual(["jaune", "ocean", "#8F6B00"]);
  await page.locator('label:has(#pstyle-classic)').click();
  await expect(page.locator("#paccent-ocean")).toBeChecked();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe("#1D5FA6");
  sansErreur(page);
});

test("le bouton + s'efface quand on descend dans la page et revient quand on remonte", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "operations"; });
  const fab = page.locator("#fab");
  await expect(fab).not.toHaveClass(/away/);
  await page.evaluate(() => { document.querySelector("#view").scrollTop = 300; });
  await expect(fab).toHaveClass(/away/);
  await page.evaluate(() => { document.querySelector("#view").scrollTop = 200; });
  await expect(fab).not.toHaveClass(/away/);
  // les revenus sont en vert dans les listes, comme dans la saisie et le calendrier
  const c = await page.evaluate(() => { const g = e => getComputedStyle(e).color, p = document.createElement("i"); p.style.color = "var(--pos)"; document.body.append(p); return [g(document.querySelector("#tx-list .amt.rev")), g(p)]; });
  expect(c[0]).toBe(c[1]);
  sansErreur(page);
});

for (const mode of ["light", "dark"]) test(`style Ramadan (${mode}) : se choisit dans Apparence, avec ses propres couleurs`, async ({ page }) => {
  await ouvrir(page, "fr", { accent: "prune", mode });
  await page.evaluate(() => { location.hash = "apparence"; });
  await expect(page.locator("#accent-fs")).toBeVisible();
  await page.locator('label:has(#pstyle-ramadan)').click();
  await expect(page.locator("html")).toHaveAttribute("data-style", "ramadan");
  await expect(page.locator("#accent-fs")).toBeHidden();
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  expect(await accent()).toBe(mode === "dark" ? "#E9B95A" : "#0F5F6B");
  // le paysage du bandeau se charge vraiment (un SVG mal formé laisserait un vide)
  expect(await page.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false); i.src = "css/ramadan.svg"; }))).toBe(true);
  for (const e of ["accueil", "operations", "stats", "annee"]) { await page.evaluate(e => { location.hash = e; }, e); await expect(page.locator("#view")).not.toBeEmpty(); }
  await page.evaluate(() => { location.hash = "apparence"; });
  await page.locator('label:has(#pstyle-classic)').click();
  await expect(page.locator("#accent-fs")).toBeVisible();
  await expect(page.locator("#paccent-prune")).toBeChecked();
  expect(await accent()).toBe(mode === "dark" ? "#B699E8" : "#6A3D9E");
  sansErreur(page);
});

test("style Ramadan : réservé à Premium", async ({ page }) => {
  await ouvrir(page, "fr", { style: "ramadan", wp: "" });
  await expect(page.locator("html")).not.toHaveAttribute("data-style", /./);
  await page.evaluate(() => { location.hash = "apparence"; });
  await expect(page.locator("#pstyle-ramadan")).toBeDisabled();
  sansErreur(page);
});
