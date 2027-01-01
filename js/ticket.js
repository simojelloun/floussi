"use strict";
/* ================= remplir une dépense depuis la photo d'un ticket =================
   Tout se passe sur l'appareil, sans service en ligne :
   1. lecture du texte : le module natif FloussiTicket sur iPhone (Vision, d'Apple), sinon Tesseract (js/lecteur/), chargé au premier ticket lu ;
   2. ticketParse() cherche le total, la date, le commerçant et la devise dans les lignes lues ;
   3. la saisie est préremplie et l'utilisateur vérifie : rien n'est enregistré tout seul. */

/* ---------- 1. comprendre les lignes ---------- */
const TK_CUR = [["MAD", /\b(?:mad|dhs?|dirhams?)\b|درهم/], ["EUR", /€|\b(?:eur|euros?)\b/], ["GBP", /£|\bgbp\b/], ["USD", /\$|\busd\b/]];
const TK_STRONG = /\bttc\b|net a payer|(?:total|reste|montant|somme) a (?:payer|regler)|\ba payer\b|total general|grand total|(?:amount|total|balance) due|total to pay|total a pagar|importe total|المبلغ الاجمالي|المجموع الكلي|المبلغ المستحق|الواجب|للاداء|الصافي/;
const TK_TOTAL = /\btotal\b|جموع|الاجمالي/;
const TK_AMOUNT = /\b(?:montant|somme|importe|amount|a regler)\b|المبلغ/;
const TK_CARD = /\b(?:cb|carte|card|visa|mastercard|emv|tarjeta|cmi)\b|بطاقة/;
const TK_CASH = /\b(?:especes?|cash|efectivo|recu|donne|tendered|entregado|cheque)\b|نقدا|المدفوع/;
const TK_CHANGE = /\b(?:rendu|rendre|monnaie|change|cambio|vuelto)\b|الباقي/;
const TK_NOT = /\b(?:sous|sub) ?-? ?total|subtotal|total (?:ht|h\.t|hors|tva|remise|articles?|items?)|\b(?:ht|h\.t\.?|tva|tax|taxes|vat|iva|remise|reduction|discount|descuento|economies?|economise|fidelite|points?|cumule|cagnotte|prix unitaire|pourboire|tip|solde|capital)\b|ضريبة|الضريبة|خصم|المجموع الفرعي/;
/* sans accents ni majuscules, chiffres arabes ramenés à 0-9 ; un 0 au milieu des lettres est un « o » mal lu */
const tkNorm = s => norm(String(s).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0).replace(/٫/g, ",").replace(/٬/g, " ").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u0640]/g, ""))
  .replace(/[أإآ]/g, "ا").replace(/([a-z])0(?=[a-z])/g, "$1o").replace(/\bt[o0]ta[l1i|](?=\W|$)/g, "total").replace(/\s+/g, " ");

/* montants d'une ligne, en centimes ; ne prend ni les dates, ni les pourcentages, ni les poids, ni les prix au litre */
function tkAmounts(n, loose) {
  const out = [], re = /(?<![\d.,:\/-])(\d{1,3}(?:[ .,]\d{3})+|\d{1,7}) ?[.,] ?(\d{2})(?![\d.,]*\d| ?%| ?[\/:-] ?\d| ?(?:kg|g|gr|l|cl|ml)\b| ?[^\s\d]{0,3} ?\/ ?(?:kg|l|litre|u)\b)/g;
  for (const m of n.matchAll(re)) out.push(+(m[1].replace(/\D/g, "") + m[2]));
  if (!out.length) { /* « 45 DH » : sans centimes, seulement à côté d'une devise ou sur la ligne du total */
    for (const m of n.matchAll(/(?<![\d.,:\/-])(\d{1,6}) ?(?:dhs?|mad|eur|euros?|€|\$|£|درهم)(?![a-z\/])|[$€£] ?(\d{1,6})(?![\d.,])/g)) out.push(+(m[1] || m[2]) * 100);
    if (!out.length && loose) { const m = n.match(/[^\d.,:\/-](\d{1,6})$/); if (m) out.push(+m[1] * 100); }
  }
  return out.filter(v => v > 0 && v < 1e9);
}

