"use strict";
/* ================= habitudes : l'IA des prévisions =================
   Apprentissage automatique, entièrement sur l'appareil : aucune donnée n'est envoyée. Le modèle apprend, pour chaque devise :
   1. les opérations régulières que l'utilisateur n'a pas déclarées récurrentes (salaire, loyer, abonnement) ;
   2. les dépenses du quotidien, jour par jour, avec cinq modèles : rythme du mois et du trimestre écoulés, mêmes jours des mois passés, régression
      sur le calendrier (jour de semaine, moment du mois, ramadan, fêtes, rentrée, fin d'année, tendance), même période l'an dernier.
   Chaque modèle est rejoué sur le passé (on lui cache la suite, puis on compare) : le plus juste pèse le plus lourd, et les écarts
   mesurés donnent la fourchette affichée. Les achats exceptionnels sont laissés de côté. Rien n'est inventé sans assez de recul. */
const HB_MIN_DAYS = 45, HB_MIN_OPS = 20, HB_MAX = 730, HB_HALF = 120, HB_TESTS = 26;
const hbN = s => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const hbD = n => new Date(n * 864e5).toISOString().slice(0, 10);
const hbMed = l => { const s = l.slice().sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };
const hbQ = (l, q) => { const s = l.slice().sort((a, b) => a - b), i = (s.length - 1) * q, k = Math.floor(i); return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (i - k); };

/* ---------- calendrier : ce qui distingue un jour d'un autre ---------- */
let hbHijF = null; const hbHijM = new Map();
function hbHijri(n) {
  if (hbHijM.has(n)) return hbHijM.get(n);
  let v = 0;
  try {
    hbHijF = hbHijF || new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {day: "numeric", month: "numeric", timeZone: "UTC"});
    const p = hbHijF.formatToParts(new Date(n * 864e5)); v = +p.find(x => x.type === "month").value * 100 + +p.find(x => x.type === "day").value || 0;
  } catch (e) {}
  hbHijM.set(n, v); return v;
}
/* périodes de l'année dont l'effet s'apprend ; sans exemple dans le passé, leur effet reste nul */
const HB_SEASONS = [
  ["ramadan", (h) => h >= 901 && h <= 920],
  ["fitr", (h) => h >= 921 && h <= 1003],
  ["adha", (h) => h >= 1201 && h <= 1211],
  ["rentree", (h, m, d) => (m === 8 && d >= 25) || (m === 9 && d <= 20)],
  ["finan", (h, m, d) => m === 12 && d >= 15]
];
const HB_S0 = 12, HB_P = HB_S0 + HB_SEASONS.length + 1;
const hbRowM = new Map();
function hbRow(n) {
  let r = hbRowM.get(n); if (r) return r;
  const dt = new Date(n * 864e5), w = dt.getUTCDay(), d = dt.getUTCDate(), m = dt.getUTCMonth() + 1, h = hbHijri(n);
  r = new Float64Array(HB_P); r[0] = 1; if (w) r[w] = 1;
  const b = Math.min(5, Math.floor((d - 1) / 5)); if (b) r[6 + b] = 1;
  HB_SEASONS.forEach((s, i) => { if (s[1](h, m, d)) r[HB_S0 + i] = 1; });
  hbRowM.set(n, r); return r;
}

