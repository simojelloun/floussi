// Comptes du bandeau de l'Accueil : on choisit ceux qui comptent dans le solde, les revenus et les dépenses.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide.js");

for (const [lang, style] of [["fr", "classic"], ["ar", "fissa"]]) test(`comptes du bandeau en ${lang}, style ${style}`, async ({ page }) => {
  await ouvrir(page, lang, { style, pro: { on: 1, life: 1 } });
  const bouton = page.locator(".ledger .ban-b"), titres = page.locator(".ledger .lab");
  // un seul compte gardé, dans une devise qui en a plusieurs : son nom sert de titre et seuls ses montants comptent
  const c = await page.evaluate(() => {
    const a = S.meta.accounts.find(a => S.meta.accounts.filter(x => x.cur === a.cur).length > 1), f = monthFlows(today().slice(0, 7), mkF([a.id], a.cur));
    return { id: a.id, name: a.name, dep: fmt(f.dep, a.cur), v: balance(a), all: usedCurs().length };
  });
  const bilan = () => page.evaluate(() => { const e = document.createElement("div"); e.innerHTML = overviewBlock(); return e.querySelector(".kv").textContent; }), total = await bilan();
  // tous les comptes comptés : rien sous le bandeau, le choix est dans l'onglet Comptes
  await expect(bouton).toHaveCount(0); await page.evaluate(() => { location.hash = "comptes"; });
  const choix = page.locator('#view [data-act="ban-accs"]'); await choix.click();
  await expect(page.locator('#sheet input[name="ban"]:not(:checked)')).toHaveCount(0);
  for (const i of await page.locator('#sheet input[name="ban"]').all()) await i.uncheck();
  await page.locator('#sheet button[type="submit"]').click();
  await expect(page.locator("#f-err")).not.toBeEmpty(); // jamais de bandeau vide
  await page.click('[data-act="ban-all"]'); // « Tout cocher », puis on ne garde qu'un compte
  await expect(page.locator('#sheet input[name="ban"]:not(:checked)')).toHaveCount(0);
  for (const i of await page.locator('#sheet input[name="ban"]').all()) await i.uncheck();
  await page.locator("#ban-" + c.id).check();
  await page.locator('#sheet button[type="submit"]').click();
  await expect(page.locator("#wrap")).toBeHidden();
  await expect(choix).toBeFocused(); await page.evaluate(() => { location.hash = "accueil"; });
  await expect(titres).toHaveText([c.name]);
  await expect(bouton).toContainText(c.name); // le bouton nomme le compte retenu
  await expect(page.locator(".ledger")).toContainText(c.dep);
  expect(await page.evaluate(() => banAccs().map(a => a.id))).toEqual([c.id]);
  expect(await page.evaluate(() => banCur(banAccs()[0].cur, today().slice(0, 7)).v)).toBe(c.v);
  // la vue d'ensemble compte toujours tous les comptes
  expect(await bilan()).toBe(total);
  // compte retenu supprimé : le bandeau reprend tous les comptes
  await page.evaluate(id => { S.meta.accounts = S.meta.accounts.filter(a => a.id !== id); render(); }, c.id);
  expect(await page.evaluate(() => banAccs().length === S.meta.accounts.length)).toBe(true);
  await expect(titres.first()).toBeVisible();
  sansErreur(page);
});

test("comptes du bandeau : choix gardé après fermeture, bouton absent avec un seul compte", async ({ page }) => {
  await ouvrir(page, "fr");
  await page.evaluate(() => { demo = false; S.meta.accounts.forEach((a, i) => { a.ban = i < 2; }); touch("meta"); render(); });
  const n = await page.evaluate(() => S.meta.accounts.length);
  const noms = await page.evaluate(() => banAccs().map(a => a.name).join(", "));
  await expect(page.locator(".ban-b")).toHaveText(new RegExp("Comptes : " + noms)); // un ou deux comptes : nommés
  await page.waitForTimeout(800); await page.reload();
  await expect(page.locator(".ban-b")).toHaveText(new RegExp("Comptes : " + noms));
  await page.evaluate(() => { S.meta.accounts.forEach((a, i) => { a.ban = i > 0; }); render(); });
  await expect(page.locator(".ban-b")).toHaveText(new RegExp(`Comptes : ${n - 1} sur ${n}`)); // au-delà : le nombre
  await page.evaluate(() => { S.meta.accounts.length = 1; render(); });
  await expect(page.locator(".ban-b")).toHaveCount(0);
  sansErreur(page);
});
