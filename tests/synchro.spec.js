// Synchronisation entre appareils (CozyMoney Premium) : plusieurs appareils simulés partagent un même espace en ligne simulé.
const { test, expect } = require("@playwright/test");
const { jourFixe, toast, sansErreur, PNG, nouvelle } = require("./aide");

/** Espace en ligne commun aux appareils d'un test (iCloud ou Google Drive simulé). */
const nuage = () => ({ fichiers: new Map(), n: 0, coupe: false, panne: null });

/** Ouvre un appareil : appli installée, Premium actif, système de fichiers propre à l'appareil et gardé d'une ouverture à l'autre. */
async function appareil(browser, cloud, nom, { pro = true, commence = true, plateforme = "ios" } = {}) {
  const ctx = await browser.newContext(), page = await ctx.newPage(), fs = new Map();
  page.erreurs = []; page.on("pageerror", e => page.erreurs.push(e.message)); page.fs = fs;
  await page.exposeFunction("__nuage", (op, name, data) => {
    if (cloud.coupe) return { err: "offline" };
    if (cloud.panne) return { err: cloud.panne.code, msg: cloud.panne.message };
    if (op === "list") return { files: [...cloud.fichiers].map(([name, f]) => ({ name, rev: f.rev })) };
    if (op === "read") return { data: cloud.fichiers.get(name).data };
    if (op === "write") { const rev = "r" + ++cloud.n; cloud.fichiers.set(name, { rev, data }); return { rev }; }
    if (op === "remove") { cloud.fichiers.delete(name); return {}; }
  });
  await page.exposeFunction("__fs", (op, k, v) => { if (op === "w") fs.set(k, v); else if (op === "d") fs.delete(k); else if (op === "l") return [...fs.keys()].filter(x => x.startsWith(k + "/")).map(x => x.slice(k.length + 1)); else return fs.has(k) ? fs.get(k) : null; });
  await page.addInitScript(([nom, pro, plateforme]) => {
    const n = async (...a) => { const r = await __nuage(...a); if (r.err) throw Object.assign(new Error(r.msg || r.err), { code: r.err }); return r; };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => plateforme, Plugins: {
      FloussiSync: { connect: async () => ({ device: nom }), list: () => n("list"), read: o => n("read", o.name), write: o => n("write", o.name, o.data), remove: o => n("remove", o.name) },
      Filesystem: {
        writeFile: async o => { await __fs("w", o.directory + "/" + o.path, o.data); return { uri: o.path }; },
        readFile: async o => { const d = await __fs("r", o.directory + "/" + o.path); if (d == null) throw new Error("absent"); return { data: d }; },
        readdir: async o => ({ files: (await __fs("l", o.directory + "/" + o.path)).map(name => ({ name })) }),
        deleteFile: async o => { await __fs("d", o.directory + "/" + o.path); } }
    } };
    if (!localStorage.getItem("carnet-prefs")) localStorage.setItem("carnet-prefs", JSON.stringify({ lang: "fr", tuto: 1, autoCopy: false, pro: pro ? { on: 1, life: 1, until: "" } : { on: 0 } }));
  }, [nom, pro, plateforme]);
  await jourFixe(page);
  await page.goto("/index.html");
  await expect(page.locator("#view")).not.toBeEmpty();
  if (commence) await page.evaluate(() => { demo = false; S = { meta: migrate(freshMeta()), months: {} }; localSave(); render(); });
  return page;
}
const ajoute = (page, id, amt, plus = {}) => page.evaluate(([id, amt, plus]) => { const t = { id, t: "dep", amt, acc: "a-mad", cat: "c-alim", note: id, date: today(), ...plus }; touch(...putTx(t)); }, [id, amt, plus]);
const ops = page => page.evaluate(() => rawTx().map(t => t.id + ":" + t.amt).sort());
/** un passage de synchronisation, sans attendre la minuterie */
const passe = page => page.evaluate(async () => { while (syBusy) await new Promise(r => setTimeout(r, 20)); return syCycle(); });
async function active(page) { await page.evaluate(() => { location.hash = "synchro"; }); await page.click('[data-act="sync-on"]'); await expect.poll(() => toast(page)).toContain("Synchronisation activée"); await page.evaluate(() => { document.getElementById("toast").hidden = true; }); }
const memeContenu = async (...pages) => { const c = await Promise.all(pages.map(p => p.evaluate(() => { const trie = o => Array.isArray(o) ? o.map(trie) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map(k => [k, trie(o[k])])) : o; const { updatedAt, zakat, ...m } = clone(S.meta); m.recurring.forEach(r => { r.open = r.open || []; r.skip = r.skip || []; }); return JSON.stringify(trie({ m, t: rawTx().slice().sort((a, b) => a.id < b.id ? -1 : 1) })); }))); for (const x of c) expect(JSON.parse(x)).toEqual(JSON.parse(c[0])); };

