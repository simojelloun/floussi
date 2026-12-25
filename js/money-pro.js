"use strict";
/* ================= import depuis Money Pro (iBear) =================
   Money Pro › Rapports › Transactions › entonnoir › CSV. Tout est lu sur l'appareil. L'export ne ressemble pas à un relevé bancaire :
   - toujours les mêmes colonnes, dans le même ordre, mais leurs titres et les types d'opération suivent la langue de Money Pro ;
     on reconnaît donc le fichier à la forme de ses colonnes, pas à ses titres ;
   - les montants n'ont pas de signe : c'est le type qui dit s'il s'agit d'une dépense ou d'un revenu. Pour un type inconnu,
     le solde du compte après l'opération donne la réponse ;
   - un virement tient sur une seule ligne (compte et montant de départ, compte et montant d'arrivée) ;
   - la devise n'apparaît que par son symbole, collé au montant (« HK$2,131.64 ») ;
   - un long historique est découpé en fichiers de 1 000 lignes : on peut en choisir plusieurs d'un coup. */
const MP = {date: 0, amt: 1, acc: 2, recv: 3, to: 4, bal: 5, cat: 6, note: 7, type: 8, agent: 9, cls: 11};
/* types d'opération, sans accents (voir norm) ; le solde d'ouverture et l'ajustement passent avant, car « solde d'ouverture » ne dit pas un sens */
const MP_TYPES = [["open", /open|ouvert|initial|apertur|inicial|eroffn|anfang|افتتاح/], ["adj", /adjust|ajust|regularis|anpass|rettific|تسوية|تعديل/],
  ["dep", /expense|depense|gasto|ausgab|spesa|uscit|despesa|uitgav|مصروف|نفق/], ["rev", /income|revenu|recette|ingreso|einnahm|einkomm|entrat|receita|inkomst|دخل|يراد/]];
/* symboles sans ambiguïté ; les autres ($, kr, ¥…) sont demandés */
const MP_SYM = {"€": "EUR", "£": "GBP", "US$": "USD", "$US": "USD", "HK$": "HKD", "CA$": "CAD", "$CA": "CAD", "C$": "CAD", "A$": "AUD", "$AU": "AUD", "AU$": "AUD", "NZ$": "NZD", "S$": "SGD", "MX$": "MXN", "R$": "BRL",
  "DH": "MAD", "DHS": "MAD", "د.م.": "MAD", "د.م": "MAD", "د.ت.": "TND", "د.ت": "TND", "DT": "TND", "د.ج.": "DZD", "د.ج": "DZD", "DA": "DZD", "ر.س.": "SAR", "ر.س": "SAR", "د.إ.": "AED", "د.إ": "AED", "ج.م.": "EGP", "ج.م": "EGP",
  "CN¥": "CNY", "JP¥": "JPY", "₹": "INR", "฿": "THB", "₺": "TRY", "₽": "RUB", "₩": "KRW", "₫": "VND", "₴": "UAH", "₪": "ILS", "₱": "PHP", "₦": "NGN", "ZŁ": "PLN", "KČ": "CZK", "FT": "HUF", "FR.": "CHF", "CFA": "XOF", "F CFA": "XOF", "FCFA": "XOF"};
const MP_GUESS = {"$": ["USD", "CAD", "AUD", "MXN"], "¥": ["JPY", "CNY"], "KR": ["SEK", "NOK", "DKK"], "FR": ["CHF"], "": []};

/* chiffres arabes en chiffres européens, marques de sens d'écriture et espaces spéciaux retirés */
const mpClean = s => String(s ?? "").replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0)
  .replace(/٫/g, ".").replace(/٬/g, ",").replace(/[\u00a0\u202f\u2009]/g, " ").trim();
