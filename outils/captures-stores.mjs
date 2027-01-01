// CozyMoney : captures d'écran pour l'App Store et Google Play, prises dans la vraie appli avec les données d'exemple.
// À relancer après chaque changement visible :  node outils/captures-stores.mjs [dossier] [langues]
//   ex. : node outils/captures-stores.mjs captures-stores fr,en
// Tailles : App Store iPhone 6,3 pouces (1206 × 2622, exigé par Apple) et 6,9 pouces (1320 × 2868), iPad 13 pouces en paysage (2752 × 2064, exigé si l'appli est déclarée pour iPad) ; Google Play téléphone (1080 × 1920).
// Version gratuite, sans prix ni nom d'un autre magasin (voir mobile/PUBLICATION.md, section 7).
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("@playwright/test");

const dossier = process.argv[2] || "captures-stores", langues = (process.argv[3] || "fr,en").split(",");
const PORT = 8182, URL_APP = `http://localhost:${PORT}/index.html`;
const MAGASINS = [
  { nom: "app-store", platform: "ios", viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 },
  { nom: "app-store-6-3", platform: "ios", viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 },
  { nom: "app-store-ipad-13", platform: "ios", viewport: { width: 1376, height: 1032 }, deviceScaleFactor: 2 },
  { nom: "google-play", platform: "android", viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5 }
];
// le 24 du mois en cours : le mois est presque complet et les graphiques sont remplis
const n = new Date(), QUAND = new Date(n.getFullYear(), n.getMonth(), 24, 10, 0, 0);
const LOCALES = { fr: "fr-FR", en: "en-GB", es: "es-ES", ar: "ar-MA" };

/** Données d'exemple sans échéance en retard, enregistrées comme de vraies données (sinon le bandeau « Exemple » s'affiche). */
function preparer() {
  S.meta.darets[0].start = shiftMonth(today().slice(0, 7), -2) + "-28";
  for (const m of Object.values(S.months)) for (const t of m.items) if (t.dar) t.date = t.date.slice(0, 8) + "28";
  const r = S.meta.recurring.find(x => x.id === "rc-cours"), ym = today().slice(0, 7), avant = shiftMonth(ym, -1);
  r.start = avant + "-27";
  S.months[avant].items.find(t => t.rec === "rc-cours").date = r.start; S.months[avant].items.find(t => t.rec === "rc-cours").id = "r-rc-cours-" + r.start;
  S.meta.goals[0].start = 1500000;
  demo = false; P.lastBackup = today(); P.lateSeen = today(); P.eomSeen = ym; P.yrSeen = yrDefault(); savePrefs(); touch("meta", ...Object.keys(S.months).map(m => "tx-" + m));
}
const ECRANS = [
  ["1-accueil", "accueil"],
  ["2-saisie", "accueil", async page => {
    await page.click('.qa [data-k="dep"]'); await page.fill("#f-amt", "245"); await page.fill("#f-note", await page.evaluate(() => L("Dîner en famille")));
    await page.evaluate(() => { const s = document.getElementById("f-acc"); s.value = accSorted()[0].id; s.dispatchEvent(new Event("change", {bubbles: true})); const c = document.getElementById("f-cat"); c.value = "c-alim-rest"; c.dispatchEvent(new Event("change", {bubbles: true})); });
    await page.locator("#sheet h2").first().click(); await page.evaluate(() => { document.getElementById("sheet").scrollTop = 0; });
  }],
  ["3-statistiques", "stats"],
  ["4-budgets", "budgets"],
  ["5-prets-daret", "prets"],
  ["6-operations", "operations"]
];

const serveur = spawn(process.execPath, ["outils/serveur.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
let nav;
try {
  for (let i = 0; ; i++) { try { await fetch(URL_APP); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); } }
  nav = await chromium.launch();
  await Promise.all(MAGASINS.flatMap(m => langues.map(async lang => {
    const ctx = await nav.newContext({ viewport: m.viewport, deviceScaleFactor: m.deviceScaleFactor, isMobile: true, hasTouch: true, locale: LOCALES[lang], timezoneId: "Africa/Casablanca", reducedMotion: "reduce", colorScheme: "light" });
    await ctx.route("https://api.frankfurter.dev/**", r => r.abort());
    // l'appli se croit installée : pas de texte propre au site web
    await ctx.addInitScript(([lang, platform]) => {
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, Plugins: {} };
      if (!localStorage.getItem("carnet-prefs")) localStorage.setItem("carnet-prefs", JSON.stringify({ lang, mode: "light", tuto: 1 }));
    }, [lang, m.platform]);
    const page = await ctx.newPage(); await page.clock.install({ time: QUAND });
    await page.goto(URL_APP); await page.waitForFunction(() => typeof S !== "undefined" && !!S);
    await page.evaluate(preparer); await page.reload(); await page.evaluate(() => document.fonts.ready);
    const ou = `${dossier}/${m.nom}/${lang}`; mkdirSync(ou, { recursive: true });
    for (const [nom, ecran, faire] of ECRANS) {
      await page.evaluate(h => { location.hash = h; scrollTo(0, 0); }, ecran); await page.waitForTimeout(500);
      if (faire) { await faire(page); await page.waitForTimeout(400); }
      await page.screenshot({ path: `${ou}/${nom}.png` });
      if (faire) await page.reload();
    }
    console.log("✓ " + ou);
  })));
} finally { if (nav) await nav.close(); serveur.kill(); }
