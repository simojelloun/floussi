"use strict";
/* ================= calculs ================= */
const acc = id => S.meta.accounts.find(a => a.id === id);
/* catégorie fictive des prêts, seulement dans l'année en résumé et le bilan de l'année quand on choisit de les compter (voir yrTx) : jamais enregistrée */
const LOAN_CAT = "~pret", loanCat = {id: LOAN_CAT, name: L("Prêts et emprunts"), icon: "🤝", color: "#8a6d3b"};
const cat = id => S.meta.categories.find(c => c.id === id) || (id === LOAN_CAT ? loanCat : undefined);
const loan = id => S.meta.loans.find(l => l.id === id);
const recOf = id => S.meta.recurring.find(r => r.id === id);
/* un remboursement annulé (off) reste enregistré, visible dans l'historique du prêt, mais ne compte nulle part */
const rawTx = () => Object.values(S.months).flatMap(m => m.items);
/* une dépense prévisionnelle (plan) est enregistrée mais ne compte nulle part tant qu'elle n'est pas marquée payée :
   allTx = ce qui compte ; planTx = les prévisionnelles ; keptTx = les deux (modifier, supprimer, savoir si un compte ou une photo sert encore) */
const keptTx = () => rawTx().filter(t => !t.off);
const allTx = () => rawTx().filter(t => !t.off && !t.plan);
const planTx = () => rawTx().filter(t => t.plan && !t.off);
const monthTx = ym => (S.months[ym] ? S.months[ym].items.filter(t => !t.off && !t.plan) : []);
/* prévisionnelles par opération : les lignes d'une dépense répartie restent ensemble */
function planGroups(list) {
  const out = [], seen = new Set(), all = planTx();
  for (const t of list || all) { if (!t.grp) { out.push([t]); continue; } if (seen.has(t.grp)) continue; seen.add(t.grp); out.push(all.filter(x => x.grp === t.grp)); }
  return out.sort((a, b) => a[0].date.localeCompare(b[0].date));
}
/* payée : elle compte à partir de maintenant ; prévue pour plus tard mais payée en avance, elle prend la date du jour */
function planPay(t) {
  const t0 = today(), ids = new Set();
  for (const x of t.grp ? planTx().filter(y => y.grp === t.grp) : [t]) { const n = {...x, date: x.date > t0 ? t0 : x.date}; delete n.plan; putTx(n, x.id).forEach(i => ids.add(i)); }
  touch(...ids);
}
const isIn = t => t.t === "rev" || (t.t === "pret" && t.dir === "in");
const cats = kind => S.meta.categories.filter(c => c.kind === kind);
const kids = id => S.meta.categories.filter(c => c.parent === id);
/* ordre d'affichage des catégories : les favorites (c.fav) d'abord, puis l'ordre alphabétique, ou l'ordre choisi à la main
   (celui de S.meta.categories) si « Ordre alphabétique » est décoché (P.catMan). Le tri est stable. */