test("deux appareils modifiés hors connexion : tout est gardé, les suppressions passent", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "iPhone"), b = await appareil(browser, c, "iPad", { commence: false });
  await ajoute(a, "x1", 100); await ajoute(a, "x2", 200);
  await active(a); await active(b);
  expect(await ops(b)).toEqual(["x1:100", "x2:200"]); // l'appareil neuf reçoit tout
  // le même mois est modifié des deux côtés, sans connexion
  c.coupe = true;
  await ajoute(a, "a1", 11); await ajoute(b, "b1", 22);
  await b.evaluate(() => { const m = removeTx("x1"); touch("tx-" + m); });
  await a.evaluate(() => { const t = rawTx().find(t => t.id === "x2"); t.amt = 999; touch("tx-" + t.date.slice(0, 7)); });
  expect(await passe(a)).toBe(false); expect(await a.evaluate(() => syErr)).toBe("offline");
  c.coupe = false;
  await passe(a); await passe(b); await passe(a);
  expect(await ops(a)).toEqual(["a1:11", "b1:22", "x2:999"]);
  await memeContenu(a, b);
  // plus rien à dire : aucun aller-retour sans fin
  const n = c.n; for (let i = 0; i < 3; i++) { await passe(a); await passe(b); }
  expect(c.n).toBe(n);
  await a.evaluate(() => render()); await expect(a.locator("#view")).toContainText("iPad");
  sansErreur(a); sansErreur(b);
});

test("même opération modifiée des deux côtés : la dernière modification gagne partout", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  const met = (p, v) => p.evaluate(v => { const t = rawTx().find(t => t.id === "x"); t.amt = v; touch("tx-" + t.date.slice(0, 7)); }, v);
  await met(b, 500); await new Promise(r => setTimeout(r, 60));
  await a.evaluate(() => { const m = Date.now() + 5000; Date.now = () => m; }); await met(a, 700);
  await passe(b); await passe(a); await passe(b);
  expect(await ops(a)).toEqual(["x:700"]); await memeContenu(a, b);
  sansErreur(a); sansErreur(b);
});

test("supprimer un compte encore utilisé ailleurs : il est rétabli avec son opération", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  await a.evaluate(() => { S.meta.accounts = S.meta.accounts.filter(x => x.id !== "a-esp"); touch("meta"); });
  await ajoute(b, "esp", 50, { acc: "a-esp" });
  await passe(a); await passe(b); await passe(a); await passe(b);
  for (const p of [a, b]) expect(await p.evaluate(() => !!acc("a-esp"))).toBe(true);
  await memeContenu(a, b);
  sansErreur(a); sansErreur(b);
});

test("devise de référence changée ici, cours modifié là : les cours restent justes", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  await a.evaluate(() => setBase("EUR"));
  await b.evaluate(() => { S.meta.currencies.find(x => x.code === "EUR").rate = 12.5; touch("meta"); });
  await a.evaluate(() => { undoFn = null; });
  await passe(a); await passe(b); await passe(a); await passe(b);
  for (const p of [a, b]) { expect(await p.evaluate(() => base())).toBe("EUR"); expect(await p.evaluate(() => curOf("MAD").rate)).toBeCloseTo(1 / 12.5, 9); }
  sansErreur(a); sansErreur(b);
});

