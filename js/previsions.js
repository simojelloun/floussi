"use strict";
/* ================= solde prévisionnel ================= */
let fcH = "eom";
function forecast(hz) {
  const t = today(), bal = {}; S.meta.accounts.forEach(a => bal[a.id] = a.initial);
  const apply = x => { if (bal[x.acc] != null) bal[x.acc] += isIn(x) ? x.amt : -x.amt; if (x.t === "vir" && bal[x.to] != null) bal[x.to] += (x.amtTo ?? x.amt); };
  const ev = [], have = new Set();
  for (const x of allTx()) { have.add(x.id); if (x.date <= t) apply(x); else if (x.date <= hz) ev.push({date: x.date, x}); }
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
  return {start, end: bal, ev, neg};
}
/* Accueil : les prévisions tiennent sur une ligne, à déplier ; ouvertes d'office quand un compte va passer en négatif */
function fcFold(fold) {
  const body = keptTx().length || S.meta.recurring.length ? fcBlock() : ""; if (!body) return "";
  if (!isPro()) return fold(bigKey("fc"), L("Prévisions"), `<span class="pro-badge">Premium</span>`, body, isBig());
  const hz = fcH === "eom" ? lastDay(today().slice(0, 7)) : ymd(new Date(Date.now() + 30 * 864e5)), f = forecast(hz), c = usedCurs().includes(base()) ? base() : usedCurs()[0], neg = Object.keys(f.neg).length > 0;
  return fold(bigKey("fc"), L("Prévisions"), neg ? `<span class="state crit">${L("Attention")}</span>` : `<span class="num">${fmtH(S.meta.accounts.filter(a => a.cur === c).reduce((x, a) => x + f.end[a.id], 0), c)}</span>`, body, neg || isBig());
}
function fcBlock() {
  if (!S.meta.accounts.length) return "";
  const t = today(), hz = fcH === "eom" ? lastDay(t.slice(0, 7)) : ymd(new Date(Date.now() + 30 * 864e5)), f = forecast(hz), curs = usedCurs();
  const tot = (b, c) => S.meta.accounts.filter(a => a.cur === c).reduce((x, a) => x + b[a.id], 0);
  const rows = curs.map(c => { const now = tot(f.start, c), end = tot(f.end, c), d = end - now;
    return `<div class="fc-row"><span>${esc(L("Solde estimé au") + " " + shortDate(hz))}${curs.length > 1 ? " · " + esc(L(curOf(c).name)) : ""}</span><b class="num${end < 0 ? " neg" : ""}">${fmt(end, c)}</b><small class="num ${d < 0 ? "neg" : "pos"}">${d < 0 ? "−" : "+"}${fmt(Math.abs(d), c)} ${L("d'ici là")}</small></div>`; }).join("");
  if (!isPro()) return proPeek(L("Prévisions de solde"), `<div class="fc">${rows}</div>`, L("Votre solde prévu est calculé avec vos opérations et vos récurrences. CozyMoney Premium l'affiche, avec une alerte avant le découvert."), L("Voir mes prévisions avec Premium"), "fc");
  const negs = Object.entries(f.neg).map(([id, n]) => { const a = acc(id); return `<p class="fc-alert" role="note"><span class="state crit">${L("Attention")}</span> <span>${esc(a.name)} ${n.now ? L("est déjà en négatif") : L("passera en négatif le") + " " + esc(shortDate(n.date))} (${fmt(n.v, a.cur)})</span></p>`; }).join("");
  const up = f.ev.slice(0, 4).map(e => { const i = txInfo(e.x); return `<li class="row">${i.chip}<span class="t"><b>${esc(i.title)}${e.rec ? `<span class="rec-mark" aria-hidden="true">↻</span>` : ""}</b><small>${esc(shortDate(e.late ? e.x.date : e.date))}${e.late ? " · " + esc(L("à valider")) : e.plan ? " · " + esc(L("prévisionnelle")) : e.rec ? " · " + esc(L("récurrente")) : ""}</small></span><span class="amt ${i.cls}">${esc(i.amt)}</span></li>`; }).join("");
  return `<div class="fc-h"><div class="seg" role="group" aria-label="${esc(L("Horizon de la prévision"))}"><button type="button" data-act="fc" data-v="eom" aria-pressed="${fcH === "eom"}">${L("Fin du mois")}</button><button type="button" data-act="fc" data-v="30" aria-pressed="${fcH === "30"}">${L("30 jours")}</button></div></div>
    <div class="card fc">${rows}${negs}
      ${up ? `<details class="fold in" data-fold="upcoming" ${P.fold && P.fold.upcoming ? "open" : ""}><summary><span class="ft">${L("À venir")}</span><span class="fx">${plur(f.ev.length, L("opération"), L("opérations"))}</span><span class="chev" aria-hidden="true">›</span></summary><ul class="rows">${up}</ul></details>` : `<p class="hint">${L("Aucune opération prévue d'ici là.")}</p>`}
      <p class="hint">${L("Calculé à partir de vos soldes, des opérations datées dans le futur, des dépenses prévisionnelles, des opérations récurrentes, des tours de daret et des prêts arrivant à échéance.")}</p></div>`;
}
