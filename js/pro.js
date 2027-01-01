"use strict";
/* ================= CozyMoney Premium (abonnement, applis App Store et Google Play) =================
   - Version web : version gratuite ; Premium s'ouvre avec un code d'accès personnel (P.wp, voir proCode()).
   - Version installée : l'abonnement est vérifié sur le téléphone par le module
     @capgo/native-purchases (StoreKit 2 / Google Play Billing), sans serveur.
     L'état est gardé dans les préférences (P.pro) pour fonctionner hors connexion.
   - Ce qui est Premium : outils avancés (saisie en une phrase, lecture et photo du ticket, répartition, étiquettes, prévisions,
     analyse détaillée, bilan PDF), au-delà de 3 comptes, 2 devises, 3 budgets et 1 daret, et personnalisation (style, couleurs, images de catégories).
     Les données déjà saisies restent toujours visibles et modifiables. */
const PRO_IOS = "floussi_pro_annuel", PRO_AND = "floussi_pro", PRO_PLAN = "annuel", PRO_LIFE = "floussi_pro_a_vie";
/* conditions d'utilisation : contrat standard d'Apple sur iPhone ; page de CozyMoney ailleurs (jamais de lien Apple dans l'appli Android) */
const PLATFORM = NATIVE && typeof window.Capacitor.getPlatform === "function" ? window.Capacitor.getPlatform() : "web";
const PRO_TERMS = PLATFORM === "android" ? "https://simojelloun.github.io/floussi/conditions.html" : "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/", PRO_PRIVACY = "https://simojelloun.github.io/floussi/confidentialite.html";
const PRO_GRACE = 3 * 864e5;
/* limites de la version gratuite (appli installée) */
const FREE = {acc: 3, cur: 2, bud: 3, dar: 1, rep: 1};
/* budgets comptés dans la limite gratuite : le budget mensuel « Toutes les dépenses » est offert en plus */
const isBudAll = b => !b.per && !b.cat, budCount = () => S.meta.budgets.filter(b => !isBudAll(b)).length;
/* adresse affichée aux utilisateurs qui changent de marque de téléphone ; vide : renvoi vers la politique de confidentialité */
const SUPPORT_MAIL = "simojelloun@gmail.com";
const NPUR = () => NP("NativePurchases");
let proProd = null, proLife = null, proBack = null, proBusy = false, proPlan = "an";

/* Version web : pas d'achat possible (aucun magasin), donc version gratuite pour tous. Seul un code d'accès personnel y active Premium :
   on ne garde ici que son empreinte SHA-256, jamais le code. Sans effet dans l'appli installée, où seul l'achat compte. */
