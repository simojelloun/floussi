// Rappels en notification (appli installée) : module de notifications locales simulé.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, choisir, sansErreur } = require("./aide");

/** Simule l'appli installée (Capacitor) avec un module LocalNotifications qui garde les notifications programmées. */
async function simuler(page, { perm = "prompt", reponse = "granted" } = {}) {
  await page.addInitScript(([perm, reponse]) => {
    const N = window.__notif = {perm, reponse, prog: [], demandes: 0};
    window.Capacitor = {isNativePlatform: () => true, getPlatform: () => "ios", Plugins: {LocalNotifications: {
      checkPermissions: async () => ({display: N.perm}),
      requestPermissions: async () => { N.demandes++; N.perm = N.reponse; return {display: N.perm}; },
      getPending: async () => ({notifications: N.prog.map(x => ({id: x.id}))}),
      cancel: async ({notifications}) => { const ids = notifications.map(x => x.id); N.prog = N.prog.filter(x => !ids.includes(x.id)); },
      schedule: async ({notifications}) => { N.prog.push(...notifications.map(x => ({...x, at: +x.schedule.at}))); return {notifications: notifications.map(x => ({id: x.id}))}; }
    }}};
  }, [perm, reponse]);
}
/** Premier lancement : la fiche « Combien avez-vous aujourd'hui ? », avec ou sans les rappels. */
async function demarrer(page, rappels) {
  await page.click('[data-act="start"]');
  const c = page.locator("#st-notif");
  await expect(c).toBeChecked();
  if (!rappels) await c.uncheck();
  await page.locator('#sheet button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => demo)).toBe(false);
}
async function natif(page, opts = {}) {
  await simuler(page, opts);
  await ouvrir(page); await demarrer(page, false);
  // échéances : récurrente aujourd'hui, demain, dans 3 jours ; prêt à rembourser dans 2 jours
  await page.evaluate(() => {
    const a = S.meta.accounts.find(x => x.cur === "MAD").id, rec = (id, j, note) => S.meta.recurring.push({id, t: "dep", amt: 50000, acc: a, cat: cats("dep")[0].id, note, unit: "m", every: 1, start: addDays(today(), j), end: "", k: 0, mode: "manual", paused: false});
    rec("r0", 0, "Loyer"); rec("r1", 1, "Assurance"); rec("r3", 3, "Abonnement");
    const l = {id: "pk", person: "Karim", kind: "lent", cur: "MAD", due: addDays(today(), 2), note: ""}; S.meta.loans.push(l);
    putTx({id: uid(), t: "pret", loan: l.id, mv: "base", dir: "out", amt: 20000, acc: a, cat: "", date: today(), note: ""});
    touch("meta"); location.hash = "rappels"; render();
  });
}
// notifications des 4 prochains jours (les récurrentes mensuelles reviennent aussi le mois suivant)
const prog = page => page.evaluate(() => __notif.prog.slice().sort((a, b) => a.at - b.at).map(x => ({title: x.title, body: x.body.replace(/[\s\u202f\u00a0]+/g, " "), h: new Date(x.at).getHours(), j: Math.round((new Date(x.at).setHours(12) - new Date(today() + "T12:00:00")) / 864e5)})).filter(x => x.j <= 3));

test("activer les rappels programme une notification par jour d'échéance, à 9 h", async ({ page }) => {
  await natif(page);
  await expect(page.locator("#pnotif")).not.toBeChecked();
  await page.check("#pnotif");
  await expect.poll(() => page.evaluate(() => P.notif)).toBe(true);
  expect(await page.evaluate(() => __notif.demandes)).toBe(1);
  // il est 10 h : l'échéance d'aujourd'hui (9 h) est déjà passée ; restent demain, J+2 (prêt) et J+3
  await expect.poll(() => prog(page)).toEqual([
    {title: "Aujourd'hui · Assurance", body: "−500,00 DH", h: 9, j: 1},
    {title: "Aujourd'hui · Remboursement attendu de Karim", body: "200,00 DH", h: 9, j: 2},
    {title: "Aujourd'hui · Abonnement", body: "−500,00 DH", h: 9, j: 3}
  ]);
  await expect(page.locator(".notif-next li")).toHaveCount(5);
  await expect(page.locator(".notif-next li").first()).toContainText("Aujourd'hui · Assurance");
  // à 18 h, celle d'aujourd'hui est prévue aussi
  await choisir(page, "notif-h", "18:00");
  await expect.poll(() => prog(page).then(p => p.map(x => [x.j, x.h]))).toEqual([[0, 18], [1, 18], [2, 18], [3, 18]]);
  // la veille et le jour même
  await choisir(page, "notif-when", "La veille et le jour même");
  await expect.poll(() => prog(page).then(p => p.length)).toBe(7);
  expect((await prog(page)).filter(x => x.j === 0).map(x => x.title).sort()).toEqual(["Aujourd'hui · Loyer", "Demain · Assurance"]);
  // Réglages affiche l'état
  await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator('a[href="#rappels"]')).toContainText("Activés, à 18:00");
  sansErreur(page);
});

