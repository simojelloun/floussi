"use strict";
/* ================= widget de l'écran d'accueil (appli installée seulement) =================
   L'appli écrit un petit résumé déjà mis en forme dans floussi/widget.json (fichier privé de l'appli) :
   le widget Android le lit directement ; sur iPhone, l'appli le recopie dans le groupe d'applis partagé
   avec le widget (voir mobile/natif/). Le widget ne calcule rien : textes traduits et montants viennent d'ici.
   Toucher « + Dépense » ouvre l'appli par l'adresse floussi://depense. Sur le web, rien de tout ceci ne s'exécute. */
const WIDGET_FILE = "floussi/widget.json";
function widgetData() {
  const t = curTheme();
  const w = {v: 2, at: Date.now(), rtl: LANG === "ar", accent: t.l[0],
    title: L("Solde"), add: L("+ Dépense"), addRev: L("+ Revenu"), open: L("Ouvrir CozyMoney")};
  if (demo || !S) return {...w, hidden: true, note: L("Ouvrir CozyMoney")};
  // code de verrouillage activé : aucun montant ne doit être lisible sur l'écran d'accueil ni l'écran verrouillé
  if (LOCK()) return {...w, hidden: true, note: L("Solde masqué : code activé")};
  const lines = usedCurs().slice(0, 3).map(c => ({cur: c, amount: fmt(S.meta.accounts.filter(a => a.cur === c).reduce((s, a) => s + balance(a), 0), c)}));
  const ym = today().slice(0, 7), c0 = lines.length ? lines[0].cur : base(), f = monthFlows(ym, curF(c0));
  return {...w, hidden: false, lines, note: L("Dépenses du mois ") + "−" + fmt(f.dep, c0),
    month: {rev: "+" + fmt(f.rev, c0), dep: "−" + fmt(f.dep, c0), depLabel: L("Dépensé ce mois"), depAmt: fmt(f.dep, c0)},
    budget: widgetBudget(c0, ym), due: widgetDue(), goal: widgetGoal(),
    txt: {budget: L("Budget du mois"), noBudget: L("Aucun budget"), due: L("À venir"), noDue: L("Rien à payer dans les 30 jours")}};
}
/* budget du mois de la devise principale : « Toutes les dépenses » s'il existe, sinon la somme des budgets des catégories principales */
function widgetBudget(c, ym) {
  const bs = S.meta.budgets.filter(b => b.cur === c && !b.per && budLive(b, ym));
  const all = bs.find(b => !b.cat), top = bs.filter(b => { const k = cat(b.cat); return k && !k.parent; });
  const pick = all ? [all] : top; if (!pick.length) return null;
  let spent = 0, lim = 0; for (const b of pick) { const st = budgetState(b, ym); spent += st.spent; lim += st.lim; }
  if (!lim) return null;
  const r = spent / lim;
  return {r: Math.round(Math.min(1, r) * 100) / 100, pct: Math.round(r * 100), state: r > 1 ? "crit" : r >= .8 ? "warn" : "",
    spent: Lf("Dépensé {n}", {n: fmt(spent, c)}), of: Lf("sur {n}", {n: fmt(lim, c)}),
    rest: spent > lim ? Lf("Dépassé de {n}", {n: fmt(spent - lim, c)}) : Lf("Reste {n}", {n: fmt(lim - spent, c)})};
}
/* échéances : retards d'abord, puis les 30 prochains jours (paiements prévus, prêts, daret) */
function widgetDue() {
  const t0 = today(), D = new Intl.DateTimeFormat(LOCALE, {day: "numeric", month: "short"});
  const day = d => { const [y, m, x] = d.split("-").map(Number); return D.format(new Date(y, m - 1, x)); };
  const when = d => { const n = Math.round(dayN(d) - dayN(t0)); return n < 0 ? L("en retard") : n === 0 ? L("aujourd'hui") : n === 1 ? L("demain") : Lf("dans {n} jours", {n}); };
  const raw = [...overdue().map(x => ({...x, late: true})), ...upcoming(30, true)].slice(0, 3);
  const items = raw.map(x => ({title: String(x.title), date: x.late ? L("En retard") : day(x.date), amount: String(x.amt || ""), late: !!x.late}));
  return {items, next: raw.length ? Lf("{t} : {w}", {t: raw[0].title, w: raw[0].late ? L("en retard") : when(raw[0].date)}) : ""};
}
/* premier objectif d'épargne pas encore atteint */
function widgetGoal() {
  const g = GOALS().find(g => !goalState(g).done); if (!g) return null;
  const s = goalState(g), c = goalCur(g);
  return {name: g.name, label: Lf("Objectif : {n}", {n: g.name}), r: Math.round(s.r * 100) / 100, pct: Math.round(s.r * 100),
    line: Lf("{a} sur {b}", {a: fmt(s.saved, c), b: fmt(g.target, c)}) + " · " + s.label.toLowerCase()};
}
let wT;
function widgetSave(now) {
  if (!NATIVE) return; clearTimeout(wT);
  const go = () => { try { NFS.write(WIDGET_FILE, JSON.stringify(widgetData())); } catch (e) {} };
  if (now) go(); else wT = setTimeout(go, 700);
}
/* phrase donnée à Siri (« Ajoute une dépense dans CozyMoney », mobile/natif/ios/Siri) : floussi://depense?n=…&dit=… remplit la saisie, sans l'enregistrer.
   « n » distingue les demandes : une demande déjà reprise ne revient pas quand la page se recharge. */
const siriText = url => { const m = /[?&]dit=([^&#]*)/.exec(url); try { return m ? decodeURIComponent(m[1]).trim().slice(0, 200) : ""; } catch (e) { return ""; } };
function siriSeen(url) { const m = /[?&]n=(\d+)/.exec(url); if (!m) return false; try { if (sessionStorage.getItem("siri-n") === m[1]) return true; sessionStorage.setItem("siri-n", m[1]); } catch (e) {} return false; }
/* adresse floussi://… reçue du widget ou de Siri : ouvre la saisie demandée (après le code si l'appli est verrouillée) */
let wLast = {u: "", at: 0};
function widgetOpen(url) {
  const m = /^floussi:\/\/(\w+)/i.exec(url || ""); if (!m) return false;
  const now = Date.now(); if (wLast.u === url && now - wLast.at < 2500) return true; // même ouverture signalée deux fois
  wLast = {u: url, at: now}; if (siriSeen(url)) return true;
  const w = m[1].toLowerCase(), dit = siriText(url), k = {depense: "dep", revenu: "rev"}[w];
  // lignes du grand widget : budgets et objectifs, échéances (accueil)
  const view = {budgets: "budgets", objectifs: "budgets", echeances: "accueil", accueil: "accueil"}[w];
  if (view) { const go = () => { if (!$("#wrap").hidden) closeSheet(); location.hash = view; }; if (locked) afterUnlock.push(go); else setTimeout(go, 60); return true; }
  if (!k) return true;
  const go = () => { if (!$("#wrap").hidden) closeSheet(); openTx(null, k); if (dit) ditFrom(dit); };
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