const WEB_KEY = "b5071640c4cc41e59e960ded02152250de91fd07084b9718f9c2e150d2c71868";
async function proCode() {
  const el = $("#pro-code"); if (!el || NATIVE) return;
  const v = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (!v) return el.focus();
  let h = "";
  try { h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))].map(b => b.toString(16).padStart(2, "0")).join(""); } catch (e) {}
  if (h !== WEB_KEY) { toast(L("Ce code n'est pas reconnu.")); return el.focus(); }
  P.wp = h; savePrefs(); applyPrefs(); closeSheet(); render(); toast(L("Merci ! CozyMoney Premium est activé."));
}
function isPro() {
  if (!NATIVE) return P.wp === WEB_KEY;
  const p = P.pro; if (!p || !p.on) return false;
  return !p.until || Date.parse(p.until) + PRO_GRACE > Date.now();
}
/* l'abonnement est-il actif d'après le magasin ? */
const subActive = t => {
  if (!t || (t.productIdentifier !== PRO_IOS && t.productIdentifier !== PRO_AND)) return false;
  if (t.subscriptionState === "revoked" || t.subscriptionState === "expired") return false;
  /* délai de grâce d'Apple (paiement à régulariser) : l'abonné garde l'accès, bien que la date de fin soit passée */
  if (t.isActive === true || t.purchaseState === "1" || t.subscriptionState === "inGracePeriod") return true;
  return !!t.expirationDate && Date.parse(t.expirationDate) > Date.now();
};
/* achat unique « à vie » : sur iPhone, sa présence parmi les droits en cours suffit */
const lifeOwned = t => !!t && t.productIdentifier === PRO_LIFE && !t.revocationDate && (PLATFORM !== "android" || t.purchaseState === "1");
async function proRefresh() {
  const np = NPUR(); if (!np) return;
  const was = isPro();
  try {
    const r = await np.getPurchases({onlyCurrentEntitlements: true}), list = (r && r.purchases) || [];
    const t = list.filter(subActive).sort((a, b) => String(b.expirationDate || "").localeCompare(String(a.expirationDate || "")))[0];
    P.pro = list.some(lifeOwned) ? {on: 1, life: 1, until: "", chk: today()} : t ? {on: 1, until: t.subscriptionState === "inGracePeriod" ? "" : t.expirationDate || "", renew: t.willCancel === true ? 0 : 1, chk: today()} : {on: 0, chk: today()};
    savePrefs();
  } catch (e) { return; } /* hors connexion : on garde l'état connu */
  /* l'offre à présenter dépend de l'état (un essai gratuit ne se propose qu'une fois) : on la redemandera au magasin */
  if (was !== isPro()) { proProd = proLife = null; applyPrefs(); if (S) render(); }
}
async function proLoadProduct() {
  const np = NPUR(); if (!np || (proProd && proLife)) return;
  /* l'un après l'autre : le module n'accepte pas deux demandes en même temps */
  try { const r = await np.getProducts({productIdentifiers: [PLATFORM === "android" ? PRO_AND : PRO_IOS], productType: "subs"}); proProd = (r && r.products && r.products[0]) || null; } catch (e) { proProd = null; }
  try { const r = await np.getProducts({productIdentifiers: [PRO_LIFE], productType: "inapp"}); proLife = (r && r.products && r.products[0]) || null; } catch (e) { proLife = null; }
  const el = $("#pro-price"); if (el) el.innerHTML = proOffersHtml();
}
/* nombre de jours de l'essai gratuit proposé par le magasin (0 s'il n'y en a pas) */
function proTrialDays() {
  /* introEligibility 1 : ce compte a déjà utilisé l'essai. Le magasin facturerait tout de suite : on ne promet donc pas d'essai. */
  const d = proProd && proProd.introductoryPrice; if (!d || d.price || proProd.introEligibility === 1) return 0;
  const sp = d.subscriptionPeriod || {}, u = sp.unitString || ["day", "week", "month", "year"][sp.unit] || "day";
  return (sp.numberOfUnits || 0) * (d.numberOfPeriods || 1) * ({day: 1, week: 7, month: 30, year: 365}[u] || 1);
}
/* durée de l'essai en clair : « 14 jours », « 1 mois » */
const proTrialText = tr => tr === 30 ? L("1 mois") : tr % 30 === 0 ? tr / 30 + " " + L("mois") : plur(tr, L("jour"), L("jours"));
/* choix de la formule (deux cartes) puis un seul bouton d'achat ; sans achat à vie au magasin, seul l'abonnement est proposé */
function proOffersHtml() {
  const tr = proTrialDays(), yp = proProd && proProd.priceString ? esc(proProd.priceString) : "", lp = proLife && proLife.priceString ? esc(proLife.priceString) : "", dis = proBusy ? "disabled" : "";
  const life = proLife && proPlan === "vie", yr = yp ? `${yp} ${L("par an")}` : "";
  const card = (k, t, price, sub) => `<button type="button" class="pro-plan" role="radio" aria-checked="${proPlan === k}" data-act="pro-plan" data-plan="${k}" ${dis}><span class="pp-t">${t}</span><b class="num">${price}</b><small>${sub}</small></button>`;
  return `${proLife ? `<div class="pro-plans" role="radiogroup" aria-label="${L("Formule")}">${card("an", L("Annuel"), yp, tr ? L("Essai gratuit") : L("Renouvelé chaque année"))}${card("vie", L("À vie"), lp, L("Un seul paiement"))}</div>` : ""}
    <button type="button" class="btn pro-offer" id="pro-buy" data-act="pro-buy" data-plan="${life ? "vie" : "an"}" ${dis}><b>${life ? L("Acheter à vie") : tr ? L("Essayer gratuitement pendant ") + proTrialText(tr) : L("S'abonner à CozyMoney Premium")}</b><small>${life ? (lp ? lp + " · " : "") + L("Un seul paiement, sans abonnement.") : yr ? (tr ? L("puis ") : "") + yr : L("Prix affiché par") + " " + (PLATFORM === "android" ? "Google Play" : "App Store") + "."}</small></button>`;
}
function proPick(plan) {
  proPlan = plan === "vie" ? "vie" : "an";
  const el = $("#pro-price"); if (!el) return;
  el.innerHTML = proOffersHtml(); const b = el.querySelector(`.pro-plan[data-plan="${proPlan}"]`); if (b) b.focus();
}
/* bouton « Premium » à la place d'une fonction réservée ; realHtml = ce qui s'affiche une fois Premium activé */
function proLock(realHtml, label, why) {
  if (isPro()) return realHtml;
  return `<button type="button" class="pro-lock" data-act="pro" data-why="${esc(why || "")}" data-unlock="${esc(realHtml)}"><span class="pl-t">${label}</span><span class="pro-badge">Premium</span></button>`;
}
/* petite couronne, là où la pastille « Premium » prendrait trop de place */
const proCrown = () => `<span class="pro-cr"><span class="sr">Premium</span><span aria-hidden="true">${svgIcon("s:pro")}</span></span>`;
/* encart d'une vue réservée (prévisions, analyse, bilan) */
const proTeaser = (title, text, why) => `<div class="card pro-teaser"><div class="pt-h"><b>${title}</b><span class="pro-badge">Premium</span></div><p>${text}</p><button type="button" class="btn" data-act="pro" data-why="${esc(why || "")}">${L("Découvrir CozyMoney Premium")}</button></div>`;
/* encart Premium qui montre le vrai contenu de l'utilisateur : net au début, flouté ensuite (real = le graphique ou les chiffres) */
const proPeek = (title, real, text, cta, why) => `<div class="card pro-teaser"><div class="pt-h"><b>${title}</b><span class="pro-badge">Premium</span></div>
  <div class="pro-peek"><div class="pp-real" inert aria-hidden="true">${real}</div><div class="pp-veil" aria-hidden="true"></div></div>
  <p>${text}</p><button type="button" class="btn" data-act="pro" data-why="${esc(why || "")}">${cta}</button></div>`;
