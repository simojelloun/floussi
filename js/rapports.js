"use strict";
/* ================= rapports personnalisés (onglet Rapports) ================= *
   Un rapport garde des réglages, jamais des chiffres : il se recalcule à chaque ouverture avec les mêmes fonctions que les Stats.
   Données : S.meta.reports = [{id, name, icon, color, kind ("dep" | "rev"), per ({p} période toute faite, ou {p: "custom", from, to}),
   cats (vide = toutes ; une catégorie principale vaut pour ses sous-catégories), accs (vide = tous), blocks (REP_BLOCKS)}].
   Le rapport ouvert est retenu sur l'appareil (P.rep). Version gratuite : FREE.rep rapport. */
const REPORTS = () => S.meta.reports || (S.meta.reports = []);
const REP_ICONS = ["📊", "🛒", "🍽️", "🚗", "🏠", "✈️", "👶", "🎓", "💊", "🎁", "💼", "⭐"];
const REP_BLOCKS = () => [["total", L("Total et comparaison avec avant")], ["months", L("Mois par mois")], ["cats", L("Catégories")], ["big", L("Plus grosses opérations")], ["week", L("Jours de la semaine")]];
const repCur = () => REPORTS().find(r => r.id === P.rep) || REPORTS()[0];
/* une catégorie fusionnée, ici ou sur un autre appareil, mène à celle qui l'a remplacée (S.meta.merged) ; une catégorie disparue est oubliée */
function repCats(r) {
  const now = id => { for (let k = 0; !cat(id) && k < 50; k++) { const m = (S.meta.merged || []).find(x => x.id === id); if (!m) return ""; id = m.to; } return cat(id) ? id : ""; };
  return [...new Set((r.cats || []).map(now).filter(Boolean))];
}
const repAccs = r => (r.accs || []).filter(id => acc(id));
/* tout ce que le rapport suivait a disparu : mieux vaut le dire que d'afficher les chiffres de toutes les catégories ou de tous les comptes */
const repLost = r => (r.cats || []).length && !repCats(r).length ? "cats" : (r.accs || []).length && !repAccs(r).length ? "accs" : "";
const repRange = r => r.per.p === "custom" ? {from: r.per.from, to: r.per.to} : presetRange(r.per.p);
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
  try { range = repRange(r); statKind = r.kind; statForce = repF(r); openCatDetail(id); } finally { [range, statKind, statForce] = keep; }
}

