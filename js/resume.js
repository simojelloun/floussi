"use strict";
/* ================= « Résumé et questions » : le mois en quelques phrases, et une question en une phrase =================
   Tout est calculé sur l'appareil, sans modèle de langage : les phrases sont écrites à partir des chiffres (monthSummary), les questions sont
   comprises par questions.js. Accès : un bouton des Statistiques, et une carte sur l'Accueil les 5 premiers jours du mois (eomRead).
   Premium : ASK_PRO = false suffirait pour l'ouvrir à tous. */
const ASK_PRO = true, askOk = () => !ASK_PRO || isPro();
/* les 5 premiers jours, le mois à raconter est celui qui vient de finir */
const smDefault = () => { const t = today(), ym = t.slice(0, 7), p = shiftMonth(ym, -1); return +t.slice(8) <= 5 && monthTx(p).some(t => t.t === "dep") ? p : ym; };
let smYm = "", askT = "", askPer = "", askAlt = false, askMore = false;
/* catégories où l'on ne conseille jamais de dépenser moins : logement, santé, école, dons, impôts, remboursements */
const SM_ESS = /sante|health|salud|medic|medec|pharma|farmac|hopita|hospit|loge|loyer|rent\b|housing|hous|vivienda|alquiler|hipotec|mortgage|educ|ecole|scola|school|escuela|colegio|creche|zak|don\b|dons\b|charit|carid|donat|impot|tax|impuest|assur|insur|seguro|credit|dette|debt|deuda|famil|صح|طب|دواء|سكن|كراء|ايجار|تعليم|مدرس|زكا|صدق|تبرع|ضريب|تامين|قرض|عائل|اسر/;
const smEss = id => ["c-log", "c-sante", "c-educ"].includes(id) || SM_ESS.test(qNorm(catLabel(id)));
const smMon = ym => new Intl.DateTimeFormat(LOCALE, ym.slice(0, 4) === today().slice(0, 4) || ym >= shiftMonth(today().slice(0, 7), -11) ? {month: "long"} : {month: "long", year: "numeric"}).format(new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1));
/* le mois en phrases : facts = ce qui s'est passé, tips = où économiser. m = façon d'écrire un montant (masqué ou non). null : pas assez d'opérations. */
function monthSummary(ym, m) {
  const F = mkF(S.meta.accounts.map(a => a.id), qCurs()), dc = F.out, t0 = today(), from = ym + "-01", full = lastDay(ym), cur = t0 >= from && t0 < full, to = cur ? t0 : full;
  m = m || qM; const M = v => m(v, dc), f = flowsBetween(from, full, F), pm = shiftMonth(ym, -1);
  const deps = allTx().filter(t => t.t === "dep" && t.date >= from && t.date <= full && F.has(acc(t.acc))); if (new Set(deps.map(t => t.grp || t.id)).size < 3 || !(f.dep > 0)) return null;
  const v = t => conv(t.amt, acc(t.acc).cur, dc), facts = [], tips = [], add = (l, icon, text, tone, id) => l.push({icon, text, tone: tone || "", id});
  /* le mois d'avant, aux mêmes dates si le mois est en cours ; trop tôt dans le mois, on ne compare pas */
  const first = allTx().reduce((a, t) => t.t === "dep" && t.date < a ? t.date : a, t0), early = (cur && +t0.slice(8) < 7) || first > pm + "-06", pf = early ? null : flowsBetween(pm + "-01", cur ? qClip(+pm.slice(0, 4), +pm.slice(5), +t0.slice(8)) : lastDay(pm), F), nf = cur ? flowsBetween(from, to, F) : f, pn = smMon(pm);
  const d = pf ? qDiff(nf.dep, pf.dep) : null;
  const x = {v: M(nf.dep), p: qPc(d || 0), m: pn};
  add(facts, "💸", d == null ? (cur ? Lf("Vous avez dépensé {v} depuis le début du mois.", x) : Lf("Vous avez dépensé {v}.", x))
    : Math.abs(d) < 3 ? (cur ? Lf("Vous avez dépensé {v}, à peu près comme en {m} à la même date.", x) : Lf("Vous avez dépensé {v}, à peu près comme en {m}.", x))
    : d > 0 ? (cur ? Lf("Vous avez dépensé {v}, {p} de plus qu'en {m} à la même date.", x) : Lf("Vous avez dépensé {v}, {p} de plus qu'en {m}.", x))
    : cur ? Lf("Vous avez dépensé {v}, {p} de moins qu'en {m} à la même date.", x) : Lf("Vous avez dépensé {v}, {p} de moins qu'en {m}.", x), d > 3 ? "bad" : d < -3 ? "good" : "");
  const net = f.rev - f.dep;
  if (f.rev > 0) net > 0 ? add(facts, "💰", Lf("Il vous reste {p} de vos revenus, soit {v}.", {p: qPc(Math.round(net / f.rev * 100)), v: M(net)}), "good") : net < 0 && !cur ? add(facts, "💰", Lf("Vos dépenses dépassent vos revenus de {v}.", {v: M(-net)}), "bad") : 0;
  /* ce qui a le plus changé, s'il s'agit d'un vrai écart et non de quelques pièces */
  if (pf && pf.dep > 0) {
    const ch = [...new Set([...Object.keys(nf.byTop.dep), ...Object.keys(pf.byTop.dep)])].map(id => { const a = Math.max(0, nf.byTop.dep[id] || 0), b = Math.max(0, pf.byTop.dep[id] || 0); return {id, a, b, d: a - b}; }).filter(x => Math.abs(x.d) >= .04 * Math.max(nf.dep, pf.dep) && Math.abs(x.d) >= .15 * Math.max(x.b, 1));
    const up = ch.filter(x => x.d > 0).sort((a, b) => b.d - a.d)[0], dn = ch.filter(x => x.d < 0).sort((a, b) => a.d - b.d)[0];
    if (up) add(facts, "📈", up.b > 0 ? Lf("La plus forte hausse : {c}, {a} au lieu de {b}.", {c: catName(up.id), a: M(up.a), b: M(up.b)}) : Lf("Nouveau par rapport au mois d'avant : {c}, {a}.", {c: catName(up.id), a: M(up.a)}), "bad", up.id);
    if (dn) add(facts, "📉", dn.a > 0 ? Lf("La plus forte baisse : {c}, {a} au lieu de {b}.", {c: catName(dn.id), a: M(dn.a), b: M(dn.b)}) : cur ? Lf("Rien encore en {c}, contre {b} le mois d'avant à la même date.", {c: catName(dn.id), b: M(dn.b)}) : Lf("Rien en {c}, contre {b} le mois d'avant.", {c: catName(dn.id), b: M(dn.b)}), "good", dn.id);
  }
  const top = Object.entries(f.byTop.dep).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0];
  if (top && !facts.some(x => x.id === top[0])) add(facts, "📊", Lf("Votre premier poste : {c}, {p} de vos dépenses.", {c: catName(top[0]), p: qPc(Math.round(top[1] / f.dep * 100))}), "", top[0]);
  const big = bigDeps(deps, dc, 1)[0];
  if (big && big.v >= .15 * f.dep && !big.t.rec && !smEss(big.t.cat) && facts.length < 5) add(facts, "🏷️", Lf("Votre plus grosse dépense : {n}, {v}, le {d}.", {n: big.t.note || catName(big.t.cat), v: M(big.v), d: yrDay(big.t.date)}));

  /* où économiser : budgets dépassés, catégories au-dessus de l'habitude, petits achats répétés */
  for (const b of S.meta.budgets.filter(b => !b.per)) { const s = budgetState(b, ym); if (s.r > 1) tips.push({w: conv(s.spent - s.lim, b.cur, dc), icon: "🎯", tone: "", id: b.cat, text: Lf("Budget {c} dépassé de {v}.", {c: budName(b), v: m(s.spent - s.lim, b.cur)})}); }
  const past = []; for (let k = 1; k <= 6; k++) { const x = shiftMonth(ym, -k); if (x + "-01" >= first || x === first.slice(0, 7) && +first.slice(8) <= 5) past.push(flowsBetween(x + "-01", lastDay(x), F).byTop.dep); }
  if (past.length >= 2) for (const [id, x] of Object.entries(f.byTop.dep)) {
    if (!cat(id) || smEss(id)) continue; const us = Math.round(hbMed(past.map(p => Math.max(0, p[id] || 0)))), over = x - us; if (!(us > 0) || over < .2 * us || over < .02 * f.dep || tips.some(t => t.id === id)) continue;
    /* un achat unique explique l'écart : revenir à l'habitude n'est pas une économie à chercher */
    const b1 = bigDeps(deps.filter(t => topOf(t.cat) === id), dc, 1)[0]; if (b1 && b1.v >= .7 * over && b1.v > 2 * us) continue;
    tips.push({w: over, icon: "💡", tone: "", id, text: Lf("{c} : {a}, alors que votre mois habituel est à {b}. Y revenir vous laisserait {v}.", {c: catName(id), a: M(x), b: M(us), v: M(over)})});
  }
  const lab = {}; for (const t of deps) { if (t.rec || t.grp || !t.note || smEss(t.cat)) continue; const k = qNorm(t.note), x = lab[k] = lab[k] || {n: 0, v: 0, name: t.note, id: topOf(t.cat)}; x.n++; x.v += v(t); }
  const hab = Object.values(lab).filter(x => x.n >= 6 && x.v >= .02 * f.dep && x.v / x.n <= .03 * f.dep).sort((a, b) => b.v - a.v)[0];
  if (hab) tips.push({w: hab.v / 2, icon: "🪙", tone: "", text: Lf("« {n} » revient {k} fois, pour {v} en tout. Une fois sur deux, ce serait {h} de moins.", {n: hab.name, k: hab.n, v: M(hab.v), h: M(Math.round(hab.v / 2))})});
  tips.sort((a, b) => b.w - a.w);
  return {ym, cur, to, facts: facts.slice(0, 5), tips: tips.slice(0, 3), past: past.length, multi: S.meta.accounts.some(a => a.cur !== dc && deps.some(t => t.acc === a.id)) ? dc : ""};
}
const smLi = x => { const c = x.id && cat(x.id), t = `<span class="sm-t">${esc(x.text)}</span>`; return `<li class="${x.tone}"><span class="sm-i" aria-hidden="true">${svgIcon(x.icon) || x.icon}</span>${c ? `<button type="button" class="sm-b" data-act="sm-cat" data-id="${esc(x.id)}">${t}<span class="chev" aria-hidden="true">›</span></button>` : t}</li>`; };
function smHtml(ym) {
  const R = monthSummary(ym); if (!R) return `<div class="card"><p class="empty">${L("Pas encore assez de dépenses ce mois-là pour un résumé.")}</p></div>`;
  return `<section class="card sm" aria-label="${esc(L("Résumé du mois"))}"><ul class="plain sm-l">${R.facts.map(smLi).join("")}</ul>
    <h3 class="sm-h">${L("Où économiser")}</h3>${R.tips.length ? `<ul class="plain sm-l">${R.tips.map(smLi).join("")}</ul>` : `<p class="hint">${R.past < 2 ? L("Il faut au moins deux mois complets d'opérations pour connaître vos habitudes.") : L("Rien ne dépasse vos habitudes ni vos budgets.")}</p>`}
    ${R.multi ? `<small class="hint">${esc(Lf("Montants convertis en {c}.", {c: plural(R.multi)}))}</small>` : ""}</section>`;
}
/* exemples : la première catégorie du mois, puis des questions toujours valables ; chacune est vérifiée dans les 4 langues (tests/questions.spec.js) */
function askEx() {
  const ym = today().slice(0, 7), f = flowsBetween(shiftMonth(ym, -1) + "-01", lastDay(ym), mkF(S.meta.accounts.map(a => a.id), qCurs()));
  const top = Object.entries(f.byTop.dep).filter(x => cat(x[0]) && x[0] !== "c-log").sort((a, b) => b[1] - a[1])[0], c = top ? catName(top[0]) : "";
  return [c && Lf("Combien en {c} depuis le Ramadan ?", {c}), L("Combien ai-je épargné ce mois ?"), L("Où part mon argent ?"), L("Ma plus grosse dépense du mois dernier ?"), c && Lf("{c} : combien par mois en moyenne ?", {c})].filter(Boolean);
}
function askHtml() {
  if (!askT.trim()) return "";
  const q = qParse(askT); if (!q) return "";
  if (askAlt && q.alt) { q.ids = q.alt; q.words = []; delete q.alt; }
  if (askPer) { q.per = {...presetRange(askPer), label: presetL(askPer), cmp: askPer === "all" ? 0 : 1}; q.future = false; }
  const A = qAnswer(q), lim = askMore ? 100 : 4;
  if (A.miss) return `<section class="card ask-a"><p class="ask-w">${esc([A.what, A.when].filter(Boolean).join(" · "))}</p><p class="ask-m">${esc(A.miss)}</p>${A.warn.map(w => `<p class="hint">${esc(w)}</p>`).join("")}${A.link ? `<a class="link" href="#${A.link[0]}">${A.link[1]}</a>` : ""}${A.per ? askPers(q) : ""}</section>`;
  const num = /\d/.test(A.big || "") && !/\p{L}{4}/u.test(A.big);
  return `<section class="card ask-a" aria-label="${esc(L("Réponse"))}"><p class="ask-w"><b>${esc(A.what)}</b>${A.when ? `<span>${esc(A.when)}</span>` : ""}</p>
    <p class="ask-big">${num ? `<bdi class="num">${esc(A.big)}</bdi>` : esc(A.big)}</p>
    ${A.lines.map(l => `<p class="ask-l">${esc(l)}</p>`).join("")}${A.warn.map(l => `<p class="ask-l warn">${esc(l)}</p>`).join("")}
    ${A.rows.length ? `<ul class="plain ask-r">${A.rows.map(r => `<li><span>${esc(r.n)}</span><bdi class="num">${esc(r.v)}</bdi></li>`).join("")}</ul>` : ""}
    ${A.alt ? `<button type="button" class="pill-btn" data-act="ask-alt">${esc(Lf("Voir toute la catégorie {c}", {c: A.alt.label}))}</button>` : ""}${A.per ? askPers(q) : ""}
    ${A.link ? `<a class="link" href="#${A.link[0]}">${A.link[1]}</a>` : ""}
    ${A.bigs ? `<ul class="rows">${A.bigs.map(x => bigRow(x, qCurs())).join("")}</ul>` : A.ops.length ? `<ul class="rows">${A.ops.slice(0, lim).map(t => txRow(t, true)).join("")}</ul>${A.ops.length > lim ? (askMore ? `<p class="hint">${esc(Lf("Les {n} plus récentes sont affichées.", {n: lim}))}</p>` : `<button type="button" class="link" data-act="ask-more">${esc(Lf("Voir les {n} opérations", {n: A.ops.length}))}</button>`) : ""}` : ""}
    ${A.conv ? `<small class="hint">${esc(A.conv)}</small>` : ""}</section>`;
}
const presetL = k => (PRESETS.find(p => p[0] === k) || [0, ""])[1];
/* changer la période sans retaper la question */
const askPers = q => `<div class="filters scroll ask-p" role="group" aria-label="${esc(L("Période"))}">${["month", "prev", "year", "all"].map(k => { const r = presetRange(k); return `<button type="button" class="pill-btn" data-act="ask-per" data-v="${k}" aria-pressed="${!!q.per && (askPer ? askPer === k : q.per.from === r.from && q.per.to === r.to)}">${presetL(k)}</button>`; }).join("")}</div>`;
function vQuestions() {
  if (!allTx().length) return backLink("stats") + emptyStart(L("Aucune opération pour l'instant"), L("Notez quelques dépenses : vous aurez ici le résumé du mois et les réponses à vos questions."));
  if (!smYm) smYm = smDefault();
  const ym = today().slice(0, 7), first = allTx().reduce((a, t) => t.date < a ? t.date : a, today()).slice(0, 7);
  if (!askOk()) return backLink("stats") + askPeek();
  const box = `<form id="q-form" class="card ask" novalidate><label class="ask-t" for="q-in">${L("Posez une question sur vos comptes")}</label>
      <div class="ask-in"><input type="search" id="q-in" maxlength="160" autocomplete="off" enterkeyhint="search" placeholder="${esc(L("Combien en restaurants ce mois ?"))}" value="${esc(askT)}"><button type="submit" class="btn" aria-label="${esc(L("Répondre"))}">${IC_SEARCH}</button></div>
      <div class="filters scroll" role="group" aria-label="${esc(L("Exemples de questions"))}">${askEx().map(x => `<button type="button" class="pill-btn" data-act="ask-ex" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div></form>
    ${askHtml()}
    <div class="ask-how">${how(L("Vos questions et vos chiffres restent sur votre appareil : rien n'est envoyé et la question n'est pas gardée. L'appli comprend les catégories, les comptes, les commerçants et les périodes ; elle calcule la réponse à partir de vos opérations. La réponse rappelle toujours ce qu'elle a compris."))}</div>`;
  const sum = `<div class="bar-line nowrap"><button type="button" class="navb" data-act="sm-month" data-n="-1" aria-label="${esc(L("Mois précédent"))}" ${smYm <= first ? "disabled" : ""}>‹</button>
      <h2 class="period static"><b>${esc(cap1(monthName(smYm)))}</b><small>${smYm === ym ? L("Résumé du mois en cours") : L("Résumé du mois")}</small></h2>
      <button type="button" class="navb" data-act="sm-month" data-n="1" aria-label="${esc(L("Mois suivant"))}" ${smYm >= ym ? "disabled" : ""}>›</button></div>${smHtml(smYm)}`;
  return backLink("stats") + cols(sum, box);
}
/* sans Premium : le vrai résumé de l'utilisateur, flouté, comme les autres vues réservées */
const askPeek = () => { const R = monthSummary(smDefault()), t = L("CozyMoney Premium résume votre mois en quelques phrases et répond à vos questions, comme « Combien en restaurants ce mois ? ». Tout se passe sur votre appareil."); return R ? proPeek(L("Résumé et questions"), `<ul class="plain sm-l">${R.facts.slice(0, 3).map(x => smLi({...x, id: ""})).join("")}</ul>`, t, L("Voir mon résumé avec Premium"), "ask") : proTeaser(L("Résumé et questions"), t, "ask"); };
/* Statistiques : l'entrée vers cet écran */
const askEntry = () => `<ul class="card plain menu ask-e"><li><a href="#questions">${icChip("💬")}<span><b>${L("Résumé et questions")}</b><small>${L("Votre mois en bref et vos questions")}</small></span><span class="chev" aria-hidden="true">${askOk() ? "›" : `<span class="pro-badge">Premium</span>`}</span></a></li></ul>`;
/* Accueil, les 5 premiers jours du mois, quand la fonction est ouverte : le mois qui vient de finir en deux phrases (sinon : eomCard, pro.js) */
function eomRead() {
  if (!askOk() || demo) return "";
  const t = today(); if (+t.slice(8) > 5) return ""; const ym = shiftMonth(t.slice(0, 7), -1); if (P.eomSeen === ym) return "";
  const R = monthSummary(ym, (v, c) => qIso(fmtH(v, c))); if (!R) return "";
  return `<section class="card eom" aria-label="${esc(L("Résumé du mois"))}"><h2>${esc(Lf("{m} est bouclé", {m: cap1(monthName(ym))}))}</h2><ul class="plain sm-l">${R.facts.slice(0, 2).map(x => smLi({...x, id: ""})).join("")}</ul>
    <div class="actions"><button type="button" class="btn ghost" data-act="eom-later">${L("Plus tard")}</button><button type="button" class="btn" data-act="sm-open">${L("Lire le résumé")}</button></div></section>`;
}
/* ---------- actions ---------- */
function askRun(t, focus) {
  askT = t.trim(); askPer = ""; askAlt = askMore = false; render(); const i = $("#q-in"); if (i && focus) i.blur();
  const a = $("#view .ask-a"); if (a) { a.scrollIntoView({block: "nearest"}); announce([...a.querySelectorAll(".ask-w,.ask-big,.ask-m,.ask-l")].map(x => x.textContent.trim()).filter(Boolean).join(". ")); }
}
function askAction(a, el) {
  if (a === "ask-ex") askRun(el.dataset.v);
  else if (a === "ask-per") { askPer = el.dataset.v; askMore = false; render(); const b = $("#view .ask-big") || $("#view .ask-m"); if (b) announce(b.textContent); }
  else if (a === "ask-alt") { askAlt = true; askMore = false; render(); const b = $("#view .ask-big"); if (b) { b.setAttribute("tabindex", "-1"); b.focus({preventScroll: true}); } }
  else if (a === "ask-more") { askMore = true; render(); }
}
function smAction(a, el) {
  if (a === "sm-open") { smYm = shiftMonth(today().slice(0, 7), -1); P.eomSeen = smYm; savePrefs(); location.hash = "questions"; }
  else if (a === "sm-month") { smYm = shiftMonth(smYm, +el.dataset.n); render(); announce(cap1(monthName(smYm))); }
  /* une phrase sur une catégorie mène à son détail, sur le mois résumé */
  else if (a === "sm-cat") { const r = range; range = {from: smYm + "-01", to: lastDay(smYm)}; statKind = "dep"; openCatDetail(el.dataset.id); range = r; /* la période choisie dans Stats ne change pas */ }
}
TITLES.questions = L("Résumé et questions"); PARENT.questions = "stats";
