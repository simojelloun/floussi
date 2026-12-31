// Calculette de la saisie : pavé + − × ÷, résultat affiché, calcul fait à l'enregistrement, toutes langues et styles.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur, categorie } = require("./aide");

test("calculer le montant d'une dépense avec la calculette", async ({ page }) => {
  await ouvrir(page);
  await page.click("#fab");
  await expect(page.locator("#f-calc-pad")).toHaveCount(0);
  await page.click("#f-calc");
  await expect(page.locator("#f-calc-pad")).toBeVisible();
  await expect(page.locator("#f-amt")).toHaveAttribute("inputmode", "none");
  for (const k of ["1", "2", ",", "5", "+", "8", "×", "3"]) await page.click(`#f-calc-pad [data-k="${k}"]`);
  await expect(page.locator("#f-amt")).toHaveValue("12,5 + 8 × 3");
  await expect(page.locator("#f-amt-res")).toContainText("36,50");
  await page.click('#f-calc-pad [data-k="eq"]');
  await expect(page.locator("#f-amt")).toHaveValue("36,50");
  await expect(page.locator("#f-amt-res")).toBeEmpty();
  // calcul laissé tel quel : fait à l'enregistrement
  for (const k of ["back", "÷", "2"]) await page.click(`#f-calc-pad [data-k="${k}"]`);
  await expect(page.locator("#f-amt")).toHaveValue("36,5 ÷ 2");
  await page.fill("#f-note", "Calcul"); await categorie(page);
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => allTx().find(t => t.note === "Calcul").amt)).toBe(1825);
  // la calculette reste ouverte à la saisie suivante
  await page.click("#fab");
  await expect(page.locator("#f-calc-pad")).toBeVisible();
  await page.click('#f-calc-pad [data-k="clr"]');
  sansErreur(page);
});

test("calcul tapé au clavier et division par zéro", async ({ page }) => {
  await ouvrir(page);
  await page.click("#fab");
  await page.fill("#f-amt", "10 / 0");
  await expect(page.locator("#f-amt-res")).toHaveText("Calcul impossible");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).not.toBeEmpty();
  await page.fill("#f-amt", "100-25,5");
  await expect(page.locator("#f-amt-res")).toContainText("74,50");
  expect(await page.evaluate(() => [parseAmt("85,50"), parseAmt("-12"), parseAmt("2*-3"), parseAmt("12 +")])).toEqual([8550, -1200, -600, 1200]);
  sansErreur(page);
});

for (const [lang, style] of [["en", "classic"], ["es", "glass"], ["ar", "fissa"]]) test(`calculette en ${lang}, style ${style}`, async ({ page }) => {
  await ouvrir(page, lang, { style });
  await page.click("#fab");
  await page.click("#f-calc");
  const dec = lang === "en" ? "." : ",";
  for (const k of ["7", dec, "5", "×", "2"]) await page.click(`#f-calc-pad [data-k="${k}"]`);
  await page.click('#f-calc-pad [data-k="eq"]');
  await expect(page.locator("#f-amt")).toHaveValue(`15${dec}00`);
  await expect(page.locator("#f-calc-pad")).toHaveCSS("direction", "ltr");
  sansErreur(page);
});