test("récurrence automatique : l'appareil resté fermé ne ressuscite pas une échéance supprimée ni n'écrase un nouveau montant", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  await a.evaluate(() => { S.meta.recurring.push({ id: "rc1", t: "dep", amt: 5000, acc: "a-mad", cat: "c-log", note: "Loyer", unit: "d", every: 1, start: addDays(today(), 1), end: "", k: 0, mode: "auto", paused: false }); touch("meta"); });
  await passe(a); await passe(b);
  for (const p of [a, b]) await p.clock.setFixedTime(await p.evaluate(() => Date.now() + 2 * 864e5));
  c.coupe = true; await a.evaluate(() => runAuto(true)); await passe(a); // les échéances sont créées sans connexion…
  await a.evaluate(() => { const r = recOf("rc1"); r.amt = 6000; touch("meta"); touch("tx-" + removeTx("r-rc1-" + today())); }); // … puis l'une est supprimée
  await passe(a); c.coupe = false; await passe(a);
  await b.evaluate(() => runAuto(true)); await passe(b); await passe(a); await passe(b);
  for (const p of [a, b]) { expect(await p.evaluate(() => recOf("rc1").amt)).toBe(6000); expect(await p.evaluate(() => rawTx().filter(t => t.rec === "rc1").length)).toBe(1); }
  await memeContenu(a, b);
  sansErreur(a); sansErreur(b);
});

test("deuxième appareil déjà rempli : réunir ou remplacer", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B"), d = await appareil(browser, c, "D");
  await a.evaluate(() => { acc("a-mad").initial = 123400; touch("meta"); });
  await ajoute(a, "x", 100); await ajoute(b, "y", 200); await ajoute(d, "z", 300);
  await active(a);
  for (const [p, v] of [[b, "merge"], [d, "replace"]]) {
    await p.evaluate(() => { location.hash = "synchro"; }); await p.click('[data-act="sync-on"]');
    await expect(p.locator("#sheet")).toContainText("déjà synchronisées");
    await p.click(`[data-act="sync-join"][data-v="${v}"]`);
    await expect.poll(() => toast(p)).toContain("Synchronisation activée");
  }
  expect(await ops(b)).toEqual(["x:100", "y:200"]);
  expect(await b.evaluate(() => acc("a-mad").initial)).toBe(123400); // la version déjà synchronisée est gardée
  expect(await ops(d)).toEqual(["x:100", "y:200"]);
  await passe(a); await memeContenu(a, b, d);
  sansErreur(a); sansErreur(b); sansErreur(d);
});

test("rien ne bouge pendant une saisie ; la fusion attend la fermeture de la feuille", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  await ajoute(a, "nouveau", 5); await passe(a);
  await b.evaluate(() => { location.hash = "accueil"; });
  await nouvelle(b); await b.fill("#f-amt", "42");
  await b.evaluate(() => { syCycle(); }); await b.waitForTimeout(900);
  expect(await ops(b)).toEqual(["x:100"]); await expect(b.locator("#f-amt")).toHaveValue("42");
  await b.keyboard.press("Escape");
  await expect.poll(() => ops(b)).toEqual(["nouveau:5", "x:100"]);
  sansErreur(b);
});

test("photo du ticket : envoyée, reçue, puis supprimée en ligne avec l'opération", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  const img = "data:image/png;base64," + PNG.toString("base64");
  await a.evaluate(async img => { PHOTOS.p1 = img; await IDB.set("ph-p1", img); }, img);
  await ajoute(a, "p1", 100, { ph: 1 }); await active(a); await active(b);
  expect(await b.evaluate(() => PHOTOS.p1)).toBe(img);
  await a.evaluate(() => touch("tx-" + removeTx("p1"))); await passe(a); await passe(b);
  expect([...c.fichiers.keys()].filter(k => k.startsWith("ph-"))).toEqual([]);
  sansErreur(a); sansErreur(b);
});

