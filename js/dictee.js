"use strict";
/* ================= saisie en une phrase, écrite ou dictée =================
   « 45 dirhams de taxi hier » remplit le montant, la date, la catégorie, le compte et la note ; l'utilisateur vérifie puis enregistre.
   Tout se passe sur l'appareil : des règles et des listes de mots (français, anglais, espagnol, arabe, darija), pas de service en ligne.
   Fonction Premium : dans la version gratuite, le bouton ouvre la présentation de Premium.
   Les quatre langues sont lues ensemble, car on les mélange en parlant.
   1. ditParse(texte)  : ce que dit la phrase (rien n'est modifié) ;
   2. ditApply()       : remplit la saisie en cours ;
   3. ditMic()         : le micro, seulement si le téléphone reconnaît la voix lui-même, sans envoyer le son sur Internet. */
/* ---------- mots ---------- */
const ditNorm = s => norm(s).replace(/[\u0640\u064B-\u0655\u0670]/g, "").replace(/\u0629/g, "\u0647").replace(/\u0649/g, "\u064A").replace(/œ/g, "oe")
  .replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x660);
const ditSet = s => new Set(ditNorm(s).split(/\s+/));
/* nombres en lettres, par valeur */
const DIT_NUM = (() => {
  const m = new Map(), put = (v, s) => ditNorm(s).split(/\s+/).forEach(w => m.set(w, v));
  ["zero cero صفر", "un une one uno una واحد وحده", "deux two dos جوج زوج اثنين اتنين اثنان", "trois three tres ثلاثة ثلاث تلاتة تلات", "quatre four cuatro أربعة أربع ربعة", "cinq five cinco خمسة خمس", "six seis ستة ست",
    "sept seven siete سبعة سبع", "huit eight ocho ثمانية ثماني ثمان تمنية تمانية تمن", "neuf nine nueve تسعة تسع تسعود", "dix ten diez عشرة عشر", "onze eleven once حداش", "douze twelve doce طناش تناش اثناعشر", "treize thirteen trece تلطاش",
    "quatorze fourteen catorce ربعطاش", "quinze fifteen quince خمسطاش", "seize sixteen dieciseis ستاش", "seventeen diecisiete سبعطاش", "eighteen dieciocho تمنطاش", "nineteen diecinueve تسعطاش"].forEach((s, i) => put(i, s));
  ["vingt vingts twenty veinte عشرين عشرون", "trente thirty treinta ثلاثين ثلاثون تلاتين", "quarante forty cuarenta أربعين أربعون ربعين", "cinquante fifty cincuenta خمسين خمسون", "soixante sixty sesenta ستين ستون",
    "septante seventy setenta سبعين سبعون", "huitante octante eighty ochenta ثمانين ثمانون تمانين", "nonante ninety noventa تسعين تسعون"].forEach((s, i) => put(20 + 10 * i, s));
  "veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve".split(" ").forEach((w, i) => m.set(w, 21 + i)); m.set("veintiun", 21);
  put(100, "cent cents hundred cien ciento مئة مائة مية"); put(200, "doscientos doscientas ميتين مئتين مائتين مئتان مائتان"); put(300, "trescientos trescientas"); put(400, "cuatrocientos cuatrocientas"); put(500, "quinientos quinientas");
  put(600, "seiscientos seiscientas"); put(700, "setecientos setecientas"); put(800, "ochocientos ochocientas"); put(900, "novecientos novecientas");
  ["ثلاث تلات تلت", "أربع ربع", "خمس", "ست", "سبع", "ثمان ثماني تمن", "تسع"].forEach((s, i) => s.split(" ").forEach(r => put((i + 3) * 100, r + "مئة " + r + "مائة " + r + "مية")));
  put(1000, "mille mil thousand ألف آلاف"); put(2000, "ألفين ألفان"); put(1e6, "million millions millon millones مليون");
  return m;
})();
const DIT_AND = ditSet("et and y و"), DIT_HALF = ditSet("demi demie half media medio نص نصف ونص ونصف");
/* nombre en lettres à partir du mot i : {v, n mots} ou null */
function ditWords(w, i) {
  const get = x => DIT_NUM.has(x) ? DIT_NUM.get(x) : x && x[0] === "و" && DIT_NUM.has(x.slice(1)) ? DIT_NUM.get(x.slice(1)) : undefined;
  let tot = 0, cur = 0, n = 0, k = i;
  for (;;) {
    let j = k; if (n && DIT_AND.has(w[j])) j++;
    let v = n ? get(w[j]) : DIT_NUM.get(w[j]), len = 1; if (v == null) break;
    if (w[j] === "quatre" && /^vingts?$/.test(w[j + 1] || "")) { v = 80; len = 2; }
    const low = cur % 100;
    if (v === 1e6 || v === 1000) { if (n && !cur) break; tot += (cur || 1) * v; cur = 0; }
    else if (v === 100) { if (low > 9 || cur > 9) break; cur = (cur || 1) * 100; }
    else if (v >= 200) { if (cur) break; if (v === 2000) tot += v; else cur = v; }
    else if (!low) cur += v;
    else if (low >= 20 && low % 10 === 0 && (v < 10 || (v < 20 && (low === 60 || low === 80)))) cur += v;       /* vingt cinq, soixante dix, quatre vingt onze */
    else if (low < 10 && (v >= 20 && (j > k || w[j][0] === "و") || v === 10 && w[j] === "عشر")) cur += v; /* خمسة وعشرين، خمسة عشر */
    else if (low === 10 && v > 6 && v < 10 && /^(sept|huit|neuf)$/.test(w[j])) cur += v;
    else if (low === 70 && w[j - 1] === "dix" && v > 6 && v < 10) cur += v;                                         /* soixante dix sept */
    else if (low === 90 && w[j - 1] === "dix" && v > 6 && v < 10) cur += v;
    else break;
    n += j - k + len; k = j + len;
  }
  return n ? {v: tot + cur, n} : null;
}
/* découpe : nombres, dates 12/12, heures 14:30, mots, signes de devises ; on garde la place de chacun pour refaire la note */
function ditTokens(text) {
  const src = String(text || "").replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x660).replace(/٫/g, ",").replace(/٬/g, "").replace(/’/g, "'"), out = [];
  for (const m of src.matchAll(/\d{1,2}\/\d{1,2}(?:\/\d{4}|\/\d{2})?(?!\d)|\d{1,2}:\d{2}(?!\d)|\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)*|[\p{L}\p{M}\u0640]+|[€$£]/gu))
    out.push({s: m[0], a: m.index, b: m.index + m[0].length, w: ditNorm(m[0]), used: false});
  return {src, tk: out};
}
const ditDigit = t => /^\d/.test(t.w) && !/[/:]/.test(t.w);
/* « 1.200 » et « 1,200 » dits ou écrits : mille deux cents ; personne ne dicte trois décimales */
const ditCents = s => { s = s.replace(/[\s\u00A0\u202F]/g, ""); return /^[1-9]\d{0,2}([.,]\d{3})+$/.test(s) ? +s.replace(/[.,]/g, "") * 100 : parseLoose(s); };

