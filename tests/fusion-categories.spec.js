// Fusionner des catégories : plusieurs à la fois, sous-catégories, budgets, modèles, récurrences, annulation.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, choisir, toast, sansErreur } = require("./aide");

const prepare = page => page.evaluate(() => {
  const c = (id, name, parent = "", kind = "dep") => ({ id, name, kind, parent, icon: "📦", color: "#2a78d6" });
  S.meta.categories.push(c("k-resto", "Restos"), c("k-cafe", "Cafés"), c("k-sortie", "Sorties"), c("k-s-cine", "Cinéma", "k-sortie"), c("k-s-bar", "Bars", "k-sortie"), c("k-r-bar", "bars", "k-resto"));
  S.meta.budgets = [{ id: "b1", cat: "k-resto", cur: "MAD", limit: 50000 }, { id: "b2", cat: "k-cafe", cur: "MAD", limit: 10000 }, { id: "b3", cat: "k-cafe", cur: "EUR", limit: 2000 }, { id: "b4", cat: "k-cafe", cur: "MAD", limit: 7000, per: { name: "Ramadan", from: "2026-01-01", to: "2026-01-31" } }];
  S.meta.recurring.push({ id: "r1", t: "dep", amt: 900, acc: S.meta.accounts[0].id, cat: "k-cafe", note: "Abonnement café", unit: "m", every: 1, start: addDays(today(), 5), end: "", k: 0, mode: "manual" });
  S.meta.templates = [{ id: "tp1", name: "Café", t: "dep", amt: 100, acc: S.meta.accounts[0].id, cat: "k-cafe", note: "", tags: [] }];
  touch("meta");
  [["o1", "k-resto"], ["o2", "k-cafe"], ["o3", "k-sortie"], ["o4", "k-s-bar"], ["o5", "k-s-cine"]].forEach(([id, cat], i) => touch(...putTx({ id, t: "dep", amt: 100 * (i + 1), acc: S.meta.accounts[0].id, cat, note: id, date: i ? today() : addDays(today(), -60) })));
  location.hash = "categories"; catKind = "dep"; render();
});
const catDe = page => page.evaluate(() => Object.fromEntries(rawTx().map(t => [t.id, t.cat])));

test("plusieurs catégories réunies d'un coup, puis annulation", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  const avant = await page.evaluate(() => JSON.stringify([S.meta.categories, S.meta.budgets, rawTx()]));
  await page.locator("#view [data-act=merge-cat]").click();
  await page.locator('#sheet button[type="submit"]').click();
  await expect(page.locator("#f-err")).toContainText("Choisissez la catégorie à garder");
  await page.evaluate(() => { const s = $("#m-keep"); s.value = "k-resto"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect(page.locator('input[name=mc][value="k-resto"]')).toBeHidden(); // celle qu'on garde n'est pas proposée
  await page.locator('input[name=mc][value="k-cafe"]').check(); await page.locator('input[name=mc][value="k-sortie"]').check();
  await expect(page.locator("#m-sum")).toContainText("3 opérations"); await expect(page.locator("#m-sum")).toContainText("Cinéma"); await expect(page.locator("#m-sum")).toContainText("budget mensuel");
  await page.locator('#sheet button[type="submit"]').click();
  expect(await toast(page)).toContain("2 catégories fusionnées dans « Restos »");
  expect(await catDe(page)).toEqual({ o1: "k-resto", o2: "k-resto", o3: "k-resto", o4: "k-r-bar", o5: "k-s-cine" }); // « Bars » rejoint « bars », Cinéma change de parente
  const m = await page.evaluate(() => ({ ids: S.meta.categories.map(c => c.id), cine: cat("k-s-cine").parent, buds: S.meta.budgets.map(b => b.id + b.cat), rec: S.meta.recurring.find(r => r.id === "r1").cat, tpl: S.meta.templates[0].cat }));
  for (const x of ["k-cafe", "k-sortie", "k-s-bar"]) expect(m.ids).not.toContain(x);
  expect(m).toMatchObject({ cine: "k-resto", rec: "k-resto", tpl: "k-resto", buds: ["b1k-resto", "b3k-resto", "b4k-resto"] });
  await page.click("#toast-undo");
  expect(await page.evaluate(() => JSON.stringify([S.meta.categories, S.meta.budgets, rawTx()]))).toBe(avant);
  sansErreur(page);
});

test("depuis une catégorie : elle est proposée comme celle à garder ; garder une sous-catégorie de la fusionnée", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  await page.click('[data-act="edit-cat"][data-id="k-s-cine"]'); await page.click("#sheet [data-act=merge-cat]");
  await expect(page.locator("#m-keep")).toHaveValue("k-s-cine");
  await page.locator('input[name=mc][value="k-sortie"]').check();
  await page.locator('#sheet button[type="submit"]').click();
  expect(await page.evaluate(() => [cat("k-s-cine").parent, cat("k-s-bar").parent, cat("k-sortie")])).toEqual(["", "k-s-cine", null].map((x, i) => i === 2 ? undefined : x));
  expect((await catDe(page)).o3).toBe("k-s-cine");
  sansErreur(page);
});