/* ---------- les modèles : dépenses prévues pour les jours o … o+h-1, en ne connaissant que les jours avant o ---------- */
/* s = {t0, y: dépense par jour, ok: 1 si le jour est renseigné} */
function hbMean(s, o, len) { let a = 0, n = 0; for (let i = Math.max(0, o - s.t0 - len); i < o - s.t0; i++) if (s.ok[i]) { a += s.y[i]; n++; } return n ? a / n : null; }
function hbRidge(s, o) {
  const N = o - s.t0, p = HB_P, A = Array.from({length: p}, () => new Float64Array(p)), b = new Float64Array(p), mean = hbMean(s, o, HB_MAX) || 1;
  for (let i = 0; i < N; i++) {
    if (!s.ok[i]) continue;
    const x = hbRow(s.t0 + i), w = Math.pow(.5, (N - i) / HB_HALF), y = s.y[i] / mean, tr = (i - N) / 365;
    for (let j = 0; j < p; j++) { const xj = j === p - 1 ? tr : x[j]; if (!xj) continue; b[j] += w * xj * y; for (let k = 0; k <= j; k++) { const xk = k === p - 1 ? tr : x[k]; if (xk) A[j][k] += w * xj * xk; } }
  }
  /* pénalité : un effet n'est retenu que si assez de jours le confirment. Les fêtes, rares, sont moins freinées. */
  for (let j = 0; j < p; j++) { A[j][j] += j === 0 ? 1e-6 : j === p - 1 ? 20 : j >= HB_S0 ? 1.5 : 6; for (let k = 0; k < j; k++) A[k][j] = A[j][k]; }
  for (let j = 0; j < p; j++) { /* Cholesky */
    for (let k = 0; k <= j; k++) { let v = A[j][k]; for (let q = 0; q < k; q++) v -= A[j][q] * A[k][q]; A[j][k] = j === k ? Math.sqrt(Math.max(v, 1e-9)) : v / A[k][k]; }
  }
  for (let j = 0; j < p; j++) { for (let k = 0; k < j; k++) b[j] -= A[j][k] * b[k]; b[j] /= A[j][j]; }
  for (let j = p - 1; j >= 0; j--) { for (let k = j + 1; k < p; k++) b[j] -= A[k][j] * b[k]; b[j] /= A[j][j]; }
  return b.map(v => v * mean);
}
function hbModels(s, o, h) {
  const out = [], N = o - s.t0, b = hbRidge(s, o), rep = f => Array.from({length: h}, (_, i) => Math.max(0, f(o + i) + fx(o + i)));
  /* l'effet du ramadan, des fêtes… appris par la régression sert aussi aux autres modèles, qui travaillent sur des jours « ordinaires » */
  const fx = n => { const x = hbRow(n); let v = 0; for (let j = 0; j < HB_SEASONS.length; j++) if (x[HB_S0 + j]) v += b[HB_S0 + j]; return v; };
  const z = {t0: s.t0, ok: s.ok, y: Float64Array.from(s.y.subarray(0, N), (y, i) => y - fx(s.t0 + i))}, m28 = hbMean(z, o, 28), m90 = hbMean(z, o, 91);
  out.push(m28 == null ? null : rep(() => m28), m90 == null ? null : rep(() => m90));
  /* mêmes jours des mois passés (lissés sur trois jours) */
  out.push(N < 60 ? null : rep(n => {
    const [y, m, d] = hbD(n).split("-").map(Number); let a = 0, c = 0;
    for (let k = 1; k <= 6; k++) { const last = new Date(Date.UTC(y, m - k, 0)).getUTCDate(), q = Math.round(Date.UTC(y, m - 1 - k, Math.min(d, last)) / 864e5);
      for (let u = -1; u <= 1; u++) { const i = q + u - s.t0; if (i >= 0 && i < N && s.ok[i]) { a += z.y[i]; c++; } } }
    return c ? a / c : m90 || 0;
  }));
  out.push(rep(n => { const x = hbRow(n); let v = 0; for (let j = 0; j < HB_S0; j++) v += x[j] * b[j]; return v; }));
  /* même période l'an dernier, ramenée au niveau de dépense actuel */
  let ly = null;
  if (N >= 364 + 60) { const past = hbMean(z, o - 364, 91), win = hbMean(z, o - 364 + h, h); if (past > 0 && win != null) ly = (m90 || 0) * Math.min(2, Math.max(.5, win / past)); }
  out.push(ly == null ? null : rep(() => ly));
  out.coef = b; return out;
}
const hbSum = l => l.reduce((a, b) => a + b, 0);
const hbMix = (vals, w) => { let a = 0, t = 0; vals.forEach((v, i) => { if (v != null) { a += v * w[i]; t += w[i]; } }); return t ? a / t : 0; };
/* poids : l'inverse de l'erreur au carré, tempéré par un a priori (avec peu d'essais, un modèle peut gagner par chance) */
const HB_PRIOR = [.5, 1, .7, 1.5, .4];
const hbWeights = tests => { const m = HB_PRIOR.map((_, i) => { const e = tests.filter(t => t.v[i] != null).map(t => Math.abs(t.real - t.v[i])); return e.length < 3 ? null : hbSum(e) / e.length; }), ok = m.filter(x => x != null), ref = ok.length ? Math.min(...ok) || 1 : 1;
  return HB_PRIOR.map((p, i) => p * (m[i] == null ? (ok.length ? .3 : 1) : (ref / (m[i] || ref)) ** 4)); };