/* ---------- date et heure ---------- */
const DIT_DAYS = [[-2, "avant hier|the day before yesterday|day before yesterday|anteayer|antes de ayer|antier|أول أمس|أول البارح|ول البارح|قبل أمس"],
  [-1, "hier soir|hier matin|hier apres midi|hier|yesterday morning|yesterday evening|yesterday|last night|ayer|anoche|أمس|البارح|البارحة|امبارح"],
  [0, "aujourd hui|ce matin|ce midi|cet apres midi|ce soir|cette nuit|today|this morning|this afternoon|this evening|tonight|hoy|esta manana|esta tarde|esta noche|اليوم|ليوم|هذا الصباح|هاد الصباح|الليلة"],
  [2, "apres demain|the day after tomorrow|day after tomorrow|pasado manana|بعد غد|بعد غدا"], [1, "demain|tomorrow|manana|غدا|غدوة"]]
  .flatMap(([n, s]) => s.split("|").map(x => [ditNorm(x).split(" "), n])).sort((a, b) => b[0].length - a[0].length);
const DIT_WD = ["dimanche sunday domingo الأحد", "lundi monday lunes الاثنين الإثنين التنين", "mardi tuesday martes الثلاثاء التلات", "mercredi wednesday miercoles الأربعاء الاربع", "jeudi thursday jueves الخميس", "vendredi friday viernes الجمعة", "samedi saturday sabado السبت"].map(ditSet);
const DIT_MO = ["janvier january enero يناير", "fevrier february febrero فبراير", "mars march marzo مارس", "avril april abril أبريل إبريل", "mai may mayo ماي مايو", "juin june junio يونيو", "juillet july julio يوليوز يوليو", "aout august agosto غشت أغسطس",
  "septembre september septiembre setiembre شتنبر سبتمبر", "octobre october octubre أكتوبر", "novembre november noviembre نونبر نوفمبر", "decembre december diciembre دجنبر ديسمبر"].map(ditSet);