/* ---------- contenu d'un rapport ---------- */
function repMonths(r, F, R) {
  const t0 = today().slice(0, 7), endM = R.to.slice(0, 7), many = R.from.slice(0, 7) !== endM, n = many ? 12 : 6;
  let ms = []; for (let m = many ? R.from.slice(0, 7) : shiftMonth(endM, 1 - n); m <= endM && ms.length < 600; m = shiftMonth(m, 1)) ms.push(m);
  /* plusieurs mois : bornés aux dates du rapport, pour que leur somme soit le total affiché ; un seul mois : les mois d'avant servent de repère */
  let d = ms.map(m => { const a = m + "-01", b = lastDay(m); return {m, v: flowsBetween(many && a < R.from ? R.from : a, many && b > R.to ? R.to : b, F)[r.kind]}; });
  while (d.length > 1 && d[d.length - 1].m > t0 && !d[d.length - 1].v) d.pop(); /* mois à venir, encore vides */
  if (!many) while (d.length > 1 && !d[0].v) d.shift(); /* avant la première opération */
  const cut = d.length > n; d = d.slice(-n);
  const max = Math.max(1, ...d.map(x => x.v)), on = many ? "" : endM;
  return `<h2 class="sec-h">${L("Mois par mois")}</h2><div class="card"><p class="sr">${d.map(x => cap1(monthName(x.m)) + " : " + say(x.v, F.out)).join(". ")}.</p>
    <div class="rp-bars" aria-hidden="true">${d.map((x, i) => `<div class="${!on || x.m === on ? "on" : ""}"><span class="num">${compact(x.v)}</span><i style="height:${x.v > 0 ? Math.max(3, Math.round(x.v / max * 96)) : 2}px;--i:${i}"></i><small>${monthName(x.m, true)}</small></div>`).join("")}</div>${cut ? `<small class="hint">${L("Seuls les 12 derniers mois de la période sont affichés.")}</small>` : ""}</div>`;
}
function repWeek(list, dc) {
  const wd = Array(7).fill(0); list.forEach(t => { const [y, m, d] = t.date.split("-").map(Number); wd[(new Date(y, m - 1, d).getDay() + 6) % 7] += conv(t.amt, acc(t.acc).cur, dc); });
  for (let i = 0; i < 7; i++) wd[i] = Math.max(0, wd[i]);
  const sum = wd.reduce((a, b) => a + b, 0), max = Math.max(...wd, 1), top = wd.indexOf(Math.max(...wd)), nm = (i, w) => new Intl.DateTimeFormat(LOCALE, {weekday: w}).format(new Date(2024, 0, 1 + i));
  return `<h2 class="sec-h">${L("Jours de la semaine")}</h2><div class="card"><p class="sr">${wd.map((x, i) => nm(i, "long") + " : " + say(x, dc)).join(". ")}</p>
    <div class="wk car-wk" aria-hidden="true">${wd.map((x, i) => `<div class="wkc${i === top ? " top" : ""}"><span class="num">${x ? Math.round(x / sum * 100) + "%" : ""}</span><div class="wkb"><i style="height:${Math.max(3, x / max * 100)}%;--i:${i}"></i></div><small>${esc(nm(i, "short").replace(".", ""))}</small></div>`).join("")}</div></div>`;
}
function repBody(r) {
  const lost = repLost(r);
  if (lost) return [`<p class="empty card">${lost === "cats" ? L("Les catégories de ce rapport n'existent plus. Touchez « Modifier » pour en choisir d'autres.") : L("Les comptes de ce rapport n'existent plus. Touchez « Modifier » pour en choisir d'autres.")}</p>`, ""];
  const F = repF(r), dc = F.out, R = repRange(r), f = flowsBetween(R.from, R.to, F), v = f[r.kind], has = k => r.blocks.includes(k), dep = r.kind === "dep";
  const list = statTx(F).filter(t => t.t === r.kind && t.date >= R.from && t.date <= R.to && F.has(acc(t.acc)));
  let a = "", b = "";
  if (has("total")) {
    const pr = prevRange(R), before = r.per.p === "all" ? 0 : flowsBetween(pr.from, pr.to, F)[r.kind], p = before > 0 ? Math.round((v - before) / before * 100) : null;
    a += `<div class="card rp-tot"><small>${dep ? L("Dépenses") : L("Revenus")}</small><p class="num"${cntA(v, "rep:" + r.id, {cur: dc})}>${fmt(v, dc)}</p>${p == null ? "" : `<p class="rp-cmp"><b class="${!p ? "" : (p > 0) === dep ? "neg" : "pos"}"><bdi>${!p ? "=" : (p > 0 ? "▲ " : "▼ ") + Math.abs(p) + " %"}</bdi></b> ${L("par rapport à la période précédente")} (<bdi class="num">${fmt(before, dc)}</bdi>)</p>`}</div>`;
  }
  if (!list.length) a += `<p class="empty card">${dep ? L("Aucune dépense sur cette période pour ce rapport.") : L("Aucun revenu sur cette période pour ce rapport.")}</p>`;
  if (has("months")) a += repMonths(r, F, R);
  if (!list.length) return [a, b, F];
  if (has("cats")) { const sp = Object.entries(f.byTop[r.kind]).sort((x, y) => y[1] - x[1]); b += `<h2 class="sec-h">${L("Catégories")}</h2><div class="card">${rankList(sp, v || 1, dc, catAll ? 0 : 6)}</div>`; }
  if (has("big")) { const big = bigDeps(list, dc); if (big.length) b += `<h2 class="sec-h">${L("Plus grosses opérations")}</h2><ul class="card rows">${big.map(x => bigRow(x, dc)).join("")}</ul>`; }
  if (has("week")) b += repWeek(list, dc);
  return [a, b, F];
}

