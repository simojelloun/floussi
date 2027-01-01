// Corrections de l'audit du 25 décembre 2026 : un test par défaut reproduit.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur, categorie, nouvelle } = require("./aide");

/** Capacitor simulé : les fichiers du téléphone sont gardés dans sessionStorage, qui survit au rechargement de la page. */
const natif = page => page.addInitScript(() => {
  const K = "__fs", get = () => JSON.parse(sessionStorage.getItem(K) || "{}"), put = o => sessionStorage.setItem(K, JSON.stringify(o)), key = (d, p) => (d || "DOCUMENTS") + ":" + p;
  window.Capacitor = { isNativePlatform: () => true, Plugins: {
    Filesystem: {
      async writeFile({ path, data, directory }) { const o = get(); o[key(directory, path)] = data; put(o); return { uri: "file:///" + key(directory, path) }; },
      async readFile({ path, directory }) { const o = get(), k = key(directory, path); if (!(k in o)) throw new Error("absent"); return { data: o[k] }; },
      async readdir({ path, directory }) { const o = get(), pre = key(directory, path) + "/"; return { files: Object.keys(o).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes("/")).map(k => ({ name: k.slice(pre.length) })) }; },
      async deleteFile({ path, directory }) { const o = get(); delete o[key(directory, path)]; put(o); } },
    App: { addListener() { return { remove() {} }; } } } };
});
const fichiers = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("__fs") || "{}"));
const op = (page, note, jours = 0, amt = 5000) => page.evaluate(([note, jours, amt]) => { touch(...putTx({id: uid(), t: "dep", amt, acc: S.meta.accounts[0].id, cat: "c-alim", date: addDays(today(), jours), note})); render(); }, [note, jours, amt]);

test("une opération payée compte tout de suite dans le solde, même datée dans le futur ; une prévisionnelle ou une échéance, non", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await op(page, "hier", -1, 1000); await op(page, "dans 3 jours", 3, 5000);
  const r = await page.evaluate(() => { const a = S.meta.accounts[0], f = forecast(addDays(today(), 10));
    return {solde: balance(a), hier: balAt(a, addDays(today(), -1)), j3: balAt(a, addDays(today(), 3)), depart: f.start[a.id], fin: f.end[a.id]}; });
  expect(r).toEqual({solde: -6000, hier: -1000, j3: -6000, depart: -6000, fin: -6000});
  // petite courbe, courbe en grand et bandeau de l'Accueil finissent sur ce même solde ; hier n'a pas bougé
  expect(await page.evaluate(() => { const a = S.meta.accounts[0], s = balanceSeries({has: x => x.id === a.id, out: a.cur}, false, {from: addDays(today(), -29), to: today()}); return [s.at(-1).v, s.at(-2).v, accSpark(a, balance(a)).diff]; })).toEqual([-6000, -1000, -6000]);
  // ni une prévisionnelle, ni une échéance à venir ne compte ; l'échéance marquée payée en avance, si
  expect(await page.evaluate(() => { const a = S.meta.accounts[0], d = addDays(today(), 4), v = [];
    putTx({id: "pv", t: "dep", plan: 1, amt: 700, acc: a.id, cat: "c-alim", date: d, note: ""}); v.push(balance(a)); removeTx("pv");
    const r = {id: "av", t: "dep", amt: 300, acc: a.id, cat: "c-log", note: "Loyer", unit: "m", every: 1, start: d, end: "", k: 0, mode: "manual", paused: false};
    S.meta.recurring.push(r); v.push(balance(a)); recPay(r, d); v.push(balance(a)); recUnpay(r, d); v.push(balance(a)); S.meta.recurring.pop(); touch("meta"); return v; })).toEqual([-6000, -6000, -6300, -6000]);
  // le jour venu, le solde ne change pas
  await page.clock.fastForward(3 * 864e5);
  expect(await page.evaluate(() => balance(S.meta.accounts[0]))).toBe(-6000);
  // à l'enregistrement, l'appli dit qu'elle compte déjà
  await nouvelle(page); await page.fill("#f-amt", "20"); await categorie(page);
  await page.evaluate(() => { const d = document.querySelector("#f-date"); d.value = addDays(today(), 5); d.dispatchEvent(new Event("input", {bubbles: true})); d.dispatchEvent(new Event("change", {bubbles: true})); });
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#toast")).toContainText("Elle compte déjà dans le solde.");
  expect(await page.evaluate(() => balance(S.meta.accounts[0]))).toBe(-8000);
  sansErreur(page);
});

