"use strict";
/* ================= rapports personnalisés (onglet Rapports) ================= *
   Un rapport garde des réglages, jamais des chiffres : il se recalcule à chaque ouverture avec les mêmes fonctions que les Stats.
   Données : S.meta.reports = [{id, name, icon, color, kind ("dep" | "rev"), per ({p} période toute faite, ou {p: "custom", from, to}),
   cats (vide = toutes ; une catégorie principale vaut pour ses sous-catégories), accs (vide = tous), blocks (REP_BLOCKS)}].
   Le rapport ouvert est retenu sur l'appareil (P.rep). Version gratuite : FREE.rep rapport. */
const REPORTS = () => S.meta.reports || (S.meta.reports = []);
const REP_ICONS = ["📊", "🛒", "🍽️", "🚗", "🏠", "✈️", "👶", "🎓", "💊", "🎁", "💼", "⭐"];
const REP_BLOCKS = () => [["months", L("Mois par mois")], ["pie", L("Camembert")], ["cats", L("Où part l'argent, par catégorie")], ["big", L("Plus grosses opérations")], ["week", L("Jours de la semaine")]];
const repCur = () => REPORTS().find(r => r.id === P.rep) || REPORTS()[0];
/* une catégorie fusionnée, ici ou sur un autre appareil, mène à celle qui l'a remplacée (S.meta.merged) ; une catégorie disparue est oubliée */
function repCats(r) {
  const now = id => { for (let k = 0; !cat(id) && k < 50; k++) { const m = (S.meta.merged || []).find(x => x.id === id); if (!m) return ""; id = m.to; } return cat(id) ? id : ""; };
  return [...new Set((r.cats || []).map(now).filter(Boolean))];
}
const repAccs = r => (r.accs || []).filter(id => acc(id));
/* tout ce que le rapport suivait a disparu : mieux vaut le dire que d'afficher les chiffres de toutes les catégories ou de tous les comptes */
const repLost = r => (r.cats || []).length && !repCats(r).length ? "cats" : (r.accs || []).length && !repAccs(r).length ? "accs" : "";
/* mois touché dans le graphique : le rapport montre ce mois-là, le temps de la visite ; "" = la période du rapport */
let repM = "";
/* catégorie dépliée en touchant sa part du camembert, le temps de la visite */
let repOpen = "";
const repBase = r => r.per.p === "custom" ? {from: r.per.from, to: r.per.to} : presetRange(r.per.p);
const repRange = r => repM ? {from: repM + "-01", to: lastDay(repM)} : repBase(r);
function repF(r) {
  let ids = repAccs(r); if (!ids.length) ids = S.meta.accounts.map(a => a.id);
  const cs = [...new Set(ids.map(id => acc(id).cur))], F = mkF(ids, cs.length === 1 ? cs[0] : base()), ch = repCats(r);
  if (ch.length) F.cats = new Set(ch);
  return F;
}
const repPerLabel = r => r.per.p === "custom" ? rangeShort(r.per.from, r.per.to) : (PRESETS.find(p => p[0] === r.per.p) || PRESETS[0])[1];
const repCatLabel = ids => ids.length ? statCatLabel(ids) : L("Toutes les catégories");
const repAccLabel = ids => !ids.length ? L("Tous les comptes") : ids.length < 3 ? ids.map(id => acc(id).name).join(", ") : plur(ids.length, L("compte"), L("comptes"));
/* détail d'une catégorie : la fenêtre des Stats, avec la période, le type et les filtres du rapport, sans toucher à ceux choisis dans Stats */
function repDetail(id) {
  const r = repCur(), keep = [range, statKind, statForce]; if (!r) return;
  try { range = repRange(r); statKind = r.kind; statForce = repF(r); openCatDetail(topOf(id)); } finally { [range, statKind, statForce] = keep; }
}

/* ---------- contenu d'un rapport ---------- */
/* les mois du graphique : 12 visibles, les plus anciens en faisant glisser (3 ans, ou toute la période si elle est plus longue).
   Ceux de la période sont en blanc et bornés à ses dates, pour que leur somme soit le total ; les autres, entiers, servent de repère. */
