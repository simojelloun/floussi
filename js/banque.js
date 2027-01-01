"use strict";
/* ================= dépense proposée depuis une notification de la banque (iPhone, iOS 27 et plus) =================
   CozyMoney ne peut pas lire les notifications des autres applis. L'app Raccourcis, elle, sait donner le texte d'une notification
   à une action : l'utilisateur crée une fois cette automatisation et choisit l'appli de sa banque.
   1. l'action native (mobile/natif/ios/Siri/NoterBanque.swift) range le texte dans BANK_DIR, sans ouvrir l'appli ;
   2. bankDrain() le lit à l'ouverture, bankParse() y cherche le montant, le commerçant et la date, puis le fichier est effacé ;
   3. l'Accueil propose la dépense ; toucher la ligne remplit la saisie. Rien n'est enregistré sans l'utilisateur.
   Tout se passe sur l'appareil. Une notification mal comprise : l'ajouter à tests/banque.spec.js, puis corriger les listes de mots.
   Réglages propres à l'appareil : P.bank = {acc: compte de la banque, last: dernière notification reçue, ok: un montant y a été trouvé, list: propositions}. */
const BANK_DIR = "floussi/banque", BANK_MAX = 30, BANK_DAYS = 30;
/* lien iCloud du raccourci tout prêt, avec son automatisation (voir mobile/WIDGET.md) ; vide : l'écran explique comment la créer */
const BANK_LINK = "";
const bankHere = () => PLATFORM === "ios";
const bankP = () => P.bank && typeof P.bank === "object" ? P.bank : (P.bank = {});
const bankList = () => Array.isArray(bankP().list) ? bankP().list : [];