const DIT_LAST = ditSet("dernier derniere passe last pasado pasada الماضي الماضية اللي فات فايت"), DIT_NEXT = ditSet("prochain prochaine next proximo proxima القادم المقبل الجاي");
const DIT_ON = ditSet("le on the el يوم نهار dia du del al"), DIT_UNIT = [[1, "jour jours day days dia dias يوم أيام"], [7, "semaine semaines week weeks semana semanas أسبوع أسابيع سيمانة"], [30, "mois month months mes meses شهر أشهر شهور"]].map(([n, s]) => [n, ditSet(s)]);
const ditUnit = w => (DIT_UNIT.find(u => u[1].has(w)) || [0])[0];
const ditBack = (n, unit) => { if (unit !== 30) return addDays(today(), -n * unit); const t = today(), ym = shiftMonth(t.slice(0, 7), -n), l = lastDay(ym), d = ym + t.slice(7); return d > l ? l : d; };
/* jour et mois sans année : la dernière fois que cette date est passée */
function ditDay(d, mo, y) {
  const t = today(), ok = (y, m) => d >= 1 && d <= new Date(y, m, 0).getDate() ? y + "-" + pad(m) + "-" + pad(d) : "";
  if (y) return ok(y < 100 ? 2000 + y : y, mo);
  if (mo) { const Y = +t.slice(0, 4), x = ok(Y, mo); return x && x <= t ? x : ok(Y - 1, mo); }
  for (let k = 0; k < 3; k++) { const [Y, m] = shiftMonth(t.slice(0, 7), -k).split("-").map(Number), x = ok(Y, m); if (x && x <= t) return x; }
  return "";
}
function ditDate(tk, isMoney) {
  const w = tk.map(t => t.w), use = (i, n) => { for (let k = i; k < i + n; k++) tk[k].used = true; }, day = i => tk[i] && /^\d{1,2}$/.test(w[i]) && +w[i] >= 1 && +w[i] <= 31 ? +w[i] : 0;
  const ord = i => /^(er|st|nd|rd|th|ere)$/.test(w[i] || "") ? 1 : 0, of = i => /^(de|of|del)$/.test(w[i] || "") ? 1 : 0, month = x => DIT_MO.findIndex(s => s.has(x)) + 1;
  const year = i => /^20\d\d$/.test(w[i] || "") && !isMoney(i + 1) ? +w[i] : 0;
  const before = i => i > 0 && DIT_ON.has(w[i - 1]) ? 1 : 0;
  for (let i = 0; i < w.length; i++) {
    let m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d+))?$/.exec(w[i]);
    if (m) { const d = +m[2] >= 1 && +m[2] <= 12 ? ditDay(+m[1], +m[2], +m[3] || 0) : ""; if (d) { use(i - before(i), 1 + before(i)); return d; } }
    /* 12 décembre (2026), premier mai, December 12th */
    const d1 = day(i) || (/^(premier|primero|first)$/.test(w[i]) ? 1 : 0);
    if (d1) { let j = i + 1; j += ord(j); j += of(j); const mo = month(w[j]); if (mo) { const y = year(j + 1 + of(j + 1)), end = y ? j + 1 + of(j + 1) : j, d = ditDay(d1, mo, y); if (d) { use(i - before(i), end - i + 1 + before(i)); return d; } } }
    const mo = month(w[i]);
    if (mo && day(i + 1) && !isMoney(i + 2 + ord(i + 2))) { let j = i + 1 + ord(i + 2); const y = year(j + 1), d = ditDay(day(i + 1), mo, y); if (y) j++; if (d) { use(i - before(i), j - i + 1 + before(i)); return d; } }
  }
  for (let i = 0; i < w.length; i++) {
    /* il y a 3 jours, 3 days ago, hace 3 días, قبل 3 أيام */
    const lead = w[i] === "il" && w[i + 1] === "y" && w[i + 2] === "a" ? 3 : /^(hace|قبل|منذ|من|هادي)$/.test(w[i]) ? 1 : 0;
    const num = j => { if (tk[j] && /^\d{1,3}$/.test(w[j])) return {v: +w[j], n: 1}; if (w[j] === "a") return {v: 1, n: 1}; return ditWords(w, j); };
    if (lead) {
      if (w[i + 1] === "يومين") { use(i, 2); return addDays(today(), -2); }
      if (/^(اسبوع|سيمانه|شهر)$/.test(w[i + 1] || "")) { use(i, 2); return ditBack(1, ditUnit(w[i + 1])); }
      const q = num(i + lead), u = q && ditUnit(w[i + lead + q.n]); if (u && q.v < 400) { use(i, lead + q.n + 1); return ditBack(q.v, u); }
    }
    const q = num(i), u = q && w[i + q.n + 1] === "ago" && ditUnit(w[i + q.n]); if (u) { use(i, q.n + 2); return ditBack(q.v, u); }
  }
  for (let i = 0; i < w.length; i++) for (const [ph, n] of DIT_DAYS) if (ph.every((x, k) => w[i + k] === x)) {
    if (ph[0] === "manana" && /^(la|de|por|esta)$/.test(w[i - 1] || "")) continue;
    use(i, ph.length); return addDays(today(), n);
  }
  for (let i = 0; i < w.length; i++) {
    const k = DIT_WD.findIndex(s => s.has(w[i])); if (k < 0) continue;
    const aft = DIT_LAST.has(w[i + 1]) ? -1 : DIT_NEXT.has(w[i + 1]) ? 1 : 0, bef = DIT_LAST.has(w[i - 1]) ? -1 : DIT_NEXT.has(w[i - 1]) ? 1 : 0, dir = aft || bef;
    const [y, m, d] = today().split("-").map(Number), now = new Date(y, m - 1, d).getDay(); let back = (now - k + 7) % 7;
    if (dir < 0 && !back) back = 7;
    let a = i - (bef ? 1 : 0), b = i + (aft ? 1 : 0); if (w[i + 1] === "اللي" && w[i + 2] === "فات") b = i + 2; a -= before(a);
    use(a, b - a + 1); return addDays(today(), dir > 0 ? (k - now + 7) % 7 || 7 : -back);
  }
  /* « le 12 » : un jour seul, s'il n'est pas suivi d'une devise */
  for (let i = 1; i < w.length; i++) if (day(i) && /^(le|the|el|يوم|نهار|dia)$/.test(w[i - 1]) && !isMoney(i + 1 + ord(i + 1)) && !DIT_NUM.has(w[i + 1]) && (w[i - 1] !== "the" || ord(i + 1))) {
    const d = ditDay(day(i), 0, 0); if (d) { use(i - 1, 2 + ord(i + 1)); return d; }
  }
  return "";
}
function ditTime(tk) {
  const at = i => /^(a|vers|at|las|around)$/.test((tk[i - 1] || {}).w || ""), hit = (i, n, h, m) => { const s = pad(h) + ":" + pad(m); if (!okHM(s)) return ""; for (let k = i - (at(i) ? 1 : 0); k < i + n; k++) tk[k].used = true; return s; };
  for (let i = 0; i < tk.length; i++) {
    const t = tk[i], x = (tk[i + 1] || {}).w || "", pm = s => /^(pm|am)$/.test(s) ? s : ""; if (t.used) continue;
    let m = /^(\d{1,2}):(\d{2})$/.exec(t.w);
    if (m) { const p = pm(x), h = +m[1] % (p ? 12 : 24) + (p === "pm" ? 12 : 0), r = hit(i, p ? 2 : 1, h, +m[2]); if (r) return r; }
    if (!/^\d{1,2}$/.test(t.w)) continue;
    if (pm(x) && +t.w <= 12) { const r = hit(i, 2, +t.w % 12 + (x === "pm" ? 12 : 0), 0); if (r) return r; }
    if (x === "h" || (x === "heures" && at(i))) { const z = tk[i + 2], mn = z && /^[0-5]\d$/.test(z.w) && z.a - tk[i + 1].b < 2 ? 1 : 0, r = hit(i, 2 + mn, +t.w, mn ? +z.w : 0); if (r) return r; }
  }
  return "";
}

