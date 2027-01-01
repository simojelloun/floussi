// CozyMoney : captures d'écran pour l'App Store et Google Play, prises dans la vraie appli avec les données d'exemple, avec un titre court au-dessus de chaque écran.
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

/** Titre de chaque capture : court, sans prix, sans « gratuit » et sans nom d'un autre magasin. */
const TITRES = {
  fr: { accueil: "Tout votre argent en un coup d'œil", saisie: "Ajoutez une dépense en quelques secondes", rapports: "Voyez où part votre argent", statistiques: "Vos statistiques, mois après mois", budgets: "Gardez vos budgets sous contrôle", "prets-daret": "Prêts, emprunts et darets bien suivis", operations: "Retrouvez chaque opération" },
  en: { accueil: "All your money at a glance", saisie: "Add an expense in seconds", rapports: "See where your money goes", statistiques: "Your statistics, month after month", budgets: "Keep your budgets on track", "prets-daret": "Keep track of loans, debts and darets", operations: "Find every transaction" }
};
for (const l of langues) if (!TITRES[l]) throw new Error(`Ajoutez les titres de la langue « ${l} » dans TITRES.`);

/** Données d'exemple sans échéance en retard, enregistrées comme de vraies données (sinon le bandeau « Exemple » s'affiche). */
function preparer() {
  S.meta.darets[0].start = shiftMonth(today().slice(0, 7), -2) + "-28";
  for (const m of Object.values(S.months)) for (const t of m.items) if (t.dar) t.date = t.date.slice(0, 8) + "28";
  const r = S.meta.recurring.find(x => x.id === "rc-cours"), ym = today().slice(0, 7), avant = shiftMonth(ym, -1);
  r.start = avant + "-27";
  S.months[avant].items.find(t => t.rec === "rc-cours").date = r.start; S.months[avant].items.find(t => t.rec === "rc-cours").id = "r-rc-cours-" + r.start;
  S.meta.goals[0].start = 1500000;
  Object.assign(S.meta.reports[0], { name: L("Toutes mes dépenses"), icon: "📊", cats: [] }); // un camembert avec toutes les catégories
  demo = false; P.lastBackup = today(); P.lateSeen = today(); P.eomSeen = ym; P.yrSeen = yrDefault(); savePrefs(); touch("meta", ...Object.keys(S.months).map(m => "tx-" + m));
}
const ECRANS = [
  ["1-accueil", "accueil"],
  ["2-saisie", "accueil", async page => {
    await page.click('.qa [data-k="dep"]'); await page.fill("#f-amt", "245"); await page.fill("#f-note", await page.evaluate(() => L("Dîner en famille")));
    await page.evaluate(() => { const s = document.getElementById("f-acc"); s.value = accSorted()[0].id; s.dispatchEvent(new Event("change", {bubbles: true})); const c = document.getElementById("f-cat"); c.value = "c-alim-rest"; c.dispatchEvent(new Event("change", {bubbles: true})); });
    await page.locator("#sheet h2").first().click(); await page.evaluate(() => { document.getElementById("sheet").scrollTop = 0; });
  }],
  ["3-rapports", "rapports"],
  ["4-statistiques", "stats"],
  ["5-budgets", "budgets"],
  ["6-prets-daret", "prets"],
  ["7-operations", "operations"]
];

/** Cadrage : le bouton + s'efface, comme quand on descend dans la page, pour ne cacher aucun montant.
    Rapports : si le camembert ne tient pas en entier, l'écran descend jusqu'au bloc du total. */
function cadrer() {
  document.getElementById("fab").classList.add("away");
  const v = document.getElementById("view"), camembert = v.querySelector(".rp-cats .donut"); if (!camembert) return;
  const onglets = document.querySelector("nav.tabs").getBoundingClientRect().top, limite = onglets > innerHeight / 2 ? onglets : innerHeight;
  if (camembert.getBoundingClientRect().bottom > limite) v.scrollTop += v.querySelector(".rp-hero").getBoundingClientRect().top - v.getBoundingClientRect().top - 4;
}

/** L'écran de l'appli, aux coins arrondis, sous son titre : sans cadre de téléphone (règle des deux magasins). */
const montage = (titre, lang, { width: w, height: h }, image) => {
  const large = w > h, haut = Math.round(h * (large ? .115 : .15)), ht = h - haut - Math.round(h * .025), lt = Math.round(ht * w / h);
  return `<!doctype html><html lang="${lang}"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${URL_APP}"><link rel="stylesheet" href="css/polices.css"><style>
    body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:linear-gradient(165deg,#2467b8,#12386b 55%,#0d2547)}
    h1{margin:0;height:${haut}px;padding:0 ${Math.round(w * .1)}px;box-sizing:border-box;display:grid;place-items:center;text-align:center;text-wrap:balance;color:#fff;font:700 ${large ? 46 : Math.round(w * .073)}px/1.15 "Bricolage Grotesque",sans-serif;letter-spacing:-.02em}
    img{display:block;width:${lt}px;height:${ht}px;margin:0 auto;border-radius:${large ? 20 : 26}px;box-shadow:0 14px 40px rgba(4,14,32,.45)}
  </style><h1>${titre}</h1><img src="data:image/png;base64,${image.toString("base64")}" alt=""></html>`;
};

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
    const cadre = await ctx.newPage(), page = await ctx.newPage(); await cadre.goto(new URL("outils/", URL_APP).href).catch(() => {}); await page.clock.install({ time: QUAND });
    await page.goto(URL_APP); await page.waitForFunction(() => typeof S !== "undefined" && !!S);
    await page.evaluate(preparer); await page.reload(); await page.evaluate(() => document.fonts.ready);
    const ou = `${dossier}/${m.nom}/${lang}`; mkdirSync(ou, { recursive: true });
    for (const [nom, ecran, faire] of ECRANS) {
      await page.evaluate(h => { location.hash = h; scrollTo(0, 0); }, ecran); await page.waitForTimeout(500);
      if (faire) { await faire(page); await page.waitForTimeout(400); }
      else await page.evaluate(cadrer);
      await page.waitForTimeout(300);
      await cadre.setContent(montage(TITRES[lang][nom.slice(2)], lang, m.viewport, await page.screenshot())); await cadre.evaluate(() => Promise.all([document.fonts.ready, document.querySelector("img").decode()]));
      await cadre.screenshot({ path: `${ou}/${nom}.png` });
      if (faire) await page.reload();
    }
    console.log("✓ " + ou);
  })));
} finally { if (nav) await nav.close(); serveur.kill(); }
