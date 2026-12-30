// Widget de l'écran d'accueil (appli installée) : résumé écrit pour le widget et ouverture par floussi://depense.
const { test, expect } = require("@playwright/test");
const { jourFixe, commencer, sansErreur } = require("./aide");

/** Ouvre l'appli comme dans la version installée, avec un système de fichiers et un module App simulés. */
async function natif(page, url = null) {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message)); page.erreurs = erreurs;
  await page.addInitScript(launch => {
    const files = JSON.parse(sessionStorage.getItem("__fs") || "{}"), ls = {};
    window.__fs = files; window.__ls = ls;
    const save = () => sessionStorage.setItem("__fs", JSON.stringify(files));
    window.Capacitor = {isNativePlatform: () => true, getPlatform: () => "android", Plugins: {
      Filesystem: {
        writeFile: async o => { files[o.directory + "/" + o.path] = o.data; save(); return {uri: "file:///" + o.path}; },
        readFile: async o => { const d = files[o.directory + "/" + o.path]; if (d == null) throw new Error("absent"); return {data: d}; },
        readdir: async () => ({files: []}),
        deleteFile: async o => { delete files[o.directory + "/" + o.path]; save(); }
      },
      App: {
        addListener: (n, f) => { (ls[n] = ls[n] || []).push(f); return Promise.resolve({remove() {}}); },
        getLaunchUrl: async () => (launch ? {url: launch} : undefined)
      }
    }};
  }, url);
  await jourFixe(page);
  await page.goto("/index.html");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("carnet-prefs", JSON.stringify({ lang: "fr", tuto: 1 })); indexedDB.deleteDatabase("flousi"); });
  await page.reload();
  await expect(page.locator("#view")).not.toBeEmpty();
}
const resume = page => page.evaluate(() => { const t = __fs["DATA/floussi/widget.json"]; return t ? JSON.parse(t) : null; });

test("le widget reçoit le solde par devise, traduit et masqué si un code est activé", async ({ page }) => {
  await natif(page);
  await commencer(page);
  await page.evaluate(() => widgetSave(true));
  await expect.poll(() => resume(page)).not.toBeNull();
  let r = await resume(page);
  const attendu = await page.evaluate(() => usedCurs().map(c => fmt(S.meta.accounts.filter(a => a.cur === c).reduce((s, a) => s + balance(a), 0), c)));
  expect(r).toMatchObject({hidden: false, title: "Solde", add: "+ Dépense"});
  expect(r.lines.map(l => l.amount)).toEqual(attendu.slice(0, 3));
  expect(r.accent).toMatch(/^#[0-9A-F]{6}$/i);
  // le résumé suit les nouvelles opérations
  await page.evaluate(() => { const a = S.meta.accounts[0]; a.initial += 100000; });
  await page.evaluate(() => { localSave(); widgetSave(true); });
  await expect.poll(async () => (await resume(page)).lines[0].amount).not.toBe(r.lines[0].amount);
  // code activé : plus aucun montant
  await page.evaluate(() => { setPin("1234"); widgetSave(true); });
  await expect.poll(async () => (await resume(page)).hidden).toBe(true);
  r = await resume(page);
  expect(r.lines).toBeUndefined();
  expect(r.budget).toBeUndefined();
  expect(r.due).toBeUndefined();
  expect(r.goal).toBeUndefined();
  expect(r.note).toContain("code");
  sansErreur(page);
});

test("en arabe, le widget est en arabe et de droite à gauche", async ({ page }) => {
  await natif(page);
  await commencer(page);
  await page.evaluate(() => { P.lang = "ar"; savePrefs(); });
  await page.reload();
  await page.evaluate(() => widgetSave(true));
  await expect.poll(async () => (await resume(page) || {}).rtl).toBe(true);
  expect((await resume(page)).add).toBe("+ مصروف");
  sansErreur(page);
});

test("« + Dépense » du widget ouvre la saisie d'une dépense", async ({ page }) => {
  await natif(page);
  await expect(page.locator("#wrap")).toBeHidden();
  await page.evaluate(() => __ls.appUrlOpen.forEach(f => f({url: "floussi://depense"})));
  await expect(page.locator("#wrap")).toBeVisible();
  await expect(page.locator("#f-t-dep")).toBeChecked();
  sansErreur(page);
});

test("appli lancée par le widget : la saisie s'ouvre au démarrage", async ({ page }) => {
  await natif(page, "floussi://depense");
  await expect(page.locator("#wrap")).toBeVisible();
  await expect(page.locator("#f-t-dep")).toBeChecked();
  sansErreur(page);
});

test("grand widget : budget du mois, échéances à venir et objectif d'épargne", async ({ page }) => {
  await natif(page);
  await commencer(page);
  const c = await page.evaluate(() => {
    const a = S.meta.accounts[0], c = a.cur, d = today();
    S.meta.budgets.push({id: "b-w", cat: "", cur: c, limit: 100000});
    S.meta.recurring.push({id: "r-w", t: "dep", acc: a.id, cat: S.meta.categories.find(k => k.kind === "dep").id, amt: 35000, note: "Loyer", unit: "m", every: 1, start: addDays(d, 3), end: "", k: 0, mode: "manual", paused: false});
    const s = S.meta.accounts.find(x => x.id !== a.id && x.cur === c) || a;
    S.meta.goals = [{id: "g-w", name: "Istanbul", icon: "✈️", target: 1000000, date: addDays(d, 200), acc: s.id, start: 620000, created: d}];
    localSave(); widgetSave(true); return c;
  });
  await expect.poll(async () => (await resume(page) || {}).v).toBe(2);
  const r = await resume(page);
  const dep = await page.evaluate(c => monthFlows(today().slice(0, 7), curF(c)).dep, c);
  expect(r.budget.pct).toBe(Math.round(dep / 1000));
  expect(r.budget.of).toContain("1");
  expect(r.month.dep.startsWith("−")).toBe(true);
  expect(r.addRev).toBe("+ Revenu");
  expect(r.goal).toMatchObject({name: "Istanbul", pct: 62});
  expect(r.goal.line).toContain("sur");
  expect(r.due.items.length).toBeGreaterThan(0);
  expect(r.due.items.length).toBeLessThanOrEqual(3);
  expect(r.due.next).toContain(" : ");
  sansErreur(page);
});

test("les lignes du grand widget ouvrent l'écran correspondant", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => __ls.appUrlOpen.forEach(f => f({url: "floussi://budgets"})));
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#budgets");
  await page.evaluate(() => __ls.appUrlOpen.forEach(f => f({url: "floussi://revenu"})));
  await expect(page.locator("#wrap")).toBeVisible();
  sansErreur(page);
});