/* ---------- montant et devise ---------- */
const DIT_CUR = [[["MAD", "AED"], "dirham dirhams dh dhs درهم دراهم درهما"], [["EUR"], "euro euros € يورو أورو"], [["USD", "CAD", "AUD"], "dollar dollars dolar dolares $ دولار دولارات"],
  [["GBP", "EGP"], "pound pounds £ livre livres libra libras جنيه"], [["CHF", "XOF", "XAF"], "franc francs franco francos فرنك"], [["TND", "DZD", "KWD"], "dinar dinars dinares دينار دنانير"], [["SAR", "QAR", "OMR"], "riyal riyals rial rials ryal ryals riales ريال"]].map(([c, s]) => [c, ditSet(s)]);
const DIT_SUB = ditSet("centime centimes cent cents centimo centimos سنتيم سنتيمات");
/* mot de devise → code ; une devise de l'utilisateur passe avant les autres du même nom. « Rial » au Maroc : 20 rials font 1 dirham */
function ditCur(w) {
  if (!w) return null;
  const own = S.meta.currencies.find(c => w === c.code.toLowerCase() || w === ditNorm(sym(c.code)) || (w.length > 3 && (w === ditNorm(c.name).split(" ")[0] || w === ditNorm(c.plural).split(" ")[0])));
  if (own) return {code: own.code, div: 1};
  const f = DIT_CUR.find(x => x[1].has(w)); if (!f) return null;
  const code = f[0].find(hasCur); if (code) return {code, div: 1};
  return f[0][0] === "SAR" && hasCur("MAD") ? {code: "MAD", div: 20} : {code: f[0][0], div: 1};
}
function ditAmount(tk) {
  const free = i => tk[i] && !tk[i].used, w = tk.map(t => t.used ? "" : t.w), list = [];
  for (let i = 0; i < tk.length; i++) {
    if (!free(i)) continue;
    if (w[i] === "درهمين") { list.push({c: 200, a: i, b: i + 1, cur: ditCur("درهم"), dig: true}); continue; }
    let c = NaN, n = 0, dig = ditDigit(tk[i]);
    if (dig) {
      c = ditCents(tk[i].w); n = 1;
      const mul = DIT_NUM.get(w[i + 1]);                              /* « 3 mille 500 », « 2 cents dirhams » ; « 50 cents » reste des centimes */
      if (w[i + 1] === "k") { c *= 1000; n = 2; }
      else if (mul >= 1000 || (mul === 100 && ditCur(w[i + 2]))) { c *= mul === 2000 ? 1000 : mul; n = 2; const r = free(i + 2) && ditDigit(tk[i + 2]) ? {v: ditCents(tk[i + 2].w) / 100, n: 1} : ditWords(w, i + 2); if (r && r.v < mul) { c += r.v * 100; n += r.n; } }
    } else { const r = ditWords(w, i); if (r) { c = r.v * 100; n = r.n; } }
    if (!(c > 0)) continue;
    let e = i + n, cur = null, a = i;
    /* « cinquante cents » : ditWords a pu prendre « cents » pour une centaine en français ; en anglais ce sont des centimes */
    if (DIT_SUB.has(w[e])) { list.push({c: Math.round(c / 100), a: i, b: e + 1, cur: null, dig: true, sub: true}); i = e; continue; }
    if (DIT_HALF.has(w[e]) || (DIT_AND.has(w[e]) && (DIT_HALF.has(w[e + 1]) || (w[e + 1] === "a" && w[e + 2] === "half")))) { e += DIT_HALF.has(w[e]) ? 1 : DIT_HALF.has(w[e + 1]) ? 2 : 3; c += 50; }
    const de = /^(de|d)$/.test(w[e] || "") && ditCur(w[e + 1]) && c >= 1e8 ? 1 : 0;  /* un million de dirhams */
    if ((cur = ditCur(w[e + de]))) {
      e += de + 1;
      const j = e + (DIT_AND.has(w[e]) ? 1 : 0), z = free(j) && /^\d{1,2}$/.test(w[j]) ? {v: +w[j], n: 1} : ditWords(w, j);
      if (z && z.v < 100 && (DIT_SUB.has(w[j + z.n]) || (j === e && /^\d\d$/.test(w[j]) && !ditCur(w[j + 1])))) { c += z.v * 100 / 100; e = j + z.n + (DIT_SUB.has(w[j + z.n]) ? 1 : 0); }
      else if (DIT_HALF.has(w[e]) || (DIT_AND.has(w[e]) && DIT_HALF.has(w[e + 1]))) { c += 50; e += DIT_HALF.has(w[e]) ? 1 : 2; }
    } else if (i && /^(€|\$|£|dh|dhs|mad|eur|usd|gbp)$/.test(w[i - 1]) && !tk[i - 1].used) { cur = ditCur(w[i - 1]); if (cur) a = i - 1; }
    list.push({c: cur ? Math.round(c / cur.div) : Math.round(c), a, b: e, cur, dig}); i = e - 1;
  }
  const money = list.filter(x => x.cur || x.sub), num = list.filter(x => x.dig), best = money[0] || num.sort((x, y) => y.c - x.c)[0] || list.sort((x, y) => y.c - x.c)[0];
  if (!best) return null;
  for (let k = best.a; k < best.b; k++) tk[k].used = true;
  return {amt: best.c, cur: best.cur ? best.cur.code : "", many: money.length > 1};
}