const catColl = new Intl.Collator([LOCALE, "fr"], {numeric: true, sensitivity: "base"});
const catSort = l => l.slice().sort((a, b) => !!b.fav - !!a.fav || (P.catMan ? 0 : catColl.compare(a.name, b.name)));
const catTops = kind => catSort(cats(kind).filter(c => !c.parent)), kidsSorted = id => catSort(kids(id));
/* aucune catégorie n'est choisie d'office, dans aucun écran : l'utilisateur doit en choisir une */
const needCat = (kind, id) => kind !== "vir" && !cats(kind).some(c => c.id === id);
const topOf = id => { const c = cat(id); return c && c.parent && cat(c.parent) ? c.parent : id; };
const catName = id => { const c = cat(id); return c ? c.name : L("Sans catégorie"); };
const catLabel = id => { const c = cat(id); if (!c) return L("Sans catégorie"); const p = c.parent && cat(c.parent); return p ? p.name + " : " + c.name : c.name; };
function chipHtml(c, fallback) {
  if (!c) return ICON_SVG[fallback] ? `<span class="chip ic" style="--cc:${CHIP_COL[fallback] || "#2a78d6"}" aria-hidden="true">${svgIcon(fallback)}</span>` : `<span class="chip" aria-hidden="true">${esc(fallback || "?")}</span>`;
  if (c.icon && c.icon !== "img" && ICON_SVG[c.icon]) return `<span class="chip ic" style="--cc:${esc(c.color || "#6b7a86")}${chipInk(c.color)}" aria-hidden="true">${svgIcon(c.icon)}</span>`;
  const st = `style="--cc:${esc(c.color || "#6b7a86")}"`;
  if (c.icon === "img" && c.img) return `<span class="chip" ${st} aria-hidden="true"><img src="${esc(c.img)}" alt=""></span>`;
  return `<span class="chip emo" ${st} aria-hidden="true"><span class="e">${esc(c.icon && c.icon !== "img" ? c.icon : c.name[0])}</span></span>`;
}
const accChip = a => `<span class="chip acc" style="--ac:${esc(a.color || "var(--muted)")}" aria-hidden="true">${esc(sym(a.cur))}<i></i></span>`;
function catOpts(kind, sel) {
  return catTops(kind).map(p => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.name)}</option>` +
    kidsSorted(p.id).map(c => `<option value="${esc(c.id)}" data-p="${esc(p.id)}" ${c.id === sel ? "selected" : ""}>${esc(p.name + " : " + c.name)}</option>`).join("")).join("");
}
/* liste où il faut choisir : une ligne vide (jamais proposée dans le panneau) tant que rien n'est choisi */
const catOptsTx = (kind, sel) => `<option value="" hidden ${needCat(kind, sel) ? "selected" : ""}>${L("Choisir")}</option>` + catOpts(kind, sel);
/* solde à une date. Une opération enregistrée est payée, même datée dans le futur : l'argent est déjà parti (ou arrivé), elle entre donc dans le solde
   dès aujourd'hui (soldDate). Ce qui n'est pas encore payé (prévisionnelle, échéance d'une récurrence) n'est pas dans allTx et ne compte pas. */
const soldDate = (t, t0 = today()) => t.date > t0 ? t0 : t.date;
function balAt(a, date) {
  let b = a.initial; const t0 = today();
  for (const t of allTx()) {
    if (soldDate(t, t0) > date) continue;
    if (t.acc === a.id) b += isIn(t) ? t.amt : -t.amt;
    if (t.t === "vir" && t.to === a.id) b += (t.amtTo ?? t.amt);
  }
  return b;
}
const balance = a => balAt(a, today());
function usedCurs() {
  const used = new Set(S.meta.accounts.map(a => a.cur));
  const l = S.meta.currencies.map(c => c.code).filter(c => used.has(c));
  return l.length ? l : [base()];
}
/* un filtre = un ensemble de comptes + la devise d'affichage */
function mkF(ids, out) { const set = new Set(ids); return {has: a => !!a && set.has(a.id), out, ids: [...set]}; }
const curF = c => mkF(S.meta.accounts.filter(a => a.cur === c).map(a => a.id), c);
/* F.loans (yrF : année en résumé et bilan de l'année, réglage P.yrLoan) : les prêts, emprunts et darets comptent aussi, l'argent sorti en dépense, l'argent entré en revenu. pr = la vraie opération. Partout ailleurs : jamais. */
const yrTx = F => F.loans ? allTx().map(t => t.t === "pret" ? {...t, t: isIn(t) ? "rev" : "dep", cat: LOAN_CAT, pr: t} : t) : allTx();
/* opérations lues par les Statistiques : F.cats (statF) = catégories choisies dans l'écran Stats (voir statCats) */
const statTx = F => F.cats ? yrTx(F).filter(t => F.cats.has(t.cat) || F.cats.has(topOf(t.cat))) : yrTx(F);
/* hide : opérations à laisser de côté (dépenses exceptionnelles masquées dans les statistiques) */
function flowsBetween(from, to, F, hide) {
  let rev = 0, dep = 0; const byTop = {dep: {}, rev: {}}, byCat = {};
  for (const t of statTx(F)) {
    if (t.date < from || t.date > to || (t.t !== "rev" && t.t !== "dep") || (hide && hide.has(t.id))) continue;
    const a = acc(t.acc); if (!F.has(a)) continue;
    const v = conv(t.amt, a.cur, F.out), tp = topOf(t.cat);
    if (t.t === "rev") rev += v; else dep += v;
    byTop[t.t][tp] = (byTop[t.t][tp] || 0) + v; byCat[t.cat] = (byCat[t.cat] || 0) + v;
  }
  return {rev, dep, byTop, byCat};
}
const monthFlows = (ym, F) => flowsBetween(ym + "-01", lastDay(ym), F);
/* Dépenses par mois des comptes d'une devise ({dep, top, cat}), calculées une seule fois par affichage : un budget avec report
   relit jusqu'à 24 mois, et relire toutes les opérations à chaque mois ralentissait l'Accueil. Le cache est vidé à chaque
   modification (touch, putTx, removeTx), au début de chaque affichage et à la fin de la tâche en cours. */
let mDeps = null;
const flowsDirty = () => { mDeps = null; };
function monthDeps(cur) {
  if (!mDeps) { mDeps = {}; setTimeout(flowsDirty, 0); }
  if (mDeps[cur]) return mDeps[cur];
  const ix = mDeps[cur] = {}, F = curF(cur);
  for (const t of allTx()) {
    if (t.t !== "dep" || !F.has(acc(t.acc))) continue;
    const k = t.date.slice(0, 7), m = ix[k] || (ix[k] = {dep: 0, top: {}, cat: {}}), tp = topOf(t.cat);
    m.dep += t.amt; m.top[tp] = (m.top[tp] || 0) + t.amt; m.cat[t.cat] = (m.cat[t.cat] || 0) + t.amt;
  }
  return ix;
}
/* budget : mensuel (avec report facultatif du reste) ou sur une période (b.per = {name, from, to}) ; b.cat vide = toutes les dépenses */
function budgetState(b, ym) {
  const F = curF(b.cur), c = cat(b.cat);
  const spentIn = (from, to) => { const f = flowsBetween(from, to, F); return (!b.cat ? f.dep : c && !c.parent ? f.byTop.dep[b.cat] : f.byCat[b.cat]) || 0; };
  const spentM = m => { const f = monthDeps(b.cur)[m]; return (f && (!b.cat ? f.dep : c && !c.parent ? f.top[b.cat] : f.cat[b.cat])) || 0; };
  let spent, carry = 0;
  if (b.per) spent = spentIn(b.per.from, b.per.to);
  else {
    if (b.carry && b.since && b.since < ym) {
      let m = b.since < shiftMonth(ym, -24) ? shiftMonth(ym, -24) : b.since;
      for (; m < ym; m = shiftMonth(m, 1)) carry = Math.max(0, b.limit + carry - spentM(m));
    }
    spent = spentM(ym);
  }
  const lim = b.limit + carry, r = lim ? spent / lim : 0;
  return {spent, lim, carry, r, cls: r > 1 ? "crit" : r >= .8 ? "warn" : "", label: r > 1 ? L("Dépassé") : r >= .8 ? L("Bientôt atteint") : L("Dans le budget")};
}
const budName = b => b.per && b.per.name ? b.per.name : b.cat ? catLabel(b.cat) : L("Toutes les dépenses");
/* budget de période en cours aujourd'hui (ou touchant le mois ym) */
const budLive = (b, ym) => !b.per || (ym ? b.per.from <= lastDay(ym) && b.per.to >= ym + "-01" : b.per.from <= today() && b.per.to >= today());
function delta(t, F) {
  let d = 0; const a = acc(t.acc);
  if (F.has(a)) d += conv(isIn(t) ? t.amt : -t.amt, a.cur, F.out);
  if (t.t === "vir") { const b = acc(t.to); if (F.has(b)) d += conv(t.amtTo ?? t.amt, b.cur, F.out); }
  return d;
}
function loanState(l) {
  let principal = 0, repaid = 0; const items = allTx().filter(t => t.t === "pret" && t.loan === l.id);
  for (const t of items) t.mv === "base" ? principal += t.amt : repaid += t.amt;
  return {principal, repaid, rest: principal - repaid, items, off: rawTx().filter(t => t.off && t.loan === l.id), done: principal > 0 && repaid >= principal};
}
function loanTotals(kind) {
  const m = {};
  for (const l of S.meta.loans) { if (l.kind !== kind) continue; const s = loanState(l); if (s.rest > 0) m[l.cur] = (m[l.cur] || 0) + s.rest; }
  return m;
}
const listAmounts = m => Object.keys(m).length ? Object.entries(m).map(([c, v]) => fmt(v, c)).join(" · ") : L("Rien");
const sumBase = (m, to) => Object.entries(m).reduce((s, [c, v]) => s + conv(v, c, to || base()), 0);