/* ---------- onglet ---------- */
const repIcon = r => `<span class="rp-i" style="--cc:${esc(r.color || "var(--accent)")}" aria-hidden="true">${svgIcon(r.icon) || esc(r.icon || "")}</span>`;
function vRapports() {
  const l = REPORTS(), r = repCur();
  if (!r) return `<div class="card start-empty"><h2>${L("Vos chiffres, à votre façon")}</h2><p>${L("Choisissez une fois ce que vous voulez suivre : une période, des catégories, des comptes. Votre rapport se rouvre ensuite en un appui, toujours à jour.")}</p><button type="button" class="btn" data-act="rep-new">＋ ${L("Créer mon rapport")}</button></div>`;
  const [a, b, F] = repBody(r), conv1 = F && F.ids.some(id => acc(id).cur !== F.out);
  return `${l.length > 1 ? `<div class="rp-chips" role="group" aria-label="${esc(L("Mes rapports"))}">${l.map(x => `<button type="button" class="pill-btn" data-act="rep-open" data-id="${esc(x.id)}" aria-pressed="${x === r}">${repIcon(x)}${esc(x.name)}</button>`).join("")}</div>` : ""}
    <div class="rp-h">${chipHtml({icon: r.icon, color: r.color, name: r.name})}<div class="rp-t"><h2>${esc(r.name)}</h2><small>${esc([repPerLabel(r), repCatLabel(repCats(r)), repAccLabel(repAccs(r))].join(" · "))}</small></div><button type="button" class="pill-btn" data-act="rep-edit" data-id="${esc(r.id)}" aria-label="${esc(L("Modifier") + " " + r.name)}">${L("Modifier")}</button></div>
    ${cols(a, b)}${conv1 ? `<p class="hint">${L("Montants convertis en")} ${esc(plural(F.out))} ${L("au cours enregistré dans les Réglages.")}</p>` : ""}
    ${proLimit(addBtn("rep-new", L("Nouveau rapport")), "＋ " + L("Nouveau rapport"), "rep", l.length, FREE.rep, L("rapport"), L("rapports"))}`;
}