/* ---------- 1. comprendre le texte ---------- */
/* ce qui n'est pas un mouvement d'argent : paiement refusé ou annulé, code à usage unique, demande d'accord */
const BK_NO = /refus|rejet|echou|echec|declin|annul|insuffisan|\bfailed\b|rechazad|denegad|cancelad|رفض|مرفوض|فشل|الغاء|\botp\b|3d ?secure|usage unique|one[- ]time|\bcode (?:de |d')?(?:confirm|valid|verif|secur|autoris|paiement|secret|est\b|is\b|:)|\b(?:verification|security) code|codigo de (?:verif|segur|confirm)|رمز|\b(?:validez|confirmez|autorisez|approuvez|authentifiez)\b|\b(?:approve|confirm) (?:your|the|this)\b|\b(?:confirma|autoriza) (?:tu|el|la)\b/;
const BK_REFUND = /rembours|refund|reembols|devolucion|استرجاع|استرداد/;
const BK_OUT = /\b(?:debite|debit|debited|retrait|retire|prelevement|preleve|achat|purchase|spent|withdraw\w*|charged|compra|retiro|retirada|cargo|gastado)\b|شراء|سحب|خصم|اقتطاع/;
const BK_IN = /\b(?:recu|recue|recus|recevez|credite|creditee|versement|encaisse|salaire|received|credited|deposit\w*|recibid[oa]|has recibido|abono|ingreso|nomina)\b|(?<!carte de )\bcredit (?:de|of|d')|ايداع|توصلت|استلمت|استلام|تحويل وارد|دائن/;
const BK_MOVE = /\b(?:paiement|paye|paid|payment|pago|pagado|transaction|operation|virement|transfert|transfer|transferencia|sent|envoye|montant|amount|importe)\b|اداء|دفع|تحويل|عملية|مبلغ/;
const BK_PROMO = /\b(?:promo\w*|offres?|offer|oferta|gagnez|profitez|beneficiez|jusqu'?a|up to|hasta|cashback|parrain\w*|win|gana|tirage|reduction|remise|discount|descuento)\b|عرض|اربح|تخفيض/;
const BK_BAL = /\b(?:solde|disponible|dispo|balance|available|saldo|plafond|limite?|frais|fees?|commission|comision)\b|رصيد|المتبقي|المتوفر|رسوم|عمولة/;
const bkLast = (re, s) => { let p = -1; for (const m of s.matchAll(new RegExp(re.source, "g"))) p = m.index; return p; };
function bkCur(w) {
  if (!w) return ""; const c = ditCur(ditNorm(w)); if (c) return c.div === 1 ? c.code : "";
  return /^[A-Z]{3}$/.test(w) && WORLD_CUR.includes(w) ? w : "";
}
/* montants du texte, avec leur devise ; bal : c'est un solde, un plafond ou des frais */
function bkAmounts(s) {
  const out = []; let end = 0;
  for (const m of s.matchAll(/(?<![\d.,*•xX#\/:])(?:\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,3})?)(?![\d*•\/:%]|[.,]\d)/g)) {
    const a = m.index, b = a + m[0].length, pre = s.slice(end, a), post = s.slice(b, b + 24);
    const cur = bkCur((/^[ \u00a0\u202f]?([€$£]|\p{L}+)/u.exec(post) || [])[1]) || bkCur((/([€$£]|\p{L}+)[ \u00a0\u202f]?[-−+]?$/u.exec(pre) || [])[1]), c = ditCents(m[0]), n = tkNorm(pre);
    if (!(c > 0) || c >= 1e10 || (!cur && !/(?:montant|amount|importe|مبلغ)(?: de| of)? ?:? ?$/.test(n))) continue;
    const mv = Math.max(bkLast(BK_OUT, n), bkLast(BK_IN, n), bkLast(BK_MOVE, n));
    out.push({c, cur, at: a, bal: bkLast(BK_BAL, n) > mv || /^ ?\S{0,8} ?(?:disponibles?|available|de solde)\b/.test(tkNorm(post))}); end = b;
  }
  return out;
}
/* commerçant (ou la personne qui a payé) : ce qui suit « chez », « à », « at »…, jusqu'à la date, la carte ou la ponctuation */
const BK_STOP = /\s*(?:[,;:()|\n]|\.(?=\s|$)|\s[-–]\s|\s(?:le|du|on|el|à|a|at|las|de|ref|réf|n°)\s*(?=[\d*•])|\s(?:le|on|el)\s+(?=\p{L}+\s\d)|\s(?:avec|par|via|with|using|con|carte|card|tarjeta|pour|solde|montant|nouveau|new|votre|your|today|hier|yesterday|hoy|ayer|aujourd|بتاريخ|يوم|بواسطة|ببطاقة|رصيد|على|في)(?=[\s.'’]|$)|\s\d{1,2}[\/:]\d{2}|\s[*•]).*$/isu;
function bkShop(s, rev) {
  const find = [/(?<![\p{L}])(?:chez|auprès de|commerçant|marchand|merchant|comercio|bénéficiaire|لدى|عند)\s*:?\s+(.+)/isu, /(?<![\p{L}])(?:at|à|en|to|vers|الى|إلى)\s+(?=\p{Lu}|[\u0621-\u064a])(.+)/su];
  if (rev) find.unshift(/(?<![\p{L}])(?:de la part de|de|from|من)\s+(?=\p{Lu}|[\u0621-\u064a])(.+)/su);
  for (const re of find) {
    const m = re.exec(s); if (!m) continue;
    let t = (" " + m[1]).replace(BK_STOP, "").replace(/\s+/g, " ").trim().replace(/[\s.\-–*]+$/, "");
    if ((t.match(/\p{L}/gu) || []).length < 2 || bkCur(t)) continue;
    if (t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|[\s\-'’.&(])(\p{L})/gu, (x, a, b) => a + b.toUpperCase());
    return t.slice(0, 40).trim();
  }
  return "";
}
/* at : moment où la notification est arrivée. Rend {t, amt (centimes), cur, note, date, time}, ou null s'il n'y a rien à proposer */
function bankParse(text, at) {
  const s = String(text || "").replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/٫/g, ",").replace(/٬/g, " ").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/’/g, "'").slice(0, 600), n = tkNorm(s);
  if (BK_NO.test(n)) return null;
  const all = bkAmounts(s).filter(x => !x.bal), mine = (acc(bankP().acc) || {}).cur; if (!all.length) return null;
  const x = all.find(x => x.cur && x.cur === mine) || all.find(x => x.cur) || all[0];
  if (BK_PROMO.test(n)) { const pre = tkNorm(s.slice(Math.max(0, x.at - 40), x.at)); if (BK_PROMO.test(pre) || !(BK_OUT.test(pre) || BK_IN.test(pre) || BK_MOVE.test(pre))) return null; }
  const t = BK_REFUND.test(n) || (BK_IN.test(n) && !BK_OUT.test(n)) ? "rev" : "dep";
  const d0 = new Date(at), day = ymd(d0), {tk} = ditTokens(s), w = tk.map(k => k.w), d = ditDate(tk, i => !!ditCur(w[i])), hm = ditTime(tk);
  const date = d && d <= day && d >= addDays(day, -10) ? d : day;
  return {t, amt: x.c, cur: x.cur, note: bkShop(s, t === "rev"), date, time: hm || (date === day ? pad(d0.getHours()) + ":" + pad(d0.getMinutes()) : "")};
}

/* ---------- 2. recevoir ---------- */
let bkBusy = false;
async function bankDrain() {
  if (!bankHere() || demo || !S || bkBusy) return; bkBusy = true;
  try {
    const files = (await NFS.list(BANK_DIR, "LIBRARY")).filter(f => /^\d+-.*\.txt$/.test(f)).sort(), B = bankP(), old = bankList(); let n = 0;
    let list = old.filter(x => x.at > Date.now() - BANK_DAYS * 864e5);
    for (const f of files) {
      const txt = await NFS.read(BANK_DIR + "/" + f, "LIBRARY"), at = parseInt(f, 10);
      if (txt == null) continue; /* illisible pour l'instant : on réessaiera */
      if (isPro() && !list.some(x => x.id === f)) { const r = bankParse(txt, at); B.last = at; B.ok = r ? 1 : 0; if (r) { list.push({id: f, at, txt: txt.trim().slice(0, 300), ...r}); n++; } }
      /* la proposition est gardée avant d'effacer le fichier : une fermeture entre les deux ne perd rien */
      B.list = list = list.slice(-BANK_MAX); savePrefs(); await NFS.del(BANK_DIR + "/" + f, "LIBRARY");
    }
    if (list.length !== old.length) { B.list = list; savePrefs(); }
    if (files.length || list.length !== old.length) { if ((tab === "accueil" || tab === "banque") && $("#wrap").hidden) render(); }
    if (n) announce(plur(n, L("dépense proposée depuis votre banque"), L("dépenses proposées depuis votre banque")));
  } finally { bkBusy = false; }
}
function bankDrop(id) { const B = bankP(); B.list = bankList().filter(x => x.id !== id); savePrefs(); }
/* opération enregistrée depuis une proposition (saveTx, saveSplit) */
const bankDone = d => { if (d && d.bank) bankDrop(d.bank); };
/* « Tout effacer » et code oublié : ni proposition ni texte de la banque ne restent */
async function bankForget() { if (P.bank) { delete P.bank; savePrefs(); } if (bankHere()) for (const f of await NFS.list(BANK_DIR, "LIBRARY")) await NFS.del(BANK_DIR + "/" + f, "LIBRARY"); }

/* ---------- 3. proposer ---------- */
/* la même somme est déjà notée à un jour près, ou proposée deux fois (la banque et Apple Pay préviennent souvent toutes les deux) : on le signale, sans rien retirer */
const bankTwin = x => keptTx().some(t => t.t === x.t && Math.abs(t.amt) === x.amt && Math.abs(dayN(t.date) - dayN(x.date)) <= 1) || bankList().some(o => o.id !== x.id && o.t === x.t && o.amt === x.amt && o.at <= x.at && x.at - o.at < 6e5);
const bankAmt = x => { const c = x.cur || (acc(bankP().acc) || {cur: base()}).cur; return hideAmt() ? MASK : (x.t === "rev" ? "+" : "−") + (hasCur(c) ? fmt(x.amt, c) : NF.format(x.amt / 100) + " " + c); };
function bankBlock() {
  if (demo || !bankHere() || !isPro()) return ""; const l = [...bankList()].reverse(); if (!l.length) return "";
  return `<section class="bk" aria-labelledby="bk-t"><h2 class="sec-h" id="bk-t">${L("À vérifier, d'après votre banque")}</h2><ul class="card rows">${l.map(x => { const nm = x.note || (x.t === "rev" ? L("Revenu") : L("Dépense")), tw = bankTwin(x), sub = dm(x.date) + (x.time ? " · " + x.time : "");
    return `<li><button type="button" class="row" data-act="bank-open" data-id="${esc(x.id)}" aria-label="${esc(nm + ", " + (hideAmt() ? L("Montants cachés") : bankAmt(x)) + ", " + sub + (tw ? ", " + L("peut-être déjà notée") : "") + ". " + L("Vérifier et enregistrer"))}">${icChip("🏦")}<span class="t"><b>${esc(nm)}</b><small>${esc(sub)}${tw ? ` · <span class="bk-tw">${L("peut-être déjà notée")}</span>` : ""}</small></span><span class="amt num ${x.t}">${esc(bankAmt(x))}</span></button><button type="button" class="bk-x" data-act="bank-drop" data-id="${esc(x.id)}" aria-label="${esc(L("Ignorer") + " " + nm)}">×</button></li>`; }).join("")}</ul></section>`;
}
function bankOpen(id) {
  const x = bankList().find(x => x.id === id); if (!x || needPro("banque")) return;
  openTx(null, x.t); if (!draft) return;
  const d = draft, a = acc(bankP().acc), same = accSorted().filter(o => o.cur === x.cur);
  Object.assign(d, {bank: x.id, bankTxt: x.txt, ditOn: false, amtS: plain(x.amt), date: x.date, time: x.time, note: x.note});
  /* compte : celui choisi dans les réglages, sinon le seul qui existe dans cette devise ; autrement, c'est à l'utilisateur de choisir */
  if (a && (!x.cur || a.cur === x.cur)) d.acc = a.id; else if (same.length === 1) d.acc = same[0].id; else if (x.t === "rev" && same.length) d.acc = same[0].id;
  const g = x.note ? guessCat(x.note, guessIndex(x.t)) : "", c = g || ditCat(ditTokens(x.note).tk.map(t => t.w), x.t);
  if (c) { d.cat = c; d.catAuto = !!g; d.catTouched = !g; }
  const o = acc(d.acc); d.bankW = x.cur && o && o.cur !== x.cur ? x.cur : "";
  renderTx(needCat(d.t, d.cat) ? "f-cat-btn" : !o ? "f-acc-btn" : '[type="submit"]'); announce(L("Saisie remplie d'après votre banque. Vérifiez, puis enregistrez."));
}
/* dans la saisie : le texte de la banque, pour comparer */
const bankBox = d => !d.bankTxt ? "" : `<div class="bk-box"><small>${L("Texte de la notification")}</small><p dir="auto">${esc(d.bankTxt)}</p></div>${d.bankW ? `<p class="hint bk-tw" style="margin:0">${esc(Lf("Ce montant est en {c} : vérifiez le compte et le montant.", {c: d.bankW}))}</p>` : ""}`;

/* ---------- 4. Réglages › Paiements de ma banque ---------- */
function bankSummary() { const n = bankList().length; return n ? plur(n, L("opération à vérifier"), L("opérations à vérifier")) : bankP().last ? L("Actif") : L("Proposer mes dépenses depuis ses notifications"); }
function vBanque() {
  const back = backLink("reglages"), lead = L("Quand votre banque vous prévient d'un paiement, CozyMoney vous propose la dépense, déjà remplie. Vous vérifiez, puis vous enregistrez.");
  if (!bankHere()) return back + `<div class="card"><p style="margin:0">${L("Cette fonction existe seulement dans l'appli pour iPhone.")}</p></div>`;
  if (!isPro()) return back + proTeaser(L("Dépenses proposées par votre banque"), lead, "banque");
  const B = bankP(), at = B.last ? new Date(B.last) : null;
  const step = (n, t, body) => `<li class="tr-step"><span class="tr-n" aria-hidden="true">${n}</span><div><b>${t}</b><p class="hint">${body}</p></div></li>`;
  const open = (href, t) => `<a class="btn" href="${esc(href)}">${t}</a>`;
  const steps = BANK_LINK ? open(BANK_LINK, L("Installer le raccourci")) + `<ol class="plain">${step(1, L("Ajoutez le raccourci"), L("Touchez « Ajouter le raccourci » dans l'app Raccourcis."))}${step(2, L("Choisissez votre banque"), L("Dans l'automatisation « Notification », touchez « App » et choisissez l'appli de votre banque. Gardez « Exécuter immédiatement »."))}${step(3, L("Activez l'automatisation"), L("Elle arrive désactivée : dans Raccourcis › Automatisation, activez-la."))}</ol>`
    : `<ol class="plain">${step(1, L("Créez l'automatisation"), L("Dans l'app Raccourcis, ouvrez Automatisation, touchez +, puis choisissez « Notification »."))}${step(2, L("Choisissez votre banque"), L("Touchez « App », choisissez l'appli de votre banque, puis « Exécuter immédiatement »."))}${step(3, L("Ajoutez l'action de CozyMoney"), L("Cherchez CozyMoney et choisissez « Proposer une dépense depuis ma banque ». Dans « Texte de la notification », mettez la variable « Notification »."))}</ol>` + open("shortcuts://", L("Ouvrir Raccourcis"));
  return back + `<div class="card bk-s"><p style="margin:0">${lead}</p>
    <p class="hint" role="status" style="margin:0">${at ? esc(Lf("Dernière notification reçue : {d}.", {d: dm(ymd(at)) + " " + pad(at.getHours()) + ":" + pad(at.getMinutes())}) + " " + (B.ok ? L("Un montant y a été trouvé.") : L("Rien à proposer dans celle-ci."))) : L("Aucune notification reçue pour l'instant.")}</p>
    <label class="f"><span>${L("Compte de ma banque")}</span><select id="bank-acc"><option value="">${L("Choisir à chaque fois")}</option>${accOpts(acc(B.acc) ? B.acc : "")}</select></label></div>
    <h2 class="sec-h">${L("À faire une seule fois")}</h2><div class="card bk-s">${steps}<p class="hint" style="margin:0">${L("Il faut iOS 27 ou plus, et que les notifications de votre banque soient activées et affichent le montant.")}</p></div>
    ${how(L("Raccourcis donne à CozyMoney le texte des notifications de l'appli que vous avez choisie, et d'aucune autre. Il est lu sur votre iPhone, jamais envoyé, puis effacé quand vous enregistrez ou ignorez la proposition, au plus tard après 30 jours. Les paiements refusés, les codes et les publicités sont écartés. Pour arrêter, désactivez l'automatisation dans Raccourcis."))}`;
}
if (NATIVE && bankHere()) {
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { bankDrain(); setTimeout(bankDrain, 2500); } });
}
