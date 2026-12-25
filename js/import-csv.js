"use strict";
/* ================= import CSV ================= */
/* UTF-8, sinon UTF-16 (exports « pour Excel » : marque en tête, ou un octet nul sur deux), sinon Windows-1252 */
function decodeText(buf) {
  const b = new Uint8Array(buf), n = Math.min(b.length, 400); let z0 = 0, z1 = 0; for (let i = 0; i < n; i++) if (!b[i]) i % 2 ? z1++ : z0++;
  const u16 = (b[0] === 0xff && b[1] === 0xfe) || (n > 8 && z1 > n / 6 && !z0) ? "utf-16le" : (b[0] === 0xfe && b[1] === 0xff) || (n > 8 && z0 > n / 6 && !z1) ? "utf-16be" : "";
  if (u16) return new TextDecoder(u16).decode(buf);
  try { return new TextDecoder("utf-8", {fatal: true}).decode(buf); } catch (e) { return new TextDecoder("windows-1252").decode(buf); } }
function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  /* séparateur : celui qui découpe le mieux une des premières lignes (un titre peut précéder les colonnes) */
  const top = text.split(/\r?\n|\r/, 12), delim = [";", ",", "\t"].map(c => [c, Math.max(...top.map(l => l.split(c).length))]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(f); f = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(f); f = ""; if (row.some(x => x.trim())) rows.push(row); row = []; }
    else f += ch;
  }
  row.push(f); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
/* mdy : le fichier écrit le mois avant le jour (relevés américains) ; une date impossible (31/02) est refusée */
function parseDate(s, mdy) {
  s = String(s || "").trim(); let m, y, mo, d;
  if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) [y, mo, d] = [m[1], m[2], m[3]];
  else if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))) [y, mo, d] = [m[3].length === 2 ? "20" + m[3] : m[3], mdy ? m[1] : m[2], mdy ? m[2] : m[1]];
  else return null;
  if (y.length !== 4 || +mo < 1 || +mo > 12 || +d < 1 || +d > new Date(+y, +mo, 0).getDate()) return null;
  return y + "-" + pad(+mo) + "-" + pad(+d);
}
/* dotTh : dans ce fichier, le point sépare les milliers (« 12.500 » = douze mille cinq cents) */
function parseLoose(s, dotTh) {
  s = String(s || "").replace(/−/g, "-").replace(/[^\d,.\-]/g, "");
  if (!s || s === "-") return NaN;
  const nc = s.split(",").length - 1, nd = s.split(".").length - 1;
  if (nc && nd) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(/,/g, ".") : s.replace(/,/g, "");
  else if (nc > 1) s = s.replace(/,/g, "");            /* 1,234,567 */
  else if (nd > 1 || (nd && dotTh)) s = s.replace(/\./g, ""); /* 1.234.567, ou 12.500 dans un fichier où le point sépare les milliers */
  else if (nc) s = s.replace(",", ".");
  const v = parseFloat(s); return isFinite(v) ? Math.round(v * 100) : NaN;
}
/* Format d'un fichier, lu sur toute la colonne plutôt que ligne par ligne :
   - dates « 03/25/2026 » : si aucune date n'a un premier nombre > 12 et qu'au moins une a un second nombre > 12, le mois est en premier ;
   - montants « 12.500 » : si tous les montants à point ont exactement trois chiffres après chaque point, et qu'ils sont au moins deux
     ou qu'un autre montant du fichier utilise la virgule comme décimale, le point sépare les milliers. */
