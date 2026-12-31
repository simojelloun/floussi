"use strict";
/* ================= solde prévisionnel ================= */
let fcH = "eom";
function forecast(hz) {
  const t = today(), bal = {}; S.meta.accounts.forEach(a => bal[a.id] = a.initial);
  const apply = x => { if (bal[x.acc] != null) bal[x.acc] += isIn(x) ? x.amt : -x.amt; if (x.t === "vir" && bal[x.to] != null) bal[x.to] += (x.amtTo ?? x.amt); };
  const ev = [], paid = [], have = new Set();
  /* déjà payée mais datée plus tard : elle est dans le solde de départ ; gardée à part (paid) pour que l'IA ne la prévoie pas une seconde fois */
  for (const x of allTx()) { have.add(x.id); apply(x); if (x.date > t && x.date <= hz) paid.push({date: x.date, x}); }
  for (const x of planTx()) if (x.date <= hz) ev.push({date: x.date < t ? t : x.date, x, plan: true, late: x.date < t});
  /* récurrentes : chaque échéance encore à régler, y compris une échéance passée remise en « impayée » (r.open) ; jamais une échéance ignorée */
  for (const r of S.meta.recurring) {
    if (r.paused || !acc(r.acc)) continue;
    const ds = new Set((r.open || []).filter(d => d <= hz));
    for (let k = r.k, n = 0; n < 400; k++, n++) { const d = occ(r, k); if (d > hz || (r.end && d > r.end)) break; ds.add(d); }
    for (const d of [...ds].sort()) {
      if ((r.mode === "auto" && d <= t) || recState(r, d, have) !== "due") continue;
      ev.push({date: d < t ? t : d, x: recTx(r, d), rec: true, late: d < t});
    }
  }
  /* prêts et emprunts arrivant à échéance : le reste dû revient sur le compte du prêt, ou en sort */
  for (const l of S.meta.loans) {
    if (!l.due || l.due > hz) continue; const st = loanState(l); if (st.done || st.rest <= 0) continue;
    const b = st.items.find(x => x.mv === "base"), a = (b && acc(b.acc) && acc(b.acc).cur === l.cur ? acc(b.acc) : null) || S.meta.accounts.find(x => x.cur === l.cur); if (!a) continue;
    ev.push({date: l.due < t ? t : l.due, x: {id: "fc-" + l.id, t: "pret", loan: l.id, mv: "remb", dir: l.kind === "lent" ? "in" : "out", amt: st.rest, acc: a.id, cat: "", note: "", date: l.due}, loan: true, late: l.due < t});
  }
  /* daret : mes cotisations et la cagnotte à recevoir (darDue filtre par compte sur l'écran Opérations : ici on veut tout) */
  const tb = tab; tab = "";
  try {
    for (const x of darDue("*", hz)) { const a = acc(x.d.acc) || accSorted()[0]; if (!a) continue; const id = x.kind === "pay" ? darIdP(x.d, x.k) : darIdR(x.d, x.k);
      ev.push({date: x.date < t ? t : x.date, x: {id, t: "pret", dar: x.d.id, dir: x.kind === "pay" ? "out" : "in", amt: x.amt, acc: a.id, cat: "", note: "", date: x.date}, dar: true, late: x.date < t}); }
  } finally { tab = tb; }
  ev.sort((a, b) => a.date.localeCompare(b.date));
  const start = {...bal}, neg = {};
  for (const e of ev) { apply(e.x); for (const id in bal) if (bal[id] < 0 && start[id] >= 0 && !neg[id]) neg[id] = {date: e.date, v: bal[id]}; }
  for (const id in start) if (start[id] < 0) neg[id] = {date: t, v: start[id], now: true};
  return {start, end: bal, ev, neg, paid};
}
/* Prévision complète : ce qui est déjà prévu (forecast), plus ce que l'IA apprend des habitudes (habitudes.js).
   Réservée à Premium : sans lui, l'IA ne s'exécute pas. P.fcIA === false : l'utilisateur n'a voulu garder que ce qui est déjà prévu. */