function repMonths(r, F) {
  const R = repBase(r), t0 = today().slice(0, 7), endM = R.to.slice(0, 7), fromM = R.from.slice(0, 7), one = fromM === endM, sum = {};
  for (const t of statTx(F)) {
    if (t.t !== r.kind || !F.has(acc(t.acc))) continue; const m = t.date.slice(0, 7);
    if (m > endM || !one && m >= fromM && (t.date < R.from || t.date > R.to)) continue;
    sum[m] = (sum[m] || 0) + conv(t.amt, acc(t.acc).cur, F.out);
  }
  const d = []; for (let m = endM; d.length < 36 || m >= fromM && d.length < 240; m = shiftMonth(m, -1)) d.push({m, v: sum[m] || 0, on: repM ? m === repM : m >= fromM});
  while (d.length > 1 && d[0].m > t0 && !d[0].v) d.shift(); /* mois à venir, encore vides */
  while (d.length > 1 && !d[d.length - 1].v) d.pop(); /* avant la première opération */
  return {d, base: one ? endM : ""};
}
/* montant court au-dessus d'une barre étroite : 4,5k, 12k */
const repK = c => { const v = Math.round(c / 100), a = Math.abs(v); return a < 1000 ? String(v) : (a < 9950 ? String(Math.round(v / 100) / 10).replace(".", DEC) : Math.round(v / 1000)) + "k"; };
/* le graphique du haut : toucher un mois montre tout le rapport pour ce mois, le toucher encore revient à la période.
   Le mois le plus récent vient en premier et la ligne est inversée en CSS : le défilement part ainsi des derniers mois. */
