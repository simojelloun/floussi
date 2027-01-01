// Stats : la dernière période choisie reste, d'un écran à l'autre et après fermeture de l'appli. Opérations repart du mois en cours.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

const stats = page => page.evaluate(() => [preset, range.from, range.to]);
const aller = (page, h) => page.evaluate(h => { location.hash = h; }, h);
const periode = page => page.locator('#view [data-act="period"]');
const relancer = async page => { await page.reload(); await expect(page.locator("#view")).not.toBeEmpty(); };

test("Stats : la période choisie survit au changement d'écran et au redémarrage ; Opérations ne la garde pas", async ({ page }) => {
  await ouvrir(page);
  await aller(page, "stats"); await periode(page).click(); await page.click('#sheet [data-act="preset"][data-p="year"]');
  const avant = await stats(page); expect(avant[0]).toBe("year");
  await aller(page, "operations"); await page.click('[data-act="op-month"][data-n="-1"]');
  await aller(page, "stats"); await expect(periode(page)).toContainText("Cette année");
  await relancer(page);
  expect(await stats(page)).toEqual(avant); await expect(periode(page)).toContainText("Cette année");
  await aller(page, "operations"); await expect(periode(page)).toContainText("Ce mois");
  sansErreur(page);
});

test("Stats : des dates au choix restent telles quelles, « Ce mois » suit le calendrier, un réglage abîmé ramène au mois en cours", async ({ page }) => {
  await ouvrir(page);
  const an = new Date().getFullYear() + 1;
  await page.evaluate(() => statPer("month"));
  await page.clock.setFixedTime(new Date(an, 4, 10, 10));
  await page.evaluate(() => render()); expect((await stats(page)).slice(0, 2)).toEqual(["month", an + "-05-01"]);
  await page.evaluate(() => statPer("custom", {from: "2025-02-03", to: "2025-03-04"}));
  await relancer(page); expect(await stats(page)).toEqual(["custom", "2025-02-03", "2025-03-04"]);
  await page.evaluate(() => { P.statPer = {p: "custom", from: "x"}; savePrefs(); });
  await relancer(page); expect((await stats(page))[0]).toBe("month");
  sansErreur(page);
});
