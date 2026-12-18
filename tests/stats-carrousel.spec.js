// Statistiques : le premier graphe est un carrousel qu'on fait défiler (balayage ou points).
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

for (const style of ["classic", "fissa"]) test(`carrousel des stats (style ${style})`, async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(s => { document.documentElement.setAttribute("data-style", s); location.hash = "stats"; render(); }, style);
  const car = page.locator("#view .car");
  await expect(car.locator(".car-s")).toHaveCount(4);
  await expect(car.locator(style === "fissa" ? ".fis-save" : ".tiles")).toBeVisible();
  const dots = car.locator(".car-dots button");
  await expect(dots.nth(0)).toHaveAttribute("aria-current", "true");
  // point 3 : principales catégories
  await dots.nth(2).click();
  await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(car.locator(".car-s").nth(2)).not.toHaveAttribute("aria-hidden", "true");
  await expect(car.locator(".car-s").nth(0)).toHaveAttribute("aria-hidden", "true");
  await expect.poll(() => page.evaluate(() => carTo)).toBe(-1);
  // défilement horizontal (comme un balayage) : on arrive au graphique 2
  await page.evaluate(() => { const t = document.querySelector("#view .car-t"); t.scrollTo({left: t.clientWidth, behavior: "instant"}); });
  await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(car.locator(".car-s").nth(1)).toContainText("Rythme des dépenses");
  await expect(car.locator(".car-s").nth(1)).not.toHaveAttribute("aria-hidden", "true");
  // un geste qui s'arrête entre deux graphiques se cale sur le plus proche (même sans l'aimantation du navigateur)
  await page.evaluate(() => { const t = document.querySelector("#view .car-t"); t.style.scrollSnapType = "none"; t.scrollTo({left: t.clientWidth * 2.4, behavior: "instant"}); });
  await expect.poll(() => page.evaluate(() => { const t = document.querySelector("#view .car-t"); return Math.abs(t.scrollLeft) / t.clientWidth; })).toBe(2);
  await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
  await expect.poll(() => page.evaluate(() => carTo)).toBe(-1);
  await page.evaluate(() => { const t = document.querySelector("#view .car-t"); t.scrollTo({left: t.clientWidth * 0.7, behavior: "instant"}); });
  await expect.poll(() => page.evaluate(() => { const t = document.querySelector("#view .car-t"); return Math.abs(t.scrollLeft) / t.clientWidth; })).toBe(1);
  // le graphique choisi reste affiché après un nouvel affichage
  await page.evaluate(() => render());
  await expect(page.locator("#view .car-dots button").nth(1)).toHaveAttribute("aria-current", "true");
  expect(await page.evaluate(() => { const t = document.querySelector("#view .car-t"); return Math.round(Math.abs(t.scrollLeft) / t.clientWidth); })).toBe(1);
  sansErreur(page);
});

test("carrousel des stats en arabe (droite à gauche)", async ({ page }) => {
  await ouvrir(page, "ar");
  await page.evaluate(() => { location.hash = "stats"; render(); });
  const dots = page.locator("#view .car-dots button");
  await dots.nth(3).click();
  await expect(dots.nth(3)).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#view .car-s").nth(3)).toBeInViewport();
  sansErreur(page);
});