/* Accueil, les 5 premiers jours du mois (appli installée sans Premium) : le mois écoulé en trois lignes, et le bilan complet avec Premium.
   « Plus tard » la referme jusqu'au mois suivant (P.eomSeen). */
function eomCard() {
  if (isPro() || demo) return "";
  const t = today(); if (+t.slice(8) > 5) return "";
  const ym = shiftMonth(t.slice(0, 7), -1); if (P.eomSeen === ym) return "";
  const F = statF(), dc = F.out, f = flowsBetween(ym + "-01", lastDay(ym), F); if (!(f.dep > 0)) return "";
  const sp = Object.entries(f.byTop.dep).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3); if (!sp.length) return "";
  const rate = f.rev > 0 ? Math.round((f.rev - f.dep) / f.rev * 100) : null;
  return `<section class="card eom" aria-label="${esc(L("Bilan du mois"))}"><h2>${esc(Lf("{m} est bouclé", {m: cap1(monthName(ym))}))}</h2>
    <p class="eom-l">${rate > 0 ? esc(Lf("Vous avez gardé {n} % de vos revenus.", {n: rate})) : esc(Lf("Vous avez dépensé {v}.", {v: fmtH(f.dep, dc)}))}</p>
    <ul class="plain eom-r">${sp.map(([c, v]) => `<li style="--cc:${esc(cat(c)?.color || "var(--s2)")}"><span>${esc(catName(c))}</span><span class="track" aria-hidden="true"><i style="width:${Math.max(4, v / sp[0][1] * 100)}%"></i></span><b class="num">${fmtH(v, dc)}</b></li>`).join("")}</ul>
    <p class="eom-p"><span>${L("Bilan complet en PDF")}</span><span class="pro-badge">Premium</span></p>
    <div class="actions"><button type="button" class="btn ghost" data-act="eom-later">${L("Plus tard")}</button><button type="button" class="btn" data-act="pro" data-why="bilan">${L("Découvrir CozyMoney Premium")}</button></div></section>`;
}
/* bouton d'ajout limité : au-delà de `max` éléments, il devient un bouton Premium */
function proLimit(realHtml, label, why, n, max, one, many) {
  if (isPro() || n < max) return realHtml;
  return `<button type="button" class="pro-lock" data-act="pro" data-why="${esc(why)}" data-unlock="${esc(realHtml)}"><span class="pl-t">${label}<small>${L("Version gratuite : ")}${plur(max, one, many)}</small></span><span class="pro-badge">Premium</span></button>`;
}
/* ajout bloqué par une limite (comptes, devises, budgets) : ouvre la présentation de Premium */
const overLimit = (kind, n) => !isPro() && n >= FREE[kind] && (openPro(kind), true);
/* données de départ, volontairement simples : une seule devise et deux comptes. Le reste s'ajoute ensuite. */
function startMeta(code = "MAD", cash = 0, bank = 0) {
  const m = freshMeta(), c = DEF_CURS.find(x => x.code === code) || curInfo(code);
  m.base = code; m.currencies = [{...c, rate: 1}];
  m.accounts = [{id: "a-esp", name: L("Espèces"), cur: code, initial: cash, color: "#eda100"}, {id: "a-bq", name: L("Compte bancaire"), cur: code, initial: bank, color: "#2a78d6"}];
  return migrate(m);
}
/* true si la fonction est bloquée (et ouvre alors la présentation de Premium) */
function needPro(why) { if (isPro()) return false; openPro(why); return true; }