test("choix de la catégorie à garder dans la liste, revenus à part, fusions à la suite", async ({ page }) => {
  await ouvrir(page); await commencer(page); await prepare(page);
  await page.locator("#view [data-act=merge-cat]").click(); await choisir(page, "m-keep", "Restos");
  if (await page.locator("#pick").isVisible()) await page.locator("#pick [role=option]", { hasText: "Restos" }).first().click();
  await expect(page.locator("#m-keep")).toHaveValue("k-resto");
  expect(await page.locator('input[name=mc][value="r-sal"]').count()).toBe(0);
  await page.evaluate(() => { closeSheet(); mergeCats(["k-cafe"], "k-resto"); mergeCats(["k-resto"], "k-sortie"); });
  expect(await page.evaluate(() => S.meta.merged.filter(x => x.id === "k-cafe" || x.id === "k-resto").map(x => x.id + ">" + x.to).sort())).toEqual(["k-cafe>k-sortie", "k-resto>k-sortie"]);
  sansErreur(page);
});

test("catégories qui se ressemblent : mêmes noms cochés d'avance, noms proches demandés, refus retenu", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  expect(await page.evaluate(() => simGroups("dep").length + simGroups("rev").length)).toBe(0); // rien à proposer dans les catégories de départ
  await page.evaluate(() => {
    const c = (id, name, parent = "") => ({ id, name, kind: "dep", parent, icon: "📦", color: "#2a78d6" });
    S.meta.categories.push(c("k1", "Restaurant"), c("k2", "restaurants "), c("k3", "Réstaurant"), c("k4", "Pharmacie"), c("k5", "Pharmcie"), c("k6", "Taxi"), c("k7", "Taxe"),
      c("k8", "Divers", "c-alim"), c("k9", "Divers", "c-lois"), c("k10", "Abonnements"), c("k11", "Abo"));
    touch("meta"); ["k2", "k2", "k5"].forEach((cat, i) => touch(...putTx({ id: "s" + i, t: "dep", amt: 100, acc: S.meta.accounts[0].id, cat, note: "", date: today() })));
    location.hash = "categories"; catKind = "dep"; render();
  });
  const g = await page.evaluate(() => simGroups("dep").map(x => [x.list.map(c => c.id).join(), x.sure]));
  // les deux « Divers » rangés sous des catégories différentes ne forment pas un groupe entre eux, mais ressemblent à la catégorie « Divers »
  expect(g).toEqual([["c-div,k8,k9", false], ["k2,k1,k3", true], ["k5,k4", false], ["k6,k7", false]]);
  await page.locator("#view [data-act=sim-cat]").click();
  const coche = i => page.locator('input[name=sg]').nth(i);
  await expect(coche(1)).toBeChecked(); await expect(coche(0)).not.toBeChecked(); await expect(coche(2)).not.toBeChecked();
  await expect(page.locator("#sheet")).toContainText("est-ce la même ?");
  await coche(2).check(); // Pharmacie / Pharmcie : oui ; Taxi / Taxe et Divers : non
  await page.locator('#sheet button[type="submit"]').click();
  expect(await toast(page)).toContain("3 catégories fusionnées");
  expect(await page.evaluate(() => ["k1", "k2", "k3", "k4", "k5", "k6", "k7", "k8"].filter(id => cat(id)))).toEqual(["k2", "k5", "k6", "k7", "k8"]);
  expect(await page.evaluate(() => simGroups("dep").length)).toBe(0); // les refus ne sont plus proposés
  await expect(page.locator("#view [data-act=sim-cat]")).toHaveCount(0);
  await page.click("#toast-undo"); expect(await page.evaluate(() => !!cat("k1"))).toBe(true);
  // dans la fusion à la main, les noms proches de la catégorie gardée sont signalés
  await page.locator("#view [data-act=merge-cat]").click();
  await page.evaluate(() => { const s = $("#m-keep"); s.value = "k6"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect(page.locator('label:has(input[value="k7"]) .m-near')).toBeVisible(); await expect(page.locator('label:has(input[value="k4"]) .m-near')).toBeHidden();
  sansErreur(page);
});
