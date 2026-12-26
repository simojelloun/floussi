// Réglages › Catégories : plier / déplier les catégories principales, et voir toutes les opérations d'une catégorie.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

const prepare = page => page.evaluate(() => {
  const c = (id, name, parent = "") => ({ id, name, kind: "dep", parent, icon: "📦", color: "#2a78d6" });
  S.meta.categories.unshift(c("k-m", "Ménage"), c("k-s", "Savon", "k-m"), c("k-b", "Balais", "k-m"));
  const a = S.meta.accounts[0].id;
  [["o1", "k-s", "2019-03-02", 1000], ["o2", "k-m", "2023-07-11", 2000], ["o3", "k-b", today(), 3000], ["o4", "c-shop", today(), 9900]]
    .forEach(([id, cat, date, amt]) => putTx({ id, t: "dep", acc: a, cat, date, amt, note: "note " + id }));
  touch("meta"); location.hash = "categories"; catKind = "dep"; render();
});
const ligne = (page, id) => page.locator(`#view li[data-cat="${id}"]`);

test("plier une catégorie principale : l'état est retenu, et « Tout plier » / « Tout déplier »", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  const plier = page.locator('[data-act="cat-fold"][data-id="k-m"]');
  await expect(plier).toHaveAttribute("aria-expanded", "true"); await expect(ligne(page, "k-s")).toBeVisible();
  await plier.click();
  await expect(plier).toHaveAttribute("aria-expanded", "false"); await expect(plier).toBeFocused(); await expect(ligne(page, "k-s")).toHaveCount(0);
  await page.reload(); await expect(plier).toHaveAttribute("aria-expanded", "false");
  // une sous-catégorie ajoutée dans une catégorie pliée la déplie
  await page.evaluate(() => openCat(null, "dep", "k-m")); await page.fill("#f-name", "Éponges"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#view ul.sub li", { hasText: "Éponges" })).toBeVisible();
  const tout = page.locator('[data-act="cat-fold-all"]');
  await expect(tout).toHaveText("Tout plier"); await tout.click();
  await expect(page.locator("#view ul.sub")).toHaveCount(0); await expect(tout).toHaveText("Tout déplier");
  await tout.click(); await expect(ligne(page, "k-s")).toBeVisible();
  sansErreur(page);
});

test("toutes les opérations d'une catégorie, sous-catégories et années passées comprises", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  await page.evaluate(() => { P.opView = "cal"; savePrefs(); });
  const n = page.locator('[data-act="cat-ops"][data-id="k-m"]');
  await expect(n).toContainText("3"); await n.click();
  const lignes = page.locator('#tx-list [data-act="edit-tx"]');
  await expect(lignes).toHaveCount(3); await expect(page.locator("#tx-list")).not.toContainText("note o4");
  await expect(page.locator(".cat-head")).toContainText("Ménage"); await expect(page.locator(".cat-head")).toContainText("60,00");
  // la flèche ramène aux catégories ; une sous-catégorie ne montre que les siennes
  await page.click("#hback"); await expect(ligne(page, "k-m")).toBeVisible();
  await page.click('[data-act="cat-ops"][data-id="k-s"]'); await expect(lignes).toHaveCount(1); await expect(page.locator("#tx-list")).toContainText("note o1");
  // en quittant l'écran, le filtre disparaît
  await page.click('nav.tabs a[href="#accueil"]'); await page.evaluate(() => { P.opView = "list"; });
  await page.click('nav.tabs a[href="#operations"]'); await expect(page.locator(".cat-head")).toHaveCount(0); await expect(page.locator("#tx-list")).toContainText("note o4");
  sansErreur(page);
});

test("retirer le filtre, et afficher la suite au-delà de 300 opérations", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  await page.evaluate(() => { for (let i = 0; i < 320; i++) putTx({ id: "z" + i, t: "dep", acc: S.meta.accounts[0].id, cat: "k-b", date: "2022-05-10", amt: 100, note: "" }); render(); });
  await page.click('[data-act="cat-ops"][data-id="k-m"]');
  const lignes = page.locator('#tx-list [data-act="edit-tx"]');
  await expect(lignes).toHaveCount(300); await page.click('[data-act="op-more"]'); await expect(lignes).toHaveCount(323); await expect(page.locator('[data-act="op-more"]')).toHaveCount(0);
  await page.click('[data-act="cat-ops-end"]'); await expect(page.locator(".cat-head")).toHaveCount(0); await expect(lignes).toHaveCount(2);
  sansErreur(page);
});

test("depuis les statistiques : tout l'historique de la catégorie", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  await page.evaluate(() => { location.hash = "stats"; }); await expect(page.locator("#title")).toHaveText("Statistiques");
  await page.evaluate(() => openCatDetail("k-m")); await page.click('#sheet [data-act="cat-ops"]');
  await expect(page.locator('#tx-list [data-act="edit-tx"]')).toHaveCount(3);
  await page.click("#hback"); await expect(page.locator("#title")).toHaveText("Statistiques");
  sansErreur(page);
});