test("données en ligne supprimées : les autres appareils s'arrêtent et gardent leurs données", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  await a.click('[data-act="sync-wipe"]'); await a.click('#sheet button[type="submit"]');
  await expect.poll(() => c.fichiers.size).toBe(0);
  await passe(b);
  expect(await b.evaluate(() => P.sync)).toBe(false); expect(await ops(b)).toEqual(["x:100"]); expect(c.fichiers.size).toBe(0);
  await expect(b.locator("#view")).toContainText("arrêtée sur cet appareil");
  sansErreur(a); sansErreur(b);
});

test("« Tout effacer » ne vide que cet appareil", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100); await active(a); await active(b);
  await b.evaluate(() => { location.hash = "donnees"; });
  await b.click('[data-act="reset"]'); await expect(b.locator("#sheet")).toContainText("vos autres appareils gardent leurs données");
  await b.click('#sheet button[type="submit"]');
  await expect.poll(() => ops(b)).toEqual([]);
  expect(await b.evaluate(() => syOn())).toBe(false);
  await passe(a); expect(await ops(a)).toEqual(["x:100"]);
  sansErreur(a); sansErreur(b);
});

test("réouverture : l'état est retrouvé, et des données relues trop anciennes n'effacent rien ailleurs", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A");
  await ajoute(a, "x", 100); await active(a);
  const vieux = await a.evaluate(() => JSON.stringify(S));
  await a.clock.fastForward(5000);
  await ajoute(a, "y", 200); await passe(a);
  // toutes les copies locales sont revenues en arrière, seul l'état de synchronisation est à jour
  await a.waitForTimeout(1300);
  await a.evaluate(async v => { clearTimeout(idbT); clearTimeout(nT); localStorage.setItem(LS, v); await IDB.set("data", JSON.parse(v)); }, vieux);
  for (const k of [...a.fs.keys()]) if (k.endsWith("floussi/donnees.json")) a.fs.delete(k);
  await a.reload(); await passe(a);
  await expect.poll(() => ops(a)).toEqual(["x:100", "y:200"]);
  sansErreur(a);
});

test("version gratuite : la synchronisation est présentée comme une fonction Premium et n'envoie rien", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A", { pro: false });
  await a.evaluate(() => { location.hash = "reglages"; });
  await a.click('a[href="#synchro"]');
  await expect(a.locator("#view .pro-teaser")).toContainText("Synchronisation entre vos appareils");
  await a.click('[data-act="pro"]'); await expect(a.locator("#sheet .pro-top")).toContainText("Synchronisation entre vos appareils");
  await expect(a.locator("#sheet")).not.toContainText("stockage iCloud");
  await a.evaluate(() => { P.sync = true; }); await passe(a); expect(c.fichiers.size).toBe(0);
  sansErreur(a);
});

test("échec de réglage d'iCloud : le message d'origine est affiché en détail, pas pour une simple coupure", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A");
  c.panne = { code: "setup", message: "Couldn't get container configuration <b>iCloud</b>" };
  await a.evaluate(() => { location.hash = "synchro"; }); await a.click('[data-act="sync-on"]');
  await expect(a.locator("#view")).toContainText("iCloud n'est pas encore prêt dans cette version de l'appli.");
  await expect(a.locator("#sync-det")).toHaveText("Détail technique : Couldn't get container configuration <b>iCloud</b>");
  expect(await a.evaluate(() => P.sync)).toBeFalsy(); expect(c.fichiers.size).toBe(0);
  c.panne = null; await active(a); await expect(a.locator("#sync-det")).toHaveCount(0);
  await ajoute(a, "x1", 500); c.panne = { code: "error", message: "Cannot create new type Fichier in production schema" };
  await passe(a); await a.evaluate(() => render());
  await expect(a.locator("#sync-st")).toContainText("La synchronisation n'a pas abouti");
  await expect(a.locator("#sync-det")).toContainText("Cannot create new type Fichier in production schema");
  c.panne = null; c.coupe = true; await ajoute(a, "x2", 700); await passe(a); await a.evaluate(() => render());
  await expect(a.locator("#sync-st")).toContainText("Pas de connexion"); await expect(a.locator("#sync-det")).toHaveCount(0);
  c.coupe = false; await passe(a); await a.evaluate(() => render());
  await expect(a.locator("#sync-st")).toContainText("Tout est à jour"); await expect(a.locator("#sync-det")).toHaveCount(0);
  sansErreur(a);
});

