// Statistiques : le premier graphe est un carrousel qu'on fait défiler (balayage ou points).
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

/* position du rail, en nombre de graphiques (doit toujours finir sur un entier) */
const pos = page => page.evaluate(() => { const t = document.querySelector("#view .car-t"), r = t.firstElementChild; return Math.abs(new DOMMatrix(getComputedStyle(r).transform).m41) / t.clientWidth; });
/* balayage au doigt (souris) de dx pixels, lent ou rapide */
async function balayer(page, dx, pas = 10) {
  const t = page.locator("#view .car-t"); await t.scrollIntoViewIfNeeded(); await page.waitForTimeout(350);
  const b = await t.boundingBox(), y = b.y + 40, x = b.x + b.width / 2;
  await page.mouse.move(x, y); await expect.poll(() => page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".car-t"), [x, y])).toBe(true); await page.mouse.down();
  for (let i = 1; i <= pas; i++) await page.mouse.move(x + dx * i / pas, y);
  await page.mouse.up();
}

for (const style of ["classic", "fissa"]) test(`carrousel des stats (style ${style})`, async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(s => { document.documentElement.setAttribute("data-style", s); location.hash = "stats"; render(); }, style);
  const car = page.locator("#view .car"), dots = car.locator(".car-dots button"), sl = car.locator(".car-s");
  await expect(sl).toHaveCount(4);
  await expect(car.locator(style === "fissa" ? ".fis-save" : ".tiles")).toBeVisible();
  await expect(dots.nth(0)).toHaveAttribute("aria-current", "true");
  // point 3 : principales catégories
  await dots.nth(2).click();
  await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(sl.nth(2)).not.toHaveAttribute("aria-hidden", "true");
  await expect(sl.nth(0)).toHaveAttribute("aria-hidden", "true");
  await expect.poll(() => pos(page)).toBe(2);
  // balayage vers la droite : graphique précédent
  await balayer(page, 150);
  await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(sl.nth(1)).toContainText("Rythme des dépenses");
  await expect.poll(() => pos(page)).toBe(1);
  // petit geste lent : on revient sur le même graphique, jamais entre deux
  await balayer(page, -40, 20);
  await expect.poll(() => pos(page)).toBe(1);
  // geste lâché au milieu (60 % de la largeur, lentement) : on passe au suivant, entier
  const w = (await page.locator("#view .car-t").boundingBox()).width;
  await balayer(page, -w * .6, 30);
  await expect.poll(() => pos(page)).toBe(2);
  // au bout : on reste sur le dernier
  await dots.nth(3).click(); await balayer(page, -200);
  await expect.poll(() => pos(page)).toBe(3);
  // un balayage ne déclenche pas le bouton touché au départ
  await dots.nth(2).click(); await expect.poll(() => pos(page)).toBe(2);
  await balayer(page, 150); await expect(page.locator("#sheet")).toBeHidden();
  // le graphique choisi reste affiché après un nouvel affichage
  await page.evaluate(() => render());
  await expect(page.locator("#view .car-dots button").nth(1)).toHaveAttribute("aria-current", "true");
  await expect.poll(() => pos(page)).toBe(1);
  sansErreur(page);
});

test("carrousel des stats en arabe (droite à gauche)", async ({ page }) => {
  await ouvrir(page, "ar");
  await page.evaluate(() => { location.hash = "stats"; render(); });
  const dots = page.locator("#view .car-dots button");
  await dots.nth(3).click();
  await expect(dots.nth(3)).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#view .car-s").nth(3)).toBeInViewport({ratio: .9});
  // en arabe, on balaie vers la droite pour avancer : ici on recule d'un graphique
  await balayer(page, -150);
  await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#view .car-s").nth(2)).toBeInViewport({ratio: .9});
  sansErreur(page);
});

test("carrousel des stats : vrai balayage tactile, lâché n'importe où", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "stats"; render(); });
  const cdp = await page.context().newCDPSession(page), b = await page.locator("#view .car-t").boundingBox(), y = b.y + 30;
  const glisser = async (x0, x1, n) => {
    await cdp.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x: x0, y}]});
    for (let i = 1; i <= n; i++) { await cdp.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [{x: x0 + (x1 - x0) * i / n, y}]}); await page.waitForTimeout(16); }
    await cdp.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  };
  for (const [d, n, att] of [[-.5, 25, 1], [-.1, 25, 1], [-.9, 6, 2], [.45, 30, 1], [.15, 3, 0]]) {
    await glisser(b.x + b.width * .7, b.x + b.width * (.7 + d), n);
    await expect.poll(() => pos(page)).toBe(att);
    await expect(page.locator("#view .car-dots button").nth(att)).toHaveAttribute("aria-current", "true");
  }
  sansErreur(page);
});