/* ---------- type, compte ---------- */
const DIT_REV = ditSet("recu recus recois encaisse touche gagne vendu vente salaire revenu paie prime remboursement received earned salary income sold refund bonus paycheck wages recibi recibido cobre cobrado gane vendi sueldo salario nomina ingreso reembolso راتب الراتب صالير الصالير توصلت استلمت قبضت شديت ربحت بعت دخل أجرة");
const DIT_DEP = ditSet("paye payer depense depenser achete acheter achat paid spent spend bought buy pague pagado gaste gastado compre comprado دفعت شريت اشتريت خلصت صرفت");
const DIT_VIR = ditSet("virement vire transfert transfere transfer transferred moved transferencia transferi traspaso تحويل حولت"), DIT_CASHOUT = ditSet("retrait retire withdrawal withdrew withdraw retiro سحب سحبت جبدت");
const DIT_LOAN = ditSet("prete preter emprunte emprunter lent lend borrowed borrow preste prestado prestamo سلفت تسلفت سلف");
const DIT_TO = ditSet("vers a au to into sur pour hacia إلى الى ل"), DIT_FROM = ditSet("de du depuis from desde من"), DIT_BY = ditSet("avec par en sur via with by con por ب cash compte account cuenta حساب carte card tarjeta");
const DIT_CASH = ditSet("especes liquide cash efectivo نقدا كاش"), DIT_GEN = ditSet("compte courant account current bank banque cuenta corriente banco حساب بنك جاري carte de du la le the el");
/* comptes nommés dans la phrase, dans l'ordre : nom entier, ou un mot propre à ce compte après « avec », « compte », « vers »… */
function ditAccs(tk) {
  const w = tk.map(t => t.used ? "" : t.w), all = S.meta.accounts.map(a => ({a, ws: ditTokens(a.name).tk.map(t => t.w)})), out = [];
  const near = i => [w[i - 1], w[i - 2]].filter(Boolean).some(x => DIT_BY.has(x) || DIT_TO.has(x) || DIT_FROM.has(x));
  for (let i = 0; i < w.length; i++) {
    if (!w[i]) continue; let best = null;
    for (const {a, ws} of all) {
      if (ws.length && ws.every((x, k) => w[i + k] === x) && (ws.length > 1 || near(i) || !i) && (!best || ws.length > best.n)) best = {a, n: ws.length};
      if (!best && w[i].length > 2 && !DIT_GEN.has(w[i]) && near(i) && ws.includes(w[i]) && all.filter(o => o.ws.includes(w[i])).length === 1) best = {a, n: 1};
    }
    if (!best && DIT_CASH.has(w[i])) { const c = ditCashAcc(); if (c) best = {a: c, n: 1}; }
    if (!best || out.some(o => o.a === best.a)) continue;
    let p = i - 1; while (p >= 0 && (DIT_GEN.has(w[p]) || DIT_BY.has(w[p])) && !DIT_FROM.has(w[p])) p--;
    const s = p >= 0 && (DIT_TO.has(w[p]) || DIT_FROM.has(w[p])) ? p : p + 1;
    const to = [w[p], ...w.slice(s, i)].some(x => DIT_TO.has(x)), from = [w[p]].some(x => DIT_FROM.has(x));
    out.push({a: best.a, to: to && !from, from, s, e: i + best.n}); i += best.n - 1;
  }
  return out;
}
const ditCashAcc = () => S.meta.accounts.find(a => /espece|cash|liquide|efectivo|نقد|كاش/.test(ditNorm(a.name)));

/* ---------- catégorie ----------
   D'abord l'habitude (propositions.js), puis le nom d'une catégorie dit dans la phrase, puis ces mots courants.
   Chaque ligne : identifiant d'origine, noms de catégories acceptés (celles que l'utilisateur a créées), mots, ligne de repli. */
const DIT_CAT = {
  carb: ["c-trans-carb", /carbur|essence|gasoil|fuel|gasolin|combustib|وقود|بنزين/, "essence gasoil diesel carburant plein mazout fuel petrol gas gasolina combustible afriquia shell بنزين وقود مازوط ليصانص", "trans"],
  rest: ["c-alim-rest", /resto|restau|مطعم|مطاعم/, "restaurant resto cafe pizza burger sandwich tacos snack diner dejeuner brunch coffee lunch dinner breakfast restaurante almuerzo cena desayuno comida قهوة مقهى مطعم غداء عشاء فطور ريسطو", "alim"],
  alim: ["c-alim", /aliment|course|epicer|supermarch|nourrit|groc|food|comida|supermercad|تغذية|طعام|اكل|بقال/, "course courses epicerie supermarche marche pain lait viande poulet poisson legume legumes fruit fruits boulangerie boucherie hanout marjane carrefour bim aswak lidl aldi monoprix grocery groceries supermarket bread milk meat food pan leche carne fruta verdura supermercado compra خبز حليب لحم دجاج سمك خضر خضرة فواكه بقال حانوت سوق تقدية ماكلة"],
  trans: ["c-trans", /transport|deplacement|voiture|\bauto\b|\bcar\b|coche|نقل|مواصلات/, "taxi uber careem indrive bus autobus tram tramway metro train oncf parking peage autoroute vidange garage pneu pneus mecanicien toll subway tren peaje aparcamiento طاكسي تاكسي حافلة طوبيس ترام قطار باركينغ"],
  log: ["c-log", /logement|loyer|maison|\brent\b|hous|\bhome\b|vivienda|alquiler|casa|سكن|كراء|منزل/, "loyer syndic plombier electricien rent plumber alquiler fontanero كراء الكراء إيجار بلومبي"],
  fact: ["c-fact", /factur|\bbills?\b|abonnement|telephon|internet|فواتير|فاتورة/, "facture electricite internet telephone wifi fibre recharge lydec redal amendis radeema inwi orange iam forfait abonnement electricity phone bill electricidad luz telefono فاتورة كهرباء ضو انترنت هاتف تعبئة روشارج"],
  sante: ["c-sante", /sante|health|salud|pharma|medic|صحة/, "pharmacie medecin docteur dentiste medicament medicaments analyse analyses clinique lunettes pharmacy doctor dentist medicine hospital farmacia medico dentista medicina صيدلية طبيب دواء دوا فرمسيان مستشفى"],
  lois: ["c-lois", /loisir|sortie|leisure|entertain|\bocio\b|ترفيه/, "cinema film concert netflix spotify jeu jeux sport gym piscine theatre musee match movie movies game games cine juego gimnasio سينما لعبة ملعب مسبح"],
  shop: ["c-shop", /^achats?$|shopping|vetement|compras|clothes|مشتريات|ملابس/, "vetement vetements chaussure chaussures habits pantalon chemise robe zara amazon jumia clothes shoes shirt dress ropa zapatos camisa ملابس حوايج صباط حذاء قميص"],
  educ: ["c-educ", /educ|ecole|school|scolar|colegio|تعليم|مدرسة/, "ecole creche livre livres cahier cahiers fourniture fournitures scolarite formation school book books course tuition colegio escuela libro libros مدرسة كتاب كتب دروس"],
  voy: ["c-voy", /voyage|vacance|travel|viaje|سفر/, "hotel avion vol airbnb voyage flight plane travel viaje avion vuelo فندق طيارة سفر"],
  sal: ["r-sal", /salaire|salary|sueldo|salario|nomina|راتب|اجر/, "salaire paie salary paycheck wages sueldo salario nomina راتب صالير أجرة"],
  prime: ["r-prime", /prime|bonus/, "prime bonus مكافأة"]
};
const DIT_CATW = Object.entries(DIT_CAT).map(([k, x]) => [k, ditSet(x[2])]);
/* singulier et article arabe, pour comparer des mots */
const ditStem = w => /^[a-z]/.test(w) ? (w.length > 3 ? w.replace(/[sx]$/, "") : w) : w.replace(/^(?:وال|بال|لل|ال)(?=.{3})/, "");
function ditConcept(k, kind) {
  for (; k; k = DIT_CAT[k][3]) { const [id, re] = DIT_CAT[k], l = cats(kind), c = l.find(c => c.id === id) || l.find(c => re.test(ditNorm(c.name))); if (c) return c.id; }
  return "";
}
function ditCat(words, kind) {
  const st = words.map(ditStem), other = (otherCat(kind) || {}).id; let best = null;
  for (const c of cats(kind)) {
    const n = ditTokens(c.name).tk.map(t => ditStem(t.w)); if (!n.length || c.id === other || n.join("").length < 3) continue;
    if (st.some((_, i) => n.every((x, k) => st[i + k] === x)) && (!best || n.length > best.n || (n.length === best.n && c.parent && !best.sub))) best = {id: c.id, n: n.length, sub: !!c.parent};
  }
  if (best) return best.id;
  for (let i = 0; i < words.length; i++) { const f = DIT_CATW.find(([k, s]) => (k === "sal" || k === "prime") === (kind === "rev") && (s.has(words[i]) || s.has(st[i]) || s.has("ال" + st[i]))); const id = f && ditConcept(f[0], kind); if (id) return id; }
  return "";
}

