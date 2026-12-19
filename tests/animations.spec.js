// Les montants utiles défilent jusqu'à leur valeur, sauf si l'appareil demande moins d'animations.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide.js");

// relance l'affichage comme à l'arrivée sur l'Accueil et lit les montants tout de suite, avant la première image animée
const juste = page => page.evaluate(() => { animKey = ""; render(); return [...document.querySelectorAll("#view [data-count]")].map(e => [e.firstChild.nodeValue, e.dataset.ck]); });

for (const style of ["classic", "fissa"]) test(`montants de l'Accueil qui défilent, style ${style}`, async ({ page }) => {
  await ouvrir(page, "fr", { style, pro: { on: 1, life: 1 } });
  const fin = await page.evaluate(() => [...document.querySelectorAll("#view [data-count]")].map(e => e.firstChild.nodeValue));
  const avant = await juste(page);
  expect(avant.length).toBeGreaterThan(3);
  expect(avant.some(([t]) => /^[+−]?0(,00)?( |$)/.test(t)), "un montant part de zéro").toBe(true);
  expect(avant.some(([, k]) => k && k.startsWith("acc:")), "cartes des comptes").toBe(true);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#view [data-count]")].map(e => e.firstChild.nodeValue))).toEqual(fin);
  sansErreur(page);
});

test("un solde qui change sur place part de l'ancienne valeur", async ({ page }) => {
  await ouvrir(page, "fr");
  const t = await page.evaluate(() => { const el = document.querySelector('#view [data-ck^="acc:"]'), old = +el.dataset.count + 12345; cntLast.set(el.dataset.ck, old); render();
    const nw = document.querySelector(`#view [data-ck="${el.dataset.ck}"]`); return [nw.firstChild.nodeValue, cntFmt(nw, old)]; });
  expect(t[0]).toBe(t[1]);
  sansErreur(page);
});

test("pas de défilement avec « réduire les animations »", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ouvrir(page, "fr");
  const fin = await page.evaluate(() => [...document.querySelectorAll("#view [data-count]")].map(e => e.firstChild.nodeValue));
  expect((await juste(page)).map(([t]) => t)).toEqual(fin);
  sansErreur(page);
});