/* montant estimé : arrondi à l'unité (des centimes feraient croire à une précision que l'estimation n'a pas) et isolé, pour rester lisible dans une phrase en arabe */
const fcAbout = (v, c) => "\u2068" + fmt(Math.round(v / 100) * 100, c).replace(/[.,]00(?!\d)/, "") + "\u2069";
const fcIA = () => P.fcIA !== false;
const fcHz = () => fcH === "eom" ? lastDay(today().slice(0, 7)) : addDays(today(), 30);
function smartForecast(hz) {
  const f = forecast(hz), t = today(); if (!isPro() || !fcIA() || hz <= t) return {...f, ia: null};
  const ia = habits(hz, [...f.ev, ...f.paid]), ev = [...f.ev, ...ia.regs].sort((a, b) => a.date.localeCompare(b.date)); if (!ia.regs.length && !Object.keys(ia.cur).length) return {...f, ia};
  const bal = {...f.start}, neg = {...f.neg}, add = (id, v) => { if (bal[id] != null) bal[id] += v; };
  /* jour par jour : les dépenses du quotidien sont réparties sur les comptes habituels */
  for (let d = t, i = 0, k = -1; d <= hz; d = addDays(d, 1), k++) {
    for (; i < ev.length && ev[i].date <= d; i++) { const x = ev[i].x; add(x.acc, isIn(x) ? x.amt : -x.amt); if (x.t === "vir") add(x.to, x.amtTo ?? x.amt); }
    if (k >= 0) for (const c of Object.values(ia.cur)) for (const id in c.acc) add(id, -(c.days[k] || 0) * c.acc[id]);
    for (const id in bal) if (Math.round(bal[id]) < 0 && f.start[id] >= 0 && (!neg[id] || d < neg[id].date)) neg[id] = {date: d, v: Math.round(bal[id]), ia: true};
  }
  for (const id in bal) bal[id] = Math.round(bal[id]);
  return {start: f.start, end: bal, ev, neg, ia};
}
/* Accueil : les prévisions tiennent sur une ligne, à déplier ; ouvertes d'office quand un compte va passer en négatif */
function fcFold(fold) {
  const body = keptTx().length || S.meta.recurring.length ? fcBlock() : ""; if (!body) return "";
  if (!isPro()) return fold(bigKey("fc"), L("Prévisions"), `<span class="pro-badge">Premium</span>`, body, isBig());
  const f = smartForecast(fcHz()), c = usedCurs().includes(base()) ? base() : usedCurs()[0], neg = Object.keys(f.neg).length > 0;
  return fold(bigKey("fc"), L("Prévisions"), neg ? `<span class="state crit">${L("Attention")}</span>` : `<span class="num">${fmtH(S.meta.accounts.filter(a => a.cur === c).reduce((x, a) => x + f.end[a.id], 0), c)}</span>`, body, neg || isBig());
}
function fcBlock() {
  if (!S.meta.accounts.length) return "";
  const t = today(), hz = fcHz(), f = smartForecast(hz), curs = usedCurs(), ia = f.ia;
  const tot = (b, c) => S.meta.accounts.filter(a => a.cur === c).reduce((x, a) => x + b[a.id], 0);
  const rows = curs.map(c => { const now = tot(f.start, c), end = tot(f.end, c), d = end - now;
    return `<div class="fc-row"><span>${esc(L("Solde estimé au") + " " + shortDate(hz))}${curs.length > 1 ? " · " + esc(L(curOf(c).name)) : ""}</span><b class="num${end < 0 ? " neg" : ""}">${fmt(end, c)}</b><small class="num ${d < 0 ? "neg" : "pos"}">${d < 0 ? "−" : "+"}${fmt(Math.abs(d), c)} ${L("d'ici là")}</small>${ia && ia.cur[c] ? `<small class="fc-rng">${esc(Lf("Sans doute entre {a} et {b}", {a: fcAbout(end - (ia.cur[c].hi - ia.cur[c].exp), c), b: fcAbout(end + (ia.cur[c].exp - ia.cur[c].lo), c)}))}</small>` : ""}</div>`; }).join("");
  if (!isPro()) return proPeek(L("Prévisions de solde"), `<div class="fc">${rows}</div>`, L("Une IA, sur votre appareil, apprend vos habitudes et estime votre solde à venir. CozyMoney Premium l'affiche, avec une alerte avant le découvert."), L("Voir mes prévisions avec Premium"), "fc");
  const negs = Object.entries(f.neg).map(([id, n]) => { const a = acc(id); return `<p class="fc-alert" role="note"><span class="state crit">${L("Attention")}</span> <span>${esc(a.name)} ${n.now ? L("est déjà en négatif") : (n.ia ? L("pourrait passer en négatif vers le") : L("passera en négatif le")) + " " + esc(shortDate(n.date))} (${fmt(n.v, a.cur)})</span></p>`; }).join("");
  const up = f.ev.slice(0, 4).map(e => { const i = txInfo(e.x); return `<li class="row">${i.chip}<span class="t"><b>${esc(i.title)}${e.rec ? `<span class="rec-mark" aria-hidden="true">↻</span>` : ""}</b><small>${esc(shortDate(e.late ? e.x.date : e.date))}${e.late ? " · " + esc(L("à valider")) : e.plan ? " · " + esc(L("prévisionnelle")) : e.rec ? " · " + esc(L("récurrente")) : e.hab ? " · " + esc(L("reconnue par l'IA")) : ""}</small></span><span class="amt ${i.cls}">${esc(i.amt)}</span></li>`; }).join("");
  return `<div class="fc-h"><div class="seg" role="group" aria-label="${esc(L("Horizon de la prévision"))}"><button type="button" data-act="fc" data-v="eom" aria-pressed="${fcH === "eom"}">${L("Fin du mois")}</button><button type="button" data-act="fc" data-v="30" aria-pressed="${fcH === "30"}">${L("30 jours")}</button></div></div>
    <div class="card fc">${rows}${negs}${fcIaHtml(ia, curs)}
      ${up ? `<details class="fold in" data-fold="upcoming" ${P.fold && P.fold.upcoming ? "open" : ""}><summary><span class="ft">${L("À venir")}</span><span class="fx">${plur(f.ev.length, L("opération"), L("opérations"))}</span><span class="chev" aria-hidden="true">›</span></summary><ul class="rows">${up}</ul></details>` : `<p class="hint">${L("Aucune opération prévue d'ici là.")}</p>`}
      <p class="hint">${ia && Object.keys(ia.cur).length ? L("Estimation à partir de vos soldes, de ce qui est déjà prévu et de vos habitudes. Les achats exceptionnels et les revenus irréguliers ne peuvent pas être devinés.") : L("Calculé à partir de vos soldes, des dépenses prévisionnelles, des opérations récurrentes, des tours de daret et des prêts arrivant à échéance.")}</p></div>`;
}
/* ce que l'IA a appris, dit simplement : montant attendu, catégories, périodes particulières, précision mesurée sur le passé */
const FC_SEASON = {ramadan: L("Ramadan"), fitr: L("Aïd al-Fitr"), adha: L("Aïd al-Adha"), rentree: L("Rentrée"), finan: L("Fin d'année")};
function fcIaHtml(ia, curs) {
  const sw = `<label class="check switch fc-sw"><input type="checkbox" id="fc-ia" ${fcIA() ? "checked" : ""}><span><b>${L("Tenir compte de mes habitudes")}</b><small>${L("IA sur votre appareil : rien n'est envoyé")}</small></span></label>`;
  if (!ia) return sw;
  const list = curs.filter(c => ia.cur[c]), many = list.length > 1;
  if (!list.length) return sw + (ia.wait ? `<p class="hint">${esc(Lf("L'IA apprend vos habitudes : encore {n} de saisie avant d'estimer vos dépenses du quotidien.", {n: plur(ia.wait, L("jour"), L("jours"))}))}</p>` : "");
  const body = list.map(c => { const x = ia.cur[c];
    return `${many ? `<h3 class="fc-c">${esc(L(curOf(c).name))}</h3>` : ""}<dl class="kv"><div><dt>${L("Dépenses du quotidien")}</dt><dd class="num">${fcAbout(x.exp, c)}</dd></div>${x.cats.slice(0, 3).map(k => `<div class="fc-sub"><dt>${esc(catName(k.k))}</dt><dd class="num">${fcAbout(k.v, c)}</dd></div>`).join("")}${x.fx.map(k => `<div><dt>${esc(Lf("Effet « {n} » déjà compris", {n: FC_SEASON[k.k]}))}</dt><dd class="num">${k.v < 0 ? "−" : "+"}${fcAbout(Math.abs(k.v), c)}</dd></div>`).join("")}</dl>
      <p class="hint">${x.tests >= 5 ? esc(Lf("L'IA s'est testée sur {n} périodes passées : elle s'est trompée de {m} en moyenne, pour {r} de dépenses.", {n: x.tests, m: fcAbout(x.mae, c), r: fcAbout(x.real, c)})) : L("L'IA vous connaît encore peu : son estimation s'affinera au fil des semaines.")}</p>`; }).join("");
  return sw + `<details class="fold in" data-fold="fcia" ${P.fold && P.fold.fcia ? "open" : ""}><summary><span class="ft">${L("Ce que l'IA a appris")}</span><span class="chev" aria-hidden="true">›</span></summary>${body}</details>`;
}