function repBars(r, F) {
  const {d, base} = repMonths(r, F); if (d.length < 2) return "";
  const max = Math.max(1, ...d.map(x => x.v)), many = d.length > 7;
  return `<div class="rp-bars${many ? " many" : ""}" role="group" aria-label="${esc(L("Mois par mois"))}">${d.map((x, i) => `<button type="button" data-act="rep-m" data-m="${x.m === base ? "" : x.m}" class="${x.on ? "on" : ""}" aria-pressed="${repM ? x.m === repM : x.m === base}" aria-label="${esc(cap1(monthName(x.m)) + " : " + say(x.v, F.out))}"><span class="num">${many ? repK(x.v) : compact(x.v)}</span><i style="height:${x.v > 0 ? Math.max(4, Math.round(x.v / max * 64)) : 3}px;--i:${Math.min(i, 12)}"></i><small>${monthName(x.m, true).replace(".", "")}</small><small class="yr">${many && (x.m.slice(5) === "01" || i === d.length - 1) ? x.m.slice(0, 4) : ""}</small></button>`).join("")}</div>`;
}
/* sous-catégories d'une catégorie sur la période, [] s'il n'y en a pas ; ce qui est rangé directement dans la catégorie garde son identifiant */
function repSubs(id, byCat) { const l = Object.entries(byCat).filter(x => x[1] > 0 && topOf(x[0]) === id).sort((a, b) => b[1] - a[1]); return l.some(x => x[0] !== id) ? l : []; }
/* toucher une part : déplier ou replier sa catégorie ; sans sous-catégorie, le détail s'ouvre comme depuis la liste */
function repSlice(id) {
  const r = repCur(), R = repRange(r), F = repF(r), top = topOf(id), f = flowsBetween(R.from, R.to, F);
  if (Object.keys(f.byTop[r.kind]).length < 2 || !repSubs(top, f.byCat).length) return repDetail(id);
  repOpen = repOpen === top ? "" : top; render(); announce(repOpen ? catName(top) + " : " + repSubs(top, f.byCat).map(x => (x[0] === top ? L("Sans sous-catégorie") : catName(x[0])) + " " + say(x[1], F.out)).join(", ") : L("Replié"));
}
/* le camembert des Stats ; il lit statKind pour écrire « dépensés » ou « reçus » */
function repPie(r, sp, dc, o) {
  const keep = statKind, l = sp.filter(x => x[1] > 0); if (!l.length) return "";
  statKind = r.kind; try { return pieChart(l, l.reduce((z, x) => z + x[1], 0), dc, o); } finally { statKind = keep; }
}
function repWeek(list, dc) {
  const wd = Array(7).fill(0); list.forEach(t => { const [y, m, d] = t.date.split("-").map(Number); wd[(new Date(y, m - 1, d).getDay() + 6) % 7] += conv(t.amt, acc(t.acc).cur, dc); });
  for (let i = 0; i < 7; i++) wd[i] = Math.max(0, wd[i]);
  const sum = wd.reduce((a, b) => a + b, 0), max = Math.max(...wd, 1), top = wd.indexOf(Math.max(...wd)), nm = (i, w) => new Intl.DateTimeFormat(LOCALE, {weekday: w}).format(new Date(2024, 0, 1 + i));
  return `<h2 class="sec-h">${L("Jours de la semaine")}</h2><div class="card"><p class="sr">${wd.map((x, i) => nm(i, "long") + " : " + say(x, dc)).join(". ")}</p>
    <div class="wk car-wk" aria-hidden="true">${wd.map((x, i) => `<div class="wkc${i === top ? " top" : ""}"><span class="num">${x ? Math.round(x / sum * 100) + "%" : ""}</span><div class="wkb"><i style="height:${Math.max(3, x / max * 100)}%;--i:${i}"></i></div><small>${esc(nm(i, "short").replace(".", ""))}</small></div>`).join("")}</div></div>`;
}
const IC_PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.2L16.2 4.6a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.2 19 4 20z"/><path d="M14.5 6.3l3.2 3.2"/></svg>';
/* la carte du haut, à la couleur du rapport : nom, total, comparaison en clair, mois */
function repHero(r, body) {
  const n = repCats(r).length, sub = [repM ? cap1(monthName(repM)) : repPerLabel(r), norm(r.name) === norm(repAutoName(r.kind, repCats(r))) || !n && !(r.cats || []).length ? "" : repCatLabel(repCats(r)), repAccs(r).length ? repAccLabel(repAccs(r)) : ""].filter(Boolean).join(" · ");
  return `<section class="rp-hero" style="--cc:${esc(r.color || "#2a78d6")}" aria-label="${esc(r.name)}">
    <div class="rp-h"><span class="rp-hi" aria-hidden="true">${svgIcon(r.icon) || esc(r.icon && r.icon !== "img" ? r.icon : "")}</span><div class="rp-t"><h2>${esc(r.name)}</h2><small>${esc(sub)}</small></div><button type="button" class="rp-e" data-act="rep-edit" data-id="${esc(r.id)}" aria-label="${esc(L("Modifier") + " " + r.name)}">${IC_PEN}</button></div>${body}</section>`;
}
function repBody(r) {
  const lost = repLost(r);
  if (lost) return [repHero(r, `<p class="rp-lost">${lost === "cats" ? L("Les catégories de ce rapport n'existent plus. Touchez le crayon pour en choisir d'autres.") : L("Les comptes de ce rapport n'existent plus. Touchez le crayon pour en choisir d'autres.")}</p>`), ""];
  const F = repF(r), dc = F.out, R = repRange(r), f = flowsBetween(R.from, R.to, F), v = f[r.kind], has = k => r.blocks.includes(k), dep = r.kind === "dep";
  const list = statTx(F).filter(t => t.t === r.kind && t.date >= R.from && t.date <= R.to && F.has(acc(t.acc)));
  const pr = prevRange(R), before = r.per.p === "all" && !repM ? 0 : flowsBetween(pr.from, pr.to, F)[r.kind], d = v - before, good = (d > 0) !== dep;
  const cmp = before > 0 ? `<p class="rp-cmp"><b class="${!d ? "" : good ? "ok" : "ko"}"><span aria-hidden="true">${!d ? "=" : d > 0 ? "▲" : "▼"}</span> <bdi>${Math.abs(Math.round(d / before * 100))} %</bdi></b> <span>${!d ? L("comme la période d'avant") : d > 0 ? Lf("{v} de plus que la période d'avant", {v: fmt(d, dc)}) : Lf("{v} de moins que la période d'avant", {v: fmt(-d, dc)})}</span></p>` : "";
  const a = repHero(r, `<p class="rp-sum num"${cntA(v, "rep:" + r.id, {cur: dc})}>${fmt(v, dc)}</p>${cmp}${has("months") ? repBars(r, F) : ""}`);
  let b = "";
  if (!list.length) return [a, `<p class="empty card">${dep ? L("Aucune dépense sur cette période pour ce rapport.") : L("Aucun revenu sur cette période pour ce rapport.")}</p>`, F];
  if (has("cats") || has("pie")) {
    const sort = o => Object.entries(o).sort((x, y) => y[1] - x[1]); let sp = sort(f.byTop[r.kind]), col = null;
    /* une seule catégorie : on montre ses sous-catégories, chacune avec sa couleur (elles ont toutes celle de la catégorie) */
    if (sp.length === 1) { const s = sort(f.byCat); if (s.length > 1) { sp = s; const at = new Map(s.map(([c], i) => [c, COLORS[i % COLORS.length][0]])); col = c => at.get(c); } }
    /* catégorie dépliée : sa part se divise en sous-catégories, dans des teintes de sa couleur, et elles s'affichent sous sa ligne */
    const subs = !col && sp.some(x => x[0] === repOpen) ? repSubs(repOpen, f.byCat) : [], open = subs.length > 0, tint = new Map(subs.map(([c], i) => [c, `color-mix(in srgb,${cat(repOpen).color || "#2a78d6"} ${Math.max(34, 100 - i * 22)}%,#fff)`]));
    const pieSp = open ? sp.slice(0, 8).concat(sp.slice(8).filter(x => x[0] === repOpen)).flatMap(x => x[0] === repOpen ? subs : [x]).concat(sp.slice(8).filter(x => x[0] !== repOpen)) : sp;
    const o = open ? {n: sp.length, col: c => tint.get(c), name: c => c === repOpen ? L("Sans sous-catégorie") : "", max: 7 + subs.length + (sp.findIndex(x => x[0] === repOpen) > 7 ? 1 : 0)} : {col};
    const tot = open ? sp.find(x => x[0] === repOpen)[1] : 0, subL = open ? `<ul class="plain rp-sub" aria-label="${esc(catName(repOpen) + " : " + L("Par sous-catégorie"))}">${subs.map(([c, x]) => `<li><i style="background:${esc(tint.get(c))}" aria-hidden="true"></i><span>${esc(c === repOpen ? L("Sans sous-catégorie") : catName(c))}</span><small class="num">${Math.round(x / tot * 100)} %</small><b class="num">${fmt(x, dc)}</b></li>`).join("")}</ul>` : "";
    const hint = has("pie") && !col && sp.some(x => repSubs(x[0], f.byCat).length) ? `<small class="hint rp-tip" aria-hidden="true">${open ? L("Touchez encore la part pour replier.") : L("Touchez une part pour déplier ses sous-catégories.")}</small>` : "";
    b += `<h2 class="sec-h">${dep ? L("Où part l'argent") : L("D'où vient l'argent")}</h2><div class="card rp-cats">${has("pie") ? repPie(r, pieSp, dc, o) + hint : ""}${has("cats") ? rankList(sp, v || 1, dc, catAll || open ? 0 : 6, col, open ? c => c === repOpen ? subL : "" : null) : subL}</div>`;
  }
  if (has("big")) { const big = bigDeps(list, dc, 3); if (big.length) b += `<h2 class="sec-h">${L("Plus grosses opérations")}</h2><ul class="card rows">${big.map(x => bigRow(x, dc)).join("")}</ul>`; }
  if (has("week")) b += repWeek(list, dc);
  return [a, b, F];
}