function impFormat(rows, map) {
  let a12 = false, b12 = false, dots = 0, dotsTh = 0, comma = false;
  for (const row of rows) {
    const m = map.date >= 0 && String(row[map.date] ?? "").trim().match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/);
    if (m) { if (+m[1] > 12) a12 = true; if (+m[2] > 12) b12 = true; }
    for (const k of ["amt", "credit", "amtTo"]) {
      if (!(map[k] >= 0)) continue; const v = String(row[map[k]] ?? "").replace(/[^\d,.]/g, "");
      if (/,\d{1,2}$/.test(v)) comma = true;
      if (v.includes(".") && !v.includes(",")) { dots++; if (/^\d{1,3}(\.\d{3})+$/.test(v)) dotsTh++; }
    }
  }
  return {mdy: b12 && !a12, dotTh: dots > 0 && dots === dotsTh && (dots > 1 || comma)};
}
const norm = s => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const IMP_FIELDS = [["date", L("Date"), true], ["amt", L("Montant (ou débit)"), true], ["credit", L("Crédit, si colonne séparée")], ["type", L("Type d'opération")], ["cat", L("Catégorie")], ["note", L("Libellé ou note")], ["acc", L("Compte")]];
function guessMap(h) {
  const n = h.map(norm), find = re => n.findIndex(x => re.test(x));
  const m = {date: find(/date|تاريخ/), amt: find(/^montant$|montant|amount|somme|debit|المبلغ|مدين/), credit: find(/^credit|دائن/), type: find(/^type|النوع/), cat: find(/categor|الفئة/), note: find(/^note$|libelle|description|label|motif|^operation|البيان|ملاحظة/), acc: find(/^compte$|^account$|^الحساب$/),
    dest: find(/compte de destination|destination|المستقبل/), amtTo: find(/montant recu|received|المستلم/)};
  if (m.credit >= 0 && m.amt === m.credit) m.amt = find(/debit/);
  if (m.note < 0) m.note = find(/note/);
  return m;
}
function openImport(rows) {
  const isD = c => parseDate(c) || parseDate(c, true), firstIsHead = !rows[0].some(isD);
  impCtx = {rows, head: firstIsHead, map: null, sens: "sign", acc: S.meta.accounts[0]?.id || "", create: true, guess: true};
  const h = firstIsHead ? rows[0] : rows[0].map((_, i) => L("Colonne ") + (i + 1));
  impCtx.map = firstIsHead ? guessMap(h) : {date: rows[0].findIndex(isD), amt: rows[0].findIndex(c => !isD(c) && !isNaN(parseLoose(c))), credit: -1, type: -1, cat: -1, note: -1, acc: -1, dest: -1, amtTo: -1};
  renderImport();
}
function impHeaders() { const r = impCtx.rows[0]; return impCtx.head ? r.map((c, i) => c.trim() || L("Colonne ") + (i + 1)) : r.map((_, i) => L("Colonne ") + (i + 1) + L(" (ex. : ") + (r[i] || "").trim().slice(0, 18) + ")"); }
function renderImport() {
  const h = impHeaders(), m = impCtx.map;
  const sel = (k, label, req) => `<label class="f"><span>${label}${req ? "" : " " + L("(facultatif)")}</span><select id="imp-${k}">${req ? "" : `<option value="-1">${L("Aucune")}</option>`}${h.map((x, i) => `<option value="${i}" ${m[k] === i ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
  openSheet(head(L("Importer un fichier CSV")) + `<form novalidate>
    <p class="hint">${plur(impCtx.rows.length - (impCtx.head ? 1 : 0), L("ligne trouvée"), L("lignes trouvées"))}${L(". Indiquez à quoi correspond chaque colonne.")}</p>
    <label class="check"><input type="checkbox" id="imp-head" ${impCtx.head ? "checked" : ""}><span>${L("La première ligne contient les titres des colonnes")}</span></label>
    <fieldset class="boxed"><legend>${L("Colonnes du fichier")}</legend>${IMP_FIELDS.map(([k, l, r]) => sel(k, l, r)).join("")}</fieldset>
    <fieldset class="boxed"><legend>${L("Règles")}</legend>
      <label class="f"><span>${L("Sens des montants, sans colonne Type ni Crédit")}</span><select id="imp-sens"><option value="sign" ${impCtx.sens === "sign" ? "selected" : ""}>${L("Négatif = dépense, positif = revenu")}</option><option value="dep" ${impCtx.sens === "dep" ? "selected" : ""}>${L("Tout est une dépense")}</option><option value="rev" ${impCtx.sens === "rev" ? "selected" : ""}>${L("Tout est un revenu")}</option></select></label>
      <label class="f"><span>${L("Compte à utiliser si la colonne Compte est vide ou inconnue")}</span><select id="imp-defacc">${accOpts(impCtx.acc)}</select></label>
      <label class="check"><input type="checkbox" id="imp-create" ${impCtx.create ? "checked" : ""}><span>${L("Créer les catégories inconnues")}</span></label>
      <label class="check"><input type="checkbox" id="imp-guess" ${impCtx.guess ? "checked" : ""}><span>${L("Proposer la catégorie d'après vos opérations passées, si le fichier n'en donne pas")}</span></label></fieldset>
    <div id="imp-sum" class="boxed imp-prev" aria-live="polite">${impSummaryHtml()}</div>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Annuler")}</button><button type="submit" class="btn" id="imp-go">${L("Importer")}</button></div></form>`, doImport, "#sheet-title");
}
function readImport() {
  const g = id => document.getElementById(id);
  for (const [k] of IMP_FIELDS) { const e = g("imp-" + k); if (e) impCtx.map[k] = +e.value; }
  impCtx.sens = g("imp-sens").value; impCtx.acc = g("imp-defacc").value; impCtx.create = g("imp-create").checked; impCtx.guess = g("imp-guess").checked;
}
function findAcc(name) { const n = norm(name); return n ? S.meta.accounts.find(a => norm(a.name) === n) : null; }
function findCat(label, kind) {
  const n = norm(label).replace(/\s*[›>\/:]\s*/g, " : ");
  return cats(kind).find(c => norm(catLabel(c.id)) === n) || cats(kind).find(c => norm(c.name) === n) || null;
}
function computeImport() {
  const {rows, head, map, sens, create, guess} = impCtx, defAcc = acc(impCtx.acc), ix = guess ? {dep: guessIndex("dep"), rev: guessIndex("rev")} : null;
  const have = new Set(allTx().map(t => [t.date, t.t, t.amt, t.acc, norm(t.note)].join("|")));
  const out = {ready: [], dup: 0, bad: 0, loans: 0, newCats: new Set(), unknownAcc: new Set(), auto: 0}, body = rows.slice(head ? 1 : 0), F = impFormat(body, map);
  body.forEach(row => {
    const g = k => map[k] >= 0 ? String(row[map[k]] ?? "").trim() : "";
    const date = parseDate(g("date"), F.mdy); if (!date) { out.bad++; return; }
    let t, amt;
    if (map.credit >= 0) {
      const deb = parseLoose(g("amt"), F.dotTh), cre = parseLoose(g("credit"), F.dotTh);
      if (!isNaN(cre) && cre) { t = "rev"; amt = Math.abs(cre); } else if (!isNaN(deb) && deb) { t = "dep"; amt = Math.abs(deb); } else { out.bad++; return; }
    } else {
      const v = parseLoose(g("amt"), F.dotTh); if (isNaN(v) || !v) { out.bad++; return; }
      amt = Math.abs(v); const ty = norm(g("type"));
      if (/pret|emprunt|rembourse|loan|debt|repay|قرض|دين|سداد/.test(ty)) { out.loans++; return; }
      t = /virement|transfer|تحويل/.test(ty) ? "vir" : /depense|debit|expense|مصروف/.test(ty) ? "dep" : /revenu|credit|income|دخل/.test(ty) ? "rev" : sens === "sign" ? (v < 0 ? "dep" : "rev") : sens;
    }
    const an = g("acc"); let a = findAcc(an); if (!a) { if (an) out.unknownAcc.add(an); a = defAcc; }
    if (!a) { out.bad++; return; }
    const tx = {id: uid() + out.ready.length, t, amt, acc: a.id, cat: "", date, note: g("note")}; let auto = false;
    if (t === "vir") {
      const b = findAcc(g("dest")); if (!b || b.id === a.id) { out.bad++; return; }
      tx.to = b.id; if (b.cur !== a.cur) { const r = parseLoose(g("amtTo"), F.dotTh); tx.amtTo = isNaN(r) ? conv(amt, a.cur, b.cur) : Math.abs(r); }
    } else {
      const lab = g("cat"), c = lab ? findCat(lab, t) : null;
      if (c) tx.cat = c.id;
      else if (lab && create) { tx.cat = "new:" + t + ":" + lab; out.newCats.add(lab); }
      else { const p = ix ? guessCat(tx.note, ix[t]) : ""; auto = !!p; tx.cat = p || (otherCat(t) || cats(t)[0] || {}).id || ""; }
    }
    if (have.has([date, t, amt, a.id, norm(tx.note)].join("|"))) { out.dup++; return; }
    if (auto) out.auto++;
    out.ready.push(tx);
  });
  return out;
}
function impSummaryHtml() {
  const r = computeImport(), n = r.ready.length;
  const catOf = t => t.t === "vir" ? "" : t.cat.startsWith("new:") ? t.cat.split(":").slice(2).join(":") : catLabel(t.cat);
  const extra = [r.auto ? plur(r.auto, L("catégorie proposée d'après vos opérations passées"), L("catégories proposées d'après vos opérations passées")) : "", r.dup ? plur(r.dup, L("doublon déjà présent ignoré"), L("doublons déjà présents ignorés")) : "", r.bad ? plur(r.bad, L("ligne illisible ignorée"), L("lignes illisibles ignorées")) : "", r.loans ? plur(r.loans, L("ligne de prêt ignorée"), L("lignes de prêt ignorées")) : "",
    r.newCats.size ? plur(r.newCats.size, L("catégorie à créer"), L("catégories à créer")) : "", r.unknownAcc.size ? plur(r.unknownAcc.size, L("compte inconnu remplacé par le compte choisi"), L("comptes inconnus remplacés par le compte choisi")) : ""].filter(Boolean);
  const ex = r.ready.slice(0, 5).map(t => { const a = acc(t.acc); return `<li><span>${dm(t.date)} · ${esc(t.note || catOf(t) || L("Virement"))}${t.note && catOf(t) ? `<small>${esc(catOf(t))}</small>` : ""}</span><b class="num">${t.t === "rev" ? "+" : t.t === "dep" ? "−" : ""}${fmt(t.amt, a.cur)}</b></li>`; }).join("");
  return `<b>${n ? plur(n, L("opération prête à importer"), L("opérations prêtes à importer")) : L("Aucune opération lisible avec ces réglages.")}</b>${extra.length ? `<span>${esc(extra.join(", "))}.</span>` : ""}${ex ? `<span class="hint" style="margin:0">${L("Aperçu :")}</span><ul class="plain imp-prev">${ex}</ul>` : ""}`;
}
function doImport() {
  readImport(); const r = computeImport();
  if (!r.ready.length) return err(L("Aucune opération à importer. Vérifiez la colonne de la date et celle du montant."), "imp-date");
  const made = {}, ch = new Set();
  for (const t of r.ready) {
    if (t.cat.startsWith("new:")) {
      const [, kind, ...rest] = t.cat.split(":"), lab = rest.join(":");
      if (!made[t.cat]) {
        const parts = lab.split(/\s*[›>\/:]\s*/).filter(Boolean); let parent = "";
        if (parts.length > 1) { let p = cats(kind).find(c => !c.parent && norm(c.name) === norm(parts[0])); if (!p) { p = {id: (kind === "dep" ? "c-" : "r-") + uid(), kind, name: parts[0], parent: "", icon: "📦", color: COLORS[S.meta.categories.length % COLORS.length][0]}; S.meta.categories.push(p); } parent = p.id; }
        const nc = {id: (kind === "dep" ? "c-" : "r-") + uid(), kind, name: parts[parts.length - 1], parent, icon: "📦", color: parent ? cat(parent).color : COLORS[S.meta.categories.length % COLORS.length][0]};
        S.meta.categories.push(nc); made[t.cat] = nc.id; ch.add("meta");
      }
      t.cat = made[t.cat];
    }
    putTx(t).forEach(i => ch.add(i));
  }
  touch(...ch); closeSheet(); render();
  toast(plur(r.ready.length, L("opération importée"), L("opérations importées")) + (r.dup ? ", " + plur(r.dup, L("doublon ignoré"), L("doublons ignorés")) : ""));
}
