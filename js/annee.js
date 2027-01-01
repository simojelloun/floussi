"use strict";
/* ================= « Votre année en résumé » : une carte à partager =================
   Reprend les chiffres du bilan de l'année (flowsBetween, bigDeps, statF : mêmes comptes et même devise)
   et les présente en une carte, que l'on peut partager en image (PNG dessiné sur un canvas, aux couleurs du style choisi).
   Accès : Statistiques › Analyse, Bilan de l'année, et un bandeau sur l'Accueil du 1er décembre au 31 janvier. */
let yrY = null, yrHide = false;
/* en janvier, on regarde encore l'année qui vient de finir */
const yrDefault = () => { const d = today(); return +d.slice(0, 4) - (d.slice(5, 7) === "01" ? 1 : 0); };
const yrDay = s => { const [y, m, d] = s.split("-").map(Number); return new Intl.DateTimeFormat(LOCALE, {day: "numeric", month: "long"}).format(new Date(y, m - 1, d)); };
const yrMonth = ym => cap1(new Intl.DateTimeFormat(LOCALE, {month: "long"}).format(new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1)));
const yrWeekday = i => new Intl.DateTimeFormat(LOCALE, {weekday: "long"}).format(new Date(2024, 0, 7 + i)); /* 7 janvier 2024 : un dimanche */