const TK_MONTHS = ("jan ene ينا|fev feb فبر|mar مار|avr apr abr ابر|mai may ماي|juin jun يون|juil jul يول|aou aug ago غشت|sep شتن|oct اكت|nov نون|dec dic دجن").split("|").map(x => x.split(" "));
const tkMonth = w => TK_MONTHS.findIndex(l => l.some(x => w.startsWith(x))) + 1;
/* date du ticket : ni dans le futur (un jour toléré), ni vieille de plus de deux ans ; sinon mieux vaut ne rien remplir */
function tkDate(rows, cur) {
  const max = addDays(today(), 1), min = addDays(today(), -731);
  const mk = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 100) y += 2000; const s = y + "-" + pad(m) + "-" + pad(d); return m >= 1 && m <= 12 && d >= 1 && d <= +lastDay(y + "-" + pad(m)).slice(8) && s <= max && s >= min ? s : ""; };
  for (const r of rows) {
    if (/\b(?:exp|expire|expiration|valable|valid|peremption|lot)\b/.test(r.n)) continue;
    let m, s = "";
    if ((m = r.n.match(/(?<!\d)(20\d{2}) ?[\/.-] ?(\d{1,2}) ?[\/.-] ?(\d{1,2})(?!\d)/))) s = mk(m[1], m[2], m[3]);
    if (!s && (m = r.n.match(/(?<![\d.,])(\d{1,2}) ?[\/.-] ?(\d{1,2}) ?[\/.-] ?(20\d{2}|\d{2})(?!\d)/))) s = cur === "USD" ? mk(m[3], m[1], m[2]) || mk(m[3], m[2], m[1]) : mk(m[3], m[2], m[1]) || mk(m[3], m[1], m[2]);
    if (!s && (m = r.n.match(/(?<!\d)(\d{1,2}) ?(?:de )?([a-z\u0621-\u064a]{3,10})\.?,? ?(?:de )?(20\d{2})(?!\d)/)) && tkMonth(m[2])) s = mk(m[3], tkMonth(m[2]), m[1]);
    if (!s && (m = r.n.match(/\b([a-z]{3,9})\.? (\d{1,2}),? (20\d{2})(?!\d)/)) && tkMonth(m[1])) s = mk(m[3], tkMonth(m[1]), m[2]);
    if (s) return s;
  }
  return "";
}

