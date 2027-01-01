// Tutoriel : s'ouvre au premier lancement, se passe, et ne se ferme pas quand on touche ailleurs.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur, nouvelle } = require("./aide");
const carte = page => page.locator("#tuto .tuto-c");

test("premier lancement : toucher ailleurs ne ferme rien, « Passer » ferme pour de bon", async ({ page }) => {
  await ouvrir(page, "fr", { tuto: 0 });
  await expect(carte(page)).toContainText("Bienvenue");
  await page.locator('#tuto [data-act="tuto-go"]').click();
  await expect(carte(page)).toContainText("Votre solde");
  const { width: w, height: h } = page.viewportSize();
  // coins, bandeau éclairé, bouton +, onglets, texte de la carte : l'étape reste affichée et la page dessous ne réagit pas
  for (const [x, y] of [[3, 3], [w - 3, 3], [3, h - 3], [w - 45, h - 125], [w / 2, h - 40], [w / 2, 160], [w / 2, h / 2]]) await page.mouse.click(x, y);
  const t = await page.locator("#tuto-t").boundingBox(); await page.mouse.click(t.x + 5, t.y + 5);
  await expect(carte(page)).toContainText("Votre solde");
  await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => tab)).toBe("accueil");
  await page.click('#tuto [data-act="tuto-end"]');
  await expect(page.locator("#tuto")).toBeHidden();
  await nouvelle(page); await expect(page.locator("#f-amt")).toBeVisible();
  await page.reload(); await page.evaluate(() => dataReady); await page.waitForTimeout(200);
  await expect(page.locator("#tuto")).toBeHidden();
  sansErreur(page);
});

test("toutes les étapes, dans les 4 langues : la carte tient à l'écran et ne cache pas ce qu'elle explique", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // la lumière se place tout de suite : pas d'attente à chaque étape
  for (const [lang, w, h, style] of [["fr", 390, 844, "classic"], ["en", 320, 568, "classic"], ["es", 360, 640, "fissa"], ["ar", 390, 700, "classic"], ["fr", 1180, 820, "classic"], ["ar", 820, 1180, "glass"]]) {
    await page.setViewportSize({ width: w, height: h });
    await ouvrir(page, lang, { tuto: 0, style });
    await expect(carte(page)).toBeVisible();
    const n = await page.evaluate(() => tutoSteps().length);
    for (let i = 0; i < n; i++) {
      const ou = `${lang} ${w}x${h} étape ${i + 1}`;
      await expect(page.locator("#tuto-t")).toBeFocused();
      // les deux cadres sont lus au même instant : une page qui se replace entre deux lectures fausserait la comparaison
      const [c, r] = await page.evaluate(() => [".tuto-c", ".tuto-hole:not(.none)"].map(q => { const e = document.querySelector("#tuto " + q); return e && e.getBoundingClientRect().toJSON(); }));
      const vu = ou + " " + JSON.stringify([c, r]);
      expect(c.left >= 0 && c.top >= 0 && c.right <= w && c.bottom <= h, vu + " : carte à l'écran").toBe(true);
      expect(!!r, vu + " : élément éclairé").toBe(i > 0);
      if (i) expect(c.top >= r.bottom || c.bottom <= r.top, vu + " : rien de caché").toBe(true);
      if (process.env.VUES) await page.screenshot({ path: `${process.env.VUES}/${lang}-${w}-${i + 1}.png` });
      if (i < n - 1) await page.locator('#tuto .actions [data-act="tuto-go"]').last().click();
    }
    await page.click('#tuto [data-act="tuto-end"]'); await expect(page.locator("#tuto")).toBeHidden();
    sansErreur(page);
  }
});

test("à revoir depuis Réglages ; le clavier reste dans la carte et Échap la ferme", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="tuto"]');
  await expect(carte(page)).toContainText("Bienvenue");
  expect(await page.evaluate(() => tab)).toBe("accueil");
  for (let i = 0; i < 5; i++) { await page.keyboard.press("Tab"); expect(await page.evaluate(() => !!document.activeElement.closest(".tuto-c"))).toBe(true); }
  await page.locator('#tuto .actions [data-act="tuto-go"]').last().click();
  await page.locator('#tuto .actions [data-act="tuto-go"]').first().click(); // Retour
  await expect(carte(page)).toContainText("Bienvenue");
  await page.keyboard.press("Escape"); await expect(page.locator("#tuto")).toBeHidden();
  expect(await page.evaluate(() => document.getElementById("app").inert)).toBe(false);
  sansErreur(page);
});

test("des données déjà enregistrées : le tutoriel ne s'ouvre pas tout seul", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => { delete P.tuto; savePrefs(); });
  await page.reload(); await page.evaluate(() => dataReady); await page.waitForTimeout(200);
  await expect(page.locator("#tuto")).toBeHidden();
  sansErreur(page);
});

test("la page ou le texte change de taille après coup : la lumière et la carte suivent", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ouvrir(page, "fr", { tuto: 0 });
  const ecart = () => page.evaluate(() => { const c = document.querySelector(".tuto-c").getBoundingClientRect(), r = document.querySelector(".tuto-hole").getBoundingClientRect(), e = document.querySelector(tutoSteps()[tutoI].on).getBoundingClientRect(); return [Math.round(e.top - r.top), c.top >= r.bottom || c.bottom <= r.top]; });
  await page.evaluate(() => { tutoGo(1); const b = document.querySelector("#view .banner"); b.style.paddingBottom = "60px"; });
  await expect.poll(ecart).toEqual([6, true]);
  await page.evaluate(() => { tutoGo(2); document.getElementById("tuto-d").textContent += " Texte plus long.".repeat(12); }); // carte au-dessus du bouton +
  await expect.poll(ecart).toEqual([6, true]);
  sansErreur(page);
});