/* ---------- phrase entière ---------- */
/* mots retirés au bord de la note (« j'ai payé le … à ») ; les petits mots de liaison sont aussi retirés devant ce qu'on a déjà compris */
const DIT_LINK = ditSet("de du des d a au aux en pour par le la les l un une et avec sur vers chez for of at on the to an with and from in de del el los las por para con al y un una en ب ل في من على و ديال د ف");
const DIT_EDGE = new Set([...DIT_LINK, ...DIT_DEP, ...ditSet("j ai i ve je nous on a me he ha hemos we mon ma note noter ajoute ajouter mets mettre depenses expense gasto add ajoute anade recu recois touche encaisse received got recibi cobre توصلت استلمت قبضت شديت أنا درت سجل زيد coute cost costo")]);
DIT_EDGE.delete("achat");
function ditNote(src, tk) {
  const keep = tk.map(t => !t.used);
  for (let i = tk.length - 2; i >= 0; i--) if (keep[i] && !keep[i + 1] && tk[i + 1].used && DIT_LINK.has(tk[i].w)) keep[i] = false;
  let idx = tk.map((t, i) => i).filter(i => keep[i]);
  while (idx.length && DIT_EDGE.has(tk[idx[0]].w)) idx.shift();
  while (idx.length && DIT_EDGE.has(tk[idx[idx.length - 1]].w)) idx.pop();
  let s = ""; idx.forEach((i, k) => { s += (k ? idx[k - 1] === i - 1 ? src.slice(tk[i - 1].b, tk[i].a).replace(/[,;.!?]+/g, " ") : " " : "") + src.slice(tk[i].a, tk[i].b); });
  return {note: cap1(s.replace(/\s+/g, " ").trim()).slice(0, 80), words: idx.map(i => tk[i].w)};
}
/* {t, amt (centimes), cur, date, time, acc, to, cat, past (catégorie tirée des habitudes), note, many, loan} ; champ vide = non dit. kind : type déjà choisi dans la saisie */
function ditParse(text, kind) {
  const {src, tk} = ditTokens(text), w0 = tk.map(t => t.w), has = s => w0.some(x => s.has(x)), r = {t: "", amt: 0, cur: "", date: "", time: "", acc: "", to: "", cat: "", past: false, note: "", many: false, loan: has(DIT_LOAN)};
  r.date = ditDate(tk, i => !!ditCur(w0[i]) || DIT_SUB.has(w0[i])); r.time = ditTime(tk);
  const m = ditAmount(tk); if (m) Object.assign(r, {amt: m.amt, cur: m.cur, many: m.many});
  const named = ditAccs(tk), take = x => { for (let k = x.s; k < x.e; k++) tk[k].used = true; }, out = has(DIT_CASHOUT), mine = id => acc(id) ? id : "";
  if ((has(DIT_VIR) || out) && S.meta.accounts.length > 1) {
    const cash = out && ditCashAcc();
    let to = named.find(x => x.to) || (named.length > 1 ? named.find(x => !x.from && x !== named[0]) || named.find(x => !x.from) : null), from = named.find(x => x !== to);
    if (cash) { from = named.find(x => x.a !== cash); r.to = cash.id; r.acc = from ? from.a.id : (S.meta.accounts.find(a => a !== cash && a.cur === cash.cur) || {}).id || ""; if (r.acc) r.t = "vir"; else r.to = ""; }
    else if (to) { const f = from ? from.a : accSorted().find(a => a !== to.a && a.cur === to.a.cur); if (f) { r.t = "vir"; r.acc = f.id; r.to = to.a.id; } }
    if (r.t) { named.forEach(take); tk.forEach(t => { if (DIT_VIR.has(t.w) || DIT_CASHOUT.has(t.w)) t.used = true; }); }
  }
  if (!r.t) {
    if (named[0]) { r.acc = mine(named[0].a.id); take(named[0]); }
    r.t = has(DIT_DEP) ? "dep" : has(DIT_REV) ? "rev" : "";
    /* devise dite, sans compte nommé. Dépense : seulement s'il n'y a qu'un compte dans cette devise, sinon c'est à l'utilisateur de choisir ;
       revenu : le premier compte dans cette devise */
    if (r.cur && !r.acc) { const l = accSorted().filter(a => a.cur === r.cur); if ((r.t || (kind === "rev" ? "rev" : "dep")) === "dep") r.acc = l.length === 1 ? l[0].id : ""; else if (l.length) r.acc = accSorted()[0].cur === r.cur ? "" : l[0].id; }
  }
  const n = ditNote(src, tk); r.note = n.note;
  const k = r.t || (kind === "rev" ? "rev" : "dep");
  if (k !== "vir") { const g = r.note ? guessCat(r.note, guessIndex(k)) : ""; r.cat = g || ditCat(n.words, k); r.past = !!g; }
  return r;
}