/* commerçant : un libellé déjà saisi s'il est écrit en haut du ticket, sinon l'une des premières lignes, de préférence la plus grosse */
const TK_NOSHOP = /\b(?:tel|telephone|fax|ice|rc|siret|patente|if|tva|nif|cif|ticket|facture|factura|invoice|receipt|recu|caisse|caissiere?|cashier|server|serveur|date|heure|table|bienvenue|welcome|bienvenidos|merci|www|http|email|rue|avenue|av|bd|bld|boulevard|street|road|route|calle|quartier|lot|km|cedex|duplicata|copie|client|description|qte|article|prix)\b|\.(?:com|ma|fr|es)\b|هاتف|شارع|فاتورة|تاريخ|زنقة|حي /;
function tkShop(rows, known) {
  const first = rows.findIndex(r => tkAmounts(r.n).length), top = rows.slice(0, Math.min(8, first < 0 ? 8 : Math.max(first, 1)));
  const words = new Set(top.flatMap(r => r.n.split(/[^\p{L}\p{M}]+/u)));
  for (const k of known) { const w = guessWords(k); if (w.length && w.join("").length > 3 && w.every(x => words.has(tkNorm(x)))) return k; }
  let best = "", bs = 0; const hs = top.map(r => r.h || 0).sort((a, b) => a - b), mid = hs[hs.length >> 1] || 1;
  top.forEach((r, i) => {
    const s = r.s.replace(/[\u200e\u200f]/g, "").replace(/\s*[|\\]\s*/g, " ").replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, "").replace(/[,\s]+(?:S\.?A\.?R\.?L\.?|S\.?A\.?S?\.?|S\.?L\.?)$/i, "").trim(), l = (s.match(/\p{L}/gu) || []).length, d = (s.match(/\d/g) || []).length;
    if (l < 3 || d > 3 || l < s.replace(/\s/g, "").length * .7 || r.c < TK_LOW || TK_NOSHOP.test(r.n)) return;
    const sc = 10 - i * 1.5 + Math.min(6, Math.max(0, (r.h || mid) / mid - 1) * 10); if (sc > bs) { bs = sc; best = s; }
  });
  if (best && best === best.toUpperCase()) best = best.toLowerCase().replace(/(^|[\s\-'’.&(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  return best.slice(0, 40).trim();
}

/* en dessous de TK_MIN, aucun libellé ne désigne le total : on propose les montants lus sans en choisir un ; à partir de TK_SURE, le total est net */
const TK_MIN = 25, TK_SURE = 45;
/* confiance (0 à 100) sous laquelle une ligne est sans doute mal lue */
const TK_LOW = 45;
/* rows : [{s: texte, h: hauteur, c: confiance 0-100}] de haut en bas ; known : libellés déjà saisis, du plus récent au plus ancien */
function ticketParse(lines, known = []) {
  const rows = lines.filter(r => r.s && r.s.trim()).map(r => ({s: r.s.trim(), n: tkNorm(r.s), h: r.h || 0, c: r.c ?? 100}));
  const count = TK_CUR.map(([c, re]) => [c, rows.filter(r => r.c >= TK_LOW && re.test(r.n)).length]).sort((a, b) => b[1] - a[1])[0], cur = count[1] ? count[0] : "";
  const by = new Map(), cash = [], change = []; let up = 0;
  rows.forEach(r => {
    const strong = TK_STRONG.test(r.n), not = !strong && TK_NOT.test(r.n), total = !not && TK_TOTAL.test(r.n), label = strong ? 60 : not ? -60 : total ? 50 : TK_AMOUNT.test(r.n) ? 40 : 0;
    const am = tkAmounts(r.n, strong || total);
    if (TK_CHANGE.test(r.n)) { change.push(...am); up = 0; return; }
    if (TK_CASH.test(r.n)) { cash.push(...am); up = 0; return; }
    /* le montant peut être lu sur la ligne juste au-dessous de « TOTAL » */
    const from = label || ((r.n.match(/\p{L}/gu) || []).length < 5 ? up : 0) || (TK_CARD.test(r.n) ? 30 : 0);
    up = label > 0 && !am.length ? label - 5 : 0;
    am.forEach((v, i) => { const x = by.get(v) || {v, s: -99, n: 0}; x.s = Math.max(x.s, from + i); if (from >= 0) x.n++; by.set(v, x); });
  });
  const all = [...by.values()], top = Math.max(0, ...all.filter(x => x.s >= 0).map(x => x.v));
  for (const x of all) {
    if (x.n > 1 && x.s > 0) x.s += 15;
    if (x.v === top) x.s += 12;
    if (cash.some(a => change.some(b => a - b === x.v))) x.s += 40;
  }
  all.sort((a, b) => b.s - a.s || b.v - a.v);
  const good = all.filter(x => x.s > 0), one = good[0] || null;
  return {amt: one && one.s >= TK_MIN ? one.v : cash.length === 1 && !change.length ? cash[0] : 0, score: one ? one.s : 0,
    alts: [...(one && one.s < TK_MIN ? good : good.slice(1)), ...all.filter(x => x.s === 0)].map(x => x.v).slice(0, 3), date: tkDate(rows, cur), shop: tkShop(rows, known), cur};
}

/* réunit la lecture en latin (a) et la lecture en arabe (b) : le total le plus sûr, et le nom arabe s'il y en a un */
function ticketMerge(a, b) {
  const m = b.score > a.score ? b : a, o = m === a ? b : a, amt = m.amt || o.amt;
  return {...m, amt, date: a.date || b.date, shop: /[\u0621-\u064a]/.test(b.shop) || !a.shop ? b.shop || a.shop : a.shop, cur: m.cur || o.cur, alts: [...new Set([...m.alts, ...(o.score > 0 && o.amt ? [o.amt] : []), ...o.alts])].filter(v => v !== amt).slice(0, 3)};
}

/* morceaux de texte et leur place (0 à 1, origine en haut à gauche) → lignes : le libellé et son montant sont souvent lus séparément.
   « a » est la pente du morceau ; sur une photo prise de biais elle change du haut au bas du ticket, d'où la droite a = p + q·y. */
function ticketRows(items) {
  let n = 0, sy = 0, sa = 0, syy = 0, sya = 0;
  for (const i of items) if (i.w > .12) { const w = i.w, y = i.y + i.h / 2, a = i.a || 0; n += w; sy += w * y; sa += w * a; syy += w * y * y; sya += w * y * a; }
  const v = n * syy - sy * sy, q = v > n * n * .002 ? (n * sya - sy * sa) / v : 0, p = n ? (sa - q * sy) / n : 0;
  const l = items.map(i => { const y = i.y + i.h / 2; return {...i, m: y - (p + q * y) * (i.x + i.w / 2 - .5)}; }).sort((a, b) => a.m - b.m), rows = [];
  for (const i of l) {
    const r = rows[rows.length - 1], apart = r && r.l.every(o => Math.min(o.x + o.w, i.x + i.w) - Math.max(o.x, i.x) < .3 * Math.min(o.w, i.w)); /* deux morceaux l'un au-dessus de l'autre ne sont pas sur la même ligne */
    if (apart && Math.abs(i.m - r.m) < Math.min(i.h, r.h) * .6) { r.l.push(i); r.m = r.l.reduce((t, x) => t + x.m, 0) / r.l.length; r.h = Math.max(r.h, i.h); } else rows.push({l: [i], m: i.m, h: i.h});
  }
  return rows.map(r => ({s: r.l.sort((a, b) => a.x - b.x).map(x => x.s).join("  "), h: r.h, c: Math.min(...r.l.map(x => x.c ?? 100))}));
}

/* ---------- 2. lire la photo ---------- */
const TK_DIR = "js/lecteur/", TK_IDLE = 60000;
let tkJob = null, tkTimer = 0;
const tkScript = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error(src)); }; document.head.appendChild(s); });
async function tkWorker() {
  if (!window.Tesseract) await tkScript(TK_DIR + "tesseract.min.js");
  const at = f => new URL(TK_DIR + f, document.baseURI).href;
  return Tesseract.createWorker("fra", 1, {workerPath: at("worker.min.js"), corePath: at("moteur-simd.js"), langPath: at("").replace(/\/$/, ""), workerBlobURL: false, gzip: false, cacheMethod: "none", errorHandler() {}});
}
/* le moteur prend beaucoup de mémoire : il est refermé une minute après le dernier ticket */
function tkFree() { const j = tkJob; tkJob = null; clearTimeout(tkTimer); if (j) j.then(w => w.terminate()).catch(() => {}); }
async function tkOcr(cv, langs) {
  clearTimeout(tkTimer);
  try {
    const w = await (tkJob = tkJob || tkWorker());
    await w.reinitialize(langs, 1);
    await w.setParameters({tessedit_pageseg_mode: "6", user_defined_dpi: "200"});
    const r = await w.recognize(cv, {}, {blocks: true, text: false});
    tkTimer = setTimeout(tkFree, TK_IDLE);
    return (r.data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => ({s: l.text, h: l.bbox.y1 - l.bbox.y0, c: l.confidence}));
  } catch (e) { tkFree(); throw e; }
}
/* photo redressée (sens de l'appareil), réduite à une taille utile à la lecture ; plus grande que la photo jointe à l'opération */
async function tkCanvas(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const r = Math.min(1, 2400 / Math.max(img.width, img.height)), cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.width * r)); cv.height = Math.max(1, Math.round(img.height * r));
    const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