const PRO_ICO = {
  sync: '<path d="M4 12a8 8 0 0 1 13.700-5.600L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.700 5.600L4 15"/><path d="M4 20v-5h5"/>',
  eye: '<path d="M4 17l5-6 4 3 7-8"/><path d="M15 6h5v5"/>',
  inf: '<path d="M12 12c-2-3-3.600-4-5.300-4a4 4 0 0 0 0 8c1.700 0 3.300-1 5.300-4zm0 0c2 3 3.600 4 5.300 4a4 4 0 0 0 0-8c-1.700 0-3.300 1-5.300 4z"/>',
  pal: '<path d="M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2.300-.5-1.500.5-2.700 2-2.700H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z"/><path d="M8 10h.01M12 7h.01M16 10h.01"/>',
  bars: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12.500h5M10 16.500h5"/>'
};
const proIco = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PRO_ICO[k]}</svg>`;
/* les trois raisons mises en avant ; le détail complet est replié dessous */
/* la synchronisation n'est annoncée que si le module natif est bien présent dans l'appli */
const PRO_TOP = () => [
  ...(NP("FloussiSync") ? [["sync", L("Synchronisation entre vos appareils"), L("Vos comptes à jour partout, même après une saisie hors connexion.")]] : []),
  ["eye", L("Prévisions et statistiques avancées"), L("Solde prévu, évolution, analyse et bilan PDF.")],
  ["inf", L("Aucune limite"), L("Comptes, devises, budgets, darets et rapports illimités.")],
  ["pal", L("Votre appli, à votre goût"), L("Styles, couleurs et images de catégories.")]
].slice(0, 3);
const PRO_LIST = () => [
  ...(NP("FloussiSync") ? [[L("Synchronisation entre vos appareils"), PLATFORM === "android" ? L("Entre vos appareils Android, avec votre compte Google.") : L("Entre vos appareils Apple, avec votre compte iCloud.")]] : []),
  [L("Comptes, devises, budgets, darets et rapports illimités"), L("Version gratuite : 3 comptes, 2 devises, 3 budgets, 1 daret, 1 rapport.")],
  [L("Statistiques avancées"), L("Évolution du solde, mois par mois, analyse et taux d'épargne.")],
  [L("Prévisions de solde"), L("Voyez venir la fin du mois.")],
  [L("Résumé du mois et questions"), L("Le mois en quelques phrases, et des réponses sur vos dépenses.")],
  [L("Bilan du mois en PDF"), L("À imprimer ou à partager.")],
  [L("Lecture des tickets"), L("Montant, date et commerçant remplis depuis la photo, sur l'appareil.")],
  [L("Saisie en une phrase"), L("« 45 dirhams de taxi hier », dite ou écrite, remplit l'opération.")],
  ...(PLATFORM === "ios" ? [[L("Dépenses proposées par votre banque"), L("D'après ses notifications, à vérifier avant d'enregistrer (iOS 27 ou plus).")]] : []),
  [L("Photo du ticket"), L("Gardez la preuve de chaque achat.")],
  [L("Répartir une dépense"), L("Une addition entre catégories, comptes et amis.")],
  [L("Étiquettes"), L("Retrouvez tout un voyage ou des travaux.")],
  [L("Personnalisation"), L("Styles verre liquide, Majorelle et Ramadan, couleurs, images de catégories.")]
];
/* Premium actif : chaque ligne mène à un outil débloqué (icône, écran, titre, où le trouver) */
const PRO_GO = () => [
  ...(NP("FloussiSync") ? [["sync", "synchro", L("Synchronisation entre vos appareils"), L("Réglages, Mes données")]] : []),
  ["eye", "accueil", L("Prévisions de solde"), L("En bas de l'Accueil")],
  ["bars", "stats", L("Statistiques avancées"), L("Évolution du solde, mois par mois, analyse et taux d'épargne.")],
  ["eye", "questions", L("Résumé du mois et questions"), L("Dans les Statistiques")],
  ["doc", "bilan", L("Bilan du mois en PDF"), L("À imprimer ou à partager.")],
  ["pal", "apparence", L("Personnalisation"), L("Style et couleurs de l'appli")]
];
/* Premium actif : l'écran ne vend plus rien. Il confirme l'achat, dit jusqu'à quand, et mène à ce que Premium débloque. */
function proActiveHtml() {
  const p = P.pro || {}, sub = NATIVE && !p.life, d = p.until ? longDate(p.until.slice(0, 10)) : "";
  const plan = !NATIVE ? L("Activé avec votre code d'accès.") : p.life ? L("Achat à vie : rien à renouveler.")
    : !d ? L("Abonnement annuel en cours.") : p.renew === 0 ? Lf("Abonnement arrêté : Premium reste actif jusqu'au {d}.", {d}) : Lf("Abonnement annuel, renouvelé le {d}.", {d});
  return head("CozyMoney Premium") + `<div class="pro-sheet">
    <div class="pro-hero pro-act"><span class="pa-i" aria-hidden="true">${svgIcon("s:pro")}</span><div><p class="pro-h">${L("Premium est actif")}</p><p class="pro-lead">${esc(plan)}</p></div></div>
    <h3 class="pro-sub">${L("Vos outils Premium")}</h3>
    <ul class="plain pro-top pro-go">${PRO_GO().map(([i, h, t, w]) => `<li><button type="button" data-act="pro-go" data-h="${h}"><span class="pi">${proIco(i)}</span><span><b>${t}</b><small>${w}</small></span><span class="chev" aria-hidden="true">›</span></button></li>`).join("")}</ul>
    <p class="pro-free">${L("Aussi avec Premium : photo du ticket, répartition et étiquettes dans la saisie d'une opération, images de catégories, et aucune limite de comptes, de devises, de budgets, de darets ni de rapports.")}</p>
    ${sub ? `<button type="button" class="btn ghost" data-act="pro-manage">${L("Gérer mon abonnement")}</button>` : ""}
    ${NATIVE ? `<button type="button" class="link pro-rest" data-act="go-transfer">${L("Vous changez de téléphone ?")}</button>
    <p class="pro-legal">${sub ? `${L("Abonnement annuel renouvelé automatiquement, payé avec votre compte")} ${PLATFORM === "android" ? "Google Play" : "Apple"}. ${L("Résiliable à tout moment dans les réglages de votre compte, au plus tard 24 heures avant la date de renouvellement.")} ` : ""}<a href="${PRO_TERMS}" target="_blank" rel="noopener">${L("Conditions d'utilisation")}</a> · <a href="${PRO_PRIVACY}" target="_blank" rel="noopener">${L("Confidentialité")}</a></p>` : ""}
  </div>`;
}
/* depuis l'écran « Premium est actif » : ouvre l'outil choisi (les Stats sur l'évolution du solde, l'Accueil sur les prévisions) */
function proGo(h) {
  proBack = null; closeSheet();
  if (h === "stats") statView = "bal";
  if (h === "accueil") { P.fold = {...P.fold, fc: true}; savePrefs(); } /* les prévisions s'ouvrent dépliées */
  location.hash = h; route();
  if (h === "accueil") { const el = $('#view [data-fold="fc"]'); if (el) el.scrollIntoView({block: "start"}); }
  $("#title").focus({preventScroll: true});
}
function proHtml(why) {
  if (isPro()) return proActiveHtml();
  const lim = {acc: L("La version gratuite est limitée à 3 comptes."), cur: L("La version gratuite est limitée à 2 devises."), bud: L("La version gratuite est limitée à 3 budgets, en plus du budget pour toutes les dépenses."), dar: L("La version gratuite est limitée à 1 daret."), rep: L("La version gratuite est limitée à 1 rapport.")}[why];
  const store = PLATFORM === "android" ? "Google Play" : "Apple";
  return head("CozyMoney Premium") + `<div class="pro-sheet">
    ${lim ? `<p class="pro-why">${lim}</p>` : ""}<div class="pro-hero"><p class="pro-h">${L("Voyez venir la fin du mois")}</p><p class="pro-lead">${L("CozyMoney reste gratuit. Premium ajoute les outils avancés et la personnalisation.")}</p></div>
    <ul class="plain pro-top">${PRO_TOP().map(([i, t, d]) => `<li><span class="pi">${proIco(i)}</span><span><b>${t}</b><small>${d}</small></span></li>`).join("")}</ul>
    <details class="pro-all"><summary>${L("Voir tout ce que comprend Premium")}</summary>
      <ul class="pro-list">${PRO_LIST().map(([t, d]) => `<li><b>${t}</b><small>${d}</small></li>`).join("")}</ul>
      <p class="pro-free">${L("Toujours gratuits : opérations illimitées, catégories, statistiques par catégorie, récurrentes, prêts et dettes, zakat, import CSV, code et Face ID, sauvegardes.")}</p></details>
    ${!NATIVE ? `<p class="pro-web">${L("CozyMoney Premium s'achète dans l'appli CozyMoney pour iPhone ou Android. Sur le web, CozyMoney reste en version gratuite.")}</p>
    <details class="pro-all pro-codebox"><summary>${L("J'ai un code d'accès")}</summary><div class="f"><label for="pro-code">${L("Code d'accès")}</label><input id="pro-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done"></div>
      <button type="button" class="btn" data-act="pro-code">${L("Activer CozyMoney Premium")}</button></details>`
      : `<div class="pro-offers" id="pro-price" aria-live="polite">${proOffersHtml()}</div>
    <button type="button" class="link pro-rest" data-act="pro-restore">${L("Restaurer mes achats")}</button>
    <button type="button" class="link pro-rest" data-act="go-transfer">${L("Vous changez de téléphone ?")}</button>
    <p class="pro-legal">${L("Abonnement annuel renouvelé automatiquement, payé avec votre compte")} ${store}. ${L("Résiliable à tout moment dans les réglages de votre compte, au plus tard 24 heures avant la date de renouvellement.")} ${L("S'il y a un essai gratuit, il devient un abonnement payant à la fin de l'essai, sauf résiliation avant. L'achat à vie est un paiement unique.")}
      <a href="${PRO_TERMS}" target="_blank" rel="noopener">${L("Conditions d'utilisation")}</a> · <a href="${PRO_PRIVACY}" target="_blank" rel="noopener">${L("Confidentialité")}</a></p>`}
  </div>`;
}
function openPro(why) {
  const trigger = document.activeElement, sheetOpen = !$("#wrap").hidden;
  if (sheetOpen && !proBack) {
    /* on met de côté la feuille en cours (saisie, catégorie) avec ce qui y est tapé, pour y revenir ensuite */
    const frag = document.createDocumentFragment(); [...$("#sheet").childNodes].forEach(n => frag.appendChild(n));
    proBack = {frag, sub: onSubmit, draft, catDraft, focus: trigger && trigger.dataset && trigger.dataset.why ? `[data-why="${trigger.dataset.why}"]` : null};
  }
  proPlan = "an";
  openSheet(proHtml(why), null, "#sheet-title");
  if (NATIVE) proLoadProduct();
}
/* appelée par closeSheet : retour à la feuille mise de côté (true si elle a été rétablie) */
function proRestoreSheet() {
  if (!proBack) return false;
  const b = proBack; proBack = null;
  $("#sheet").replaceChildren(b.frag); onSubmit = b.sub; draft = b.draft; catDraft = b.catDraft;
  if (isPro()) $("#sheet").querySelectorAll("[data-unlock]").forEach(el => { el.outerHTML = el.dataset.unlock; });
  const f = (b.focus && $("#sheet").querySelector(b.focus)) || $("#sheet-title"); if (f) f.focus();
  return true;
}
async function proBuy(plan) {
  const np = NPUR(); if (!np) return toast(L("L'achat n'est possible que dans l'appli installée."));
  if (proBusy) return; proBusy = true; const box = () => { const el = $("#pro-price"); if (el) el.innerHTML = proOffersHtml(); }; box();
  try {
    await np.purchaseProduct(plan === "vie" ? {productIdentifier: PRO_LIFE, productType: "inapp"} : PLATFORM === "android" ? {productIdentifier: PRO_AND, planIdentifier: PRO_PLAN, productType: "subs"} : {productIdentifier: PRO_IOS, productType: "subs"});
    await proRefresh();
    if (isPro()) { proBusy = false; applyPrefs(); closeSheet(); render(); toast(L("Merci ! CozyMoney Premium est activé.")); }
  } catch (e) {
    const m = String((e && (e.code || e.message)) || e);
    /* « pending » : l'achat attend un accord (Demander l'achat d'un parent, validation de la banque) ; le magasin préviendra l'appli (proWatch) */
    if (/pending/i.test(m)) toast(L("Achat en attente de validation. CozyMoney Premium s'activera dès qu'il sera accepté."));
    else if (!/cancel/i.test(m)) toast(L("L'achat n'a pas abouti. Réessayez plus tard."));
  } finally { proBusy = false; box(); }
}
async function proRestore() {
  const np = NPUR(); if (!np) return;
  try { await np.restorePurchases(); } catch (e) {}
  await proRefresh();
  if (isPro()) { applyPrefs(); closeSheet(); render(); toast(L("CozyMoney Premium retrouvé")); }
  else toast(L("Aucun achat CozyMoney Premium trouvé pour ce compte."));
}
async function proManage() { const np = NPUR(); if (np) { try { await np.manageSubscriptions(); } catch (e) {} } }

/* Le magasin prévient l'appli quand un achat change en dehors d'elle : achat accepté plus tard, renouvellement, remboursement,
   code utilisé dans l'App Store. On relit alors les droits ; si Premium vient d'arriver, on le dit et on referme l'offre. */
async function proWatch() {
  const was = isPro(); await proRefresh();
  if (was || !isPro() || proBusy) return;
  if ($("#pro-price")) { proBack = null; closeSheet(); }
  toast(L("Merci ! CozyMoney Premium est activé."));
}
if (NATIVE) {
  setTimeout(proRefresh, 400);
  /* au retour dans l'appli : une fois par jour pour un abonné ; à chaque fois sinon (achat ou code validé entre-temps), la lecture est locale */
  document.addEventListener("visibilitychange", () => { if (!document.hidden && (!isPro() || !P.pro || P.pro.chk !== today())) proRefresh(); });
  const np = NPUR(); if (np && typeof np.addListener === "function") { try { Promise.resolve(np.addListener("transactionUpdated", proWatch)).catch(() => {}); } catch (e) {} }
}
applyPrefs();