/* ---------- onglet ---------- */
const repIc = (r, cls) => `<span class="${cls}" style="--cc:${esc(r.color || "#2a78d6")}" aria-hidden="true">${svgIcon(r.icon) || esc(r.icon && r.icon !== "img" ? r.icon : "")}</span>`;
function vRapports() {
  const l = REPORTS(), r = repCur();
  if (!r) return `<div class="card start-empty"><h2>${L("Vos chiffres, à votre façon")}</h2><p>${L("Touchez ce que vous voulez suivre : vos courses, la voiture, la maison… Votre rapport se rouvre ensuite en un appui, toujours à jour.")}</p><button type="button" class="btn" data-act="rep-new">＋ ${L("Créer mon rapport")}</button></div>`;
  const [a, b, F] = repBody(r), conv1 = F && F.ids.some(id => acc(id).cur !== F.out), lock = !isPro() && l.length >= FREE.rep;
  return `<div class="rp-tabs" role="group" aria-label="${esc(L("Mes rapports"))}">${l.map(x => `<button type="button" data-act="rep-open" data-id="${esc(x.id)}" aria-pressed="${x === r}">${repIc(x, "rp-i")}<span>${esc(x.name)}</span></button>`).join("")}<button type="button" class="rp-new" ${lock ? 'data-act="pro" data-why="rep"' : 'data-act="rep-new"'} aria-label="${esc(L("Nouveau rapport") + (lock ? ". CozyMoney Premium" : ""))}"><span class="rp-i" aria-hidden="true">＋</span><span>${L("Nouveau")}</span></button></div>
    ${cols(a, b)}${conv1 ? `<p class="hint">${L("Montants convertis en")} ${esc(plural(F.out))} ${L("au cours enregistré dans les Réglages.")}</p>` : ""}`;
}

