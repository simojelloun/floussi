"use strict";
/* ================= utilitaires ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => ymd(new Date());
/* heure facultative d'une opération (« 14:32 ») ; les anciennes opérations n'en ont pas */
const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const okHM = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || "");
const txCmp = (a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || "");
/* en espagnol, Intl ne groupe pas les milliers à 4 chiffres (« 1234,56 ») : on force le séparateur pour que les montants restent alignés */
const GRP = LANG === "es" ? "always" : true;
const NF = new Intl.NumberFormat(LOCALE, {minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: GRP});
const NF4 = new Intl.NumberFormat(LOCALE, {minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: GRP});
function parseNum(s) { const v = parseFloat(String(s).replace(/[\s  ]/g, "").replace(",", ".")); return isFinite(v) ? v : NaN; }
/* calculette : un montant peut s'écrire « 12,50 + 8 × 3 » ; renvoie des centimes (NaN si le calcul est impossible).
   Sans opération (ou avec un simple signe devant), c'est la lecture habituelle d'un montant. */
const CALC_OPS = /[+\-−*×xX\/÷:]/;
function calcExpr(s) {
  const raw = String(s || "").replace(/[\s  ]/g, "");
  if (!CALC_OPS.test(raw.replace(/^[+\-−]/, ""))) return parseLoose(raw);
  const toks = (raw.replace(/−/g, "-").replace(/[×xX]/g, "*").replace(/[÷:]/g, "/").match(/\d[\d.,]*|[.,]\d+|[+\-*\/]/g) || []);
  while (toks.length && /^[+\-*\/]$/.test(toks[toks.length - 1])) toks.pop(); /* « 12 + » : on calcule « 12 » */
  let i = 0;
  const num = () => { const t = toks[i]; if (t == null) return NaN;
    if (t === "-" || t === "+") { i++; const v = num(); return t === "-" ? -v : v; }
    if (/[*\/]/.test(t)) return NaN; i++; return parseLoose(t) / 100; };
  const term = () => { let v = num(); while (toks[i] === "*" || toks[i] === "/") { const o = toks[i++], w = num(); v = o === "*" ? v * w : w === 0 ? NaN : v / w; } return v; };
  let v = term(); while (toks[i] === "+" || toks[i] === "-") { const o = toks[i++], w = term(); v = o === "+" ? v + w : v - w; }
  return i === toks.length && isFinite(v) ? Math.round(v * 100) : NaN;
}
const isCalc = s => CALC_OPS.test(String(s || "").trim().replace(/^[+\-−]/, ""));
const parseAmt = s => calcExpr(s);
const plain = c => (c / 100).toFixed(2).replace(".", DEC);
const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + "-" + pad(d.getMonth() + 1); };
const monthName = (ym, short) => { const [y, m] = ym.split("-").map(Number); return new Intl.DateTimeFormat(LOCALE, short ? {month: "short"} : {month: "long", year: "numeric"}).format(new Date(y, m - 1, 1)); };
const dayName = s => { const [y, m, d] = s.split("-").map(Number); return new Intl.DateTimeFormat(LOCALE, {weekday: "long", day: "numeric", month: "long"}).format(new Date(y, m - 1, d)); };
const longDate = s => { const [y, m, d] = s.split("-").map(Number); return new Intl.DateTimeFormat(LOCALE, {day: "numeric", month: "long", year: "numeric"}).format(new Date(y, m - 1, d)); };
const lastDay = ym => { const [y, m] = ym.split("-").map(Number); return ym + "-" + pad(new Date(y, m, 0).getDate()); };
/* période en court, dans la langue de l'appli : « 1–31 déc. 2026 » */
const rangeShort = (a, b) => { const d = s => { const [y, m, j] = s.split("-").map(Number); return new Date(y, m - 1, j); };
  try { return new Intl.DateTimeFormat(LOCALE, {day: "numeric", month: "short", year: "numeric"}).formatRange(d(a), d(b)); } catch (e) { return dm(a) + " – " + dm(b); } };
const dm = s => s.slice(8) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4);
const nextDay = s => { const [y, m, d] = s.split("-").map(Number); return ymd(new Date(y, m - 1, d + 1)); };
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const plur = (n, one, many) => n + " " + (n > 1 ? many : one);