test("trois appareils, 90 modifications au hasard avec coupures : tous finissent identiques, sans rien perdre", async ({ browser }) => {
  const c = nuage(), ps = [await appareil(browser, c, "A")];
  await ajoute(ps[0], "x", 1); await active(ps[0]);
  for (const n of ["B", "C"]) { const p = await appareil(browser, c, n, { commence: false }); await active(p); ps.push(p); }
  let g = 12345; const h = n => (g = (g * 1103515245 + 12345) % 2147483648) % n;
  const crees = new Set(), touches = new Set();
  for (let i = 0; i < 90; i++) {
    const p = ps[h(3)], q = h(10), id = "f" + i;
    if (q < 4) { crees.add(id); await ajoute(p, id, 1 + h(900), { date: await p.evaluate(n => addDays(today(), -n), h(70)) }); }
    else if (q < 6) { const r = await p.evaluate(([n, amt, del]) => { const l = rawTx().filter(t => t.id !== "x"); if (!l.length) return ""; const t = l[n % l.length], m = "tx-" + t.date.slice(0, 7);
        if (del) removeTx(t.id); else { t.amt = amt; if (amt % 2) { removeTx(t.id); t.date = addDays(t.date, -31); touch(...putTx(t)); } } touch(m); return del ? t.id : ""; }, [h(999), 1 + h(900), q === 5]); if (r) touches.add(r); }
    else if (q === 6) await p.evaluate(id => { S.meta.categories.push({ id: "c-" + id, kind: "dep", name: id, parent: "", icon: "📦", color: "#2a78d6" }); touch("meta"); }, id);
    else if (q === 7) await p.evaluate(n => { const a = S.meta.accounts; a.push(a.splice(n % a.length, 1)[0]); touch("meta"); }, h(9));
    else { c.coupe = h(3) === 0; await passe(p); c.coupe = false; }
  }
  for (let k = 0; k < 2; k++) for (const p of ps) await passe(p);
  await memeContenu(...ps);
  const ids = new Set((await ops(ps[0])).map(x => x.split(":")[0]));
  for (const id of crees) if (!touches.has(id)) expect(ids.has(id), id).toBe(true); // jamais supprimée : toujours là
  const n = c.n; for (const p of ps) await passe(p); expect(c.n).toBe(n);
  for (const p of ps) sansErreur(p);
});

/* ---------- catégories fusionnées ---------- */
const fusion = (p, ids, keep) => p.evaluate(([ids, keep]) => mergeCats(ids, keep), [ids, keep]);
const catDe = (p, id) => p.evaluate(id => rawTx().find(t => t.id === id).cat, id);
const existe = (p, id) => p.evaluate(id => !!cat(id), id);