/* prévision des dépenses du quotidien pour les h jours qui suivent la fin de la série */
function hbPredict(s, h) {
  const T = s.t0 + s.y.length, tests = [];
  /* le passé rejoué, de semaine en semaine */
  for (let k = HB_TESTS - 1; k >= 0; k--) {
    const o = T - h - 7 * k; if (o - s.t0 < 30) continue;
    const i0 = o - s.t0; let gap = false; for (let i = i0; i < i0 + h; i++) if (!s.ok[i]) gap = true; if (gap) continue;
    const v = hbModels(s, o, h).map(m => m && hbSum(m)), real = hbSum(s.y.slice(i0, i0 + h));
    /* à cette date, on ne connaissait que les essais déjà terminés */
    const known = tests.filter(t => t.o + h <= o);
    tests.push({o, v, real, pred: hbMix(v, hbWeights(known))});
  }
  const w = hbWeights(tests), ms = hbModels(s, T, h), days = Array.from({length: h}, (_, i) => hbMix(ms.map(m => m && m[i]), w)), pred = hbSum(days);
  const err = tests.map(t => t.real - t.pred), n = s.y.length, mu = hbSum(Array.from(s.y)) / n, sd = Math.sqrt(hbSum(Array.from(s.y, y => (y - mu) ** 2)) / n);
  const wide = 1.28 * sd * Math.sqrt(h), /* fourchette : 8 fois sur 10. Les essais se recouvrent : leurs écarts seuls la donneraient trop étroite */
    lo = -Math.max(wide, err.length >= 10 ? -hbQ(err, .1) : 0), hi = Math.max(wide, err.length >= 10 ? hbQ(err, .9) : 0);
  /* part de chaque période de l'année dans la prévision, si elle a déjà été vécue au moins une semaine */
  const fx = [];
  HB_SEASONS.forEach((x, i) => {
    let seen = 0, nb = 0; for (let k = 0; k < n; k++) if (s.ok[k] && hbRow(s.t0 + k)[HB_S0 + i]) seen++;
    for (let k = 0; k < h; k++) nb += hbRow(T + k)[HB_S0 + i];
    const v = ms.coef[HB_S0 + i] * nb; if (nb && seen >= 7 && Math.abs(v) >= .05 * pred) fx.push({k: x[0], v});
  });
  return {days, pred, lo: Math.max(0, pred + lo), hi: pred + hi, tests: tests.length, mae: err.length ? hbSum(err.map(Math.abs)) / err.length : null, real: err.length ? hbSum(tests.map(t => t.real)) / err.length : null, w, fx};
}

