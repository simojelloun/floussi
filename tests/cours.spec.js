// Cours des devises mis à jour automatiquement (réponse du service simulée).
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, choisir, toast, sansErreur } = require("./aide");

const REPONSE = { MAD: 11, USD: 1.1, GBP: 0.88, DZD: 150 };
/** Simule le service ; renvoie la liste des adresses demandées. */
async function service(page, statut = 200) {
  const vus = [];
  await page.route("https://api.frankfurter.dev/**", r => { vus.push(r.request().url());
    return r.fulfill({ status: statut, headers: { "access-control-allow-origin": "*" }, json: Object.entries(REPONSE).map(([quote, rate]) => ({ date: "2026-10-29", base: "EUR", quote, rate })) }); });
  return vus;
}
const cours = page => page.evaluate(() => Object.fromEntries(S.meta.currencies.map(c => [c.code, c.rate])));

test("une fois par jour, sans rien envoyer, après la sortie du mode exemple", async ({ page }) => {
  await ouvrir(page); const vus = await service(page);
  await page.evaluate(() => fxSoon()); await page.waitForTimeout(900);
  expect(vus).toEqual([]); // mode exemple : aucune demande
  await commencer(page);
  await expect.poll(() => cours(page)).toEqual({ MAD: 1, EUR: 11, USD: 10 });
  expect(vus).toEqual(["https://api.frankfurter.dev/v2/rates?base=EUR"]);
  expect(await page.evaluate(() => S.meta.ratesDate)).toBe("2026-10-29");
  await page.evaluate(() => { touch("meta"); }); await page.waitForTimeout(900);
  expect(vus.length).toBe(1);
  await page.reload(); await page.waitForTimeout(1200);
  expect(vus.length).toBe(1); expect(await cours(page)).toEqual({ MAD: 1, EUR: 11, USD: 10 });
  sansErreur(page);
});

test("un cours très éloigné du marché est gardé ; un cours fixé à la main aussi", async ({ page }) => {
  await ouvrir(page); await commencer(page); await service(page);
  await page.evaluate(() => { S.meta.currencies.find(c => c.code === "EUR").rate = 15; location.hash = "devises"; });
  await page.click("#fx-now");
  await expect.poll(() => toast(page)).toContain("Cours mis à jour");
  expect(await cours(page)).toEqual({ MAD: 1, EUR: 15, USD: 10 });
  await expect(page.locator('[data-c="EUR"]')).toContainText("cours fixé à la main");
  // changer le cours du dollar à la main : la case se coche, et la mise à jour suivante n'y touche plus
  await page.click('[data-c="USD"]'); await expect(page.locator("#f-fix")).not.toBeChecked();
  await page.fill("#f-rate", "9,9"); await expect(page.locator("#f-fix")).toBeChecked();
  await page.click('#sheet button[type="submit"]'); await page.click("#fx-now");
  await expect(page.locator("#fx-now")).toBeEnabled(); expect((await cours(page)).USD).toBe(9.9);
  // décocher : retour au cours du jour
  await page.click('[data-c="EUR"]'); await page.uncheck("#f-fix"); await page.click('#sheet button[type="submit"]');
  await expect.poll(async () => (await cours(page)).EUR).toBe(11);
  sansErreur(page);
});

test("service en panne ou désactivé : les cours ne bougent pas", async ({ page }) => {
  await ouvrir(page); await commencer(page); const vus = await service(page, 500), avant = await cours(page);
  await page.evaluate(() => { location.hash = "devises"; });
  await page.click("#fx-now"); await expect.poll(() => toast(page)).toContain("n'ont pas pu être mis à jour");
  expect(await cours(page)).toEqual(avant);
  await page.uncheck("#fx-auto"); await expect(page.locator("#fx-now")).toHaveCount(0);
  const n = vus.length; await page.reload(); await page.waitForTimeout(1200); expect(vus.length).toBe(n);
  await expect(page.locator("#fx-auto")).not.toBeChecked();
  expect(await page.evaluate(() => [fxParse(null), fxParse([]), fxParse([{ date: "x", base: "EUR", quote: "MAD", rate: 1 }, { date: "2026-10-29", base: "EUR", quote: "MAD", rate: -1 }])])).toEqual([null, null, null]);
  sansErreur(page);
});

test("nouvelle devise : le cours du jour est proposé", async ({ page }) => {
  await ouvrir(page); await commencer(page); await service(page);
  await page.evaluate(() => { location.hash = "devises"; });
  await page.click('[data-act="new-cur"]'); await choisir(page, "f-pick", "GBP");
  await expect(page.locator("#f-rate")).toHaveValue("12,5");
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => S.meta.currencies.find(c => c.code === "GBP"))).toMatchObject({ rate: 12.5, fix: 0 });
  sansErreur(page);
});

test("la mise à jour attend la fin d'une saisie", async ({ page }) => {
  await ouvrir(page); await commencer(page); await page.click("#fab"); await service(page);
  const avant = await cours(page);
  await page.evaluate(() => { fxUpdate(); }); await page.waitForTimeout(500);
  expect(await cours(page)).toEqual(avant);
  await page.evaluate(() => closeSheet());
  await expect.poll(async () => (await cours(page)).EUR).toBe(11);
  sansErreur(page);
});