test("version installée : si le stockage du navigateur est effacé, le code de verrouillage revient avec les données", async ({ page }) => {
  await natif(page);
  await ouvrir(page, "en"); await commencer(page);
  await op(page, "Pharmacie");
  await page.evaluate(() => setPin("1234"));
  await expect.poll(async () => JSON.parse((await fichiers(page))["LIBRARY:floussi/prefs.json"] || "{}").lock?.len).toBe(4);
  await expect.poll(async () => Object.keys(await fichiers(page))).toContain("DATA:floussi/donnees.json");
  // les réglages ne sont jamais rangés dans le dossier visible dans Fichiers
  expect(Object.keys(await fichiers(page)).filter(k => k.startsWith("DOCUMENTS:") && k.includes("prefs"))).toEqual([]);
  await page.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase("flousi"); });
  await page.reload();
  await expect(page.locator("#lock")).toBeVisible();
  await expect.poll(() => page.evaluate(() => locked && LOCK() && LANG === "en")).toBe(true);
  await expect.poll(() => page.evaluate(() => allTx().some(t => t.note === "Pharmacie")), { timeout: 5000 }).toBe(true);
  for (const k of "1234") await page.click(`#lock [data-act="pin"][data-k="${k}"]`);
  await expect(page.locator("#lock")).toBeHidden();
  // code retiré : il ne revient pas
  await page.evaluate(() => { delete P.lock; savePrefs(); });
  await expect.poll(async () => "lock" in JSON.parse((await fichiers(page))["LIBRARY:floussi/prefs.json"])).toBe(false);
  await page.evaluate(() => { localStorage.clear(); }); await page.reload();
  await expect.poll(() => page.evaluate(() => allTx().some(t => t.note === "Pharmacie")), { timeout: 5000 }).toBe(true);
  await expect(page.locator("#lock")).toBeHidden();
  sansErreur(page);
});

test("version installée : en activant le code, on choisit de garder ou d'arrêter la copie quotidienne lisible dans Fichiers", async ({ page }) => {
  await natif(page);
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => { location.hash = "verrouillage"; });
  await page.click('[data-act="pin-on"]'); await page.fill("#pin-new", "4321"); await page.fill("#pin-new2", "4321"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#sheet")).toContainText("le code ne protège pas la copie quotidienne");
  await page.click('[data-act="copy-stop"]');
  expect(await page.evaluate(() => [P.autoCopy, LOCK()])).toEqual([false, true]);
  await op(page, "après");
  await page.waitForTimeout(1500);
  expect(Object.keys(await fichiers(page)).filter(k => k.startsWith("DOCUMENTS:"))).toEqual([]);
  sansErreur(page);
});

test("une sauvegarde piégée ou abîmée ne lance aucun code et ne vide jamais l'appli", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const piege = '<img src=x onerror="window.__x=1">';
  await page.evaluate(piege => {
    const d = JSON.parse(JSON.stringify(S)), ym = today().slice(0, 7), a = d.meta.accounts[0];
    d.meta.currencies[0].sym = piege; d.meta.accounts.push({id: "zz", name: "Inconnu", cur: piege, initial: 100}, null);
    d.months = {[ym]: {items: [{id: "ok", t: "dep", amt: 1200, acc: a.id, cat: "c-alim", date: today(), note: "Gardée"}, null, {id: "sans-date", t: "dep", amt: 5, acc: a.id}, "texte"], updatedAt: 1},
      "2020-01": {updatedAt: 1}, "2020-02": null, "pas-un-mois": {items: []}};
    delete d.meta.budgets; d.meta.loans = "x";
    restoreBackup({exportedAt: today(), data: d});
  }, piege);
  await page.click('#sheet button[type="submit"]');
  for (const e of ["accueil", "operations", "stats", "comptes", "devises", "prets", "budgets"]) {
    await page.evaluate(e => { location.hash = e; }, e);
    await expect(page.locator("#view")).not.toBeEmpty();
    expect(await page.locator('img[src="x"]').count()).toBe(0);
  }
  expect(await page.evaluate(() => [window.__x, allTx().map(t => t.id), Object.keys(S.months).sort().join(), S.meta.loans.length])).toEqual([undefined, ["ok"], "2020-01," + await page.evaluate(() => today().slice(0, 7)), 0]);
  await page.reload();
  await expect(page.locator("#view")).not.toBeEmpty();
  expect(await page.evaluate(() => allTx().length)).toBe(1);
  // règle de sécurité de la page : un script glissé dans la page n'est pas exécuté
  await page.evaluate(() => { const s = document.createElement("script"); s.textContent = "window.__y = 1"; document.body.appendChild(s); document.body.insertAdjacentHTML("beforeend", '<img src="nexistepas.png" onerror="window.__z = 1">'); });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => [window.__y, window.__z])).toEqual([undefined, undefined]);
  expect(page.erreurs.filter(e => !/Content Security Policy/i.test(e))).toEqual([]);
});