/* ---------- opérations régulières non déclarées ---------- */
const hbKey = t => { const n = norm(t.note).replace(/\d+/g, " ").replace(/\s+/g, " ").trim(); return t.t + "|" + t.acc + "|" + (n.length > 2 ? n : t.cat + "|" + t.amt); };
const hbNear = (a, b, r) => Math.abs(a - b) <= r * Math.max(a, b);
/* même dépense qu'une récurrence ou qu'une opération déjà prévue ? */
const hbSame = (t, r, tol) => t.t === r.t && acc(t.acc) && acc(r.acc) && acc(t.acc).cur === acc(r.acc).cur && hbNear(t.amt, r.amt, tol) && (t.note && r.note ? norm(t.note) === norm(r.note) : t.cat === r.cat);
function hbRegular(ops, t0) {
  const g = new Map(), out = [];
  for (const t of ops) { const k = hbKey(t); if (g.has(k)) g.get(k).push(t); else g.set(k, [t]); }
  for (const l of g.values()) {
    if (l.length < 3) continue;
    l.sort((a, b) => a.date.localeCompare(b.date));
    const last = l.slice(-4), n = last.map(t => hbN(t.date)), gaps = n.slice(1).map((v, i) => v - n[i]);
    if (gaps.some(x => x < 24 || x > 38) || t0 - n[n.length - 1] > 45) continue;
    const amt = hbMed(last.map(t => t.amt)); if (last.some(t => !hbNear(t.amt, amt, .25))) continue;
    out.push({ops: l, last: l[l.length - 1], amt: Math.round(amt), day: Math.round(hbMed(last.map(t => +t.date.slice(8))))});
  }
  return out;
}
/* date suivante : le jour habituel du mois, au plus près de 30 jours après la dernière fois */
function hbNext(n, day) {
  const [y, m] = hbD(n).split("-").map(Number); let best = null;
  for (let k = 0; k <= 2; k++) { const last = new Date(Date.UTC(y, m + k, 0)).getUTCDate(), q = Math.round(Date.UTC(y, m - 1 + k, Math.min(day, last)) / 864e5); if (q > n + 14 && (best == null || Math.abs(q - n - 30) < Math.abs(best - n - 30))) best = q; }
  return best;
}

/* ---------- tout ensemble ----------
   hz : date de fin ; ev : ce qui est déjà prévu, ou déjà payé avec une date à venir ([{date, x}]).
   Renvoie {regs: [{date, x}] opérations régulières reconnues, cur: {devise: prévision du quotidien}, wait: jours de recul manquants} */