/* ---------- création et modification ----------
   L'essentiel d'abord : toucher des catégories, une période. Le nom et l'icône se remplissent d'après ce choix (tant qu'on n'y touche pas) ; le reste est dans « Plus d'options ». */
const repAutoName = (kind, ids) => (ids.length ? statCatLabel(ids) : kind === "rev" ? L("Tous mes revenus") : L("Toutes mes dépenses")).slice(0, 30);
function repAutoIcon(ids) { const c = cat(ids[0]); return c ? {icon: c.icon && c.icon !== "img" ? c.icon : "📊", color: c.color} : {icon: "📊", color: "#2a78d6"}; }
let repEd = null;
function openRepEdit(r) {
  if (!r && overLimit("rep", REPORTS().length)) return;
  const e = r || {name: "", icon: "", kind: "dep", per: {p: "month"}, cats: [], accs: [], blocks: ["months", "pie", "cats", "big"]}, ids = repCats(e);
  const on = new Set(ids), onA = new Set(repAccs(e)), names = Object.fromEntries(ICONS), R = repBase(e), use = {};
  allTx().forEach(t => { if (t.cat) { const c = topOf(t.cat); use[c] = (use[c] || 0) + 1; } });
  repEd = {name: !!r && norm(e.name) !== norm(repAutoName(e.kind, ids)), icon: !!r && e.icon !== repAutoIcon(ids).icon, keep: r ? e.icon : ""};
  const hit = c => on.has(c.id) || kids(c.id).some(k => on.has(k.id));
  const tile = (c, more) => `<label class="rp-tile"${more ? " data-more hidden" : ""}><input type="checkbox" name="rp-c" value="${esc(c.id)}" ${hit(c) ? "checked" : ""}><span>${chipHtml(c)}<b>${esc(c.name)}</b></span></label>`;
  const part = k => {
    const l = catTops(k).sort((a, b) => hit(b) - hit(a) || (use[b.id] || 0) - (use[a.id] || 0)), cut = l.length > 12 ? 11 : 12;
    return `<div data-kind="${k}"${e.kind === k ? "" : " hidden"}><div class="rp-grid">${l.map((c, i) => tile(c, i >= cut && !hit(c))).join("")}${l.length > cut ? `<button type="button" class="rp-tile rp-more" data-act="rep-more"><span><i aria-hidden="true">…</i><b>${L("Toutes")}</b></span></button>` : ""}</div>
      ${l.filter(c => kids(c.id).length).map(c => `<div class="rp-subs" data-top="${esc(c.id)}" role="group" aria-label="${esc(c.name)}" hidden><small>${esc(Lf("{n} : tout, ou seulement", {n: c.name}))}</small>${kidsSorted(c.id).map(s => `<label class="rp-pill"><input type="checkbox" name="rp-s" value="${esc(s.id)}" ${on.has(s.id) ? "checked" : ""}><span>${esc(s.name)}</span></label>`).join("")}</div>`).join("")}</div>`;
  };
  const pill = (n, v, t, c) => `<label class="rp-pill"><input type="radio" name="${n}" id="${n}-${v}" value="${v}" ${c ? "checked" : ""}><span>${t}</span></label>`;
  const icons = [...new Set([e.icon, ...REP_ICONS])].filter(x => x && x !== "img");
  openSheet(head(r ? L("Modifier le rapport") : L("Nouveau rapport")) + `<form novalidate id="rp-form">
    <div class="seg wide" role="group" aria-label="${esc(L("Je veux suivre"))}">${[["dep", L("Dépenses")], ["rev", L("Revenus")]].map(([k, t]) => `<label><input type="radio" name="rp-kind" id="rp-kind-${k}" value="${k}" ${e.kind === k ? "checked" : ""}><span>${t}</span></label>`).join("")}</div>
    <fieldset><legend>${L("Touchez ce que vous voulez suivre")}</legend>${part("dep")}${part("rev")}<small class="hint" id="rp-all">${L("Rien de choisi : tout est compté.")}</small></fieldset>
    <fieldset><legend>${L("Période")}</legend><div class="rp-pills">${[...PRESETS, ["custom", L("Dates au choix")]].map(([k, t]) => pill("rp-per", k, t, e.per.p === k)).join("")}</div></fieldset>
    <div class="f2" id="rp-dates"${e.per.p === "custom" ? "" : " hidden"}><div class="f"><span id="rp-from-lab">${L("Du")}</span>${dateInput("rp-from", R.from, {})}</div><div class="f"><span id="rp-to-lab">${L("Au")}</span>${dateInput("rp-to", R.to, {})}</div></div>
    <label class="f"><span>${L("Nom")}</span><input type="text" id="rp-name" maxlength="30" autocomplete="off" value="${esc(e.name)}"></label>
    <details class="rp-opt"><summary>${L("Plus d'options")}</summary>
      <fieldset><legend>${L("Icône")}</legend><div class="icons gl-ics">${icons.map((x, i) => `<label><input type="radio" name="rp-ic" id="rp-ic-${i}" value="${esc(x)}" ${repEd.icon && x === e.icon ? "checked" : ""}><span aria-hidden="true">${svgIcon(x) || esc(x)}</span><span class="sr">${esc(L(names[x] || "Rapport"))}</span></label>`).join("")}</div></fieldset>
      ${S.meta.accounts.length > 1 ? `<fieldset><legend>${L("Comptes")}</legend><div class="rp-pills">${accSorted().map(a => `<label class="rp-pill"><input type="checkbox" name="rp-acc" value="${esc(a.id)}" ${onA.has(a.id) ? "checked" : ""}><span>${esc(a.name)}</span></label>`).join("")}</div><small class="hint">${L("Rien de choisi : tous les comptes sont comptés.")}</small></fieldset>` : ""}
      <fieldset><legend>${L("Afficher aussi")}</legend>${REP_BLOCKS().map(([k, t]) => `<label class="check"><input type="checkbox" name="rp-b" id="rp-b-${k}" value="${k}" ${e.blocks.includes(k) ? "checked" : ""}><span>${t}</span></label>`).join("")}</fieldset>
    </details>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions sticky">${r ? `<button type="button" class="btn danger" data-act="rep-del" data-id="${esc(r.id)}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${r ? L("Enregistrer") : L("Créer mon rapport")}</button></div></form>`, () => {
    const g = repRead(), auto = repAutoIcon(g.cats), name = $("#rp-name").value.trim() || repAutoName(g.kind, g.cats);
    let per = {p: g.per};
    if (per.p === "custom") { let a = $("#rp-from").value, b = $("#rp-to").value; if (!a || !b) return err(L("Choisissez une date de début et une date de fin."), a ? "rp-to" : "rp-from"); if (a > b) [a, b] = [b, a]; per = {p: "custom", from: a, to: b}; }
    const x = {...(r || {}), id: r ? r.id : "rep-" + uid(), name, icon: repEd.icon && g.icon || auto.icon, color: auto.color, kind: g.kind, per, cats: g.cats, accs: g.accs, blocks: g.blocks};
    /* retrouvé par son identifiant : la synchronisation a pu remplacer la liste pendant la saisie */
    const i = REPORTS().findIndex(y => y.id === x.id); if (i >= 0) REPORTS()[i] = x; else REPORTS().push(x);
    P.rep = x.id; repM = repOpen = ""; savePrefs(); touch("meta"); closeSheet(); render(); $("#view").scrollTop = 0; repTabIn();
    toast(r ? L("Rapport modifié") : L("Rapport créé : ") + name);
  }, "#sheet-title");
  repSum();
}
/* ce qui est choisi : une catégorie entière, ou seulement les sous-catégories touchées sous elle */
function repRead() {
  const q = s => [...$("#sheet").querySelectorAll(s)], kind = (q('input[name="rp-kind"]:checked')[0] || {value: "dep"}).value, one = n => (q(`input[name="${n}"]:checked`)[0] || {value: ""}).value;
  const cats = q(`[data-kind="${kind}"] input[name="rp-c"]:checked`).flatMap(x => { const s = q('input[name="rp-s"]:checked').filter(y => topOf(y.value) === x.value); return s.length ? s.map(y => y.value) : [x.value]; });
  const accs = q('input[name="rp-acc"]:checked').map(x => x.value);
  return {kind, cats, per: one("rp-per") || "month", icon: one("rp-ic"), accs: accs.length === S.meta.accounts.length ? [] : accs, blocks: q('input[name="rp-b"]:checked').map(x => x.value)};
}
function repSum() {
  const g = repRead(), q = s => $("#sheet").querySelectorAll(s), tops = new Set(g.cats.map(topOf));
  q("[data-kind]").forEach(x => x.hidden = x.dataset.kind !== g.kind); q(".rp-subs").forEach(x => x.hidden = !tops.has(x.dataset.top));
  $("#rp-all").hidden = g.cats.length > 0; $("#rp-dates").hidden = g.per !== "custom";
  if (!repEd.name) $("#rp-name").value = repAutoName(g.kind, g.cats);
}
document.addEventListener("change", e => {
  const t = e.target; if (!t.closest || !t.closest("#rp-form")) return;
  if (t.name === "rp-ic") repEd.icon = true;
  if (t.name === "rp-c" && !t.checked) $("#sheet").querySelectorAll('input[name="rp-s"]').forEach(x => { if (topOf(x.value) === t.value) x.checked = false; });
  repSum();
});
document.addEventListener("input", e => { if (e.target.id === "rp-name") repEd.name = !!e.target.value.trim(); });
function repTabIn() { const b = $('#view .rp-tabs [aria-pressed="true"]'); if (b) b.scrollIntoView({block: "nearest", inline: "center"}); }
function repDelete(r) {
  confirmSheet(Lf("Supprimer le rapport « {n} » ? Vos opérations ne changent pas.", {n: r.name}), L("Supprimer"), () => {
    const snap = clone(S); S.meta.reports = REPORTS().filter(x => x.id !== r.id); touch("meta"); render();
    toastUndo(L("Rapport supprimé"), () => { S = snap; touch(...docIds()); render(); announce(L("Suppression annulée")); });
  });
}
function repAction(a, el) {
  if (a === "rep-new") return openRepEdit(null);
  if (a === "rep-m") { const m = el.dataset.m; const x = el.parentNode.scrollLeft; repM = m === repM ? "" : m; render(); const b = $("#view .rp-bars"); if (b) b.scrollLeft = x; announce(repM ? monthName(repM) : repPerLabel(repCur())); return; }
  if (a === "rep-more") { const g = el.closest(".rp-grid"); g.querySelectorAll("[data-more]").forEach(x => x.hidden = false); el.remove(); const f = g.querySelector("[data-more] input"); if (f) f.focus({preventScroll: true}); return; }
  const r = REPORTS().find(x => x.id === el.dataset.id); if (!r) return;
  if (a === "rep-open") { P.rep = r.id; repM = repOpen = ""; savePrefs(); catAll = false; render(); repTabIn(); return; }
  if (a === "rep-edit") return openRepEdit(r);
  if (a === "rep-del") return repDelete(r);
}
TITLES.rapports = L("Rapports");