test("avec le code, les notifications ne montrent ni noms ni montants ; désactiver efface tout", async ({ page }) => {
  await natif(page, { perm: "granted" });
  await page.check("#pnotif");
  await expect.poll(() => prog(page).then(p => p.length)).toBe(3);
  await page.evaluate(() => { setPin("1234"); touch("meta"); });
  await expect.poll(() => prog(page).then(p => p[0] && p[0].body)).toBe("Ouvrez CozyMoney pour voir le détail.");
  expect((await prog(page)).map(x => x.title)).toEqual(["Aujourd'hui · 1 échéance", "Aujourd'hui · 1 échéance", "Aujourd'hui · 1 échéance"]);
  expect(await page.evaluate(() => __notif.demandes)).toBe(0);
  await page.evaluate(() => { location.hash = "rappels"; render(); });
  await page.uncheck("#pnotif");
  await expect.poll(() => prog(page).then(p => p.length)).toBe(0);
  sansErreur(page);
});

test("si le téléphone refuse les notifications, le réglage reste désactivé et l'explique", async ({ page }) => {
  await natif(page, { reponse: "denied" });
  await page.click("#pnotif");
  await expect(page.locator("#view")).toContainText("Autorisez-les dans les réglages du téléphone");
  expect(await page.evaluate(() => P.notif)).toBe(false);
  await expect(page.locator("#pnotif")).not.toBeChecked();
  expect(await page.evaluate(() => __notif.prog.length)).toBe(0);
  sansErreur(page);
});

test("version web : l'écran Rappels renvoie vers l'appli installée", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator('a[href="#rappels"]')).toContainText("Dans l'appli installée");
  await page.click('a[href="#rappels"]');
  await expect(page.locator("#view")).toContainText("disponibles dans l'appli installée");
  await expect(page.locator("#pnotif")).toHaveCount(0);
  sansErreur(page);
});

test("premier lancement : accepter les rappels les active vraiment", async ({ page }) => {
  await simuler(page);
  await ouvrir(page); await demarrer(page, true);
  await expect.poll(() => page.evaluate(() => P.notif)).toBe(true);
  expect(await page.evaluate(() => __notif.demandes)).toBe(1);
  await page.evaluate(() => { const a = S.meta.accounts[0].id; S.meta.recurring.push({id: "r1", t: "dep", amt: 50000, acc: a, cat: cats("dep")[0].id, note: "Assurance", unit: "m", every: 1, start: addDays(today(), 1), end: "", k: 0, mode: "manual", paused: false}); touch("meta"); });
  await expect.poll(() => prog(page)).toEqual([{title: "Aujourd'hui · Assurance", body: "−500,00 DH", h: 9, j: 1}]);
  await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator('a[href="#rappels"]')).toContainText("Activés, à 9:00");
  sansErreur(page);
});

test("premier lancement : si le téléphone refuse, rien n'est programmé et l'appli dit où les activer", async ({ page }) => {
  await simuler(page, { reponse: "denied" });
  await ouvrir(page); await demarrer(page, true);
  await expect(page.locator("#toast")).toContainText("Pas de rappels pour l'instant");
  expect(await page.evaluate(() => [P.notif, __notif.demandes, __notif.prog.length])).toEqual([false, 1, 0]);
  // plus tard, Réglages › Rappels explique qu'il faut passer par les réglages du téléphone
  await page.evaluate(() => { location.hash = "rappels"; });
  await page.click("#pnotif");
  await expect(page.locator("#view")).toContainText("Autorisez-les dans les réglages du téléphone");
  sansErreur(page);
});

test("premier lancement sur le web : pas de question sur les notifications", async ({ page }) => {
  await ouvrir(page);
  await page.click('[data-act="start"]');
  await expect(page.locator("#sheet")).toContainText("Combien avez-vous aujourd'hui");
  await expect(page.locator("#st-notif")).toHaveCount(0);
  sansErreur(page);
});