/* une lecture : ar = false pour les lettres latines, true pour l'arabe (mêlé de latin) */
async function tkLines(cv, ar) {
  const nat = PLATFORM === "ios" ? NP("FloussiTicket") : null;
  if (nat) {
    try { const r = await nat.read({image: cv.toDataURL("image/jpeg", .85).split(",")[1], ar}); if (r && r.items && r.items.length) return ticketRows(r.items); }
    catch (e) {} /* module en échec, ou iPhone trop ancien pour l'arabe : on continue avec Tesseract */
  }
  return tkOcr(cv, ar ? "ara+fra" : "fra");
}
async function ticketRead(file) {
  const cv = await tkCanvas(file), known = [...new Set(allTx().filter(t => t.t === "dep" && t.note).sort(txCmp).map(t => t.note))].slice(0, 300);
  const l1 = await tkLines(cv, false), a = ticketParse(l1, known);
  /* des lettres arabes lues comme du latin ne donnent rien de sûr (confiance basse) : on relit alors en arabe et on réunit les deux */
  if (LANG !== "ar" && a.score >= TK_SURE && a.date && a.shop && l1.filter(r => r.c < TK_LOW).length < 2) return a;
  return ticketMerge(a, ticketParse(await tkLines(cv, true), known));
}

/* ---------- 3. préremplir la saisie ---------- */
const canTicket = d => d.kind !== "rec" && !d.id && d.t === "dep" && !d.split;
/* sur Android, l'appli installée n'offre l'appareil photo que si on le demande : deux boutons ; ailleurs, le téléphone propose le choix */
const tkInput = (id, label, cam) => `<label class="filebtn"><input type="file" id="${id}" class="tk-in" accept="image/*"${cam ? ' capture="environment"' : ""}><span class="btn ghost sm">${label}</span></label>`;
/* avant la lecture : un petit bouton à côté de la calculette (deux sur Android) */
const tkSmall = (id, label, long, cam) => `<label class="signb dit-tg tk-s"><input type="file" id="${id}" class="tk-in" accept="image/*"${cam ? ' capture="environment"' : ""} aria-label="${esc(long)}">${btnIc("📷")}<span aria-hidden="true">${label}</span></label>`;
const tkFirst = () => PLATFORM === "android" ? tkSmall("f-ticket", L("Ticket"), L("Photographier un ticket"), true) + tkSmall("f-ticket2", L("Photo"), L("Choisir une photo")) : tkSmall("f-ticket", L("Ticket"), L("Remplir avec un ticket"));
const tkButtons = () => PLATFORM === "android" ? tkInput("f-ticket", btnIc("📷") + " " + L("Photographier un ticket"), true) + tkInput("f-ticket2", L("Choisir une photo"))
  : tkInput("f-ticket", btnIc("📷") + " " + L("Lire un autre ticket"));
