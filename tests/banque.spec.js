// Dépense proposée depuis une notification de la banque (iPhone) : lecture du texte, proposition sur l'Accueil, saisie remplie.
// Les textes sont inventés d'après les formes courantes des banques ; une vraie notification mal comprise est à ajouter ici.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, categorie, compte, jourFixe, sansErreur } = require("./aide");

const DEP = [
  ["Paiement de 125,50 DH par carte **1234 chez MARJANE CASABLANCA le 15/06 à 14:32. Solde disponible : 5 432,10 DH", 12550, "MAD", "Marjane Casablanca"],
  ["Chaabi Bank\nVotre compte a été débité de 1 250,00 MAD. Nouveau solde : 8.400,25 MAD", 125000, "MAD", ""],
  ["Solde disponible 900,00 DH après achat de 45 DH chez Hanout Ali", 4500, "MAD", "Hanout Ali"],
  ["Retrait GAB de 500 DH à Rabat Agdal le 12/06", 50000, "MAD", "Rabat Agdal"],
  ["Opération carte 5678 250.00 MAD CARREFOUR", 25000, "MAD", ""],
  ["Vous avez payé 12,90 € à Café de France avec votre carte", 1290, "EUR", "Café de France"],
  ["You spent $1,234.56 at Amazon.com on card 9911. Available balance $300.00", 123456, "USD", "Amazon.com"],
  ["Compra de 23,40 EUR en Mercadona con tarjeta *4321. Saldo: 120,00 EUR", 2340, "EUR", "Mercadona"],
  ["-45.90 EUR Transaction MONOPRIX", 4590, "EUR", ""],
  ["تم اقتطاع ٢٥٠٫٥٠ درهم لدى مرجان بتاريخ 12/06/2026. الرصيد المتوفر 1200 درهم", 25050, "MAD", "مرجان"],
  ["Achat de 99 DH. Montant des frais : 3,50 DH", 9900, "MAD", ""]
];
const REV = [
  ["Virement reçu de 3 000,00 DH de YOUSSEF ALAMI", 300000, "MAD", "Youssef Alami"],
  ["Votre compte a été crédité de 15 000 DH", 1500000, "MAD", ""],
  ["Remboursement de 80,00 DH suite à votre achat", 8000, "MAD", ""],
  ["You received €20.00 from Anna Lee", 2000, "EUR", "Anna Lee"]
];
const RIEN = ["Paiement de 200 DH refusé : solde insuffisant", "Votre code de confirmation est 482913 pour un paiement de 200 DH", "Gagnez 500 DH en parrainant un ami", "Votre agence sera fermée le 30 juillet",
  "Validez votre paiement de 89,00 DH dans l'application", "Solde de votre compte : 5 432,10 DH", "Payez avec votre carte et profitez de 20 % jusqu'à 300 DH"];

test("le texte d'une notification donne le montant, le sens et le commerçant", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  const lire = l => page.evaluate(l => l.map(s => bankParse(s, Date.now())), l);
  for (const [liste, t] of [[DEP, "dep"], [REV, "rev"]]) {
    const r = await lire(liste.map(x => x[0]));
    liste.forEach(([s, amt, cur, note], i) => expect.soft(r[i] && [r[i].t, r[i].amt, r[i].cur, r[i].note], s).toEqual([t, amt, cur, note]));
  }
  (await lire(RIEN)).forEach((r, i) => expect.soft(r, RIEN[i]).toBeNull());
  sansErreur(page);
});

/** Appli comme sur iPhone : système de fichiers simulé, avec les notifications déjà rangées par l'action de Raccourcis. */
async function iphone(page, prefs = {}) {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message)); page.erreurs = erreurs;
  await page.addInitScript(() => {
    const files = window.__fs = JSON.parse(sessionStorage.getItem("__fs") || "{}"), save = () => sessionStorage.setItem("__fs", JSON.stringify(files));
    window.Capacitor = {isNativePlatform: () => true, getPlatform: () => "ios", Plugins: {
      Filesystem: {
        writeFile: async o => { files[o.directory + "/" + o.path] = o.data; save(); return {uri: "file:///" + o.path}; },
        readFile: async o => { const d = files[o.directory + "/" + o.path]; if (d == null) throw new Error("absent"); return {data: d}; },
        readdir: async o => ({files: Object.keys(files).filter(k => k.startsWith(o.directory + "/" + o.path + "/")).map(k => ({name: k.split("/").pop()}))}),
        deleteFile: async o => { delete files[o.directory + "/" + o.path]; save(); }
      },
      App: { addListener: () => Promise.resolve({remove() {}}), getLaunchUrl: async () => undefined }
    }};
  });
  await jourFixe(page); await page.goto("/index.html");
  await page.evaluate(prefs => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem("carnet-prefs", JSON.stringify({lang: "fr", tuto: 1, ...prefs})); indexedDB.deleteDatabase("flousi"); }, prefs);
  await page.reload(); await expect(page.locator("#view")).not.toBeEmpty(); await commencer(page);
}
const PREMIUM = {pro: {on: 1, life: 1}};
const notif = (page, ...textes) => page.evaluate(async l => { l.forEach((s, i) => { __fs["LIBRARY/floussi/banque/" + (Date.now() + i) + "-AAAA000" + i + ".txt"] = s; }); await bankDrain(); }, textes);
const restent = page => page.evaluate(() => Object.keys(__fs).filter(k => k.includes("/banque/")).length);

