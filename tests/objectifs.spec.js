// Objectifs d'épargne : création, mettre de côté / retirer (virements marqués), progression, suppression, langues.
const { test, expect } = require("@playwright/test");
const { ouvrir, toast, sansErreur } = require("./aide");

async function creer(page, { nom = "Aïd", somme = "3000", depart = "" } = {}) {
  await page.evaluate(() => { location.hash = "budgets"; });
  await page.click('[data-act="goal-new"]');
  await page.fill("#gl-name", nom);
  await page.locator('label:has(input[name="gl-ic"][value="🐑"])').click();
  await page.fill("#gl-amt", somme);
  if (depart) await page.fill("#gl-start", depart);
  await page.click('#sheet button[type="submit"]');
  await expect(page).toHaveURL(/#objectif$/);
}

test("l'objectif d'exemple apparaît dans Budgets et sur l'accueil", async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator('.fold[data-fold="goals"] [data-act="goal-open"]')).toHaveCount(1);
  await page.evaluate(() => { location.hash = "budgets"; });
  await expect(page.locator('#view [data-act="goal-open"]')).toHaveCount(1);
  // 5 000 au départ + les virements « Épargne du mois »
  expect(await page.evaluate(() => goalState(goal("goal-demo")).saved)).toBeGreaterThan(500000);
  await page.locator('#view [data-act="goal-open"]').click();
  await expect(page).toHaveURL(/#objectif$/);
  await expect(page.locator(".goal-top")).toContainText("Voyage d'été");
  await expect(page.locator(".goal-top .gl-adv")).toContainText("par mois");
  sansErreur(page);
});

test("créer un objectif, mettre de côté, retirer, annuler", async ({ page }) => {
  await ouvrir(page);
  await creer(page, { depart: "500" });
  const g = await page.evaluate(() => GOALS().at(-1));
  expect(g).toMatchObject({ name: "Aïd", icon: "🐑", target: 300000, start: 50000, acc: "a-ep" });
  const etat = () => page.evaluate(() => { const g = GOALS().at(-1); return [goalState(g).saved, balance(acc("a-ep")), balance(acc(goalPick(g, goalState(g), false)))]; });
  const [s0, ep0, mad0] = await etat();
  expect(s0).toBe(50000);

  await page.click('[data-act="goal-add"]');
  await page.fill("#gm-amt", "1000");
  await page.click('#sheet button[type="submit"]');
  expect(await toast(page)).toContain("Mis de côté");
  expect(await etat()).toEqual([150000, ep0 + 100000, mad0 - 100000]);
  // un virement ordinaire, marqué de l'objectif
  const t = await page.evaluate(() => allTx().find(t => t.goal === GOALS().at(-1).id));
  expect(t).toMatchObject({ t: "vir", to: "a-ep", amt: 100000 });
  expect(t.acc).toBe(await page.evaluate(() => "a-mad"));
  await expect(page.locator(".goal-top .track i")).toHaveAttribute("style", /width:50%/);

  await page.click('[data-act="goal-take"]');
  await page.fill("#gm-amt", "5000");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toContainText("retirer plus");
  await page.fill("#gm-amt", "200");
  await page.click('#sheet button[type="submit"]');
  expect(await etat()).toEqual([130000, ep0 + 80000, mad0 - 80000]);
  await page.click("#toast-undo");
  expect(await etat()).toEqual([150000, ep0 + 100000, mad0 - 100000]);

  // atteindre l'objectif
  await page.click('[data-act="goal-add"]');
  await page.fill("#gm-amt", "1500");
  await page.click('#sheet button[type="submit"]');
  expect(await toast(page)).toContain("Objectif atteint");
  await expect(page.locator(".goal-top .state")).toContainText("Objectif atteint");
  sansErreur(page);
});

test("modifier un virement de l'objectif le garde lié à l'objectif", async ({ page }) => {
  await ouvrir(page);
  await creer(page);
  await page.click('[data-act="goal-add"]');
  await page.fill("#gm-amt", "400");
  await page.click('#sheet button[type="submit"]');
  await page.locator('#view .rows [data-act="edit-tx"]').first().click();
  await page.fill("#f-amt", "600");
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => goalState(GOALS().at(-1)).saved)).toBe(60000);
  sansErreur(page);
});

test("le nom et la somme sont obligatoires", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "budgets"; });
  await page.click('[data-act="goal-new"]');
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toContainText("nom");
  await page.fill("#gl-name", "Voiture");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-err")).toContainText("somme");
  sansErreur(page);
});

test("supprimer un objectif garde les virements (avec annulation)", async ({ page }) => {
  await ouvrir(page);
  await creer(page);
  await page.click('[data-act="goal-add"]');
  await page.fill("#gm-amt", "300");
  await page.click('#sheet button[type="submit"]');
  const id = await page.evaluate(() => goalSel);
  const n = () => page.evaluate(id => [GOALS().filter(g => g.id === id).length, allTx().filter(t => t.goal === id).length, allTx().filter(t => t.t === "vir" && t.amt === 30000).length], id);
  expect(await n()).toEqual([1, 1, 1]);
  await page.click('[data-act="goal-del"]');
  await page.locator('#sheet button[type="submit"]').click();
  expect(await n()).toEqual([0, 0, 1]);
  await page.click("#toast-undo");
  expect(await n()).toEqual([1, 1, 1]);
  sansErreur(page);
});

for (const lang of ["en", "es", "ar"]) {
  for (const style of ["classic", "glass", "fissa"]) {
    test(`objectifs en ${lang}, style ${style}`, async ({ page }) => {
      await ouvrir(page, lang, { style });
      await page.evaluate(() => { goalSel = "goal-demo"; location.hash = "objectif"; });
      await expect(page.locator(".goal-top")).toBeVisible();
      await page.evaluate(() => { location.hash = "budgets"; });
      await expect(page.locator('#view [data-act="goal-open"]')).toHaveCount(1);
      sansErreur(page);
    });
  }
}
