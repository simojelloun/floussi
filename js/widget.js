"use strict";
/* ================= widget de l'écran d'accueil (appli installée seulement) =================
   L'appli écrit un petit résumé déjà mis en forme dans floussi/widget.json (fichier privé de l'appli) :
   le widget Android le lit directement ; sur iPhone, l'appli le recopie dans le groupe d'applis partagé
   avec le widget (voir mobile/natif/). Le widget ne calcule rien : textes traduits et montants viennent d'ici.
   Toucher « + Dépense » ouvre l'appli par l'adresse floussi://depense. Sur le web, rien de tout ceci ne s'exécute. */
const WIDGET_FILE = "floussi/widget.json";
function widgetData() {
  const t = THEMES[typeof isPro !== "function" || isPro() ? accentKey() : "ocean"] || THEMES.ocean;
  const w = {v: 1, at: Date.now(), rtl: LANG === "ar", accent: t.l[0],
    title: L("Solde"), add: L("+ Dépense"), open: L("Ouvrir MoneyOasis")};
  if (demo || !S) return {...w, hidden: true, note: L("Ouvrir MoneyOasis")};
  // code de verrouillage activé : le solde ne doit pas être lisible sur l'écran d'accueil
  if (LOCK()) return {...w, hidden: true, note: L("Solde masqué : code activé")};
  const lines = usedCurs().slice(0, 3).map(c => ({cur: c, amount: fmt(S.meta.accounts.filter(a => a.cur === c).reduce((s, a) => s + balance(a), 0), c)}));
  const ym = today().slice(0, 7), c0 = lines.length ? lines[0].cur : base();
  return {...w, hidden: false, lines, note: L("Dépenses du mois ") + "−" + fmt(monthFlows(ym, curF(c0)).dep, c0)};
}
let wT;
function widgetSave(now) {
  if (!NATIVE) return; clearTimeout(wT);
  const go = () => { try { NFS.write(WIDGET_FILE, JSON.stringify(widgetData())); } catch (e) {} };
  if (now) go(); else wT = setTimeout(go, 700);
}
/* adresse floussi://… reçue du widget : ouvre la saisie demandée (après le code si l'appli est verrouillée) */
let wLast = {u: "", at: 0};
function widgetOpen(url) {
  const m = /^floussi:\/\/(\w+)/i.exec(url || ""); if (!m) return false;
  const now = Date.now(); if (wLast.u === url && now - wLast.at < 2500) return true; // même ouverture signalée deux fois
  wLast = {u: url, at: now};
  const k = {depense: "dep", revenu: "rev"}[m[1].toLowerCase()];
  if (!k) return true;
  const go = () => { if (!$("#wrap").hidden) closeSheet(); openTx(null, k); };
  if (locked) afterUnlock.push(go); else setTimeout(go, 60);
  return true;
}
if (NATIVE) {
  const app = NP("App");
  if (app && app.addListener) {
    try { app.addListener("appUrlOpen", e => widgetOpen(e && e.url)); } catch (e) {}
    try { app.addListener("pause", () => widgetSave(true)); } catch (e) {}
    try { if (app.getLaunchUrl) app.getLaunchUrl().then(r => { if (r && r.url) setTimeout(() => widgetOpen(r.url), 300); }).catch(() => {}); } catch (e) {}
  }
  setTimeout(() => widgetSave(true), 1500);
}