function tkBox(d) {
  if (!canTicket(d)) return "";
  const k = d.tk; if (!k) return `<span class="tk-0" id="tk-box">${isPro() ? tkFirst() : `<button type="button" class="signb dit-tg" data-act="pro" data-why="ticket" data-unlock="${esc(tkFirst())}" aria-label="${esc(L("Remplir avec un ticket"))}, Premium">${btnIc("📷")}<span>${L("Ticket")}</span>${proCrown()}</button>`}</span>`;
  if (k.busy) return `<div class="tk" id="tk-box"><p class="tk-m" id="tk-res" role="status" tabindex="-1"><span class="tk-spin" aria-hidden="true"></span>${L("Lecture du ticket…")}</p></div>`;
  /* total net : les prix des articles n'apporteraient que du bruit */
  const a = acc(d.acc), r = {...k.r, alts: k.r.score >= TK_SURE + 15 ? [] : k.r.alts}, cur = a ? a.cur : base(), found = [r.amt && L("montant"), r.date && L("date"), r.shop && L("commerçant")].filter(Boolean);
  const msg = !found.length && !r.alts.length ? L("Rien n'a pu être lu sur ce ticket. Reprenez la photo à plat et bien éclairée, ou saisissez la dépense à la main.")
    : r.amt ? Lf("Lu sur le ticket : {l}. Vérifiez avant d'enregistrer.", {l: found.join(", ")}) : r.alts.length ? L("Le total n'est pas sûr : choisissez-le ou tapez-le.") : L("Le montant n'a pas pu être lu : tapez-le.");
  const other = r.cur && a && r.cur !== a.cur && (r.amt || r.alts.length) ? Lf("Le ticket semble être en {c}, le compte est en {d} : vérifiez le compte.", {c: r.cur, d: a.cur}) : "";
  return `<div class="tk" id="tk-box"><div class="tk-r" id="tk-res" role="group" tabindex="-1" aria-label="${esc(L("Résultat de la lecture du ticket"))}"><p class="tk-m">${esc(msg)}</p>${other ? `<p class="tk-m tk-w">${esc(other)}</p>` : ""}
    ${r.alts.length ? `<div class="tk-alts" role="group" aria-label="${esc(L("Autres montants lus"))}"><small>${r.amt ? L("Autres montants lus") : L("Montants lus")}</small>${r.alts.map(v => `<button type="button" class="pill-btn num" data-act="tk-amt" data-v="${v}">${esc(!a || (r.cur && r.cur !== cur) ? NF.format(v / 100) : fmt(v, cur))}</button>`).join("")}</div>` : ""}
    <div class="tk-b">${tkButtons()}</div></div></div>`;
}
/* on ne remplace que ce qui est vide ou ce qu'un ticket précédent avait rempli : jamais ce que l'utilisateur a tapé */
function tkFill(d, r) {
  const was = d.tkSet || {}, set = d.tkSet = {}, put = (k, v, free) => { if (v && (free || d[k] === was[k])) d[k] = set[k] = v; else if (was[k] && d[k] === was[k]) d[k] = k === "date" ? today() : ""; };
  put("amtS", r.amt ? plain(r.amt) : "", !String(d.amtS || "").trim());
  put("date", r.date, d.date === today() && !d.time);
  put("note", r.shop, !String(d.note || "").trim());
}
async function tkFile(file) {
  const d = draft; if (!d || !isPro()) return;
  const show = () => { if (draft === d && $("#tk-box")) { renderTx("tk-res"); return true; } };
  readTx(); d.tk = {busy: 1}; show(); announce(L("Lecture du ticket…"));
  let r; const ph = toPhoto(file).catch(() => null);
  try { r = await ticketRead(file); } catch (e) { r = null; }
  const img = await ph;
  /* saisie fermée ou enregistrée pendant la lecture : on ne touche à rien */
  if (draft !== d || !$("#tk-box")) { d.tk = null; return; }
  readTx();
  if (!r || !img) { d.tk = null; show(); return err(img ? L("Le ticket n'a pas pu être lu sur cet appareil. Saisissez la dépense à la main.") : L("Cette image n'a pas pu être lue. Essayez une photo au format JPEG ou PNG.")); }
  d.photo = img; d.tk = {r}; tkFill(d, r); show();
  if (d.note) guessForDraft(d); /* la catégorie suit le commerçant, comme pour un libellé tapé */
  announce($("#tk-res .tk-m").textContent);
}
function tkAmt(v) { readTx(); draft.amtS = draft.tkSet.amtS = plain(v); renderTx("f-amt"); announce(L("Montant") + " : " + plain(v)); }
