// Accueil : toucher la petite courbe d'un compte l'ouvre en grand ; le bouton ou Échap la referme.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

for (const [lang, style] of [["fr", "classic"], ["en", "glass"], ["ar", "fissa"], ["es", "classic"]]) {
  test(`courbe d'un compte en grand (${lang}, ${style})`, async ({ page }) => {
    await ouvrir(page, lang, { style, pro: true });
    const petite = page.locator(".acards .aspark").first();
    await petite.scrollIntoViewIfNeeded();
    await petite.click();
    const fs = page.locator("#fs");
    await expect(fs).toBeVisible();
    await expect(fs.locator("#bal")).toBeVisible();
    const nom = await page.locator(".acards .acard .an").first().textContent();
    await expect(page.locator("#fs-t")).toHaveText(nom);
    // la courbe remplit l'écran : bien plus large que la petite
    const w = await fs.locator("#bal").evaluate(e => e.getBoundingClientRect().width);
    expect(w).toBeGreaterThan(300);
    // changer de période garde la courbe en grand
    await fs.locator('[data-act="acc-big-n"][data-v="90"]').click();
    await expect(fs).toBeVisible();
    await expect(fs.locator('[data-act="acc-big-n"][data-v="90"]')).toHaveAttribute("aria-pressed", "true");
    // fermer
    await page.click("#fs-close");
    await expect(fs).toBeHidden();
    await expect(petite).toBeFocused();
    await petite.click(); await expect(fs).toBeVisible();
    await page.keyboard.press("Escape"); await expect(fs).toBeHidden();
    sansErreur(page);
  });
}

test("le reste de la carte ouvre toujours les opérations du compte", async ({ page }) => {
  await ouvrir(page);
  const carte = page.locator(".acards .acard").first();
  await carte.scrollIntoViewIfNeeded();
  await carte.click({ position: { x: 20, y: 20 } });
  await expect(page).toHaveURL(/#operations/);
  await expect(page.locator("#fs")).toBeHidden();
  sansErreur(page);
});

test("« Voir les opérations » depuis la courbe en grand", async ({ page }) => {
  await ouvrir(page);
  await page.locator(".acards .aspark").first().click();
  await page.locator('#fs [data-act="acc-ops"]').click();
  await expect(page).toHaveURL(/#operations/);
  await expect(page.locator("#fs")).toBeHidden();
  await expect(page.locator("#op-acc")).not.toHaveValue("");
  sansErreur(page);
});