/* mêmes comptes et même devise que les Statistiques, avec les prêts si la case est cochée */
const yrF = () => Object.assign(statF(), {loans: !!P.yrLoan});
/* la case, commune à cet écran et au bilan de l'année ; elle n'apparaît que si l'on a des prêts */
const yrHasLoans = () => allTx().some(t => t.t === "pret");
const yrLoans = () => yrHasLoans() ? `<div class="card noprint"><label class="check"><input type="checkbox" id="yr-loans" aria-describedby="yr-loans-h" ${P.yrLoan ? "checked" : ""}><span>${L("Compter les prêts et emprunts")}</span></label><small class="hint" id="yr-loans-h">${L("Argent prêté, rendu ou versé à un daret : en dépenses. Argent emprunté, récupéré ou reçu d'un daret : en revenus.")}</small></div>` : "";
/* les chiffres de l'année (null s'il n'y a aucune opération) */
function yearRecap(yr, F) {
  const dc = F.out, from = yr + "-01-01", to = yr + "-12-31";
  const ops = yrTx(F).filter(t => (t.t === "dep" || t.t === "rev") && t.date >= from && t.date <= to && F.has(acc(t.acc)));
  if (!ops.length) return null;
  const f = flowsBetween(from, to, F), net = f.rev - f.dep;
  const sp = Object.entries(f.byTop.dep).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const byDay = {}, byWd = [0, 0, 0, 0, 0, 0, 0], byM = {};
  for (const t of ops) {
    const v = conv(t.amt, acc(t.acc).cur, dc), m = t.date.slice(0, 7); byM[m] = byM[m] || {rev: 0, dep: 0};
    if (t.t === "rev") { byM[m].rev += v; continue; }
    byM[m].dep += v; byDay[t.date] = (byDay[t.date] || 0) + v;
    const [y, mo, d] = t.date.split("-").map(Number); byWd[new Date(y, mo - 1, d).getDay()] += v;
  }
  const day = Object.entries(byDay).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0];
  const wd = byWd.some(v => v > 0) ? byWd.indexOf(Math.max(...byWd)) : -1;
  const months = Object.entries(byM).map(([m, x]) => ({m, s: x.rev - x.dep})).sort((a, b) => b.s - a.s);
  const big = bigDeps(ops.filter(t => t.t === "dep"), dc, 1)[0];
  const pf = flowsBetween((yr - 1) + "-01-01", (yr - 1) + "-12-31", F);
  return {yr, dc, rev: f.rev, dep: f.dep, net, rate: f.rev > 0 ? Math.round(net / f.rev * 100) : null,
    top: sp.length ? {id: sp[0][0], v: sp[0][1], pc: Math.round(sp[0][1] / Math.max(1, f.dep) * 100)} : null,
    day: day ? {d: day[0], v: day[1]} : null, wd, best: months.length && months[0].s > 0 ? months[0] : null,
    big: big ? {label: big.g.length > 1 ? (big.t.note || L("Opération répartie")) : (big.t.note || catName(big.t.cat)), v: big.v, d: big.t.date} : null,
    mon: [...Array(12)].map((_, i) => { const x = byM[yr + "-" + pad(i + 1)]; return x ? x.rev - x.dep : null; }), wds: byWd,
    nOps: ops.length, nDays: new Set(ops.map(t => t.date)).size, dDep: pf.dep > 0 ? Math.round((f.dep - pf.dep) / pf.dep * 100) : null};
}
/* une ligne du résumé : [emoji, intitulé, valeur, détail, petit dessin à l'écran ("top" : part de la catégorie, "wd" : les 7 jours)] ; les montants deviennent « ••• » si on les cache */
function yrFacts(R, iso) {
  iso = iso || (s => s); /* iso : isole les montants dans l'image en arabe (sinon le canvas mélange chiffres et texte) */
  const m = v => yrHide ? "•••" : iso(fmt(v, R.dc)), out = [];
  if (R.top) out.push(["🏷️", L("Plus grosse catégorie"), catName(R.top.id), (yrHide ? "" : m(R.top.v) + " · ") + iso(R.top.pc + " %") + " " + L("des dépenses"), "top"]);
  if (R.day) out.push(["📅", L("Jour le plus dépensier"), cap1(yrDay(R.day.d)), m(R.day.v)]);
  if (R.wd >= 0) out.push(["🗓️", L("Jour de la semaine où vous dépensez le plus"), cap1(yrWeekday(R.wd)), "", "wd"]);
  if (R.best) out.push(["🏆", L("Meilleur mois"), yrMonth(R.best.m), yrHide ? "" : iso("+" + fmt(R.best.s, R.dc)) + " " + L("épargnés")]);
  if (R.big) out.push(["💸", L("Plus grosse dépense"), R.big.label, m(R.big.v) + " · " + yrDay(R.big.d)]);
  out.push(["✍️", L("Opérations notées"), String(R.nOps), plur(R.nDays, L("jour actif"), L("jours actifs"))]);
  return out;
}
const yrHeadline = R => R.net >= 0 ? L("Épargné cette année") : L("Dépensé de plus que gagné");
const yrBigAmt = R => yrHide ? (R.rate != null ? R.rate + " %" : "•••") : (R.net < 0 ? "−" : "+") + NF.format(Math.abs(R.net) / 100);
const yrSub = R => yrHide ? (R.rate != null ? L("des revenus mis de côté") : "") : R.rate != null ? R.rate + " % " + L("des revenus") : "";
/* ===== la carte à l'écran : petits dessins animés (l'image partagée garde sa mise en page) ===== */
/* part des revenus mise de côté : un trait doré dans la barre des revenus */
const yrMeter = R => R.rate > 0 ? `<div class="yr-meter" aria-hidden="true"><span style="width:${Math.min(100, R.rate)}%"></span><i></i></div>` : "";
/* l'épargne de chaque mois : barres vers le haut (épargne) ou vers le bas (perte), le meilleur mois en doré ; se lit au doigt comme les autres graphiques */
function yrMonths(R) {
  const up = Math.max(0, ...R.mon.map(v => v || 0)), dn = Math.max(0, ...R.mon.map(v => -(v || 0))), tot = up + dn; if (!tot) return "";
  const base = dn / tot * 100, bi = R.best ? +R.best.m.slice(5) - 1 : -1, ym = i => R.yr + "-" + pad(i + 1);
  const rd = rdOn("yr", {at: i => ({t: cap1(monthName(ym(i))), r: R.mon[i] == null || yrHide ? [] : [{n: R.mon[i] < 0 ? L("Perte") : L("Épargne"), v: (R.mon[i] < 0 ? "−" : "+") + fmt(Math.abs(R.mon[i]), R.dc), c: R.mon[i] < 0 ? "#E8705F" : i === bi ? "var(--rule)" : "var(--accent)"}]})});
  return `<div class="yr-mo yr-s" style="--i:3"><small id="yr-mo-t">${L("Épargne mois par mois")}</small>
      <div class="yr-mb"${rd} role="img" aria-labelledby="yr-mo-t" style="--b:${base.toFixed(1)}%">${R.mon.map((v, i) => `<span class="yr-mc${i === bi ? " b" : ""}${v == null ? " z" : ""}" style="--j:${i}"><span class="yr-mv">${v ? `<i${v < 0 ? ' class="n"' : ""} style="${v < 0 ? "top:" + (100 - base).toFixed(1) : "bottom:" + base.toFixed(1)}%;height:${(Math.abs(v) / tot * 100).toFixed(1)}%"></i>` : ""}</span><small aria-hidden="true">${esc(new Intl.DateTimeFormat(LOCALE, {month: "narrow"}).format(new Date(R.yr, i, 1)))}</small></span>`).join("")}</div></div>`;
}
/* à droite d'une ligne : l'anneau de la plus grosse catégorie, ou les sept jours de la semaine (lundi en premier) */
function yrExtra(R, x) {
  if (x === "top") return `<svg class="yr-ring yr-x" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="14"/><circle class="v" cx="18" cy="18" r="14" pathLength="100" stroke-dasharray="${Math.max(1, Math.min(100, R.top.pc))} 100"/></svg>`;
  if (x === "wd") { const mx = Math.max(1, ...R.wds); return `<span class="yr-wd yr-x" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 0].map((d, j) => `<i${d === R.wd ? ' class="b"' : ""} style="--j:${j};height:${Math.max(10, R.wds[d] / mx * 100).toFixed(0)}%"></i>`).join("")}</span>`; }
  return "";
}
/* une pluie de confettis quand l'année finit en positif (positions fixes : le même dessin à chaque fois) */
const yrConfetti = R => R.net > 0 ? `<div class="yr-conf" aria-hidden="true">${[...Array(18)].map((_, i) => `<i style="--x:${(i * 37 + 11) % 96 + 2}%;--dx:${(i * 53) % 70 - 35}px;--r:${(i % 2 ? -1 : 1) * (240 + (i * 71) % 300)}deg;--w:${(.25 + (i * 7 % 9) * .09).toFixed(2)}s;--d:${(1.5 + (i * 5 % 7) * .13).toFixed(2)}s;--c:${["var(--rule)", "var(--hero-ink)", "#FFB4A8", "color-mix(in srgb,var(--rule) 55%,#fff)"][i % 4]}"${i % 3 === 0 ? ' class="o"' : ""}></i>`).join("")}</div>` : "";
function vAnnee() {
  if (yrY == null) yrY = yrDefault();
  const F = yrF(), R = yearRecap(yrY, F), cy = +today().slice(0, 4), isCur = yrY === cy;
  const first = allTx().reduce((a, t) => t.date < a ? t.date : a, today()).slice(0, 4);
  const nav = `<div class="bar-line nowrap"><button type="button" class="navb" data-act="yr-year" data-n="-1" aria-label="${esc(L("Année précédente"))}" ${yrY <= +first ? "disabled" : ""}>‹</button>
      <div class="period static"><b>${yrY}</b><small>${esc(statAccLabel(F))} · ${esc(sym(F.out))}</small></div>
      <button type="button" class="navb" data-act="yr-year" data-n="1" aria-label="${esc(L("Année suivante"))}" ${isCur ? "disabled" : ""}>›</button></div>`;
  if (!R) return backLink("stats") + nav + yrLoans() + `<p class="empty card">${L("Aucune opération cette année.")}</p>`;
  const facts = yrFacts(R);
  return backLink("stats") + nav + yrLoans() + `
    <article class="yr-card" id="yr-card" aria-label="${esc(L("Votre année en résumé") + " " + yrY)}">${yrConfetti(R)}
      <div class="yr-h yr-s"><span class="yr-brand">CozyMoney</span><span class="yr-y">${yrY}</span></div>
      <p class="yr-k yr-s">${L("Votre année en résumé")}</p>
      <div class="yr-big yr-s ${R.net < 0 ? "neg" : ""}" style="--i:1"><small>${yrHeadline(R)}</small><b class="num"${yrHide ? "" : cntA(R.net, "yr:net", {sign: 1})}>${yrBigAmt(R)}${yrHide ? "" : `<span> ${esc(sym(R.dc))}</span>`}</b>${yrSub(R) ? `<small>${yrSub(R)}</small>` : ""}${yrMeter(R)}</div>
      ${yrHide ? "" : `<dl class="yr-io yr-s" style="--i:2"><div><dt>${L("Revenus")}</dt><dd class="num">${fmt(R.rev, R.dc)}</dd></div><div><dt>${L("Dépenses")}</dt><dd class="num">${fmt(R.dep, R.dc)}</dd></div></dl>`}
      ${yrMonths(R)}
      <ul class="yr-facts">${facts.map(([e, k, v, d, x], i) => `<li class="yr-s" style="--i:${i + 4}"><span class="yr-e" aria-hidden="true">${e}</span><span class="yr-t"><small>${esc(k)}</small><b>${esc(v)}</b>${d ? `<em class="num">${esc(d)}</em>` : ""}</span>${x ? yrExtra(R, x) : ""}</li>`).join("")}</ul>
      ${R.dDep != null && !isCur ? `<p class="yr-foot yr-s" style="--i:${facts.length + 4}">${L("Dépenses par rapport à l'année d'avant :")} <b class="num">${R.dDep > 0 ? "+" : R.dDep < 0 ? "−" : ""}${Math.abs(R.dDep)} %</b></p>` : ""}
    </article>
    ${isCur ? `<p class="hint">${L("Année en cours : le résumé sera complet au 31 décembre.")}</p>` : ""}
    <div class="card"><label class="check"><input type="checkbox" id="yr-hide" aria-describedby="yr-hide-h" ${yrHide ? "checked" : ""}><span>${L("Cacher les montants")}</span></label><small class="hint" id="yr-hide-h">${L("Pour partager l'image sans dévoiler vos chiffres.")}</small></div>
    <div class="actions"><button type="button" class="btn" data-act="yr-share"><span aria-hidden="true">↗</span> ${L("Partager l'image")}</button></div>
    <p class="hint">${L("L'image est créée sur votre téléphone : rien n'est envoyé tant que vous ne la partagez pas.")}</p>`;
}
/* bandeau de l'Accueil, du 1er décembre au 31 janvier, tant qu'on ne l'a pas fermé */
function yrBanner() {
  const d = today().slice(5, 7); if (d !== "12" && d !== "01") return "";
  const yr = yrDefault(); if (P.yrSeen === yr) return "";
  const R = yearRecap(yr, statF()); if (!R || R.nOps < 10) return "";
  return `<div class="banner yr-ban" role="note"><span><b>${L("Votre année en résumé")} ${yr}</b> ${L("Vos chiffres de l'année en une carte à partager.")}</span>
    <div class="actions"><button type="button" class="btn ghost" data-act="yr-later">${L("Plus tard")}</button><button type="button" class="btn" data-act="yr-open">${L("Voir")}</button></div></div>`;
}