/* ---------- création et modification ---------- */
function openRepEdit(r) {
  if (!r && overLimit("rep", REPORTS().length)) return;
  const e = r || {name: "", icon: "📊", kind: "dep", per: {p: "month"}, cats: [], accs: [], blocks: ["total", "months", "cats", "big"]};
  const on = new Set(repCats(e)), onA = new Set(repAccs(e)), names = Object.fromEntries(ICONS), R = repRange(e);
  const box = (c, up) => `<label class="check hide-op${up ? " sub" : ""}"><input type="checkbox" name="sc" value="${esc(c.id)}"${up ? ` data-up="${esc(up)}"` : ""} ${on.has(c.id) || on.has(up) ? "checked" : ""}>${chipHtml(c)}<span class="t"><b>${esc(c.name)}</b></span></label>`;
  const part = k => `<div data-kind="${k}"${e.kind === k ? "" : " hidden"}>${catTops(k).map(c => box(c) + kidsSorted(c.id).map(s => box(s, c.id)).join("")).join("")}</div>`;
  const kindR = (k, t) => `<label><input type="radio" name="rp-kind" id="rp-kind-${k}" value="${k}" ${e.kind === k ? "checked" : ""}><span>${t}</span></label>`;
  openSheet(head(r ? L("Modifier le rapport") : L("Nouveau rapport")) + `<form novalidate id="rp-form">
    <label class="f"><span>${L("Nom")}</span><input type="text" id="rp-name" maxlength="30" autocomplete="off" value="${esc(e.name)}" placeholder="${esc(L("Ex. Courses, Voiture, Enfants"))}"></label>
    <fieldset><legend>${L("Icône")}</legend><div class="icons gl-ics">${REP_ICONS.map((x, i) => `<label><input type="radio" name="rp-ic" id="rp-ic-${i}" value="${x}" ${x === e.icon ? "checked" : ""}><span aria-hidden="true">${svgIcon(x) || x}</span><span class="sr">${esc(L(names[x] || "Rapport"))}</span></label>`).join("")}</div></fieldset>
    <fieldset><legend>${L("Je veux suivre")}</legend><div class="seg wide">${kindR("dep", L("Dépenses"))}${kindR("rev", L("Revenus"))}</div></fieldset>
    <label class="f"><span>${L("Période")}</span><select id="rp-per">${[...PRESETS, ["custom", L("Dates au choix")]].map(([k, t]) => `<option value="${k}" ${e.per.p === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <div class="f2" id="rp-dates"${e.per.p === "custom" ? "" : " hidden"}><div class="f"><span id="rp-from-lab">${L("Du")}</span>${dateInput("rp-from", R.from, {})}</div><div class="f"><span id="rp-to-lab">${L("Au")}</span>${dateInput("rp-to", R.to, {})}</div></div>
    <details class="rp-pick"><summary><span>${L("Catégories")}</span><b id="rp-cats-l"></b></summary><p class="hint">${L("Rien de coché : toutes les catégories comptent.")}</p>${part("dep")}${part("rev")}</details>
    ${S.meta.accounts.length > 1 ? `<details class="rp-pick"><summary><span>${L("Comptes")}</span><b id="rp-accs-l"></b></summary><p class="hint">${L("Rien de coché : tous les comptes comptent.")}</p>${accSorted().map(a => `<label class="check hide-op"><input type="checkbox" name="rp-acc" value="${esc(a.id)}" ${onA.has(a.id) ? "checked" : ""}>${accChip(a)}<span class="t"><b>${esc(a.name)}</b></span></label>`).join("")}</details>` : ""}
    <fieldset><legend>${L("Ce que je veux voir")}</legend>${REP_BLOCKS().map(([k, t]) => `<label class="check"><input type="checkbox" name="rp-b" id="rp-b-${k}" value="${k}" ${e.blocks.includes(k) ? "checked" : ""}><span>${t}</span></label>`).join("")}</fieldset>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions sticky">${r ? `<button type="button" class="btn danger" data-act="rep-del" data-id="${esc(r.id)}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const g = repRead(), name = $("#rp-name").value.trim();
    if (!name) return err(L("Donnez un nom au rapport."), "rp-name");
    let per = {p: $("#rp-per").value};
    if (per.p === "custom") { let a = $("#rp-from").value, b = $("#rp-to").value; if (!a || !b) return err(L("Choisissez une date de début et une date de fin."), a ? "rp-to" : "rp-from"); if (a > b) [a, b] = [b, a]; per = {p: "custom", from: a, to: b}; }
    if (!g.blocks.length) return err(L("Cochez au moins une chose à voir."), "rp-b-total");
    const x = {...(r || {}), id: r ? r.id : "rep-" + uid(), name, icon: ($("#sheet").querySelector('input[name="rp-ic"]:checked') || {}).value || "📊", color: r && r.color || COLORS[(REPORTS().length * 3 + 1) % COLORS.length][0], kind: g.kind, per, cats: g.cats, accs: g.accs, blocks: g.blocks};
    /* retrouvé par son identifiant : la synchronisation a pu remplacer la liste pendant la saisie */
    const i = REPORTS().findIndex(y => y.id === x.id); if (i >= 0) REPORTS()[i] = x; else REPORTS().push(x);
    P.rep = x.id; savePrefs(); touch("meta"); closeSheet(); render(); $("#view").scrollTop = 0;
    toast(r ? L("Rapport modifié") : L("Rapport créé : ") + name);
  }, "#rp-name");
  repSum();
}
/* ce qui est coché ; une sous-catégorie n'est pas répétée quand sa catégorie l'est */
function repRead() {
  const q = s => [...$("#sheet").querySelectorAll(s)], kind = (q('input[name="rp-kind"]:checked')[0] || {value: "dep"}).value;
  const sel = q(`[data-kind="${kind}"] input[name="sc"]:checked`), ids = new Set(sel.map(x => x.value)), accs = q('input[name="rp-acc"]:checked').map(x => x.value);
  return {kind, cats: sel.filter(x => !ids.has(x.dataset.up)).map(x => x.value), accs: accs.length === S.meta.accounts.length ? [] : accs, blocks: q('input[name="rp-b"]:checked').map(x => x.value)};
}
function repSum() {
  const g = repRead(), c = $("#rp-cats-l"), a = $("#rp-accs-l");
  c.textContent = repCatLabel(g.cats); if (a) a.textContent = repAccLabel(g.accs);
  $("#sheet").querySelectorAll("[data-kind]").forEach(x => x.hidden = x.dataset.kind !== g.kind); $("#rp-dates").hidden = $("#rp-per").value !== "custom";
}
document.addEventListener("change", e => { if (e.target.closest && e.target.closest("#rp-form")) setTimeout(() => { if ($("#rp-form")) repSum(); }, 0); }); /* après statCatTick, qui coche ou décoche les sous-catégories */
function repDelete(r) {
  confirmSheet(Lf("Supprimer le rapport « {n} » ? Vos opérations ne changent pas.", {n: r.name}), L("Supprimer"), () => {
    const snap = clone(S); S.meta.reports = REPORTS().filter(x => x.id !== r.id); touch("meta"); render();
    toastUndo(L("Rapport supprimé"), () => { S = snap; touch(...docIds()); render(); announce(L("Suppression annulée")); });
  });
}
function repAction(a, el) {
  if (a === "rep-new") return openRepEdit(null);
  const r = REPORTS().find(x => x.id === el.dataset.id); if (!r) return;
  if (a === "rep-open") { P.rep = r.id; savePrefs(); catAll = false; render(); const b = $('#view .rp-chips [aria-pressed="true"]'); if (b) b.scrollIntoView({block: "nearest", inline: "center"}); return; }
  if (a === "rep-edit") return openRepEdit(r);
  if (a === "rep-del") return repDelete(r);
}
TITLES.rapports = L("Rapports");