test("deux onglets ouverts : aucun n'efface ce que l'autre vient d'enregistrer", async ({ page, context }) => {
  await ouvrir(page); await commencer(page);
  const p2 = await context.newPage(); const err2 = []; p2.on("pageerror", e => err2.push(e.message));
  await p2.route("https://api.frankfurter.dev/**", r => r.abort()); await p2.clock.install({time: await page.evaluate(() => Date.now())}); await p2.goto("/index.html"); await expect(p2.locator("#view")).not.toBeEmpty();
  const notes = p => p.evaluate(() => allTx().map(t => t.note).sort().join());
  await op(page, "onglet1");
  await expect.poll(() => notes(p2)).toBe("onglet1");
  await op(p2, "onglet2");
  await expect.poll(() => notes(page)).toBe("onglet1,onglet2");
  // une fenêtre de saisie est ouverte ici pendant que l'autre onglet enregistre : on fusionne avant d'écrire
  await nouvelle(page); await page.fill("#f-amt", "12"); await page.fill("#f-note", "onglet1 bis"); await categorie(page);
  await op(p2, "onglet2 mois dernier", -40); await p2.evaluate(() => { S.meta.accounts[0].name = "Renommé"; touch("meta"); });
  await page.waitForTimeout(400);
  await page.click('#sheet button[type="submit"]');
  await expect.poll(() => notes(page)).toBe("onglet1,onglet1 bis,onglet2,onglet2 mois dernier");
  await expect.poll(() => notes(p2)).toBe("onglet1,onglet1 bis,onglet2,onglet2 mois dernier");
  expect(await page.evaluate(() => S.meta.accounts[0].name)).toBe("Renommé");
  await page.reload();
  expect(await notes(page)).toBe("onglet1,onglet1 bis,onglet2,onglet2 mois dernier");
  // réglages changés dans l'autre onglet : repris ici
  await p2.evaluate(() => { P.mode = "dark"; savePrefs(); });
  await expect.poll(() => page.evaluate(() => P.mode)).toBe("dark");
  expect(err2).toEqual([]); sansErreur(page);
});

test("rappels : quand des échéances existent au-delà de 45 jours, un dernier rappel invite à rouvrir l'appli", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const plan = () => page.evaluate(() => notifPlan().map(x => [x.id, x.date, x.title]));
  await page.evaluate(() => { S.meta.recurring = [{id: "m", t: "dep", amt: 10000, acc: S.meta.accounts[0].id, cat: "c-log", note: "Loyer", unit: "m", every: 1, start: addDays(today(), 2), end: addDays(today(), 40), k: 0, mode: "manual", paused: false}]; touch("meta"); });
  let p = await plan();
  expect(p.length).toBe(2); expect(p.some(x => x[0] === 1)).toBe(false);
  await page.evaluate(() => { S.meta.recurring[0].end = ""; touch("meta"); });
  p = await plan();
  expect(p[p.length - 1]).toEqual([1, await page.evaluate(() => addDays(today(), 46)), "CozyMoney"]);
  expect(p.length).toBe(3);
  sansErreur(page);
});

test("import CSV traduit, noms de comptes longs lisibles sur l'écran Comptes", async ({ page }) => {
  await ouvrir(page, "en"); await commencer(page);
  expect(await page.evaluate(() => [L("(facultatif)"), L("Négatif = dépense, positif = revenu")])).toEqual(["(optional)", "Negative = expense, positive = income"]);
  await page.evaluate(() => { S.meta.accounts[0].name = "Compte courant commun Banque Populaire Casablanca"; touch("meta"); location.hash = "comptes"; });
  const b = page.locator(".accs .row .t b").first();
  await expect(b).toBeVisible();
  expect(await b.evaluate(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().height > 30)).toBe(true);
  sansErreur(page);
});
