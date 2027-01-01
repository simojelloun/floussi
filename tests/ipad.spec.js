// iPad, tablette, ordinateur : barre d'onglets sur le côté, deux colonnes en paysage, fenêtres au centre ; téléphone inchangé.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur, categorie, nouvelle } = require("./aide");
const boite = (page, s) => page.locator(s).first().boundingBox();
const PAYSAGE = { width: 1180, height: 820 }, PORTRAIT = { width: 820, height: 1180 };

for (const [nom, taille] of [["paysage", PAYSAGE], ["portrait", PORTRAIT], ["iPad mini", { width: 744, height: 1133 }]])
  for (const lang of ["fr", "es", "ar"])
    test(`iPad ${nom}, ${lang} : aucun écran ne déborde`, async ({ page }) => {
      await page.setViewportSize(taille); await ouvrir(page, lang);
      for (const h of await page.evaluate(() => Object.keys(VIEWS))) {
        await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(60);
        const d = await page.evaluate(() => { const v = document.getElementById("view"); return [document.documentElement.scrollWidth - innerWidth, v.scrollWidth - v.clientWidth]; });
        expect(d[0], h).toBeLessThanOrEqual(0); expect(d[1], h).toBeLessThanOrEqual(1);
      }
      const nav = await boite(page, "nav.tabs"), vue = await boite(page, "#view");
      expect(nav.height).toBeGreaterThan(taille.height * .9);
      if (lang === "ar") expect(nav.x).toBeGreaterThanOrEqual(vue.x + vue.width - 1); else expect(nav.x + nav.width).toBeLessThanOrEqual(vue.x + 1);
      sansErreur(page);
    });

test("iPad : deux colonnes en paysage, une seule en portrait, et retour", async ({ page }) => {
  await page.setViewportSize(PAYSAGE); await ouvrir(page);
  const cote = async () => { const a = await page.locator("#view .ledger").boundingBox(), b = await page.locator('#view [data-fold^="goals"]').boundingBox(); return !!a && !!b && b.x > a.x + a.width; };
  await expect.poll(cote).toBe(true);
  await expect(page.locator('#view [data-fold="goals-big"]')).toHaveAttribute("open", "");
  await page.setViewportSize(PORTRAIT);
  await expect(page.locator('#view [data-fold="goals"]')).not.toHaveAttribute("open", "");
  await expect.poll(cote).toBe(false);
  await page.setViewportSize(PAYSAGE); await expect.poll(cote).toBe(true);
  sansErreur(page);
});

test("iPad : les graphiques du carrousel sont tous visibles en paysage", async ({ page }) => {
  await page.setViewportSize(PAYSAGE); await ouvrir(page); await page.evaluate(() => { carI = 3; location.hash = "stats"; });
  const s = page.locator("#view .car-s"); await expect(s).toHaveCount(3);
  await expect(page.locator("#view .car-dots")).toBeHidden(); await expect(page.locator("#view .car-s[inert]")).toHaveCount(0);
  const a = await s.nth(0).boundingBox(), b = await s.nth(1).boundingBox(); expect(b.y).toBeGreaterThanOrEqual(a.y + a.height); expect(Math.abs(a.x - b.x)).toBeLessThan(1);
  await page.setViewportSize(PORTRAIT); await expect(s).toHaveCount(4); await expect(page.locator("#view .car-s[inert]")).toHaveCount(3);
  sansErreur(page);
});

test("iPad : la saisie s'ouvre au centre et enregistre", async ({ page }) => {
  await page.setViewportSize(PORTRAIT); await ouvrir(page); await nouvelle(page); await page.waitForTimeout(400);
  const b = await boite(page, "#sheet"); expect(b.y).toBeGreaterThan(20); expect(b.y + b.height).toBeLessThan(PORTRAIT.height - 20); expect(b.width).toBeLessThanOrEqual(560);
  await page.fill("#f-amt", "12"); await categorie(page); await page.locator('#sheet button[type="submit"]').click(); await expect(page.locator("#wrap")).toBeHidden();
  sansErreur(page);
});

test("téléphone, droit ou couché : la barre d'onglets reste en bas", async ({ page }) => {
  await ouvrir(page);
  for (const t of [{ width: 390, height: 844 }, { width: 932, height: 430 }]) {
    await page.setViewportSize(t); const n = await boite(page, "nav.tabs"); expect(n.y + n.height).toBeGreaterThan(t.height - 2); expect(n.y).toBeGreaterThan(t.height / 2);
  }
});

test("iPad : rien ne passe sous la barre d'état de l'appli installée", async ({ page }) => {
  await page.setViewportSize(PORTRAIT); await ouvrir(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 32, bottom: 20 } });
  for (const st of ["classic", "glass", "fissa", "ramadan"]) {
    await page.evaluate((s) => { document.documentElement.dataset.style = s; }, st);
    for (const sel of ["header.top button:visible", "nav.tabs a"]) expect((await page.locator(sel).first().boundingBox()).y, st + " " + sel).toBeGreaterThanOrEqual(32);
    if (st === "glass" || st === "fissa") expect((await boite(page, "nav.tabs")).y, st).toBeGreaterThanOrEqual(32);
  }
  await cdp.detach(); sansErreur(page);
});