/* ===== image à partager ===== */
function yrColor(name, fb) { /* une couleur du thème, lisible par le canvas (color-mix, var… résolus par le navigateur) */
  const el = document.createElement("i"); el.style.color = `var(${name})`; el.style.display = "none"; document.body.appendChild(el);
  const c = getComputedStyle(el).color; el.remove();
  const t = document.createElement("canvas").getContext("2d"); t.fillStyle = "#010203"; t.fillStyle = c;
  return t.fillStyle === "#010203" ? fb : t.fillStyle;
}
function yrFit(ctx, s, max) { if (ctx.measureText(s).width <= max) return s; while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1); return s + "…"; }
async function yrCanvas() {
  const R = yearRecap(yrY, yrF()); if (!R) return null;
  const W = 1080, H = 1350, P0 = 84, rtl = document.documentElement.dir === "rtl";
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  const cs = getComputedStyle(document.documentElement), disp = cs.getPropertyValue("--display").trim() || "sans-serif", body = cs.getPropertyValue("--body").trim() || "sans-serif";
  try { await Promise.all([document.fonts.load(`700 60px ${disp}`), document.fonts.load(`500 30px ${body}`), document.fonts.load(`600 30px ${body}`)]); } catch (e) {}
  const hero = yrColor("--hero", "#12302D"), accent = yrColor("--yr-accent", "#0E5F57"), ink = yrColor("--hero-ink", "#FFFFFF"), muted = yrColor("--hero-muted", "#A9BDB8"), rule = yrColor("--rule", "#E3A72F");
  const g = c.createLinearGradient(0, 0, W * .6, H); g.addColorStop(0, accent); g.addColorStop(.62, hero); g.addColorStop(1, hero);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalAlpha = .08; c.fillStyle = ink; c.beginPath(); c.arc(rtl ? 80 : W - 80, 120, 300, 0, 7); c.fill(); c.beginPath(); c.arc(rtl ? W - 40 : 40, H - 60, 220, 0, 7); c.fill(); c.globalAlpha = 1;
  c.direction = rtl ? "rtl" : "ltr"; c.textBaseline = "alphabetic";
  const xs = rtl ? W - P0 : P0, xe = rtl ? P0 : W - P0, inner = W - 2 * P0;
  const iso = s => rtl ? "\u2066" + s + "\u2069" : s;
  const txt = (s, x, y, font, col, align, max) => { c.font = font; c.fillStyle = col; c.textAlign = align || "start"; c.fillText(max ? yrFit(c, s, max) : s, x, y); };
  txt("CozyMoney", xs, 130, `700 44px ${disp}`, ink);
  txt(String(R.yr), xe, 130, `700 44px ${disp}`, rule, "end");
  txt(L("Votre année en résumé"), xs, 196, `500 32px ${body}`, muted, "start", inner);
  c.fillStyle = rule; c.fillRect(rtl ? W - P0 - 90 : P0, 226, 90, 6);
  txt(yrHeadline(R), xs, 306, `500 32px ${body}`, muted, "start", inner);
  c.font = `700 112px ${disp}`; const big = yrBigAmt(R), bw = c.measureText(big).width;
  c.direction = "ltr"; txt(big, xs, 424, `700 112px ${disp}`, R.net < 0 ? "#FFB4A8" : ink, rtl ? "right" : "left", inner); c.direction = rtl ? "rtl" : "ltr";
  if (!yrHide) txt(sym(R.dc), rtl ? xs - bw - 18 : xs + bw + 18, 424, `600 44px ${body}`, muted, "start");
  let y = 480;
  if (yrSub(R)) { txt(yrSub(R), xs, y, `500 30px ${body}`, muted, "start", inner); y += 20; }
  if (!yrHide) { y += 44; txt(L("Revenus") + "  " + iso(fmt(R.rev, R.dc)), xs, y, `600 30px ${body}`, ink, "start", inner / 2 - 10); txt(L("Dépenses") + "  " + iso(fmt(R.dep, R.dc)), xe, y, `600 30px ${body}`, ink, "end", inner / 2 - 10); }
  y += 40; c.globalAlpha = .25; c.fillStyle = ink; c.fillRect(P0, y, inner, 2); c.globalAlpha = 1; y += 16;
  const facts = yrFacts(R, iso).slice(0, 6), rowH = Math.min(122, (H - 120 - y) / facts.length), ex = rtl ? W - P0 - 30 : P0 + 30, tx = rtl ? W - P0 - 86 : P0 + 86;
  for (const [e, k, v, d] of facts) {
    c.font = `44px ${body}`; c.textAlign = "center"; c.fillStyle = ink; c.fillText(e, ex, y + rowH / 2 + 14);
    txt(k, tx, y + rowH / 2 - 18, `500 26px ${body}`, muted, "start", inner - 86);
    c.font = `700 36px ${disp}`; const vv = yrFit(c, v, d ? inner * .55 : inner - 86), vw = c.measureText(vv).width;
    txt(vv, tx, y + rowH / 2 + 26, `700 36px ${disp}`, ink);
    if (d) txt(d, xe, y + rowH / 2 + 26, `500 28px ${body}`, muted, "end", inner - 86 - vw - 30);
    y += rowH;
  }
  txt(L("Fait avec CozyMoney"), W / 2, H - 56, `500 26px ${body}`, muted, "center");
  return cv;
}
async function yrShare() {
  const cv = await yrCanvas(); if (!cv) return;
  const name = "cozymoney-" + yrY + ".png", title = L("Votre année en résumé") + " " + yrY;
  if (NATIVE) {
    const fs = NP("Filesystem"), sh = NP("Share");
    if (fs && sh) { try { const r = await fs.writeFile({path: "partage/" + name, data: cv.toDataURL("image/png").split(",")[1], directory: "CACHE", recursive: true}); await sh.share({title, files: [r.uri], dialogTitle: L("Partager l'image")}); } catch (e) {} return; }
  }
  const blob = await new Promise(r => cv.toBlob(r, "image/png")); if (!blob) return toast(L("L'enregistrement de fichier n'est pas disponible dans cette vue."));
  try {
    const file = new File([blob], name, {type: "image/png"});
    if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title}); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  try {
    const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); toast(L("Image enregistrée sur l'appareil"));
  } catch (e) { toast(L("L'enregistrement de fichier n'est pas disponible dans cette vue.")); }
}
TITLES.annee = L("Votre année en résumé"); PARENT.annee = "stats";