/* ---------- dans la saisie ---------- */
const DIT_MIC = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>`;
const ditBtn = d => (r => isPro() ? r : `<button type="button" class="signb dit-tg" id="f-dit-b" data-act="pro" data-why="phrase" data-unlock="${esc(r)}">${DIT_MIC}<span>${L("Dire ou écrire")}</span><span class="pro-badge">Premium</span></button>`)(`<button type="button" class="signb dit-tg" id="f-dit-b" data-act="dit" aria-expanded="${d.ditOn ? "true" : "false"}" aria-controls="f-dit-box">${DIT_MIC}<span>${L("Dire ou écrire")}</span></button>`);
const ditBox = d => !d.ditOn || !isPro() ? "" : `<div class="dit" id="f-dit-box"><div class="dit-r"><input type="text" id="f-dit" maxlength="200" value="${esc(d.ditS || "")}" placeholder="${esc(L("45 dirhams de taxi hier"))}" aria-label="${esc(L("Votre opération en une phrase"))}" aria-describedby="f-dit-h" autocomplete="off" enterkeyhint="go">${ditLang ? `<button type="button" class="dit-m" id="f-dit-m" data-act="dit-mic" aria-pressed="${ditOn ? "true" : "false"}" aria-label="${esc(ditOn ? L("Arrêter l'écoute") : L("Dicter"))}">${DIT_MIC}</button>` : ""}<button type="button" class="btn sm" data-act="dit-go">${L("Remplir")}</button></div><small class="hint" id="f-dit-h" aria-live="polite">${esc(d.ditH || ditHelp())}</small></div>`;
const ditHelp = () => ditLang ? L("Parlez ou écrivez : votre téléphone comprend la phrase lui-même, rien n'est envoyé.") : L("Écrivez la phrase, ou dictez-la avec le micro de votre clavier. Elle est comprise sur votre appareil.");
function ditToggle() { if (needPro("phrase")) return; readTx(); draft.ditOn = P.dit = !draft.ditOn; savePrefs(); if (!draft.ditOn) ditStop(); renderTx(draft.ditOn ? "f-dit" : "f-dit-b"); }
const ditSay = m => { if (draft) draft.ditH = m; const h = $("#f-dit-h"); if (h) h.textContent = m; };
/* phrase écrite mais pas encore remplie : « Enregistrer » (ou la touche Entrée) la remplit d'abord, pour qu'on la relise */
const ditPending = () => { const f = $("#f-dit"); return !!(f && f.value.trim() && f.value.trim() !== draft.ditDone); };
function ditApply() {
  const f = $("#f-dit"); if (!f || !draft || !isPro()) return; const s = f.value.trim(); if (!s) { f.focus(); return ditSay(ditHelp()); }
  readTx(); const d = draft, r = ditParse(s, d.t), msg = [], miss = [];
  d.ditS = d.ditDone = s;
  if (!r.amt && !r.date && !r.cat && !r.acc && !r.note) { d.ditDone = ""; return ditSay(L("Je n'ai pas compris. Essayez par exemple : 45 dirhams de taxi hier.")); }
  const t = r.t || (d.t === "vir" ? "dep" : d.t);
  if (t !== d.t) { const t0 = d.t; d.t = t; accForType(d, t0); d.cat = ""; d.catAuto = d.catTouched = false; }
  if (r.amt) d.amtS = plain(r.amt); else miss.push(L("le montant"));
  if (r.acc) d.acc = r.acc;
  if (t === "vir") { if (r.to) d.to = r.to; d.autoTo = undefined; }
  else if (r.cat) { d.cat = r.cat; d.catAuto = r.past; d.catTouched = !r.past; }
  else if (needCat(t, d.cat)) miss.push(L("la catégorie"));
  if (!acc(d.acc)) miss.push(L("le compte"));
  if (r.date) d.date = r.date; if (r.time) d.time = r.time; if (r.note) d.note = r.note;
  msg.push(miss.length ? Lf("Rempli. Il manque {n}.", {n: miss.length > 1 ? miss.slice(0, -1).join(", ") + L(" et ") + miss[miss.length - 1] : miss[0]}) : L("Rempli. Vérifiez, puis enregistrez."));
  const a = acc(d.acc);
  if (r.cur && a && a.cur !== r.cur) msg.push(Lf("Vous avez dit {n}, mais ce compte est dans une autre devise : vérifiez le montant.", {n: r.cur}));
  if (r.many) msg.push(L("Plusieurs montants dans la phrase : seul le premier est repris."));
  if (r.loan) msg.push(L("Pour un prêt ou un emprunt, passez plutôt par l'onglet Prêts."));
  d.ditH = msg.join(" ");
  renderTx(!r.amt ? "f-amt" : t !== "vir" && needCat(t, d.cat) ? "f-cat-btn" : !a ? "f-acc-pk" : '[type="submit"]'); announce(d.ditH);
}

/* phrase reçue de Siri (js/widget.js) : la saisie vient de s'ouvrir, on la remplit. Version gratuite : Premium est présenté,
   et la phrase attend dans « Dire ou écrire » si on l'active. */
function ditFrom(s) {
  if (!draft) return; draft.ditS = s;
  if (!isPro()) { draft.ditOn = false; renderTx("f-dit-b"); openPro("phrase"); return; }
  draft.ditOn = true; renderTx("f-dit"); ditApply();
}

/* ---------- micro (appli installée) ----------
   Module SpeechRecognition. On exige la reconnaissance faite par le téléphone (useOnDeviceRecognition) : si elle n'existe pas pour la langue,
   le micro n'est pas proposé et il reste celui du clavier. Le module refuse alors de démarrer plutôt que d'envoyer le son. */
const DIT_LOC = {fr: ["fr-FR"], en: ["en-GB", "en-US"], es: ["es-ES", "es-MX", "es-US"], ar: ["ar-MA", "ar-SA", "ar-EG", "ar-AE"]}[LANG] || ["fr-FR"];
const DIT_QUIET = 1800, DIT_WAIT = 8000;
let ditLang = null, ditOn = null, ditReady = false;
const ditSR = () => NP("SpeechRecognition");
async function ditInit() {
  const sr = ditSR(); if (!sr || !sr.isOnDeviceRecognitionAvailable) return;
  for (const old of [true, false]) for (const language of DIT_LOC) {
    try { if ((await sr.isOnDeviceRecognitionAvailable({language, preferLegacyRecognizer: old})).available) { ditLang = {language, preferLegacyRecognizer: old}; return; } } catch (e) {}
  }
}
function ditMark(on) { const b = $("#f-dit-m"); if (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", on ? L("Arrêter l'écoute") : L("Dicter")); } }
async function ditMic() {
  const sr = ditSR(); if (!sr || !ditLang || !draft) return; if (ditOn) return ditEnd();
  const me = ditOn = {d: draft, txt: "", timer: 0, ending: false}; ditMark(true); if (document.activeElement) document.activeElement.blur();
  try {
    if (!ditReady) {
      ditReady = true;
      await sr.addListener("partialResults", e => { const x = ditOn, s = e && e.matches && e.matches[0]; if (!x || !s) return; x.txt = s; const f = $("#f-dit"); if (f && draft === x.d) f.value = s; if (!x.ending) ditLater(x, DIT_QUIET); });
      await sr.addListener("listeningState", e => { if (e && e.state === "stopped" && ditOn && ditOn.live) ditDone(ditOn); });
    }
    let p = await sr.checkPermissions(); if (p.speechRecognition !== "granted") p = await sr.requestPermissions();
    if (ditOn !== me) return;
    if (p.speechRecognition !== "granted") { ditOn = null; ditMark(false); return ditSay(L("Le micro n'est pas autorisé. Vous pouvez l'autoriser dans les réglages du téléphone, ou écrire la phrase.")); }
    me.live = true; ditSay(L("Je vous écoute…"));
    await sr.start({...ditLang, useOnDeviceRecognition: true, partialResults: true, popup: false, maxResults: 1, contextualStrings: ["dirhams", ...S.meta.accounts.map(a => a.name), ...S.meta.categories.map(c => c.name)].slice(0, 90)});
    if (ditOn !== me) { if (!ditOn) sr.stop().catch(() => {}); return; }
    if (!me.txt) ditLater(me, DIT_WAIT);
  } catch (e) { if (ditOn === me) { clearTimeout(me.timer); ditOn = null; ditMark(false); ditSay(L("La dictée n'a pas démarré. Écrivez la phrase, ou utilisez le micro du clavier.")); } }
}
/* l'iPhone écoute jusqu'à ce qu'on l'arrête : on arrête après un silence */
function ditLater(x, ms) { clearTimeout(x.timer); x.timer = setTimeout(() => { if (ditOn === x) ditEnd(); }, ms); }
function ditEnd() { const x = ditOn; if (!x || x.ending) return; x.ending = true; clearTimeout(x.timer); if (!x.live) { ditOn = null; ditMark(false); return; } const sr = ditSR(); try { Promise.resolve(sr.stop()).catch(() => {}); } catch (e) {} x.timer = setTimeout(() => ditDone(x), 2500); }
function ditDone(x) { if (ditOn !== x) return; clearTimeout(x.timer); ditOn = null; ditMark(false); if (draft !== x.d || !$("#f-dit")) return; if (x.txt) { $("#f-dit").value = x.txt; ditApply(); } else ditSay(L("Je n'ai rien entendu. Réessayez, ou écrivez la phrase.")); }
/* saisie fermée ou appli quittée : le micro se coupe et rien n'est rempli */
function ditStop() { const x = ditOn; if (!x) return; clearTimeout(x.timer); ditOn = null; ditMark(false); if (x.live) try { Promise.resolve(ditSR().stop()).catch(() => {}); } catch (e) {} }
if (NATIVE) { ditInit(); document.addEventListener("visibilitychange", () => { if (document.hidden) ditStop(); }); }