let hbMemo = null;
function habits(hz, ev) {
  const t = today(), all = allTx(); let sig = t + "|" + hz + "|" + all.length + "|" + S.meta.recurring.length;
  let a = 0; for (const x of all) a = (a * 31 + x.amt + x.date.charCodeAt(9) + x.date.charCodeAt(6) * 7 + (x.cat || "").length + (x.acc || "").charCodeAt(2)) % 2147483647;
  for (const e of ev) a = (a * 31 + e.x.amt + e.date.charCodeAt(9)) % 2147483647;
  sig += "|" + a; if (hbMemo && hbMemo.sig === sig && hbMemo.S === S) return hbMemo.res;
  const res = hbCompute(hz, ev, all, hbN(t)); hbMemo = {sig, S, res}; return res;
}
function hbCompute(hz, ev, all, t0) {
  const T = t0 + 1, h = hbN(hz) - t0, res = {regs: [], cur: {}, wait: 0}; if (h < 1) return res;
  const past = all.filter(x => hbN(x.date) <= t0), days = new Set(past.map(x => hbN(x.date)));
  const base0 = past.filter(x => (x.t === "dep" || x.t === "rev") && !x.rec && acc(x.acc) && !S.meta.recurring.some(r => hbSame(x, r, .25)));
  /* 1. opérations régulières : prévues à leur date, sauf si l'utilisateur les a déjà prévues */
  const regs = hbRegular(base0, t0), used = new Set(regs.flatMap(r => r.ops.map(x => x.id)));
  for (const r of regs) {
    let d = hbNext(hbN(r.last.date), r.day);
    for (let i = 0; i < 3 && d != null && d <= t0 + h; i++, d = hbNext(d, r.day)) {
      if (d < t0 - 10) break; /* attendue depuis longtemps : sans doute arrêtée */
      const q = Math.max(d, T), x = {...r.last, id: "hb-" + r.last.id + "-" + i, amt: r.amt, date: hbD(q)}; delete x.tags; delete x.goal; delete x.grp;
      if (q <= t0 + h && !ev.some(e => hbSame(e.x, x, .25) && Math.abs(hbN(e.date) - d) <= 12)) res.regs.push({date: x.date, x, hab: true});
    }
  }
  /* 2. dépenses du quotidien, par devise */
  let wait = Infinity;
  for (const c of new Set(S.meta.accounts.map(x => x.cur))) {
    let l = base0.filter(x => x.t === "dep" && !used.has(x.id) && acc(x.acc).cur === c); if (!l.length) continue;
    const first = Math.max(Math.min(...l.map(x => hbN(x.date))), T - HB_MAX), n = T - first;
    /* achat exceptionnel : bien plus cher que d'ordinaire, et rare (les courses de la semaine sont chères à côté des cafés, mais reviennent) */
    const am = l.map(x => x.amt), q1 = hbQ(am, .25), q3 = hbQ(am, .75), cap = Math.max(q3 + 6 * (q3 - q1), 8 * hbMed(am));
    const usual = v => v <= cap || am.filter(y => y >= v / 2).length > Math.max(1, n / 60); l = l.filter(x => usual(x.amt)); if (!l.length) continue;
    if (n < HB_MIN_DAYS || l.length < HB_MIN_OPS) { wait = Math.min(wait, Math.max(1, HB_MIN_DAYS - n)); continue; }
    const s = {t0: first, y: new Float64Array(n), ok: new Uint8Array(n).fill(1)};
    for (const x of l) { const i = hbN(x.date) - first; if (i >= 0) s.y[i] += x.amt; }
    /* trois semaines sans la moindre opération : l'appli n'était pas utilisée, ce n'est pas une période sans dépense */
    for (let i = 0; i < n;) { let j = i; while (j < n && !days.has(first + j)) j++; if (j - i >= 21) s.ok.fill(0, i, j); i = Math.max(j, i) + 1; }
    const p = hbPredict(s, h), cat90 = {}, acc90 = {}; let tot = 0;
    for (const x of l) if (hbN(x.date) >= T - 91) { const k = topOf(x.cat); cat90[k] = (cat90[k] || 0) + x.amt; acc90[x.acc] = (acc90[x.acc] || 0) + x.amt; tot += x.amt; }
    if (!tot) continue;
    /* une dépense ordinaire déjà prévue fait partie du quotidien de sa catégorie : ne pas la compter deux fois */
    const plan = {}; for (const e of ev) if (e.x.t === "dep" && !e.rec && acc(e.x.acc) && acc(e.x.acc).cur === c && usual(e.x.amt)) { const k = topOf(e.x.cat); plan[k] = (plan[k] || 0) + e.x.amt; }
    const cs = Object.entries(cat90).map(([k, v]) => ({k, v: Math.max(0, p.pred * v / tot - (plan[k] || 0))})).sort((x, y) => y.v - x.v), net = hbSum(cs.map(x => x.v)), cut = p.pred - net, f = p.pred ? net / p.pred : 0;
    res.cur[c] = {exp: Math.round(net), lo: Math.round(Math.max(0, p.lo - cut)), hi: Math.round(p.hi - cut), days: p.days.map(v => v * f), cats: cs.filter(x => x.v > 0), acc: Object.fromEntries(Object.entries(acc90).map(([k, v]) => [k, v / tot])), tests: p.tests, mae: p.mae, real: p.real, fx: p.fx, w: p.w, n};
  }
  if (!Object.keys(res.cur).length && wait < Infinity) res.wait = wait;
  return res;
}
