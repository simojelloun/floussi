// Écrans allégés : saisie courte (répétition et prévisionnelle dans « Plus d'options »), explications de la sauvegarde repliées.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, choisir, plusOptions, sansErreur, categorie, nouvelle } = require("./aide");

test("nouvelle opération : catégorie, compte, date et note, le reste dans « Plus d'options »", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await nouvelle(page);
  await expect(page.locator("#sheet .txf > .fgrp > :is(.fq, .frow)")).toHaveCount(4);
  await expect(page.locator("#f-rep-pk")).toBeHidden(); await expect(page.locator("#f-plan")).toBeHidden();
  await plusOptions(page);
  await choisir(page, "f-rep", "Chaque mois");
  // le choix fait, les options restent ouvertes et les détails de l'échéance suivent
  await expect(page.locator("#f-more")).toHaveAttribute("open", ""); await expect(page.locator("#f-paid")).toBeVisible();
  await expect(page.locator("#f-plan")).toHaveCount(0);
  await page.fill("#f-amt", "80"); await page.fill("#f-note", "Abonnement"); await categorie(page); await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => S.meta.recurring.map(r => r.note))).toEqual(["Abonnement"]);
  // une récurrence garde sa fréquence bien visible
  await page.evaluate(() => { location.hash = "recurrentes"; }); await page.click('#view [data-act="edit-rec"]');
  await expect(page.locator("#f-rep-pk")).toBeVisible();
  sansErreur(page);
});

test("une dépense prévisionnelle rouverte montre son réglage", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await nouvelle(page); await page.fill("#f-amt", "90"); await categorie(page); await plusOptions(page); await page.check("#f-plan");
  await page.click('#sheet button[type="submit"]');
  await page.evaluate(() => { openTx(planTx()[0]); });
  await expect(page.locator("#f-plan")).toBeVisible(); await expect(page.locator("#f-plan")).toBeChecked();
  sansErreur(page);
});

for (const lang of ["fr", "ar"]) test(`Sauvegarde : explications repliées, toujours accessibles (${lang})`, async ({ page }) => {
  await ouvrir(page, lang); await commencer(page);
  await page.evaluate(() => { location.hash = "donnees"; });
  await expect(page.locator("#title")).toHaveText(await page.evaluate(() => TITLES.donnees));
  await expect(page.locator("#view .card .hint")).toHaveCount(0);
  await expect(page.locator('#view a[href="#transfert"]')).toBeVisible();
  await expect(page.locator("#view .how .hint").first()).toBeHidden();
  await page.click("#view .how > summary");
  await expect(page.locator("#view .how .hint")).toHaveCount(5);
  await expect(page.locator("#view .how .hint").last()).toBeVisible();
  sansErreur(page);
});

test("appli installée : l'avertissement sur la copie non protégée reste visible", async ({ page }) => {
  await page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: {} }; });
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "donnees"; });
  await expect(page.locator("#view .card .hint").first()).toContainText("n'est pas protégée par le code");
  await expect(page.locator("#view .card .hint").first()).toBeVisible();
  await page.click("#view .how > summary");
  await expect(page.locator("#view .how")).toContainText("Sur mon iPhone");
  sansErreur(page);
});