/* « -HK$2,131.64 » → {num: "2,131.64", neg: true, sym: "HK$"} ; null si la cellule ne contient pas de nombre */
function mpMoney(s) {
  s = mpClean(s); const m = s.match(/\d(?:[\d.,'’ ]*\d)?/); if (!m) return null;
  const rest = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
  return {num: m[0], neg: /[-−–(]/.test(rest), sym: rest.replace(/[-−–()+]/g, "").trim().toUpperCase()};
}
/* séparateur décimal, lu sur tous les montants du fichier : « 12,500 » seul ne dit pas s'il s'agit de douze ou de douze mille */
function mpDecimal(cells) {
  let dot = 0, com = 0;
  for (const {num: n} of cells) {
    const m = n.match(/([.,])(\d+)$/); if (!m) continue;
    if (m[2].length < 3 || /[.,]/.test(n.slice(0, m.index).replaceAll(m[1], ""))) m[1] === "." ? dot++ : com++;
  }
  if (dot || com) return com > dot ? "," : ".";
  /* toujours trois chiffres : des milliers, sauf pour les devises à trois décimales (dinar tunisien, koweïtien…) */
  const k = cells.find(m => /[.,]\d{3}$/.test(m.num) && curDigits(MP_SYM[m.sym] || (WORLD_CUR.includes(m.sym) ? m.sym : "EUR")) === 3);
  return k ? k.num.slice(-4, -3) : "";
}
const mpCents = (m, dec) => Math.round(parseFloat(m.num.replace(dec === "," ? /[^\d,]/g : dec ? /[^\d.]/g : /\D/g, "").replace(",", ".")) * 100);
/* mois écrits en lettres, dans les langues les plus courantes de Money Pro */
let mpMonths = null;
function mpMonth(w) {
  if (!mpMonths) {
    mpMonths = new Map();
    for (const l of ["en", "fr", "es", "ar", "ar-MA", "de", "it", "pt", "nl"]) for (const month of ["long", "short"]) for (let i = 0; i < 12; i++) {
      const k = norm(new Intl.DateTimeFormat(l, {month}).format(new Date(2026, i, 15))).replace(/\./g, ""); if (!mpMonths.has(k)) mpMonths.set(k, i + 1);
    }
  }
  return mpMonths.get(w) || 0;
}
/* date et heure d'une ligne ; `mdy` : le mois est écrit avant le jour. Renvoie {date, time, hms} ou null. */
function mpDate(s, mdy) {
  s = mpClean(s); let h = "";
  const t = s.match(/(\d{1,2})[:h](\d{2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|ص|م)?\s*$/i);
  if (t) {
    let H = +t[1]; const x = norm(t[4]);
    if (/^p|م/.test(x) && H < 12) H += 12; else if (/^a|ص/.test(x) && H === 12) H = 0;
    if (H < 24 && +t[2] < 60) h = pad(H) + ":" + t[2] + ":" + (t[3] || "00"); s = s.slice(0, t.index);
  }
  let date = parseDate(s, mdy);
  if (!date) {
    const w = norm(s).match(/[^\s\d.,]+/g) || [], mo = w.map(mpMonth).find(Boolean), y = s.match(/\d{4}/), d = s.replace(/\d{4}/, "").match(/\d{1,2}/);
    if (mo && y && d) date = parseDate(y[0] + "-" + mo + "-" + d[0]);
  }
  return date ? {date, time: h.slice(0, 5), hms: h} : null;
}
/* le mois est-il écrit avant le jour ? Un nombre supérieur à 12 tranche ; sinon, on garde la lecture où les lignes se suivent le mieux */
function mpMdy(rows) {
  let a = false, b = false;
  for (const r of rows) { const m = mpClean(r[MP.date]).match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/); if (m) { if (+m[1] > 12) a = true; if (+m[2] > 12) b = true; } }
  if (a || b) return b && !a;
  const breaks = mdy => { let up = 0, down = 0, p = ""; for (const r of rows) { const d = mpDate(r[MP.date], mdy); if (!d) continue; if (p && d.date > p) up++; if (p && d.date < p) down++; p = d.date; } return Math.min(up, down); };
  return breaks(true) < breaks(false);
}
/* la forme du fichier : date, montant, compte, puis montant reçu et compte d'arrivée remplis ou vides ensemble, solde, et un type */
function mpRow(r) {
  const c = k => mpClean(r[MP[k]]), num = x => { const m = mpMoney(x); return !!m && m.sym.length < 8; };
  return r.length >= 9 && !!(mpDate(c("date")) || mpDate(c("date"), true)) && !!c("acc") && !!c("type") && !/\d/.test(c("type"))
    && (!c("amt") || num(c("amt"))) && (!c("bal") || num(c("bal"))) && (num(c("amt")) || num(c("bal")));
}
/* Le fichier ramené à ses titres de colonnes et à ses lignes (un titre de rapport ou une période peuvent les précéder) ; null si ce n'est pas un export de Money Pro. */
function mpTable(rows) {
  if (!rows) return null;
  const h = rows.findIndex((r, i) => i < 15 && r.length >= 9 && !mpRow(r) && rows[i + 1] && mpRow(rows[i + 1])); if (h < 0) return null;
  const body = rows.slice(h + 1, h + 61);
  return body.filter(mpRow).length >= body.length * .7 ? rows.slice(h) : null;
}
const isMoneyPro = rows => !!mpTable(rows);
const mpAccName = s => { s = mpClean(s); return /^\([^()]*\)$/.test(s) ? s.slice(1, -1).trim() : s; };

/* Lit un ou plusieurs exports : opérations dans l'ordre, et pour chaque compte son symbole, son solde de départ et l'écart
   éventuel (off) entre le solde recalculé et celui que Money Pro affiche. */
function mpRead(files) {
  /* la même ligne dans deux fichiers est comptée une fois ; deux lignes identiques d'un même fichier sont deux vraies opérations */
  const seen = new Set(), body = [];
  for (const rows of files.map(f => mpTable(f) || f)) {
    let own = rows.slice(1); const keys = own.map(r => r.join("\u0001"));
    own = own.filter((r, i) => !seen.has(keys[i])); keys.forEach(k => seen.add(k)); body.push(own);
  }
  const mdy = mpMdy(body.flat()), dec = mpDecimal(body.flat().flatMap(r => [r[MP.amt], r[MP.recv], r[MP.bal]]).map(mpMoney).filter(Boolean));
  const val = s => { const m = mpMoney(s); return m ? {v: mpCents(m, dec), neg: m.neg, sym: m.sym} : null; };
  let bad = 0; const lines = [];
  for (const own of body) {
    const L0 = own.map(r => ({r, d: mpDate(r[MP.date], mdy)})).filter(x => x.d || (bad++, false)).map(x => ({r: x.r, ...x.d, k: x.d.date + x.d.hms}));
    if (L0.length > 1 && L0[0].k > L0[L0.length - 1].k) L0.reverse(); /* du plus récent au plus ancien */
    lines.push(...L0);
  }
  lines.sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : 0);
  const accs = new Map(), ops = [];
  const at = n => { if (!accs.has(n)) accs.set(n, {name: n, syms: {}, init: 0, run: 0, known: false, off: 0, n: 0}); return accs.get(n); };
  const sym = (a, m) => { if (m) a.syms[m.sym] = (a.syms[m.sym] || 0) + 1; };
  for (const {r, date, time} of lines) {
    const g = k => mpClean(r[MP[k]]), name = mpAccName(g("acc")), to = mpAccName(g("to")), m = val(g("amt")), b = val(g("bal")), ty = norm(g("type"));
    if (!name || (!m && !b)) { bad++; continue; }
    const amt = m ? m.v : 0, bal = b ? (b.neg ? -b.v : b.v) : null;
    let t = to ? "vir" : (MP_TYPES.find(x => x[1].test(ty)) || [""])[0], v = amt; const adj = t === "adj";
    if (t === "vir" && (!amt || to === name)) { bad++; continue; }
    const a = accs.get(name), delta = bal == null || !a || !a.known ? null : bal - a.run;
    if (t === "adj" || !t) {
      if (delta == null && t === "adj" && bal != null) t = "open"; /* première ligne connue du compte : elle fixe son solde de départ */
      else if (!delta || (!t && Math.abs(delta) !== amt)) { if (!t || bal == null) bad++; continue; }
      else { t = delta > 0 ? "rev" : "dep"; v = Math.abs(delta); }
    }
    if (t === "open" && bal == null) { bad++; continue; }
    if (t !== "open" && !v) { bad++; continue; }
    const A = at(name); sym(A, m && amt ? m : b || m);
    const eff = t === "rev" ? v : t === "open" ? 0 : -v; A.run += eff;
    if (bal != null) {
      if (!A.known || t === "open") { A.init += bal - A.run; A.run = bal; A.known = true; } /* solde avant la première ligne : c'est le solde de départ */
      A.off = bal - A.run;
    }
    if (t === "open") continue;
    A.n++;
    const o = {t, date, time, amt: v, acc: name, cat: g("cat"), note: [g("agent"), g("note")].filter((x, i, l) => x && l.indexOf(x) === i).join(" · "), cls: g("cls"), adj};
    if (t === "vir") { const R = val(g("recv")), B = at(to); o.to = to; o.recv = R && R.v ? R.v : null; sym(B, R); B.run += o.recv ?? v; B.n++; }
    ops.push(o);
  }
  const list = [...accs.values()];
  list.forEach(a => { a.sym = Object.keys(a.syms).sort((x, y) => a.syms[y] - a.syms[x])[0] ?? ""; });
  return {ops, accs: list, bad};
}

/* ---------- choix de l'utilisateur ---------- */
/* devise d'un symbole : sûre (code ou symbole connu), sinon proposée et à confirmer */
function mpCur(s) {
  if (MP_SYM[s]) return {code: MP_SYM[s], sure: true};
  if (WORLD_CUR.includes(s)) return {code: s, sure: true};
  const l = MP_GUESS[s] || [], mine = S.meta.currencies.find(c => l.includes(c.code) || (s && norm(c.sym) === norm(s)));
  return {code: mine ? mine.code : l[0] || base(), sure: false};
}
function openMoneyPro(files) {
  const d = mpRead(files); if (!d.ops.length && !d.accs.length) return toast(L("Aucune opération lisible dans ce fichier Money Pro."));
  const cur = {}; [...new Set(d.accs.map(a => a.sym))].forEach(s => { cur[s] = mpCur(s); });
  impCtx = {mp: true, d, cur, to: {}, keep: true, catTo: {}}; d.accs.forEach((a, i) => { impCtx.to[i] = mpDefault(a); });
  /* catégories de Money Pro absentes du carnet : créées, sauf si l'utilisateur en choisit une des siennes */
  impCtx.cats = mpWith(() => [...new Set(d.ops.filter(o => o.t !== "vir" && o.cat).map(o => o.t + "|" + o.cat))].filter(k => !mpFindCat(k.slice(4), k.slice(0, 3), S.meta.categories)).sort((a, b) => a.slice(4).localeCompare(b.slice(4), LOCALE)));
  renderMoneyPro();
}
const mpCode = a => impCtx.cur[a.sym].code;
const mpSame = a => demo ? [] : S.meta.accounts.filter(x => x.cur === mpCode(a)); /* un compte garde sa devise */
const mpExact = a => mpSame(a).find(x => norm(x.name) === norm(a.name.slice(0, 40)));
/* même nom ; sinon le seul compte de même devise dont le nom contient celui de Money Pro ou y est contenu (« Visa » et « Carte Visa »),
   s'il ne porte pas déjà le nom d'un autre compte du fichier. Le résumé demande de vérifier ce rapprochement. */
function mpDefault(a) {
  const e = mpExact(a); if (e) return e.id;
  const n = norm(a.name), l = mpSame(a).filter(x => { const m = norm(x.name); return m.length > 2 && n.length > 2 && (m.includes(n) || n.includes(m)) && !impCtx.d.accs.some(b => norm(b.name.slice(0, 40)) === m); });
  return l.length === 1 ? l[0].id : "new";
}
/* catégorie existante pour un libellé « Parent: Enfant » de Money Pro, cherchée dans `list` */
function mpFindCat(label, kind, list) {
  const p = label.split(/\s*:\s*/).filter(Boolean), sub = p.slice(1).join(" - "), find = (name, parent) => list.find(c => c.kind === kind && (c.parent || "") === parent && norm(c.name) === norm(name));
  const top = p.length ? find(p[0], "") : null; return !top ? null : sub ? find(sub, top.id) || null : top;
}
/* Avec les données d'exemple, on prépare l'import dans un carnet neuf : l'exemple n'est jamais mélangé aux vraies données. */
function mpBlank() {
  const n = {}; impCtx.d.accs.forEach((a, i) => { if (impCtx.to[i] === "new") n[mpCode(a)] = (n[mpCode(a)] || 0) + a.n + 1; });
  const m = startMeta(Object.keys(n).sort((a, b) => n[b] - n[a])[0] || base()); m.accounts = [];
  return {meta: m, months: {}};
}
/* Prépare tout sans rien enregistrer : comptes, devises et catégories à créer, opérations, doublons. */
function mpPlan() {
  const {d, to} = impCtx, out = {accs: [], curs: [], cats: [], txs: [], dup: 0, skip: 0, noRate: [], from: "", till: ""}, id = {}, curOfAcc = {};
  d.accs.forEach((a, i) => {
    if (to[i] === "skip") return;
    if (to[i] !== "new") { id[a.name] = to[i]; curOfAcc[a.name] = acc(to[i]).cur; return; }
    const code = mpCode(a), n = S.meta.accounts.length + out.accs.length;
    if (!hasCur(code) && !out.curs.some(c => c.code === code)) { const r = fxRate(code, base()); if (!r) out.noRate.push(code); out.curs.push({...(DEF_CURS.find(c => c.code === code) || curInfo(code)), rate: r || 1, fix: 0}); }
    const x = {id: "a-" + uid() + i, name: a.name.slice(0, 40), cur: code, initial: a.init, color: COLORS[(n * 3) % COLORS.length][0]};
    out.accs.push(x); id[a.name] = x.id; curOfAcc[a.name] = code;
  });
  /* déjà présent : même jour, montant, compte et note, et la même heure si les deux en ont une (deux cafés le même jour restent deux opérations) */
  const key = t => [t.date, t.t, t.amt, t.acc, norm(t.note)].join("|"), have = new Map();
  keptTx().forEach(t => { const k = key(t); have.set(k, [...(have.get(k) || []), t.time || ""]); });
  const all = () => [...S.meta.categories, ...out.cats];
  const catFor = (label, kind) => {
    const p = label.split(/\s*:\s*/).filter(Boolean), sub = p.slice(1).join(" - "); if (!p.length) return (otherCat(kind) || cats(kind)[0] || {}).id || "";
    const mine = impCtx.catTo[kind + "|" + label]; if (mine && cat(mine) && cat(mine).kind === kind) return mine;
    const find = (name, parent) => all().find(c => c.kind === kind && (c.parent || "") === parent && norm(c.name) === norm(name));
    const make = (name, parent) => {
      const ic = ICONS.find(x => norm(L(x[1])) === norm(name)), up = parent && all().find(c => c.id === parent);
      const c = {id: (kind === "dep" ? "c-" : "r-") + uid() + out.cats.length, kind, name, parent, icon: ic ? ic[0] : "📦", color: up ? up.color : COLORS[all().length % COLORS.length][0]}; out.cats.push(c); return c;
    };
    const top = find(p[0], "") || make(p[0], ""); return sub ? (find(sub, top.id) || make(sub, top.id)).id : top.id;
  };
  d.ops.forEach((o, i) => {
    let t = o.t, a = o.acc, amt = o.amt, note = o.note;
    if (t === "vir" && !id[o.to] !== !id[o.acc]) { /* l'autre compte n'est pas importé : l'argent entre ou sort quand même */
      const other = id[o.acc] ? o.to : o.acc; if (id[o.to]) { t = "rev"; a = o.to; amt = o.recv ?? o.amt; } else t = "dep";
      note = [note, L("Virement") + " (" + other + ")"].filter(Boolean).join(" · ");
    }
    if (!id[a] || (t === "vir" && id[o.to] === id[o.acc])) { out.skip++; return; }
    const tx = {id: uid() + i, t, amt, acc: id[a], cat: "", date: o.date, note: note || (o.adj ? L("Ajustement de solde") : "")}; if (okHM(o.time)) tx.time = o.time;
    if (t === "vir") { tx.to = id[o.to]; const got = o.recv ?? conv(amt, curOfAcc[a], curOfAcc[o.to]); if (got !== amt || curOfAcc[a] !== curOfAcc[o.to]) tx.amtTo = got; }
    if ((have.get(key(tx)) || []).some(h => !h || !tx.time || h === tx.time)) { out.dup++; return; }
    if (t !== "vir") tx.cat = catFor(o.t === "vir" ? "" : o.cat, t);
    if (o.cls && isPro()) { const g = parseTags(o.cls); if (g.length) tx.tags = g; }
    out.txs.push(tx);
    if (!out.from || tx.date < out.from) out.from = tx.date; if (tx.date > out.till) out.till = tx.date;
  });
  /* une devise ou un compte de plus que la version gratuite ne le permet : on le dit avant, sans rien importer à moitié */
  out.over = isPro() ? "" : out.accs.length && S.meta.accounts.length + out.accs.length > FREE.acc ? "acc" : out.curs.length && S.meta.currencies.length + out.curs.length > FREE.cur ? "cur" : "";
  return out;
}
/* Ce que les opérations importées changent au solde d'aujourd'hui de chaque compte déjà présent (une opération datée dans le futur ne compte pas encore). */
function mpDelta(r) {
  const made = new Set(r.accs.map(a => a.id)), t0 = today(), d = {}, add = (id, v) => { if (!made.has(id)) d[id] = (d[id] || 0) + v; };
  for (const t of r.txs) { if (t.date > t0) continue; add(t.acc, isIn(t) ? t.amt : -t.amt); if (t.t === "vir") add(t.to, t.amtTo ?? t.amt); }
  return d;
}
/* calcule avec le carnet neuf si l'appli montre encore l'exemple, puis remet tout en place */
function mpWith(fn) {
  if (!demo) return fn();
  const was = S; try { S = mpBlank(); return fn(); } finally { S = was; }
}
const mpTry = () => mpWith(mpPlan);

/* ---------- fenêtre ---------- */
function mpSummary() {
  const r = mpTry(), {d} = impCtx, n = r.txs.length, off = d.accs.filter((a, i) => impCtx.to[i] === "new" && Math.abs(a.off) > 1).map(a => a.name);
  const extra = [r.accs.length ? plur(r.accs.length, L("compte à créer"), L("comptes à créer")) : "", r.cats.length ? plur(r.cats.length, L("catégorie à créer"), L("catégories à créer")) : "",
    r.dup ? plur(r.dup, L("doublon déjà présent ignoré"), L("doublons déjà présents ignorés")) : "", r.skip ? plur(r.skip, L("opération laissée de côté"), L("opérations laissées de côté")) : "", d.bad ? plur(d.bad, L("ligne illisible ignorée"), L("lignes illisibles ignorées")) : ""].filter(Boolean);
  const link = demo ? [] : d.accs.map((a, i) => [a, acc(impCtx.to[i])]).filter(([a, b]) => b && norm(b.name) !== norm(a.name.slice(0, 40)));
  const warn = [...link.map(([a, b]) => Lf("« {a} » de Money Pro ira dans votre compte « {b} ».", {a: a.name, b: b.name})),
    !demo && r.accs.length && S.meta.accounts.length ? Lf("Créé en plus de vos comptes : {n}. Si vous l'avez déjà sous un autre nom, choisissez-le dans la liste pour ne pas l'avoir en double.", {n: r.accs.map(a => a.name).join(", ")}) : "",
    off.length ? Lf("Le solde recalculé diffère de celui de Money Pro pour : {n}. Vérifiez que vous avez choisi tous les fichiers de l'export.", {n: off.join(", ")}) : "",
    r.noRate.length ? Lf("Cours à vérifier dans Réglages › Devises et cours après l'import : {n}.", {n: r.noRate.join(", ")}) : "",
    ...Object.entries(demo ? {} : mpDelta(r)).filter(x => x[1] || impCtx.keep).map(([id, v]) => { const a = acc(id), b = balance(a);
      return impCtx.keep || !v ? Lf("{n} : le solde reste {v}.", {n: a.name, v: fmt(b, a.cur)}) : Lf("{n} : le solde passera de {a} à {v}.", {n: a.name, a: fmt(b, a.cur), v: fmt(b + v, a.cur)}); }),
    r.over === "acc" ? L("La version gratuite garde 3 comptes au maximum. Pour les comptes en trop, choisissez « Ne pas importer » ou un compte existant.") : r.over === "cur" ? L("La version gratuite garde 2 devises au maximum. Choisissez « Ne pas importer » pour les comptes dans une autre devise.") : ""].filter(Boolean);
  return `<b>${n ? plur(n, L("opération prête à importer"), L("opérations prêtes à importer")) : L("Aucune opération à importer.")}</b>${n ? `<span>${esc(rangeShort(r.from, r.till))}</span>` : ""}${extra.length ? `<span>${esc(extra.join(", "))}.</span>` : ""}`
    + warn.map(w => `<span class="mp-warn">${esc(w)}</span>`).join("") + (r.over ? `<button type="button" class="btn ghost" data-act="pro" data-why="${r.over}">${L("Découvrir CozyMoney Premium")}</button>` : "");
}
const mpHasOld = () => !demo && Object.values(impCtx.to).some(v => v !== "new" && v !== "skip");
function renderMoneyPro(focus) {
  const {d, cur: cu, to} = impCtx, ask = Object.keys(cu).filter(s => !cu[s].sure);
  const curSel = (s, i) => `<label class="f"><span>${s ? esc(Lf("Montants en « {s} »", {s})) : L("Montants sans symbole")}</span><select id="mp-cur-${i}" data-s="${esc(s)}">${curOptsAll(cu[s].code)}</select></label>`;
  const accSel = (a, i) => `<label class="f"><span>${esc(a.name)}<small class="hint mp-acc">${plur(a.n, L("opération"), L("opérations"))} · ${L("solde")} ${fmtB(a.run, mpCode(a))}</small></span><select id="mp-acc-${i}"><option value="new" ${to[i] === "new" ? "selected" : ""}>${L("Créer ce compte")}</option>${accOpts(to[i], mpSame(a))}<option value="skip" ${to[i] === "skip" ? "selected" : ""}>${L("Ne pas importer")}</option></select></label>`;
  const catSel = (k, i) => { const kind = k.slice(0, 3), to = impCtx.catTo[k] || "new";
    return `<label class="f"><span>${esc(k.slice(4))}<small class="hint mp-acc">${kind === "dep" ? L("Dépense") : L("Revenu")}</small></span><select id="mp-cat-${i}"><option value="new" ${to === "new" ? "selected" : ""}>${L("Créer cette catégorie")}</option>${mpWith(() => catOpts(kind, to))}</select></label>`; };
  const nc = impCtx.cats.length;
  openSheet(head(L("Importer depuis Money Pro")) + `<form novalidate>
    ${ask.length ? `<fieldset class="boxed"><legend>${L("Devises")}</legend><p class="hint" style="margin:0">${L("Money Pro n'indique que le symbole. Vérifiez la devise.")}</p>${ask.map(s => curSel(s, Object.keys(cu).indexOf(s))).join("")}</fieldset>` : ""}
    <fieldset class="boxed"><legend>${L("Comptes")}</legend>${demo ? "" : `<p class="hint" style="margin:0">${L("Un compte créé reprend son solde de départ de Money Pro.")}</p>`}${d.accs.map(accSel).join("")}
      <div id="mp-keep-w" ${mpHasOld() ? "" : "hidden"}><label class="check"><input type="checkbox" id="mp-keep" ${impCtx.keep ? "checked" : ""} aria-describedby="mp-keep-h"><span>${L("Garder le solde actuel de mes comptes existants")}</span></label>
      <small class="hint" id="mp-keep-h">${L("Leur solde de départ est ajusté : l'historique importé s'ajoute sans changer ce que vous avez aujourd'hui. Décochez pour que les opérations importées modifient le solde.")}</small></div></fieldset>
    ${nc ? `<details class="boxed mp-cats" ${nc > 6 ? "" : "open"}><summary>${plur(nc, L("catégorie absente de CozyMoney"), L("catégories absentes de CozyMoney"))}</summary>
      <p class="hint" style="margin:0">${L("Elles seront créées. Pour ranger leurs opérations dans une de vos catégories, choisissez-la ici.")}</p>${impCtx.cats.map(catSel).join("")}</details>` : ""}
    <div id="mp-sum" class="boxed imp-prev" aria-live="polite">${mpSummary()}</div>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Annuler")}</button><button type="submit" class="btn">${L("Importer")}</button></div></form>`, doMoneyPro, focus || "#sheet-title");
}
/* un choix a changé : la devise change les comptes proposés, un compte ne change que le résumé */
function mpChange(el) {
  if (el.dataset.s != null) {
    impCtx.cur[el.dataset.s].code = el.value; impCtx.d.accs.forEach((a, i) => { if (a.sym === el.dataset.s) impCtx.to[i] = mpDefault(a); });
    const top = $("#sheet").scrollTop; renderMoneyPro("#" + el.id); $("#sheet").scrollTop = top; return;
  }
  if (el.id === "mp-keep") impCtx.keep = el.checked; else if (el.id.startsWith("mp-cat-")) impCtx.catTo[impCtx.cats[+el.id.slice(7)]] = el.value; else impCtx.to[+el.id.slice(7)] = el.value;
  $("#mp-keep-w").hidden = !mpHasOld(); $("#mp-sum").innerHTML = mpSummary();
}
function doMoneyPro() {
  const pre = mpTry();
  if (pre.over) return err(pre.over === "acc" ? L("Trop de comptes pour la version gratuite.") : L("Trop de devises pour la version gratuite."));
  if (!pre.txs.length && !pre.accs.length) return err(L("Aucune opération à importer."));
  const was = S, wasDemo = demo, snap = demo ? null : clone(S), wasCur = cur;
  if (demo) { S = mpBlank(); demo = false; }
  const r = mpPlan();
  S.meta.currencies.push(...r.curs); S.meta.accounts.push(...r.accs); S.meta.categories.push(...r.cats); r.txs.forEach(t => putTx(t));
  if (impCtx.keep && !wasDemo) for (const [id, v] of Object.entries(mpDelta(r))) acc(id).initial -= v; /* le solde d'aujourd'hui des comptes déjà là ne bouge pas */
  if (wasDemo) { cur = base(); month = today().slice(0, 7); setPreset("month"); statAccs = null; opAcc = ""; savePrefs(); setSync(col ? "cloud" : "local"); }
  touch(...docIds()); closeSheet();
  if (wasDemo && tab !== "accueil") { location.hash = "accueil"; route(); } else render();
  toastUndo(plur(r.txs.length, L("opération importée"), L("opérations importées")) + (r.dup ? ", " + plur(r.dup, L("doublon ignoré"), L("doublons ignorés")) : ""), () => {
    if (wasDemo) { S = {meta: startMeta(base()), months: Object.fromEntries(Object.keys(S.months).map(m => [m, {items: [], updatedAt: 0}]))}; }
    else { Object.keys(S.months).forEach(m => { if (!snap.months[m]) snap.months[m] = {items: [], updatedAt: 0}; }); S = snap; cur = wasCur; }
    touch(...docIds()); render(); announce(L("Import annulé"));
  });
}
/* fichiers choisis (bouton Money Pro ou import CSV ordinaire). Renvoie false si aucun n'est un export de Money Pro ;
   `explain` : dire alors pourquoi dans une fenêtre qui reste à l'écran, avec le début du fichier, plutôt que dans un message qui s'efface. */
let mpLast = null;
async function mpFiles(files, explain) {
  const all = [], raw = []; for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name, "en", {numeric: true}))) { const buf = await f.arrayBuffer(); raw.push({name: f.name, buf}); all.push(parseCSV(decodeText(buf))); }
  const ok = all.map(mpTable).filter(Boolean);
  if (!ok.length) { if (explain) mpNotRead(raw[0], all[0]); return false; }
  openMoneyPro(ok); if (ok.length < all.length) announce(L("Certains fichiers ne viennent pas de Money Pro : ils sont ignorés."));
  return true;
}
function mpNotRead(f, rows) {
  const b = new Uint8Array(f.buf.slice(0, 8)), sig = String.fromCharCode(...b), text = decodeText(f.buf.slice(0, 4000));
  const why = !b.length ? L("Ce fichier est vide.") : sig.startsWith("PK") ? L("C'est un fichier compressé (ZIP) ou un classeur Excel. Ouvrez-le d'abord, puis choisissez les fichiers CSV qu'il contient.")
    : sig.startsWith("%PDF") ? L("C'est un PDF. Dans Money Pro, touchez l'entonnoir et choisissez CSV avant d'exporter.") : /^\s*!(Type|Account|Option)/i.test(text) ? L("C'est un fichier QIF. Dans Money Pro, touchez l'entonnoir et choisissez CSV avant d'exporter.")
    : L("Ses colonnes ne sont pas celles d'un export des transactions de Money Pro.");
  const csvOk = !demo && rows && rows.length && rows[0].length > 1 && S.meta.accounts.length && !/^(PK|%PDF)/.test(sig); mpLast = csvOk ? rows : null;
  const lines = /^(PK|%PDF)/.test(sig) ? [] : text.split(/\r?\n|\r/).filter(l => l.trim()).slice(0, 3).map(l => l.slice(0, 160));
  openSheet(head(L("Fichier non reconnu")) + `<p style="margin:0"><b dir="auto">${esc(f.name)}</b></p><p style="margin:0;color:var(--ink-2)">${why}</p>
    ${lines.length ? `<div class="boxed"><span class="hint" style="margin:0">${L("Début du fichier :")}</span><pre class="mp-pre" dir="ltr">${esc(lines.join("\n"))}</pre></div>` : ""}
    <div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Fermer")}</button>${csvOk ? `<button type="button" class="btn" data-act="mp-csv">${L("Essayer l'import CSV ordinaire")}</button>` : ""}</div>`, null, "#sheet-title");
}