test("catégorie fusionnée ici, encore utilisée hors connexion là-bas : elle ne revient pas", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100, { cat: "c-shop" }); await active(a); await active(b);
  await b.evaluate(() => { // hors connexion : une opération, un budget, une récurrence, un modèle et une sous-catégorie sur l'ancienne
    S.meta.budgets.push({ id: "bb", cat: "c-shop", cur: "MAD", limit: 9000 });
    S.meta.recurring.push({ id: "rr", t: "dep", amt: 5, acc: "a-mad", cat: "c-shop", note: "", unit: "m", every: 1, start: addDays(today(), 9), end: "", k: 0, mode: "manual" });
    S.meta.templates.push({ id: "tt", name: "", t: "dep", amt: 5, acc: "a-mad", cat: "c-shop", note: "", tags: [] });
    S.meta.categories.push({ id: "c-new", name: "Habits", kind: "dep", parent: "c-shop", icon: "📦", color: "#2a78d6" }); touch("meta"); });
  await ajoute(b, "y", 50, { cat: "c-shop" });
  await a.evaluate(() => { S.meta.budgets.push({ id: "ba", cat: "c-div", cur: "MAD", limit: 1000 }); touch("meta"); });
  await fusion(a, ["c-shop"], "c-div");
  for (const p of [a, b, a, b]) await passe(p);
  for (const p of [a, b]) {
    expect(await existe(p, "c-shop")).toBe(false);
    expect(await catDe(p, "x")).toBe("c-div"); expect(await catDe(p, "y")).toBe("c-div");
    expect(await p.evaluate(() => [recOf("rr").cat, S.meta.templates[0].cat, cat("c-new").parent, S.meta.budgets.map(x => x.id).join()])).toEqual(["c-div", "c-div", "c-div", "ba"]);
  }
  await memeContenu(a, b);
  const n = c.n; for (const p of [a, b, a, b]) await passe(p); expect(c.n).toBe(n);
  sansErreur(a); sansErreur(b);
});

test("fusions croisées sur deux appareils : une seule catégorie reste, la même partout", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false });
  await ajoute(a, "x", 100, { cat: "c-shop" }); await ajoute(a, "y", 100, { cat: "c-lois" }); await active(a); await active(b);
  await fusion(a, ["c-shop"], "c-lois"); await fusion(b, ["c-lois"], "c-shop");
  for (const p of [a, b, a, b, a]) await passe(p);
  for (const p of [a, b]) {
    expect([await existe(p, "c-shop"), await existe(p, "c-lois")].filter(Boolean).length).toBe(1);
    for (const id of ["x", "y"]) expect(await existe(p, await catDe(p, id))).toBe(true);
  }
  await memeContenu(a, b);
  sansErreur(a); sansErreur(b);
});

test("fusion annulée après synchronisation, et appareil rattaché après la fusion", async ({ browser }) => {
  const c = nuage(), a = await appareil(browser, c, "A"), b = await appareil(browser, c, "B", { commence: false }), d = await appareil(browser, c, "D");
  await ajoute(a, "x", 100, { cat: "c-shop" }); await fusion(a, ["c-educ"], "c-div"); await active(a); await active(b);
  // D a encore « Éducation », avec une opération : il rejoint après la fusion
  await ajoute(d, "z", 7, { cat: "c-educ" });
  await d.evaluate(() => { location.hash = "synchro"; }); await d.click('[data-act="sync-on"]'); await d.click('[data-act="sync-join"][data-v="merge"]');
  await expect.poll(() => toast(d)).toContain("Synchronisation activée");
  for (const p of [a, b, d]) await passe(p);
  for (const p of [a, b, d]) { expect(await existe(p, "c-educ")).toBe(false); expect(await catDe(p, "z")).toBe("c-div"); }
  // fusion puis retour en arrière
  await a.evaluate(() => { window.avant = clone(S); mergeCats(["c-shop"], "c-div"); });
  await passe(a); await passe(b); expect(await existe(b, "c-shop")).toBe(false);
  await a.evaluate(() => { S = window.avant; touch(...docIds()); });
  for (const p of [a, b, a, b, d]) await passe(p);
  for (const p of [a, b, d]) { expect(await existe(p, "c-shop")).toBe(true); expect(await catDe(p, "x")).toBe("c-shop"); }
  await memeContenu(a, b, d);
  sansErreur(a); sansErreur(b); sansErreur(d);
});