test("la dépense est proposée sur l'Accueil, remplie, puis retirée une fois enregistrée", async ({ page }) => {
  await iphone(page, PREMIUM);
  await notif(page, "Paiement de 125,50 DH par carte **1234 chez MARJANE RABAT. Solde : 900 DH", "Votre code de validation est 123456 pour 125,50 DH");
  expect(await restent(page)).toBe(0);
  const l = page.locator("[data-act=bank-open]"); await expect(l).toHaveCount(1);
  await expect(l).toContainText("Marjane Rabat"); await expect(l).toContainText("125,50");
  await l.click();
  await expect(page.locator("#f-amt")).toHaveValue("125,50"); await expect(page.locator("#f-note")).toHaveValue("Marjane Rabat");
  await expect(page.locator(".bk-box")).toContainText("Paiement de 125,50 DH");
  // fermer sans enregistrer garde la proposition
  await page.click('#sheet [data-act="close"]'); await expect(l).toHaveCount(1);
  await l.click(); await compte(page); await categorie(page); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#wrap")).toBeHidden(); await expect(l).toHaveCount(0);
  expect(await page.evaluate(() => keptTx().map(t => [t.t, t.amt, t.note, t.acc]))).toEqual([["dep", 12550, "Marjane Rabat", "a-mad"]]);
  // la même somme revient : signalée, pas supprimée ; « Ignorer » la retire et « Annuler » la remet
  await notif(page, "Apple Pay : paiement de 125,50 DH à Marjane"); await expect(l).toContainText("peut-être déjà notée");
  await page.click("[data-act=bank-drop]"); await expect(l).toHaveCount(0);
  await page.locator("#toast button").first().click(); await expect(l).toHaveCount(1);
  sansErreur(page);
});

test("réglages : compte de la banque repris dans la saisie, dernière notification affichée", async ({ page }) => {
  await iphone(page, PREMIUM);
  await page.evaluate(() => { location.hash = "banque"; });
  await expect(page.locator("#view")).toContainText("Aucune notification reçue");
  await page.evaluate(() => { const s = document.getElementById("bank-acc"); s.value = "a-mad"; s.dispatchEvent(new Event("change", {bubbles: true})); });
  await notif(page, "Achat de 45 DH chez Hanout Ali");
  await expect(page.locator("#view")).toContainText("Un montant y a été trouvé.");
  await page.evaluate(() => { location.hash = "accueil"; }); await page.click("[data-act=bank-open]");
  expect(await page.evaluate(() => draft.acc)).toBe("a-mad");
  // « Tout effacer » et code oublié : plus aucun texte de la banque
  await page.evaluate(async () => { __fs["LIBRARY/floussi/banque/1-A.txt"] = "Achat de 5 DH"; await bankForget(); });
  expect(await restent(page)).toBe(0); expect(await page.evaluate(() => P.bank)).toBeUndefined();
  sansErreur(page);
});

test("version gratuite : Premium est présenté, aucun texte n'est gardé ; sur le web, rien n'apparaît", async ({ page }) => {
  await iphone(page); await notif(page, "Achat de 45 DH chez Hanout Ali");
  expect(await restent(page)).toBe(0); await expect(page.locator("[data-act=bank-open]")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(P))).not.toContain("Hanout");
  await page.evaluate(() => { location.hash = "banque"; }); await expect(page.locator(".pro-teaser")).toBeVisible();
  sansErreur(page);
});
test("sur le web, l'écran n'est pas dans Réglages", async ({ page }) => {
  await ouvrir(page); await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator('a[href="#rappels"]')).toBeVisible(); await expect(page.locator('a[href="#banque"]')).toHaveCount(0);
});
