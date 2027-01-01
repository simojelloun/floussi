"use strict";
/* ================= vues ================= */
/* étiquettes */
const tagsOf = t => Array.isArray(t && t.tags) ? t.tags : [];
function allTags() { const m = {}; keptTx().forEach(t => tagsOf(t).forEach(g => m[g] = (m[g] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(x => x[0]); }
function parseTags(str) {
  const known = allTags(), out = [];
  String(str || "").split(/[,،;#]/).map(x => x.trim().slice(0, 30)).filter(Boolean).forEach(x => { const k = known.find(y => norm(y) === norm(x)) || x; if (!out.some(y => norm(y) === norm(k))) out.push(k); });
  return out.slice(0, 8);
}
/* photos des tickets : gardées à part dans IndexedDB (clé ph-<opération ou groupe>) */
const PHOTOS = {};
const phKeyOf = t => t.grp || t.id;
async function loadPhotos() { for (const k of new Set(keptTx().filter(t => t.ph).map(phKeyOf))) if (!PHOTOS[k]) { let v = await IDB.get("ph-" + k); if (!v && NATIVE) { v = await NFS.read("floussi/photos/" + k + ".txt"); if (v) IDB.set("ph-" + k, v); } if (v) PHOTOS[k] = v; } }
async function toPhoto(file) {
  const url = URL.createObjectURL(file), img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const mx = 1400, r = Math.min(1, mx / Math.max(img.width, img.height)), cv = document.createElement("canvas");
  cv.width = Math.round(img.width * r); cv.height = Math.round(img.height * r);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
  return cv.toDataURL("image/jpeg", .72);
}
function phSave(d, key) {
  const old = d.phKey;
  if (d.photo) { PHOTOS[key] = d.photo; if (!demo && (d.photo !== d.photoOld || old !== key)) { IDB.set("ph-" + key, d.photo); NFS.write("floussi/photos/" + key + ".txt", d.photo); syPhotoChanged(key); } }
  if (old && (old !== key || !d.photo)) { delete PHOTOS[old]; if (!demo) { IDB.del("ph-" + old); NFS.del("floussi/photos/" + old + ".txt"); } }
}
function phBox(d) {
  return d.photo ? `<div class="ph-row"><button type="button" class="ph-thumb" data-act="ph-view" aria-label="${esc(L("Voir la photo du ticket"))}"><img src="${d.photo}" alt=""></button>
      <div class="ph-acts"><label class="filebtn"><input type="file" id="f-photo" accept="image/*" aria-label="${esc(L("Remplacer la photo"))}"><span class="btn ghost sm">${L("Remplacer")}</span></label><button type="button" class="btn ghost sm" data-act="ph-del">${L("Retirer la photo")}</button></div></div>`
    : `<label class="filebtn"><input type="file" id="f-photo" accept="image/*"><span class="btn ghost sm">${btnIc("📷")} ${L("Ajouter une photo du ticket")}</span></label>`;
}
function openPhoto(src) {
  const v = $("#phv"); if (!v || !src) return; v.hidden = false; $("#app").inert = true; $("#wrap").inert = true;
  v.innerHTML = `<div class="phv" role="dialog" aria-modal="true" aria-label="${esc(L("Photo du ticket"))}"><img src="${src}" alt="${esc(L("Photo du ticket"))}"><button type="button" class="btn" data-act="phv-close">${L("Fermer")}</button></div>`;
  v.querySelector("button").focus();
}
function closePhoto() { const v = $("#phv"); if (!v || v.hidden) return; v.hidden = true; v.innerHTML = ""; $("#wrap").inert = false; $("#app").inert = !$("#wrap").hidden; const b = $("#sheet").querySelector(".ph-thumb"); if (b) b.focus(); }
/* modèles d'opérations */
const TPL = () => S.meta.templates || (S.meta.templates = []);
const tplLabel = tp => tp.name || tp.note || (tp.t === "vir" ? L("Virement") : catName(tp.cat));
function tplAmt(tp) { const a = acc(tp.acc); return tp.amt ? (tp.t === "rev" ? "+" : tp.t === "dep" ? "−" : "") + fmt(tp.amt, a ? a.cur : base()) : ""; }
function tplApply(tp) {
  const d = draft; d.t = tp.t; if (acc(tp.acc)) d.acc = tp.acc; d.cat = cat(tp.cat) ? tp.cat : ""; d.note = tp.note || ""; d.amtS = tp.amt ? plain(tp.amt) : "";
  d.tagsS = (tp.tags || []).join(", "); d.catTouched = !!d.cat; if (tp.t === "vir" && acc(tp.to)) d.to = tp.to; d.autoTo = undefined; d.split = false;
}
function tplChips(act) {
  return TPL().map(tp => { const c = cat(tp.cat), am = tplAmt(tp);
    return `<button type="button" class="pill-btn tpl" data-act="${act}" data-id="${esc(tp.id)}" aria-label="${esc(L("Modèle") + " : " + tplLabel(tp) + (am ? ", " + am.replace("−", L("moins") + " ") : ""))}">${tp.t === "vir" ? chipHtml(null, "⇄") : c ? chipHtml(c) : ""}<span>${esc(tplLabel(tp))}</span>${am ? `<small class="num">${esc(am)}</small>` : ""}</button>`; }).join("");
}
function quickBlock() {
  if (!TPL().length) return "";
  return `<div class="sec-h"><h2>${L("Saisie rapide")}</h2><a class="link" href="#modeles">${L("Gérer")}</a></div><div class="filters scroll quick" role="group" aria-label="${esc(L("Saisie rapide"))}">${tplChips("tpl-new")}</div>`;
}
function saveTemplate() {
  readTx(); const d = draft;
  if (d.split) return err(L("Une opération répartie ne peut pas devenir un modèle."), "f-split");
  if (needCat(d.t, d.cat)) return err(L("Choisissez une catégorie."), "f-cat");
  if (!acc(d.acc)) return err(L("Choisissez un compte."), "f-acc");
  const amt = parseAmt(d.amtS) || 0, tp = {id: "tp-" + uid(), name: "", t: d.t, amt: Math.abs(amt), acc: d.acc, cat: d.t === "vir" ? "" : d.cat, note: (d.note || "").trim(), tags: parseTags(d.tagsS)};
  if (d.t === "vir") tp.to = d.to;
  const same = TPL().findIndex(x => x.t === tp.t && norm(tplLabel(x)) === norm(tplLabel(tp)));
  if (same >= 0) { tp.id = TPL()[same].id; tp.name = TPL()[same].name; TPL()[same] = tp; }
  else { if (TPL().length >= 20) return err(L("Vous avez déjà 20 modèles. Supprimez-en un dans Réglages › Modèles d'opérations."), "f-tpl"); TPL().push(tp); }
  touch("meta"); const b = $("#f-tpl"); if (b) b.textContent = "★ " + L("Modèle enregistré");
  toast(Lf("Modèle « {n} » enregistré : il apparaît sur l'Accueil et en haut du formulaire.", {n: tplLabel(tp)}));
}
/* suggestions de libellés déjà utilisés */
function noteSugs(q, kind) {
  q = norm(q); if (q.length < 2) return [];
  const seen = new Map();
  for (const t of allTx().sort(txCmp)) {
    if (!t.note || t.t !== kind) continue; const n = norm(t.note);
    if (!n.includes(q) || seen.has(n)) continue; seen.set(n, t); if (seen.size >= 4) break;
  }
  return [...seen.values()];
}
function markTiles() {
  const b = $("#f-cat-box"); if (!b || !draft) return;
  const sel = $("#f-cat"); if (sel && sel.value !== draft.cat) sel.value = draft.cat;
  if (b.querySelector("[aria-invalid]")) $("#f-err").textContent = "";
  b.outerHTML = catTiles(draft);
}
function syncPk(sel) { const b = sel && sel._pk, o = sel && sel.selectedOptions[0]; if (b && o) { b.firstChild.textContent = o.textContent; b.setAttribute("aria-label", (sel._lab ? sel._lab + " : " : "") + o.textContent); } }
function updateSugs() {
  const box = $("#f-sug"), d = draft; if (!box || !d) return;
  const v = $("#f-note").value, list = noteSugs(v, d.t), exact = list.find(t => norm(t.note) === norm(v));
  box.innerHTML = list.filter(t => t !== exact || list.length > 1).map(t => { const a = acc(t.acc), am = fmt(Math.abs(t.amt), a ? a.cur : base());
    return `<button type="button" class="pill-btn" data-act="sug" data-id="${esc(t.id)}" aria-label="${esc(L("Reprendre") + " " + t.note + ", " + catLabel(t.cat) + ", " + am)}">${chipHtml(cat(t.cat))}<span>${esc(t.note)}</span><small class="num">${esc(am)}</small></button>`; }).join("");
  box.hidden = !box.innerHTML;
  guessForDraft(d);
}
/* rappels : échéances de demain (les retards sont dans overdue()) */
function upcoming(days, withToday) {
  const t0 = today(), lim = addDays(t0, days), out = [];
  for (const r of S.meta.recurring) {
    if (r.paused || !acc(r.acc)) continue;
    for (let k = r.k, n = 0; n < 60; k++, n++) { const d = occ(r, k); if (d > lim || (r.end && d > r.end)) break; if ((d > t0 || (withToday && d === t0)) && recState(r, d) === "due") out.push({date: d, kind: "rec", id: r.id, title: recTitle(r), amt: recSign(r), cls: r.t, chip: r.t === "vir" ? chipHtml(null, "⇄") : chipHtml(cat(r.cat))}); }
  }
  for (const l of S.meta.loans) {
    if (!l.due || l.due > lim || l.due < t0) continue; const st = loanState(l); if (st.done || st.rest <= 0) continue;
    out.push({date: l.due, kind: "loan", id: l.id, late: l.due < t0, title: (l.kind === "lent" ? L("Remboursement attendu de ") : L("Remboursement à ")) + l.person, amt: fmt(st.rest, l.cur), cls: l.kind === "lent" ? "rev" : "dep", chip: chipHtml(null, "🤝")});
  }
  for (const g of planGroups()) { const x = planDue(g); if (x.date <= lim && (x.date > t0 || (withToday && x.date === t0))) out.push(x); }
  for (const x of darDue(t0, lim)) out.push({date: x.date, kind: "dar", act: "dar-open", id: x.d.id, late: x.date < t0, title: x.d.name + " · " + (x.kind === "pay" ? L("ma cotisation") : L("je reçois la cagnotte")), amt: (x.kind === "pay" ? "−" : "+") + fmt(x.amt, x.c), cls: x.kind === "pay" ? "dep" : "rev", chip: chipHtml(null, "👪"),
    pay: `<button type="button" class="btn sm ghost paybtn" data-act="${x.kind === "pay" ? "dar-pay" : "dar-recv"}" data-id="${esc(x.d.id)}" data-k="${x.k}" aria-label="${esc((x.kind === "pay" ? L("Marquer payée") + " : " : L("Marquer reçue") + " : ") + x.d.name + ", " + say(x.amt, x.c))}">${x.kind === "pay" ? L("Marquer payée") : L("Marquer reçue")}</button>`});
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
/* échéances dépassées : récurrentes non payées, remboursements de prêts, cotisations de daret */
function overdue() {
  const t0 = today(), out = [];
  for (const {r, ds} of pendingRecs()) { const late = ds.filter(x => x.date < t0); if (!late.length) continue;
    out.push({date: late[0].date, n: late.length, kind: "rec", id: r.id, title: recTitle(r), amt: recSign(r), cls: r.t, chip: r.t === "vir" ? chipHtml(null, "⇄") : chipHtml(cat(r.cat))}); }
  for (const l of S.meta.loans) { if (!l.due || l.due >= t0) continue; const st = loanState(l); if (st.done || st.rest <= 0) continue;
    out.push({date: l.due, kind: "loan", id: l.id, title: (l.kind === "lent" ? L("Remboursement attendu de ") : L("Remboursement à ")) + l.person, amt: fmt(st.rest, l.cur), cls: l.kind === "lent" ? "rev" : "dep", chip: chipHtml(null, "🤝")}); }
  for (const g of planGroups()) if (g[0].date < t0) out.push(planDue(g));
  for (const x of darDue("*", addDays(t0, -1))) out.push({date: x.date, kind: "dar", id: x.d.id, k: x.k, pk: x.kind, title: x.d.name + " · " + (x.kind === "pay" ? L("ma cotisation") : L("je reçois la cagnotte")), amt: (x.kind === "pay" ? "−" : "+") + fmt(x.amt, x.c), cls: x.kind === "pay" ? "dep" : "rev", chip: chipHtml(null, "👪"), sayAmt: say(x.amt, x.c), dname: x.d.name});
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
const lateSince = d => { const n = Math.round((new Date(today() + "T12:00:00") - new Date(d + "T12:00:00")) / 864e5); const [y, m, x] = d.split("-").map(Number); return L("En retard") + " · " + plur(n, L("jour"), L("jours")) + " · " + new Intl.DateTimeFormat(LOCALE, {day: "numeric", month: "short"}).format(new Date(y, m - 1, x)); };
/* Une ligne d'échéance, la même partout (Accueil, Opérations récurrentes, calendrier).
   La coche règle l'échéance ; toucher la ligne montre les autres actions (ignorer, modifier, voir la daret).
   x : {key, date, kind: "rec" | "dar" | "loan" | "plan", id, title, amt, cls, chip, ok, n?, sub?, k?, pk?, dname?, sayAmt?,
        payAct? (action de la coche pour une récurrence), skip? et edit? (boutons « Ignorer » et « Modifier » ; par défaut : ignorer si l'échéance est arrivée, modifier si elle est à venir)} */
let dueOpen = "";
const recDue = (r, d, n) => ({key: "rec:" + r.id + ":" + d, date: d, kind: "rec", id: r.id, n, title: recTitle(r), amt: recSign(r), cls: r.t === "vir" ? "vir" : r.t, chip: r.t === "vir" ? chipHtml(null, "⇄") : chipHtml(cat(r.cat)), ok: payW(r)});
const darDueX = x => ({key: "dar:" + x.d.id + ":" + x.k + x.kind, date: x.date, kind: "dar", id: x.d.id, k: x.k, pk: x.kind, dname: x.d.name, sayAmt: say(x.amt, x.c), title: x.d.name + " · " + (x.kind === "pay" ? L("ma cotisation") : L("je reçois la cagnotte")), amt: (x.kind === "pay" ? "−" : "+") + fmt(x.amt, x.c), cls: x.kind === "pay" ? "dep" : "rev", chip: chipHtml(null, "👪"), ok: x.kind === "pay" ? L("Marquer payée") : L("Marquer reçue")});
/* dépense prévisionnelle : g = ses lignes (une seule, sauf dépense répartie) */
function planDue(g) {
  const t = g[0], i = txInfo(t), b = {key: "plan:" + t.id, date: t.date, kind: "plan", id: t.id, title: i.title, amt: i.amt, cls: i.cls, chip: i.chip, ok: L("Marquer payée")};
  if (g.length < 2) return b;
  const net = {}; g.forEach(x => { const a = acc(x.acc), c = a ? a.cur : base(); net[c] = (net[c] || 0) - x.amt; });
  return {...b, title: t.note || L("Opération répartie"), amt: Object.entries(net).map(([c, v]) => (v < 0 ? "−" : "+") + fmt(Math.abs(v), c)).join(" · "), cls: Object.values(net).every(v => v >= 0) ? "rev" : "dep"};
}
function dueRow(x) {
  const t0 = today(), late = x.date < t0, nd = Math.round((new Date(t0 + "T12:00:00") - new Date(x.date + "T12:00:00")) / 864e5);
  const when = late ? L("En retard") + " · " + plur(nd, L("jour"), L("jours")) : x.date === t0 ? L("Aujourd'hui") : x.date === addDays(t0, 1) ? L("Demain") : L("Prévu le ") + dm(x.date);
  const more = x.n > 1 ? L(", et ") + plur(x.n - 1, L("autre échéance"), L("autres échéances")) : "";
  const say0 = x.title + ", " + x.amt.replace("−", L("moins") + " ") + ", " + when + ", " + longDate(x.date) + more;
  const main = `${x.chip}<span class="t"><b>${esc(x.title)}</b><small>${esc(x.sub || when + more)}</small></span><span class="amt ${x.cls}">${esc(x.amt)}</span>`;
  if (x.kind === "loan") return `<li class="pend due${late ? " late" : ""}"><div class="due-l"><button type="button" class="due-m" data-act="loan" data-id="${esc(x.id)}" aria-label="${esc(say0 + ". " + L("Enregistrer un remboursement"))}">${main}<span class="chev" aria-hidden="true">›</span></button></div></li>`;
  const open = dueOpen === x.key, okLab = x.ok + " : " + (x.kind === "dar" ? x.dname + ", " + x.sayAmt : x.title + ", " + x.amt.replace("−", L("moins") + " ") + L(", du ") + longDate(x.date));
  const okA = x.kind === "plan" ? `data-act="plan-pay" data-id="${esc(x.id)}"` : x.kind === "dar" ? `data-act="${x.pk === "pay" ? "dar-pay" : "dar-recv"}" data-id="${esc(x.id)}" data-k="${x.k}"` : `data-act="${x.payAct || (x.date > t0 ? "rec-pay" : "rec-ok")}" data-id="${esc(x.id)}" data-d="${x.date}"`;
  const canSkip = x.skip != null ? x.skip : x.date <= t0, canEdit = x.edit != null ? x.edit : x.date > t0;
  const other = x.kind === "plan" ? `<button type="button" class="btn sm ghost" data-act="edit-tx" data-id="${esc(x.id)}">${L("Modifier")}</button>` : x.kind === "dar" ? `<button type="button" class="btn sm ghost" data-act="dar-open" data-id="${esc(x.id)}">${L("Voir la daret")}</button>`
    : (canEdit ? `<button type="button" class="btn sm ghost" data-act="edit-rec" data-id="${esc(x.id)}">${L("Modifier")}</button>` : "")
      + (canSkip ? `<button type="button" class="btn sm ghost" data-act="rec-skip" data-id="${esc(x.id)}" data-d="${x.date}" aria-label="${esc(L("Ignorer ") + x.title + L(" du ") + longDate(x.date))}">${L("Ignorer")}</button>` : "");
  return `<li class="pend due${late ? " late" : ""}"><div class="due-l"><button type="button" class="due-m" data-act="due-x" data-k="${esc(x.key)}" aria-expanded="${open}" aria-label="${esc(say0)}">${main}</button>${open ? "" : `<button type="button" class="due-ok" ${okA}><span aria-hidden="true">✓</span><span class="sr">${esc(okLab)}</span></button>`}</div>
    ${open ? `<div class="pend-act">${other}<button type="button" class="btn sm" ${okA} aria-label="${esc(okLab)}">${esc(x.ok)}</button></div>` : ""}</li>`;
}
/* Accueil : une seule liste « Échéances » (retards, aujourd'hui, demain), une ligne par échéance. */
function duesBlock() {
  const t0 = today(), t1 = addDays(t0, 1), rows = [];
  const lateRec = new Set();
  for (const x of overdue()) {
    if (x.kind === "rec") { lateRec.add(x.id); rows.push(recDue(recOf(x.id), x.date, x.n)); }
    else if (x.kind === "dar") rows.push({...x, key: "dar:" + x.id + ":" + x.k + x.pk, ok: x.pk === "pay" ? L("Marquer payée") : L("Marquer reçue")});
    else rows.push(x.kind === "plan" ? x : {...x, key: "loan:" + x.id});
  }
  for (const {r, ds} of pendingRecs()) if (!lateRec.has(r.id) && ds.some(d => d.date === t0)) rows.push(recDue(r, t0, 1));
  for (const g of planGroups()) if (g[0].date === t0) rows.push(planDue(g));
  for (const x of upcoming(1)) {
    if (x.kind === "plan") rows.push(x);
    if (x.kind === "rec") rows.push(recDue(recOf(x.id), x.date, 1));
    else if (x.kind === "loan") rows.push({...x, key: "loan:" + x.id});
  }
  for (const x of darDue(t0, t1)) rows.push(darDueX(x));
  if (!rows.length) return "";
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const nLate = rows.filter(x => x.date < t0).length;
  const N = rows.length > 4 ? 3 : 4; /* au-delà de 4, trois lignes et le reste replié */
  return `<section class="dues" aria-labelledby="dues-t"><div class="sec-h"><h2 id="dues-t">${L("Échéances")}</h2>${nLate ? `<span class="due-n">${Lf("{n} en retard", {n: nLate})}</span>` : ""}</div>
    <div class="card"><ul class="rows">${rows.slice(0, N).map(dueRow).join("")}</ul>${rows.length > N ? `<details class="late-more" data-fold="late" ${P.fold && P.fold.late ? "open" : ""}><summary>${Lf("Voir les {n} autres", {n: rows.length - N})}</summary><ul class="rows">${rows.slice(N).map(dueRow).join("")}</ul></details>` : ""}</div></section>`;
}
/* rappel à l'ouverture (une fois par jour) */
function remindLate() {
  if (demo || P.lateSeen === today()) return;
  if (locked) { if (!afterUnlock.some(f => f.late)) { const f = () => { $("#title").focus(); setTimeout(remindLate, 400); }; f.late = 1; afterUnlock.push(f); } return; }
  const n = overdue().length; if (!n) return;
  P.lateSeen = today(); savePrefs(); toast(L("Rappel : ") + plur(n, L("échéance dépassée"), L("échéances dépassées")) + L(", à voir sur l'Accueil."));
}
/* période précédente de même durée (mois entiers : les mois d'avant) */
function prevRange(r) {
  if (r.from.slice(8) === "01" && r.to === lastDay(r.to.slice(0, 7))) {
    let n = 0; for (let m = r.from.slice(0, 7); m <= r.to.slice(0, 7); m = shiftMonth(m, 1)) n++;
    const f = shiftMonth(r.from.slice(0, 7), -n); return {from: f + "-01", to: lastDay(shiftMonth(r.to.slice(0, 7), -n))};
  }
  const days = Math.round((new Date(r.to + "T12:00:00") - new Date(r.from + "T12:00:00")) / 864e5) + 1, to = addDays(r.from, -1);
  return {from: addDays(to, -(days - 1)), to};
}
/* chiffres qui défilent jusqu'à leur valeur : depuis zéro quand on arrive sur une vue,
   depuis l'ancienne valeur quand un montant suivi (data-ck) change sur place (ex. après une saisie) */
let animKey = "";
const cntLast = new Map();
/* attributs d'un montant animé : v en centimes ; k = clé de suivi ; o.cur (symbole après), o.sign (+/−), o.pre (préfixe fixe), o.f = "int" (partie entière seule) */
const cntA = (v, k, o = {}) => ` data-count="${Math.round(v)}"${k ? ` data-ck="${esc(k)}"` : ""}${o.cur ? ` data-cur="${esc(o.cur)}"` : ""}${o.sign ? ' data-sign="1"' : ""}${o.pre ? ` data-pre="${o.pre}"` : ""}${o.f ? ` data-f="${o.f}"` : ""}`;
/* montant arrondi à l'unité, sans centimes (tuiles de résumé : le détail au centime est dans les listes) */
const fmtInt = v => NF.format(Math.round(Math.abs(v) / 100)).replace(/\D\d{2}$/, "");
function cntFmt(el, v) {
  const d = el.dataset, n = NF.format(Math.abs(v) / 100), s = d.pre != null ? d.pre : d.sign ? (v < 0 ? "−" : "+") : v < 0 ? "−" : "";
  return s + (d.f === "int" ? fmtInt(v) : n) + (d.cur ? " " + sym(d.cur) : "");
}
function countUp(el, from, to) {
  const tn = el.firstChild; if (!tn || tn.nodeType !== 3) return;
  const fin = tn.nodeValue, t0 = performance.now(), D = 750;
  const step = now => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
    tn.nodeValue = k < 1 ? cntFmt(el, Math.round(from + (to - from) * e)) : fin; if (k < 1) requestAnimationFrame(step); };
  tn.nodeValue = cntFmt(el, from); requestAnimationFrame(step);
}
function animNumbers(root) {
  const key = tab + "|" + (tab === "stats" ? [statView, catView, statKind, range.from, range.to, JSON.stringify(statAccs), [...statCats].join(","), [...statHide].join(","), [...statHideCat].join(",")].join("|") : "");
  const fresh = key !== animKey; animKey = key;
  root.classList.toggle("still", !fresh);
  const fsb = document.getElementById("fs"); if (fsb) fsb.classList.toggle("still", !fresh);
  const moving = matchMedia("(prefers-reduced-motion: no-preference)").matches;
  root.querySelectorAll("[data-count]").forEach(el => {
    const to = +el.dataset.count, k = el.dataset.ck, had = k && cntLast.has(k) ? cntLast.get(k) : null;
    if (k) cntLast.set(k, to);
    const from = fresh ? 0 : had;
    if (moving && from != null && from !== to) countUp(el, from, to);
  });
}
const addDays = (d, n) => { const [y, m, x] = d.split("-").map(Number); return ymd(new Date(y, m - 1, x + n)); };
/* alerte de budget au moment d'enregistrer */
const budSnap = ym => S.meta.budgets.map(b => budgetState(b, ym).r);
function budAlert(prev, ym) {
  const msgs = [];
  S.meta.budgets.forEach((b, i) => { const r = budgetState(b, ym).r, p0 = prev[i] || 0, pc = Math.round(r * 100);
    if (p0 <= 1 && r > 1) msgs.push(Lf("Budget {n} dépassé", {n: budName(b)}) + " (" + pc + " %)");
    else if (p0 < .8 && r >= .8) msgs.push(Lf("Budget {n} atteint à {p} %", {n: budName(b), p: pc})); });
  return msgs.length ? " ⚠ " + msgs.join(" · ") : "";
}
/* bilan mensuel */
let bilM = today().slice(0, 7), bilMode = "m", bilY = +today().slice(0, 4), balMode = "acc";
function tagTotals(from, to, F) {
  const m = {};
  for (const t of statTx(F)) { if (t.date < from || t.date > to || !tagsOf(t).length) continue; const a = acc(t.acc); if (!F.has(a) || (t.t !== "dep" && t.t !== "rev")) continue;
    const v = conv(t.t === "dep" ? t.amt : -t.amt, a.cur, F.out); tagsOf(t).forEach(g => { (m[g] = m[g] || {dep: 0, n: 0}); m[g].dep += v; m[g].n++; }); }
  return Object.entries(m).sort((x, y) => y[1].dep - x[1].dep);
}
function vBilan() {
  if (!isPro()) return backLink("stats") + proTeaser(L("Bilan du mois en PDF"), L("Un résumé clair du mois, à imprimer ou à garder en PDF."), "bilan");
  const modeSeg = `<div class="seg wide noprint" role="group" aria-label="${esc(L("Bilan"))}"><button type="button" data-act="bilmode" data-v="m" aria-pressed="${bilMode !== "y"}">${L("Mois")}</button><button type="button" data-act="bilmode" data-v="y" aria-pressed="${bilMode === "y"}">${L("Année")}</button></div>`;
  const printBtn = `<div class="actions noprint"><button type="button" class="btn" data-act="print">${btnIc("🖨️")} ${L("Imprimer ou enregistrer en PDF")}</button></div>
    <p class="hint noprint">${L("Dans la fenêtre d'impression, choisissez « Enregistrer au format PDF ».") + (IS_APPLE ? " " + L("Sur iPhone : touchez Imprimer, puis le bouton Partager pour l'enregistrer dans Fichiers ou l'envoyer.") : "")}</p>`;
  if (bilMode === "y") { const F = yrF(); return backLink("stats") + modeSeg + vBilanYear(F, F.out) + printBtn; }
  const F = statF(), dc = F.out, ym = bilM, from = ym + "-01", to = lastDay(ym), f = flowsBetween(from, to, F), pf = flowsBetween(shiftMonth(ym, -1) + "-01", lastDay(shiftMonth(ym, -1)), F);
  const net = f.rev - f.dep, rate = f.rev > 0 ? Math.round(net / f.rev * 100) : null;
  const pct = (a, b) => b ? Math.round((a - b) / b * 100) : null, dDep = pct(f.dep, pf.dep), dRev = pct(f.rev, pf.rev);
  const sp = Object.entries(f.byTop.dep).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), top = sp.length ? sp[0][1] : 1, tot = Math.max(1, f.dep);
  const buds = S.meta.budgets.filter(b => budLive(b, ym)).map(b => ({b, s: budgetState(b, ym)}));
  const tags = tagTotals(from, to, F);
  const big = bigDeps(allTx().filter(t => t.t === "dep" && t.date >= from && t.date <= to && F.has(acc(t.acc))), dc);
  const accs = accSorted().filter(a => F.has(a));
  const vsL = L("vs mois précédent");
  const evo = (v, good) => v == null ? "" : `<small class="evo ${v === 0 ? "" : (v > 0) === good ? "pos" : "neg"}">${v === 0 ? "=" : (v > 0 ? "▲ " : "▼ ") + Math.abs(v) + " %"}<span class="sr"> ${vsL}</span></small>`;
  const isCur = ym === today().slice(0, 7);
  return backLink("stats") + modeSeg + `<div class="bar-line nowrap noprint"><button type="button" class="navb" data-act="bil-month" data-n="-1" aria-label="${esc(L("Mois précédent"))}">‹</button>
      <div class="period static"><b>${esc(cap1(monthName(ym)))}</b><small>${esc(statAccLabel(F))} · ${esc(sym(dc))}</small></div>
      <button type="button" class="navb" data-act="bil-month" data-n="1" aria-label="${esc(L("Mois suivant"))}" ${isCur ? "disabled" : ""}>›</button></div>
    <div class="bilan">
    <div class="print-only bil-head"><b>CozyMoney</b> · ${esc(L("Bilan de"))} ${esc(monthName(ym))} · ${esc(statAccLabel(F))}</div>
    <h2 class="sr">${L("Résumé du mois, en ")}${esc(plural(dc))}</h2>
    <div class="tiles"><div class="tile"><small>${L("Revenus")}</small><b${cntA(f.rev, "bil:rev", {f: "int"})}>${fmtInt(f.rev)}<span>${esc(sym(dc))}</span></b>${evo(dRev, true)}</div><div class="tile"><small>${L("Dépenses")}</small><b${cntA(f.dep, "bil:dep", {f: "int"})}>${fmtInt(f.dep)}<span>${esc(sym(dc))}</span></b>${evo(dDep, false)}</div>
      <div class="tile"><small>${L("Épargne")}</small><b${cntA(net, "bil:net", {sign: 1, f: "int"})}>${net < 0 ? "−" : "+"}${fmtInt(net)}<span>${esc(sym(dc))}</span></b>${rate != null ? `<small class="evo">${rate} % ${L("des revenus")}</small>` : ""}</div></div>
    ${dRev != null || dDep != null || isCur ? `<p class="hint">${[dRev != null || dDep != null ? "▲▼ " + vsL : "", isCur ? L("Mois en cours : le bilan sera complet à la fin du mois.") : ""].filter(Boolean).join(" · ")}</p>` : ""}
    <h2 class="sec-h">${L("Dépenses par catégorie")}</h2>
    <div class="card">${sp.length ? `<ul class="rows">${sp.slice(0, 8).map(([c, v]) => `<li><div class="rank" style="--cc:${esc(cat(c)?.color || "var(--s2)")}">${chipHtml(cat(c))}<span>${esc(catName(c))} <small class="num">${Math.round(v / tot * 100)} %</small></span><span class="amt">${fmt(v, dc)}</span><span class="track"><i style="width:${Math.max(2, v / top * 100)}%"></i></span></div></li>`).join("")}</ul>` : `<p class="empty">${L("Aucune dépense ce mois-ci.")}</p>`}</div>
    ${buds.length ? `<h2 class="sec-h">${L("Budgets")}</h2><div class="card"><ul class="rows">${buds.map(({b, s: st}) => `<li class="alert"><span>${esc(budName(b))} <small class="num" style="color:var(--muted)">${fmt(st.spent, b.cur)}${L(" sur ")}${fmt(st.lim, b.cur)}</small></span><span class="state ${st.cls}">${Math.round(st.r * 100)} %</span></li>`).join("")}</ul></div>` : ""}
    ${tags.length ? `<h2 class="sec-h">${L("Étiquettes")}</h2><div class="card"><dl class="kv">${tags.map(([g, x]) => `<div><dt>#${esc(g)} <small class="num">(${plur(x.n, L("opération"), L("opérations"))})</small></dt><dd>${fmt(x.dep, dc)}</dd></div>`).join("")}</dl></div>` : ""}
    ${big.length ? `<h2 class="sec-h">${L("Les 5 plus grosses dépenses")}</h2><div class="card"><ul class="rows">${big.map(x => bigRow(x, dc)).join("")}</ul></div>` : ""}
    <h2 class="sec-h">${L("Soldes des comptes au ")}${dm(isCur ? today() : to)}</h2>
    <div class="card"><dl class="kv">${accs.map(a => `<div><dt>${esc(a.name)}</dt><dd>${fmt(balAt(a, isCur ? today() : to), a.cur)}</dd></div>`).join("")}</dl></div>
    <p class="hint">${L("Bilan établi le ")}${longDate(today())}${F.ids.some(id => acc(id).cur !== dc) ? ". " + L("Montants convertis en") + " " + esc(plural(dc)) + " " + L("au cours enregistré dans les Réglages.") : "."}</p>
    </div>
    <div class="actions noprint"><button type="button" class="btn" data-act="print">${btnIc("🖨️")} ${L("Imprimer ou enregistrer en PDF")}</button></div>
    <p class="hint noprint">${L("Dans la fenêtre d'impression, choisissez « Enregistrer au format PDF ».") + (IS_APPLE ? " " + L("Sur iPhone : touchez Imprimer, puis le bouton Partager pour l'enregistrer dans Fichiers ou l'envoyer.") : "")}</p>`;
}
/* catégories de dépenses qui ont le plus augmenté ou baissé par rapport à la période d'avant */
function changesBlock(f, pf, dc, k) {
  k = k || "dep";
  const ids = new Set([...Object.keys(f.byTop[k]), ...Object.keys(pf.byTop[k])]);
  const rows = [...ids].map(c => { const now = Math.max(0, f.byTop[k][c] || 0), was = Math.max(0, pf.byTop[k][c] || 0); return {c, now, was, d: now - was}; })
    .filter(r => Math.abs(r.d) >= 100).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 6);
  if (!rows.length) return "";
  const mx = Math.max(...rows.map(r => Math.abs(r.d))), up = rows.filter(r => r.d > 0)[0], down = rows.filter(r => r.d < 0)[0];
  const pc = r => r.was ? Math.round(r.d / r.was * 100) : null;
  const pcT = r => { const p = pc(r); return p == null ? L("nouveau") : (p > 0 ? "+" : "−") + Math.abs(p) + " %"; };
  const good = r => k === "dep" ? r.d < 0 : r.d > 0;
  const sum = [up && `${L("Plus forte hausse :")} <b>${esc(catName(up.c))}</b> (${pcT(up)})`, down && `${L("plus forte baisse :")} <b>${esc(catName(down.c))}</b> (${pcT(down)})`].filter(Boolean).join(" · ");
  return `<h2 class="sec-h">${L("Ce qui a changé")}</h2>
    <div class="card"><ul class="rows chg-list">${rows.map((r, i) => { const cc = cat(r.c);
      return `<li><button type="button" class="chg" data-act="cat-detail" data-k="${k}" data-id="${esc(r.c)}" style="--cc:${esc(cc?.color || "var(--s2)")};--i:${i}" aria-label="${esc(catName(r.c) + " : " + say(r.now, dc) + ", " + L("avant") + " " + say(r.was, dc) + ", " + pcT(r))}">
        ${chipHtml(cc)}<span class="chg-t"><b>${esc(catName(r.c))}</b><small class="num">${fmt(r.was, dc)} → ${fmt(r.now, dc)}</small></span>
        <span class="chg-v"><span class="pct ${good(r) ? "good" : "bad"}">${r.d > 0 ? "▲" : "▼"} ${pcT(r).replace(/^[+−]/, "")}</span><small class="num">${r.d > 0 ? "+" : "−"}${fmt(Math.abs(r.d), dc)}</small></span>
        <span class="dv" aria-hidden="true"><i class="${r.d > 0 ? "up" : "down"} ${good(r) ? "good" : "bad"}" style="--w:${Math.max(3, Math.abs(r.d) / mx * 50).toFixed(1)}%"></i></span></button></li>`; }).join("")}</ul>
      <small class="hint">${sum}. ${L("Touchez une catégorie pour voir ses opérations.")}</small></div>`;
}
/* évolution d'une catégorie sur 12 mois (fiche d'une catégorie) */
function catEvolution(id, kind, F) {
  const dc = F.out, t0 = today().slice(0, 7), endM = range.to.slice(0, 7) < t0 ? range.to.slice(0, 7) : t0;
  const ms = []; for (let i = 11; i >= 0; i--) ms.push(shiftMonth(endM, -i));
  const vals = ms.map(m => { const fl = flowsBetween(m + "-01", lastDay(m), F); return Math.max(0, fl.byTop[kind][id] || 0); });
  if (!vals.some(Boolean)) return "";
  const used = vals.filter(Boolean), avg = Math.round(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.findIndex(Boolean) >= 0 ? 12 - vals.findIndex(Boolean) : 12));
  const max = niceMax(Math.max(...vals)), X0 = 34, W = 300, Y0 = 14, H = 96, gw = W / 12, bw = Math.min(16, gw - 6), y = v => Y0 + H - v / max * H, col = esc(cat(id)?.color || "var(--s2)");
  const inR = m => m >= range.from.slice(0, 7) && m <= range.to.slice(0, 7), hiI = vals.indexOf(Math.max(...vals));
  const l3 = vals.slice(-3).reduce((a, b) => a + b, 0), p3 = vals.slice(-6, -3).reduce((a, b) => a + b, 0), tr = p3 ? Math.round((l3 - p3) / p3 * 100) : null;
  const short = m => new Intl.DateTimeFormat(LOCALE, {month: "narrow"}).format(new Date(+m.slice(0, 4), +m.slice(5) - 1, 1));
  const lab = i => cap1(monthName(ms[i])) + " : " + fmt(vals[i], dc);
  const rd = rdOn("ce", {n: 12, x: i => X0 + (i + .5) * gw, band: gw, at: i => ({t: cap1(monthName(ms[i])), r: [{v: fmt(vals[i], dc), c: col}]}), show: (i, el) => ceShow(el.querySelectorAll(".ceb")[i])});
  const svg = `<svg class="chart ce"${rd} viewBox="0 0 340 ${H + 34}" aria-hidden="true"><defs><linearGradient id="gCe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,${col} 82%,#fff)"/><stop offset="1" style="stop-color:${col}"/></linearGradient></defs>
    ${[0, .5, 1].map(k => `<line class="grid" x1="${X0}" x2="${X0 + W}" y1="${y(max * k)}" y2="${y(max * k)}"/><text x="${X0 - 5}" y="${y(max * k) + 3}" text-anchor="end">${compact(max * k)}</text>`).join("")}
    ${vals.map((v, i) => { const gx = X0 + i * gw; return `<g class="ceb${inR(ms[i]) ? " in" : ""}" data-l="${esc(lab(i))}"><rect x="${gx}" y="${Y0 - 8}" width="${gw}" height="${H + 30}" fill="transparent"/><path class="bar" style="--i:${i}" d="${barPath(gx + (gw - bw) / 2, y(v), bw, v / max * H)}" fill="url(#gCe)"/>${i === hiI ? `<text class="ce-hi" x="${(gx + gw / 2).toFixed(1)}" y="${(y(v) - 4).toFixed(1)}" text-anchor="middle">${compact(v)}</text>` : ""}<text x="${(gx + gw / 2).toFixed(1)}" y="${Y0 + H + 16}" text-anchor="middle">${esc(short(ms[i]))}</text></g>`; }).join("")}
    <line class="avg" x1="${X0}" x2="${X0 + W}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}"/>
  </svg>`;
  return `<h3 class="day" style="padding-top:0"><span>${L("Évolution sur 12 mois")}</span></h3>
    <div class="card ce-card"><p class="sr">${ms.map((m, i) => lab(i)).join(". ")}.</p><div class="cap ce-cap" aria-hidden="true"><span id="ce-l">${esc(cap1(monthName(ms[11])))}</span><b class="num" id="ce-v">${fmt(vals[11], dc)}</b></div>${svg}
    <dl class="kv"><div><dt><span class="avg-k" aria-hidden="true"></span>${L("Moyenne par mois")}</dt><dd>${fmt(avg, dc)}</dd></div><div><dt>${L("Mois le plus élevé")}</dt><dd>${esc(cap1(monthName(ms[hiI])))} · ${fmt(vals[hiI], dc)}</dd></div>
    ${tr != null ? `<div><dt>${L("3 derniers mois, par rapport aux 3 d'avant")}</dt><dd><span class="pct ${(tr > 0) === (kind === "dep") ? "bad" : tr ? "good" : ""}">${tr > 0 ? "▲" : tr < 0 ? "▼" : "="} ${Math.abs(tr)} %</span></dd></div>` : ""}</dl>
    <small class="hint">${L("Les mois de la période choisie sont en couleur pleine. Glissez le doigt sur les barres pour lire les montants.")}</small></div>`;
}
function ceShow(g) { const [l, v] = g.dataset.l.split(" : "); const a = document.getElementById("ce-l"), b = document.getElementById("ce-v"); if (a) { a.textContent = l; b.textContent = v; } g.parentNode.querySelectorAll(".ceb.on").forEach(x => x.classList.remove("on")); g.classList.add("on"); }
/* bilan de l'année */
function vBilanYear(F, dc) {
  const yr = bilY, cy = +today().slice(0, 4), isCur = yr === cy, from = yr + "-01-01", to = yr + "-12-31", end = isCur ? today() : to;
  const f = flowsBetween(from, to, F), pf = flowsBetween((yr - 1) + "-01-01", isCur ? (yr - 1) + today().slice(4) : (yr - 1) + "-12-31", F);
  const net = f.rev - f.dep, rate = f.rev > 0 ? Math.round(net / f.rev * 100) : null;
  const pct = (a, b) => b ? Math.round((a - b) / b * 100) : null;
  const vsL = isCur ? L("vs même période l'an dernier") : L("vs année précédente");
  const evo = (v, good) => v == null ? "" : `<small class="evo ${v === 0 ? "" : (v > 0) === good ? "pos" : "neg"}">${v === 0 ? "=" : (v > 0 ? "▲ " : "▼ ") + Math.abs(v) + " %"}<span class="sr"> ${vsL}</span></small>`;
  const ms = []; for (let m = 1; m <= 12; m++) { const k = yr + "-" + pad(m); if (k > today().slice(0, 7)) break; ms.push(k); }
  let data = ms.map(m => flowsBetween(m + "-01", lastDay(m), F));
  const first = data.findIndex(d => d.rev || d.dep), skip = first > 0 ? first : 0; /* on ne montre pas les mois d'avant le début du suivi */
  const data0 = data.slice(); ms.splice(0, skip); data = data.slice(skip);
  const max = niceMax(Math.max(1, ...data.map(d => Math.max(d.rev, d.dep)))), X0 = 36, W = 300, Y0 = 12, H = 110, gw = W / 12, bw = Math.max(4, Math.min(10, gw / 2 - 2)), y = v => Y0 + H - v / max * H;
  const rd = rdOn("bilan", {n: ms.length, x: i => X0 + (skip + i + .5) * gw, band: gw, at: i => ({t: cap1(monthName(ms[i])), r: rdFlows(data[i], dc)})});
  const svg = `<svg class="chart"${rd} viewBox="0 0 340 ${H + 34}" aria-hidden="true"><defs><linearGradient id="gRevY" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,var(--s1) 82%,#fff)"/><stop offset="1" style="stop-color:var(--s1)"/></linearGradient><linearGradient id="gDepY" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,var(--s2) 82%,#fff)"/><stop offset="1" style="stop-color:var(--s2)"/></linearGradient></defs>
    ${[0, .5, 1].map(k => `<line class="grid" x1="${X0}" x2="${X0 + W}" y1="${y(max * k)}" y2="${y(max * k)}"/><text x="${X0 - 5}" y="${y(max * k) + 3}" text-anchor="end">${compact(max * k)}</text>`).join("")}
    ${[...Array(12)].map((_, i) => { const d = i >= skip ? data0[i] : null, gx = X0 + i * gw, lb = new Intl.DateTimeFormat(LOCALE, {month: "narrow"}).format(new Date(yr, i, 1)); return (d ? `<path class="bar" style="--i:${i}" d="${barPath(gx + gw / 2 - bw - 1, y(d.rev), bw, d.rev / max * H)}" fill="url(#gRevY)"/><path class="bar" style="--i:${i}" d="${barPath(gx + gw / 2 + 1, y(d.dep), bw, d.dep / max * H)}" fill="url(#gDepY)"/>` : "") + `<text x="${(gx + gw / 2).toFixed(1)}" y="${Y0 + H + 16}" text-anchor="middle">${esc(lb)}</text>`; }).join("")}</svg>`;
  const sav = data.map((d, i) => ({m: ms[i], s: d.rev - d.dep, d: d.dep}));
  const best = sav.length ? sav.reduce((a, b) => b.s > a.s ? b : a) : null, worst = sav.length ? sav.reduce((a, b) => b.d > a.d ? b : a) : null, nm = Math.max(1, ms.length);
  const sp = Object.entries(f.byTop.dep).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), top = sp.length ? sp[0][1] : 1, tot = Math.max(1, f.dep);
  const revs = Object.entries(f.byTop.rev).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const nOps = yrTx(F).filter(t => (t.t === "dep" || t.t === "rev") && t.date >= from && t.date <= to && F.has(acc(t.acc))).length;
  const big = bigDeps(yrTx(F).filter(t => t.t === "dep" && t.date >= from && t.date <= to && F.has(acc(t.acc))), dc);
  const accs = accSorted().filter(a => F.has(a));
  const pill = (now, was) => { const p = pct(now, was); return p == null ? "" : ` <span class="pct ${p > 0 ? "bad" : p < 0 ? "good" : ""}">${p > 0 ? "▲" : p < 0 ? "▼" : "="} ${Math.abs(p)} %</span>`; };
  return `<div class="bar-line nowrap noprint"><button type="button" class="navb" data-act="bil-year" data-n="-1" aria-label="${esc(L("Année précédente"))}">‹</button>
      <div class="period static"><b>${yr}</b><small>${esc(statAccLabel(F))} · ${esc(sym(dc))}</small></div>
      <button type="button" class="navb" data-act="bil-year" data-n="1" aria-label="${esc(L("Année suivante"))}" ${isCur ? "disabled" : ""}>›</button></div>
    ${yrLoans()}<div class="bilan">
    <div class="print-only bil-head"><b>CozyMoney</b> · ${esc(L("Bilan de l'année"))} ${yr} · ${esc(statAccLabel(F))}</div>
    <h2 class="sr">${L("Résumé de l'année, en ")}${esc(plural(dc))}</h2>
    <div class="tiles"><div class="tile"><small>${L("Revenus")}</small><b${cntA(f.rev, "bil:rev", {f: "int"})}>${fmtInt(f.rev)}<span>${esc(sym(dc))}</span></b>${evo(pct(f.rev, pf.rev), true)}</div><div class="tile"><small>${L("Dépenses")}</small><b${cntA(f.dep, "bil:dep", {f: "int"})}>${fmtInt(f.dep)}<span>${esc(sym(dc))}</span></b>${evo(pct(f.dep, pf.dep), false)}</div>
      <div class="tile"><small>${L("Épargne")}</small><b${cntA(net, "bil:net", {sign: 1, f: "int"})}>${net < 0 ? "−" : "+"}${fmtInt(net)}<span>${esc(sym(dc))}</span></b>${rate != null ? `<small class="evo">${rate} % ${L("des revenus")}</small>` : ""}</div></div>
    ${pf.rev || pf.dep || isCur ? `<p class="hint">${[pf.rev || pf.dep ? "▲▼ " + vsL : "", isCur ? L("Année en cours : le bilan sera complet au 31 décembre.") : ""].filter(Boolean).join(" · ")}</p>` : ""}
    <h2 class="sec-h">${L("Mois par mois")}</h2>
    <div class="card"><div class="legend" aria-hidden="true"><span><i style="background:var(--s1)"></i>${L("Revenus")}</span><span><i style="background:var(--s2)"></i>${L("Dépenses")}</span></div>${svg}
      <table class="mini"><caption class="sr">${L("Revenus, dépenses et solde par mois, en ")}${esc(plural(dc))}</caption><thead><tr><th scope="col">${L("Mois")}</th><th scope="col">${L("Revenus")}</th><th scope="col">${L("Dépenses")}</th><th scope="col">${L("Solde")}</th><th scope="col">${L("Épargne")}</th></tr></thead>
      <tbody>${ms.map((m, i) => { const d = data[i], s = d.rev - d.dep, r = d.rev > 0 ? Math.round(s / d.rev * 100) : null; return `<tr><th scope="row">${esc(cap1(new Intl.DateTimeFormat(LOCALE, {month: "short"}).format(new Date(yr, +m.slice(5) - 1, 1))))}</th><td class="num">${NF.format(d.rev / 100)}</td><td class="num">${NF.format(d.dep / 100)}</td><td class="num ${s < 0 ? "neg" : ""}">${NF.format(s / 100)}</td><td class="num ${r == null ? "" : r < 0 ? "neg" : "pos"}">${r == null ? "–" : r + " %"}</td></tr>`; }).join("")}</tbody></table></div>
    <h2 class="sec-h">${L("Faits marquants")}</h2>
    <div class="card"><dl class="kv">
      ${best ? `<div><dt>${L("Meilleur mois (plus forte épargne)")}</dt><dd>${esc(cap1(monthName(best.m)))} · ${best.s < 0 ? "−" : "+"}${fmt(Math.abs(best.s), dc)}</dd></div>` : ""}
      ${worst && worst.d ? `<div><dt>${L("Mois le plus dépensier")}</dt><dd>${esc(cap1(monthName(worst.m)))} · ${fmt(worst.d, dc)}</dd></div>` : ""}
      <div><dt>${L("Dépenses moyennes par mois")}</dt><dd>${fmt(Math.round(f.dep / nm), dc)}</dd></div>
      <div><dt>${L("Revenus moyens par mois")}</dt><dd>${fmt(Math.round(f.rev / nm), dc)}</dd></div>
      <div><dt>${L("Nombre d'opérations")}</dt><dd>${nOps}</dd></div></dl></div>
    <h2 class="sec-h">${L("Dépenses par catégorie")}</h2>
    <div class="card">${sp.length ? `<ul class="rows">${sp.slice(0, 10).map(([c, v]) => `<li><div class="rank" style="--cc:${esc(cat(c)?.color || "var(--s2)")}">${chipHtml(cat(c))}<span>${esc(catName(c))} <small class="num">${Math.round(v / tot * 100)} %</small>${pill(v, pf.byTop.dep[c] || 0)}</span><span class="amt">${fmt(v, dc)}</span><span class="track"><i style="width:${Math.max(2, v / top * 100)}%"></i></span></div></li>`).join("")}</ul>${pf.dep > 0 ? `<small class="hint">${L("Les flèches comparent avec l'année précédente.")}</small>` : ""}` : `<p class="empty">${L("Aucune dépense cette année.")}</p>`}</div>
    ${revs.length ? `<h2 class="sec-h">${L("Sources de revenus")}</h2><div class="card"><dl class="kv">${revs.map(([c, v]) => `<div><dt>${esc(catName(c))} <small class="num">(${Math.round(v / Math.max(1, f.rev) * 100)} %)</small></dt><dd>${fmt(v, dc)}</dd></div>`).join("")}</dl></div>` : ""}
    ${big.length ? `<h2 class="sec-h">${L("Les 5 plus grosses dépenses")}</h2><div class="card"><ul class="rows">${big.map(x => bigRow(x, dc)).join("")}</ul></div>` : ""}
    <p class="noprint"><a class="link" href="#annee" data-act="yr-open" data-y="${yr}">🎉 ${L("Votre année en résumé")}, ${L("à partager en image")}</a></p>
    <h2 class="sec-h">${L("Soldes des comptes au ")}${dm(end)}</h2>
    <div class="card"><dl class="kv">${accs.map(a => `<div><dt>${esc(a.name)}</dt><dd>${fmt(balAt(a, end), a.cur)}</dd></div>`).join("")}</dl></div>
    <p class="hint">${L("Bilan établi le ")}${longDate(today())}${F.ids.some(id => acc(id).cur !== dc) ? ". " + L("Montants convertis en") + " " + esc(plural(dc)) + " " + L("au cours enregistré dans les Réglages.") : "."}${F.loans && yrHasLoans() ? " " + L("Les prêts et emprunts sont comptés dans les revenus et les dépenses.") : ""}</p>
    </div>`;
}
/* gestion des modèles */
function vModeles() {
  const T = TPL();
  return backLink("reglages") + `${how(`${L("Un modèle reprend une opération fréquente (café, taxi, courses…) : touchez-le sur l'Accueil pour la saisir en un geste. Pour en créer un, remplissez une opération puis touchez « Enregistrer comme modèle ».")}`)}
    ${T.length ? `<ul class="card rows">${T.map(tp => { const c = cat(tp.cat), am = tplAmt(tp); return `<li><div class="cat-line"><button type="button" class="row" data-act="tpl-edit" data-id="${esc(tp.id)}" aria-label="${esc(tplLabel(tp) + (am ? ", " + am : "") + ". " + L("Renommer"))}">${tp.t === "vir" ? chipHtml(null, "⇄") : chipHtml(c)}<span class="t"><b>${esc(tplLabel(tp))}</b><small>${esc((tp.t === "vir" ? L("Virement") : catLabel(tp.cat)) + (acc(tp.acc) ? " · " + acc(tp.acc).name : ""))}</small></span><span class="amt ${tp.t}">${esc(am)}</span></button>
      <button type="button" class="drag tpl-del" data-act="tpl-del" data-id="${esc(tp.id)}" aria-label="${esc(L("Supprimer le modèle") + " " + tplLabel(tp))}">${btnIc("🗑️")}</button></div></li>`; }).join("")}</ul>` : `<p class="empty card">${L("Aucun modèle pour l'instant.")}</p>`}`;
}

let opTag = "", searchAll = true;
let tab = "accueil", month = today().slice(0, 7), cur = "MAD", filter = "all", query = "", loanFilter = "open", catKind = "dep";
const TITLES = {daret: L("Daret"), objectif: L("Objectif d'épargne"), zakat: L("Zakat"), accueil: "CozyMoney", operations: L("Opérations"), recurrentes: L("Opérations récurrentes"), prets: L("Prêts et emprunts"), budgets: L("Budgets"),
  transfert: L("Changer de téléphone"), synchro: L("Synchro"), stats: L("Statistiques"), verrouillage: L("Verrouillage"), comptes: L("Comptes"), reglages: L("Réglages"), devises: L("Devises et cours"), categories: L("Catégories"), apparence: L("Apparence"), donnees: L("Sauvegarde et import"), rappels: L("Rappels"), banque: L("Paiements de ma banque"), bilan: L("Bilan imprimable"), modeles: L("Modèles d'opérations")};
const PARENT = {recurrentes: "operations", bilan: "stats", daret: "prets", objectif: "budgets"};
const IN_SETTINGS = ["reglages", "devises", "categories", "apparence", "donnees", "synchro", "transfert", "verrouillage", "rappels", "banque", "modeles", "zakat"];
/* retour d'une sous-page : la vue dit où l'on remonte, render() place la flèche dans l'en-tête (à la place du logo) */
let upTo = "";
/* grand écran (iPad, tablette, ordinateur) : l'écran se partage en deux colonnes. Mêmes seuils que dans css/app.css.
   Sur téléphone, .cols et .col s'effacent (display: contents) : les blocs s'enchaînent dans le même ordre. */
const bigMQ = matchMedia("screen and (min-width:980px) and (min-height:500px)"), isBig = () => bigMQ.matches;
bigMQ.addEventListener("change", () => render());
const cols = (a, b) => b.trim() ? `<div class="cols"><div class="col">${a}</div><div class="col">${b}</div></div>` : a;
/* pli ouvert d'office sur grand écran : son état y est retenu à part, pour ne pas changer celui du téléphone ou de l'écran redressé */
const bigKey = k => isBig() ? k + "-big" : k;
const backLink = to => { upTo = to; return ""; };
/* bouton d'ajout d'une liste, le même partout : « ＋ Nouveau… » en contour à la fin de la liste, plein quand la liste est vide */
const addBtn = (act, label, empty) => `<button type="button" class="btn${empty ? "" : " ghost"} add" data-act="${act}">＋ ${label}</button>`;

function txInfo(t) {
  if (t.pr) t = t.pr; /* un prêt compté dans le bilan de l'année garde son vrai intitulé */
  const a = acc(t.acc), ca = a ? a.cur : base(), an = a ? a.name : L("compte supprimé"), rec = t.rec ? L(", opération récurrente") : "";
  if (t.t === "vir") {
    const b = acc(t.to), bn = b ? b.name : L("compte supprimé"), cross = b && t.amtTo != null && (b.cur !== ca || t.amtTo !== t.amt);
    const g = t.goal && goal(t.goal), gt = g ? L("Objectif : ") + g.name : "";
    return {title: t.note || gt || L("Virement"), sub: an + " → " + bn, amt: fmt(t.amt, ca) + (cross ? " → " + fmt(t.amtTo, b.cur) : ""), cls: "vir", chip: g ? goalChip(g) : chipHtml(null, "⇄"),
      sr: `${t.note || gt ? (t.note || gt) + ", " : ""}${L("virement de ")}${say(t.amt, ca)}${cross ? L(", reçu ") + say(t.amtTo, b.cur) : ""}${L(", de ")}${an}${L(" vers ")}${bn}${rec}`};
  }
  if (t.t === "pret" && t.dar) {
    const d = daret(t.dar), name = d ? d.name : L("Daret"), k = +t.id.split("-").pop(), title = (t.dir === "in" ? L("Cagnotte reçue · ") : L("Cotisation · ")) + name;
    return {title, sub: (isFinite(k) ? L("tour ") + (k + 1) + " · " : "") + an, amt: (t.dir === "in" ? "+" : "−") + fmt(t.amt, ca), cls: t.dir === "in" ? "rev" : "dep", chip: chipHtml(null, "👪"),
      sr: `${title}, ${t.dir === "in" ? L("entrée de") : L("sortie de")} ${say(t.amt, ca)}, ${an}`};
  }
  if (t.t === "pret") {
    const l = loan(t.loan), p = l ? l.person : "?", lent = l ? l.kind === "lent" : t.dir === "out";
    const title = (t.mv === "base" ? (lent ? L("Prêt à ") : L("Emprunt auprès de ")) : (lent ? L("Remboursement reçu de ") : L("Remboursement à "))) + p;
    return {title, sub: (t.note ? t.note + " · " : "") + an, amt: (t.dir === "in" ? "+" : "−") + fmt(t.amt, ca), cls: t.dir === "in" ? "rev" : "dep", chip: chipHtml(null, "🤝"),
      sr: `${title}, ${t.dir === "in" ? L("entrée de") : L("sortie de")} ${say(t.amt, ca)}, ${an}${t.note ? ", " + t.note : ""}`};
  }
  const c = cat(t.cat), name = catLabel(t.cat);
  const plus = (t.t === "rev") === (t.amt >= 0), ab = Math.abs(t.amt), ttl = (t.pn ? t.pn + " · " : "") + (t.note || name);
  return {title: ttl, sub: name + " · " + an, amt: (plus ? "+" : "−") + fmt(ab, ca), cls: plus ? "rev" : "dep", chip: chipHtml(c),
    sr: `${ttl !== name ? ttl + ", " : ""}${t.amt < 0 ? (t.t === "dep" ? L("remboursement de") : L("dépense de")) : t.t === "rev" ? L("revenu de") : L("dépense de")} ${say(ab, ca)}${L(", catégorie ")}${name}, ${an}${rec}`};
}
function txRow(t, withDate, inGrp) {
  if (t.pr) t = t.pr;
  const i = txInfo(t);
  if (inGrp) { i.title = t.pn || catLabel(t.cat); i.sub = (t.pn ? catLabel(t.cat) + " · " : "") + (acc(t.acc) ? acc(t.acc).name : ""); }
  if (t.time && !inGrp) { i.sub = t.time + (i.sub ? " · " + i.sub : ""); i.sr += L(", à ") + t.time; }
  const tg = tagsOf(t); if (tg.length && !inGrp) { i.sub += " · " + tg.map(x => "#" + x).join(" "); i.sr += L(", étiquettes ") + tg.join(", "); }
  if (t.ph && !inGrp) i.sr += L(", avec photo du ticket");
  const swp = t.t !== "pret";
  return `<li${swp ? ' class="sw"' : ""}>${swp ? '<span class="sw-bg" aria-hidden="true">🗑 ' + L("Supprimer") + '</span>' : ""}<button type="button" class="row" data-act="edit-tx" data-id="${esc(t.id)}"${swp ? ' aria-keyshortcuts="Delete"' : ""} aria-label="${esc(i.sr + (t.grp ? L(", opération répartie") : "") + (withDate ? L(", le ") + longDate(t.date) : "") + L(". Modifier"))}">${i.chip}<span class="t"><b>${esc(i.title)}${t.rec ? `<span class="rec-mark" aria-hidden="true">↻</span>` : ""}${t.grp ? `<span class="rec-mark" aria-hidden="true">⑂</span>` : ""}${t.ph && !inGrp ? `<span class="rec-mark" aria-hidden="true">📎</span>` : ""}</b><small>${esc(i.sub)}</small></span><span class="amt ${i.cls}">${esc(i.amt)}</span></button></li>`;
}
/* plus grosses dépenses : une opération répartie compte une seule fois, pour la somme de ses lignes de dépense */
function bigDeps(deps, dc, n) {
  const v = t => conv(t.amt, acc(t.acc).cur, dc), out = [], seen = {};
  for (const t of deps) { /* une ligne négative (remise, part remboursée) réduit le total de son opération */
    if (!t.grp) { out.push({t, v: v(t), g: [t]}); continue; }
    if (seen[t.grp]) { seen[t.grp].v += v(t); seen[t.grp].g.push(t); } else out.push(seen[t.grp] = {t, v: v(t), g: [t]}); }
  return out.filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n || 5);
}
function bigRow(x, dc) {
  if (x.g.length < 2) return txRow(x.t, true);
  const t = x.t, ttl = t.note || L("Opération répartie");
  return `<li><button type="button" class="row" data-act="edit-tx" data-id="${esc(t.id)}" aria-label="${esc(L("Opération répartie") + ", " + ttl + ", " + x.g.length + " " + L("lignes") + ", " + say(x.v, dc) + L(", le ") + longDate(t.date) + L(". Modifier"))}"><span class="chip" aria-hidden="true">⑂</span><span class="t"><b>${esc(ttl)}</b><small>${dm(t.date)} · ${L("Opération répartie")} · ${x.g.length} ${L("lignes")}</small></span><span class="amt dep">−${fmt(x.v, dc)}</span></button></li>`;
}
function txByDay(list) {
  const days = {}; list.forEach(t => (days[t.date] = days[t.date] || []).push(t));
  const block = arr => { const done = new Set(); return arr.map(t => {
    if (!t.grp) return txRow(t);
    if (done.has(t.grp)) return ""; done.add(t.grp);
    const g = arr.filter(x => x.grp === t.grp); if (g.length < 2) return txRow(t);
    const net = {}; g.forEach(x => { const a = acc(x.acc), c = a ? a.cur : base(); net[c] = (net[c] || 0) + (x.t === "rev" ? x.amt : -x.amt); });
    const ns = Object.entries(net).map(([c, v]) => (v < 0 ? "−" : "+") + fmt(Math.abs(v), c)).join(" · "), ttl = t.note || L("Opération répartie"), pos = Object.values(net).every(v => v >= 0);
    return `<li class="grp"><button type="button" class="row" data-act="edit-tx" data-id="${esc(t.id)}" aria-label="${esc(L("Opération répartie") + ", " + ttl + ", " + g.length + " " + L("lignes") + ", " + L("Total net :") + " " + ns.replace(/−/g, L("moins") + " ") + L(". Modifier"))}"><span class="chip" aria-hidden="true">⑂</span><span class="t"><b>${esc(ttl)}${t.ph ? `<span class="rec-mark" aria-hidden="true">📎</span>` : ""}</b><small>${t.time ? t.time + " · " : ""}${L("Opération répartie")} · ${g.length} ${L("lignes")}${tagsOf(t).length ? " · " + esc(tagsOf(t).map(x => "#" + x).join(" ")) : ""}</small></span><span class="amt ${pos ? "rev" : "dep"}">${esc(ns)}</span></button><ul class="rows gsub">${g.map(x => txRow(x, false, true)).join("")}</ul></li>`;
  }).join(""); };
  return Object.keys(days).sort().reverse().map(d => `<h3 class="day"><span>${dayName(d)}</span></h3><ul class="rows">${block(days[d])}</ul>`).join("");
}
const monthSwitch = () => `<div class="switch" role="group" aria-label="${L("Mois affiché")}"><button type="button" data-act="month" data-n="-1" aria-label="${L("Mois précédent")}">‹</button><b>${monthName(month)}</b><button type="button" data-act="month" data-n="1" aria-label="${L("Mois suivant")}">›</button></div>`;
function curSeg(list) {
  if (list.length < 2) return "";
  return `<div class="seg" role="group" aria-label="${L("Devise affichée")}">${list.map(c => `<button type="button" data-act="cur" data-c="${esc(c)}" aria-pressed="${cur === c}"><span aria-hidden="true">${esc(sym(c))}</span><span class="sr">${esc(L(curOf(c).name))}</span></button>`).join("")}</div>`;
}
const banner = () => demo ? `<div class="banner" role="note"><span><b>${L("Ce sont des données d'exemple.")}</b>${L(" Regardez, essayez : rien n'est enregistré.")}</span><button type="button" class="btn" data-act="start">${L("Commencer avec mes comptes")}</button></div>` : "";

/* Opérations récurrentes : ce qui reste à payer, avec la même ligne que sur l'Accueil */
function pendingBlock() {
  const pl = pendingRecs().filter(x => recOn(x.r)); if (!pl.length) return "";
  return `<section class="dues" aria-labelledby="pend-t"><div class="sec-h"><h2 id="pend-t">${L("À payer")}</h2></div>
    <div class="card"><ul class="rows">${pl.map(({r, ds}) => dueRow(recDue(r, ds[0].date, ds.length))).join("")}</ul></div></section>`;
}

/* œil du bandeau : cacher les soldes de l'Accueil (bandeau, cartes des comptes, vue d'ensemble), choix gardé sur l'appareil */
const hideAmt = () => !!P.hideAmt, MASK = "••••";
const fmtH = (v, c) => hideAmt() ? MASK + "\u00a0" + sym(c) : fmt(v, c);
const sayH = (v, c) => hideAmt() ? L("Montants cachés") : say(v, c);
const eyeBtn = () => `<button type="button" class="eye-b" data-act="hide-amt" aria-pressed="${hideAmt()}" aria-label="${esc(L("Cacher les montants"))}" title="${esc(L("Cacher les montants"))}"><svg viewBox="0 0 24 24" aria-hidden="true">${hideAmt() ? '<path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.9M6.5 6.6A17 17 0 0 0 2.5 12S6 19 12 19a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>' : '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>'}</svg></button>`;

/* comptes comptés dans le bandeau de l'Accueil : tous, sauf ceux décochés (a.ban === false). Le bandeau n'est jamais vide :
   si les comptes cochés ont tous été supprimés, il les reprend tous. */
function banAccs() { const l = S.meta.accounts.filter(a => a.ban !== false); return l.length ? l : S.meta.accounts; }
/* par devise : comptes cochés, solde, revenus et dépenses du mois. Le titre est le nom du compte quand il est seul retenu parmi plusieurs de cette devise. */
function banCur(c, ym) {
  const as = banAccs().filter(a => a.cur === c), one = as.length === 1 && S.meta.accounts.filter(a => a.cur === c).length > 1;
  return {name: one ? as[0].name : L(curOf(c).name), v: as.reduce((s, a) => s + balance(a), 0), f: monthFlows(ym, mkF(as.map(a => a.id), c))};
}
function banBtn() {
  const t = S.meta.accounts.length, n = banAccs().length; if (t < 2) return "";
  /* un ou deux comptes retenus : on les nomme, pour savoir d'un coup d'œil ce que le bandeau compte */
  const txt = n === t ? L("Comptes : tous") : n < 3 ? Lf("Comptes : {n}", {n: banAccs().map(a => a.name).join(L(", "))}) : Lf("Comptes : {n} sur {t}", {n, t});
  return `<button type="button" class="ban-b" data-act="ban-accs" aria-label="${esc(L("Choisir les comptes du bandeau") + ". " + txt)}"><span class="ban-t">${esc(txt)}</span><span class="chev" aria-hidden="true">›</span></button>`;
}
const banPart = () => banAccs().length < S.meta.accounts.length;
function openBanAccs() {
  const on = new Set(banAccs());
  openSheet(head(L("Comptes du bandeau")) + `<form novalidate><fieldset><legend>${L("Cochez les comptes à compter dans le bandeau de l'Accueil.")}</legend>${accSorted().map(a => `<label class="check ban-c"><input type="checkbox" name="ban" id="ban-${esc(a.id)}" value="${esc(a.id)}" ${on.has(a) ? "checked" : ""}>${accChip(a)}<span class="t">${esc(a.name)}</span><span class="amt num">${fmtH(balance(a), a.cur)}</span></label>`).join("")}</fieldset>
    ${S.meta.accounts.length > 2 ? `<button type="button" class="link ban-all" data-act="ban-all">${L("Tout cocher")}</button>` : ""}
    <p class="hint">${L("Le solde, les revenus et les dépenses du bandeau ne tiennent compte que de ces comptes. Le reste de l'appli ne change pas.")}</p>
    <div class="err" id="f-err" role="alert"></div><div class="actions"><button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const ids = new Set([...document.querySelectorAll('input[name="ban"]:checked')].map(x => x.value));
    if (!ids.size) return err(L("Cochez au moins un compte."), document.querySelector('input[name="ban"]').id);
    S.meta.accounts.forEach(a => { a.ban = ids.has(a.id); }); touch("meta"); closeSheet(); render();
    const n = banAccs().length, t = S.meta.accounts.length, b = $("#view").querySelector('[data-act="ban-accs"]'); if (b) b.focus();
    announce(n === t ? L("Comptes : tous") : Lf("Comptes : {n} sur {t}", {n, t}));
  }, "#sheet-title");
}

/* ================= style « Majorelle » : accueil et statistiques redessinés ================= */
const isFissa = () => document.documentElement.getAttribute("data-style") === "fissa";
const fisIc = d => `<span class="fa-i" aria-hidden="true"><svg viewBox="0 0 24 24">${d}</svg></span>`;
/* clic sur une devise du bandeau : opérations du compte (ou choix du compte s'il y en a plusieurs dans cette devise) */
function curOps(c) {
  const ban = banAccs(), as = accSorted().filter(a => a.cur === c && ban.includes(a)); if (!as.length) return;
  if (as.length === 1) return accOps(as[0].id);
  openSheet(head(esc(L(curOf(c).name))) + `<ul class="card rows">${as.map(a => `<li><button type="button" class="row" data-act="acc-ops" data-id="${esc(a.id)}" aria-label="${esc(a.name + L(", solde ") + say(balance(a), a.cur) + ". " + L("Voir les opérations"))}">${accChip(a)}<span class="t"><b>${esc(a.name)}</b></span><span class="amt">${fmt(balance(a), a.cur)}</span></button></li>`).join("")}</ul>`, null, "#sheet-title");
}
function accOps(id) { if (!$("#wrap").hidden) closeSheet(); opAcc = id; opCat = ""; opPreset = "month"; opRange = presetRange("month"); filter = "all"; query = ""; if (tab === "operations") render(); else location.hash = "operations"; }
/* toutes les opérations d'une catégorie (et de ses sous-catégories), sur tout l'historique : l'écran Opérations, filtré le temps de la visite.
   opFrom : écran de départ, où ramène la flèche de retour ; catTop : endroit de la liste des catégories où l'on était. */
let opFrom = "", catTop = 0;
const inCat = (t, id) => t.cat === id || topOf(t.cat) === id;
function catOps(id) {
  if (!cat(id)) return;
  if (!$("#wrap").hidden) closeSheet();
  opFrom = tab === "operations" ? "" : tab; if (tab === "categories") catTop = $("#view").scrollTop;
  opCat = id; opAcc = ""; opTag = ""; opSearch = false; opMax = 300; opPreset = "all"; opRange = presetRange("all"); filter = "all"; query = "";
  if (tab === "operations") render(); else location.hash = "operations";
}
function catOpsEnd() { opCat = ""; opFrom = ""; opMax = 300; opPreset = "month"; opRange = presetRange("month"); query = ""; opTag = ""; opSearch = false; }
function fisHero(oc, list, nowYm) {
  const tot = banAccs().reduce((s, a) => s + conv(balance(a), a.cur, oc), 0), tm = NF.format(Math.abs(tot) / 100).match(/^(.*?)(\D\d{1,2})?$/), h = hideAmt();
  const col = c => { const {name, v, f} = banCur(c, nowYm), m = NF.format(Math.abs(v) / 100).match(/^(.*?)(\D\d{1,2})?$/);
    return `<li><button type="button" class="fis-col" data-act="cur-ops" data-c="${esc(c)}" aria-label="${esc(name + (h ? ". " + L("Montants cachés") : L(", solde ") + say(v, c) + ". " + L("Revenus du mois ") + say(f.rev, c) + ". " + L("Dépenses du mois ") + say(f.dep, c)) + ". " + L("Voir les opérations"))}"><span class="lab" aria-hidden="true">${esc(name)}</span><span class="big num"><span class="sr">${L("Solde total : ")}${esc(fmtH(v, c))}</span><span aria-hidden="true"${h ? "" : cntA(v, "cur:" + c, {f: "int"})}>${h ? MASK : (v < 0 ? "−" : "") + esc(m[1])}<small>${h ? "" : esc(m[2] || "")} ${esc(sym(c))}</small></span></span>
      <span class="fis-fl"><span><i class="r" aria-hidden="true"></i>${L("Revenus du mois ")}</span><b class="num"${h ? "" : cntA(f.rev, "rv:" + c, {pre: "+", cur: c})}>${h ? MASK : "+" + fmt(f.rev, c)}</b></span><span class="fis-fl"><span><i class="d" aria-hidden="true"></i>${L("Dépenses du mois ")}</span><b class="num"${h ? "" : cntA(f.dep, "dp:" + c, {pre: "−", cur: c})}>${h ? MASK : "−" + fmt(f.dep, c)}</b></span></button></li>`; };
  return `<section class="ledger fis" aria-label="${L("Soldes par devise")}">${list.length > 1 ? `<div class="fis-top"><p class="fis-tl"><span class="lab">${banPart() ? L("Solde des comptes choisis") : L("Solde total")}</span><span class="fis-in">${esc(plural(oc))}</span></p><p class="fis-sum num"><span class="sr">${banPart() ? L("Solde des comptes choisis : ") : L("Solde total : ")}${esc(fmtH(tot, oc))}</span><span aria-hidden="true"${h ? "" : cntA(tot, "tot:" + oc, {f: "int"})}>${h ? MASK : (tot < 0 ? "−" : "") + esc(tm[1])}<small>${h ? "" : esc(tm[2] || "")} ${esc(sym(oc))}</small></span></p></div>` : ""}
    <ul class="fis-cols plain ${list.length === 1 ? "one" : ""}">${list.map(col).join("")}</ul>${banPart() ? banBtn() : ""}${eyeBtn()}</section>`;
}
function fisActions() {
  const b = (k, cls, icon, label) => `<button type="button" class="fa ${cls}" data-act="new-tx" data-k="${k}">${fisIc(icon)}<span>${label}</span></button>`;
  const a = (href, cls, icon, label) => `<a class="fa ${cls}" href="#${href}">${fisIc(icon)}<span>${label}</span></a>`;
  return `<nav class="fis-act" aria-label="${L("Actions rapides")}">${b("dep", "dep", '<path d="M12 5v14M6 13l6 6 6-6"/>', L("Dépense"))}${b("rev", "rev", '<path d="M12 19V5M6 11l6-6 6 6"/>', L("Revenu"))}${b("vir", "vir", '<path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5"/>', L("Virement"))}${a("prets", "pret", '<path d="M7 11.5V8a5 5 0 0 1 10 0v3.5"/><rect x="4.5" y="11.5" width="15" height="9" rx="2.5"/>', L("Prêts"))}${a("daret", "dar", '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="4.5" r="1.7"/><circle cx="18.5" cy="15.8" r="1.7"/><circle cx="5.5" cy="15.8" r="1.7"/>', L("Daret"))}</nav>`;
}
function fisSave(F, f, dc, rate) {
  const net = f.rev - f.dep, end = range.to.slice(0, 7); let ms = []; for (let i = 5; i >= 0; i--) ms.push(shiftMonth(end, -i));
  const data = ms.map(m => monthFlows(m, F)), max = Math.max(1, ...data.map(d => Math.max(d.rev, d.dep))), h = v => Math.round(v / max * 100);
  return `<section class="card fis-save" aria-labelledby="fis-save-t"><div class="fis-sh">${F.cats ? `<div><small id="fis-save-t">${esc(statCatLabel())}</small><b class="num">${fmt(f[statKind], dc)}</b></div><span class="fis-rate">${statPart(F, f).pc} % ${statKind === "dep" ? L("des dépenses") : L("des revenus")}</span>` : `<div><small id="fis-save-t">${L("Épargné sur la période")}</small><b class="num ${net < 0 ? "neg" : ""}">${net < 0 ? "−" : "+"}${fmt(Math.abs(net), dc)}</b></div>${rate !== null ? `<span class="fis-rate">${rate} %${L(" des revenus")}</span>` : ""}`}</div>
    <div class="fis-bars"${rdOn("fis", {at: i => ({t: cap1(monthName(ms[i])), r: rdFlows(data[i], dc, "var(--accent)", "var(--rule)")})})} aria-hidden="true">${data.map((d, i) => `<div><span><i class="r" style="height:${h(d.rev)}%"></i><i class="d" style="height:${h(d.dep)}%"></i></span><small>${esc(monthName(ms[i], true).replace(".", ""))}</small></div>`).join("")}</div>
    <div class="fis-tot"><button type="button" class="tb" ${kindAt("rev")}><i class="r" aria-hidden="true"></i>${L("Revenus")} <b class="num">${fmt(f.rev, dc)}</b></button><button type="button" class="tb" ${kindAt("dep")}><i class="d" aria-hidden="true"></i>${L("Dépenses")} <b class="num">${fmt(f.dep, dc)}</b></button></div></section>`;
}

/* ---------- carrousel du premier graphe des statistiques : on fait défiler d'autres graphes ---------- */
let carI = 0;
function statCarousel(F, f, dc, first) {
  const v = t => conv(t.amt, acc(t.acc).cur, dc), t0 = today();
  const dayN = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1;
  const pr = prevRange(range), all = statTx(F).filter(t => t.t === "dep" && F.has(acc(t.acc)));
  const deps = all.filter(t => t.date >= range.from && t.date <= range.to), prev = all.filter(t => t.date >= pr.from && t.date <= pr.to);
  const head = (t, extra) => `<div class="car-h"><h3>${t}</h3>${extra || ""}</div>`;
  const none = `<p class="empty">${L("Aucune dépense")}</p>`;
  /* 2. rythme : dépenses cumulées, comparées à la période précédente */
  const len = Math.min(400, dayN(range.from, range.to)), plen = dayN(pr.from, pr.to), end = range.to < t0 ? range.to : (t0 < range.from ? range.to : t0);
  const perDay = {}, perPrev = {}; deps.forEach(t => perDay[t.date] = (perDay[t.date] || 0) + v(t)); prev.forEach(t => perPrev[t.date] = (perPrev[t.date] || 0) + v(t));
  const cur = [], prv = []; let a1 = 0, a2 = 0;
  for (let i = 0; i < len; i++) { const d = addDays(range.from, i); if (i < plen) a2 += perPrev[addDays(pr.from, i)] || 0; prv.push(a2); if (d <= end) { a1 += perDay[d] || 0; cur.push(a1); } }
  const same = cur.length ? prv[cur.length - 1] : 0, mx = niceMax(Math.max(a1, a2, 1)), X0 = 36, W = 294, Y0 = 6, H = 96;
  const px = i => len === 1 ? X0 + W / 2 : X0 + i / (len - 1) * W, py = y => Y0 + H - y / mx * H, line = arr => arr.map((y, i) => (i ? "L" : "M") + px(i).toFixed(1) + " " + py(y).toFixed(1)).join(" ");
  const pc = same ? Math.round((a1 - same) / same * 100) : null;
  const evo = pc === null ? "" : `<span class="evo ${pc > 0 ? "neg" : "pos"}">${pc === 0 ? "=" : (pc > 0 ? "▲ " : "▼ ") + Math.abs(pc) + " %"}<span class="sr"> ${L("par rapport à la même date de la période précédente")}</span></span>`;
  const rythme = head(L("Rythme des dépenses"), evo) + `<p class="car-big num">${fmt(a1, dc)}</p>
    <p class="sr">${L("Dépenses cumulées")} : ${say(a1, dc)}. ${L("Période précédente, à la même date")} : ${say(same, dc)}.</p>
    <svg class="chart"${rdOn("rythme", {n: len, x: px, at: i => ({t: dm(addDays(range.from, i)), r: rdCumul(cur, prv, i, py, dc)})})} viewBox="0 0 340 ${H + 24}" aria-hidden="true">${[0, .5, 1].map(k => `<line class="grid" x1="${X0}" x2="${X0 + W}" y1="${py(mx * k)}" y2="${py(mx * k)}"/><text x="${X0 - 5}" y="${py(mx * k) + 3}" text-anchor="end">${compact(mx * k)}</text>`).join("")}
      <path d="${line(prv)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4"/>${cur.length ? `<path class="line" pathLength="1" d="${line(cur)}" fill="none" stroke="var(--s2)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${px(cur.length - 1).toFixed(1)}" cy="${py(a1).toFixed(1)}" r="3.5" fill="var(--s2)"/>` : ""}
      <text x="${X0}" y="${Y0 + H + 16}">${dm(range.from).slice(0, 5)}</text><text x="${X0 + W}" y="${Y0 + H + 16}" text-anchor="end">${dm(range.to).slice(0, 5)}</text></svg>
    <div class="legend" aria-hidden="true"><span><i style="background:var(--s2)"></i>${L("Cette période")}</span><span><i style="background:var(--muted)"></i>${L("Période précédente")}</span></div>${isBig() ? "" : `<small class="hint" aria-hidden="true">${L("Gardez le doigt appuyé sur la courbe, puis glissez pour lire les montants.")}</small>`}`;
  /* 3. principales catégories de dépenses, en une barre */
  const sp = Object.entries(f.byTop.dep).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), tot = sp.reduce((z, x) => z + x[1], 0) || 1;
  const segs = sp.slice(0, 4).map(([c, x]) => ({c, x, col: cat(c)?.color || "var(--s1)", n: catName(c)})), rest = sp.slice(4).reduce((z, x) => z + x[1], 0);
  if (rest > 0) segs.push({x: rest, col: "var(--other)", n: L("Autres")});
  const cats = head(L("Principales catégories")) + (sp.length ? `<div class="stack car-stack" aria-hidden="true">${segs.map(s => `<i style="width:${(s.x / tot * 100).toFixed(1)}%;background:${esc(s.col)}"></i>`).join("")}</div>
    <ul class="car-leg">${segs.map(s => `<li>${s.c ? `<button type="button" class="linkbtn" data-act="cat-detail" data-id="${esc(s.c)}" aria-label="${esc(s.n + ", " + Math.round(s.x / tot * 100) + " %, " + say(s.x, dc) + L(". Voir le détail"))}">` : "<span>"}<span class="dot" style="background:${esc(s.col)}" aria-hidden="true"></span><span class="n">${esc(s.n)}</span><span class="num">${Math.round(s.x / tot * 100)} %</span><b class="num">${fmt(s.x, dc)}</b>${s.c ? "</button>" : "</span>"}</li>`).join("")}</ul>` : none);
  /* 4. jours de la semaine */
  const wd = Array(7).fill(0); deps.forEach(t => { const [y, m, d] = t.date.split("-").map(Number); wd[(new Date(y, m - 1, d).getDay() + 6) % 7] += v(t); }); for (let i = 0; i < 7; i++) wd[i] = Math.max(0, wd[i]);
  const wsum = wd.reduce((z, x) => z + x, 0), wmax = Math.max(...wd, 1), wtop = wd.indexOf(Math.max(...wd));
  const wn = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(LOCALE, {weekday: "short"}).format(new Date(2024, 0, 1 + i)).replace(".", "")), wl = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(LOCALE, {weekday: "long"}).format(new Date(2024, 0, 1 + i)));
  const week = head(L("Jours de la semaine")) + (wsum ? `<p class="sr">${wl.map((n, i) => n + " : " + say(wd[i], dc)).join(". ")}</p><div class="wk car-wk"${rdOn("wk1", {at: i => ({t: cap1(wl[i]), r: [{v: fmt(wd[i], dc), c: "var(--s2)"}]})})} aria-hidden="true">${wd.map((x, i) => `<div class="wkc${i === wtop ? " top" : ""}"><span class="num">${x ? Math.round(x / wsum * 100) + "%" : ""}</span><div class="wkb"><i style="height:${Math.max(3, x / wmax * 100)}%;--i:${i}"></i></div><small>${esc(wn[i])}</small></div>`).join("")}</div>
    <small class="hint">${L("Jour le plus dépensier :")} <b>${esc(wl[wtop])}</b></small>` : none);
  const S_ = [[L("Résumé"), first], [L("Rythme des dépenses"), `<section class="card car-card">${rythme}</section>`], [L("Principales catégories"), `<section class="card car-card">${cats}</section>`], [L("Jours de la semaine"), `<section class="card car-card">${week}</section>`]];
  /* grand écran : pas de carrousel, les graphiques sont tous visibles, l'un sous l'autre (les catégories y sont déjà dans l'autre colonne) */
  const big = isBig(); if (big && statView === "cat") S_.splice(2, 1);
  const n = S_.length; if (!big && carI >= n) carI = 0;
  return `<div class="car" role="region"${big ? "" : ` aria-roledescription="${esc(L("carrousel"))}"`} aria-label="${esc(L("Graphiques de la période"))}">
    <div class="car-t"><div class="car-r">${S_.map(([t, h], i) => `<div class="car-s" role="group" aria-roledescription="${esc(L("graphique"))}" aria-label="${esc((i + 1) + " / " + n + " : " + t)}"${big || i === carI ? "" : ' aria-hidden="true" inert'}>${h}</div>`).join("")}</div></div>
    <div class="car-dots" role="group" aria-label="${esc(L("Choisir un graphique"))}">${S_.map(([t], i) => `<button type="button" data-act="car-go" data-n="${i}" aria-label="${esc(t)}"${i === carI ? ' aria-current="true"' : ""}></button>`).join("")}</div></div>`;
}
/* balayage piloté par l'appli (pas le défilement du navigateur) : à la fin du geste, on est toujours sur un graphique entier */
const carRail = tr => tr.firstElementChild;
const carRtl = tr => getComputedStyle(tr).direction === "rtl";
function carPlace(tr, idx, dx, anim) {
  const r = carRail(tr); r.style.transition = anim && matchMedia("(prefers-reduced-motion: no-preference)").matches ? "" : "none";
  r.style.transform = `translate3d(${(carRtl(tr) ? 1 : -1) * idx * tr.clientWidth + dx}px,0,0)`;
}
function carSync(tr, idx) {
  const sl = carRail(tr).children;
  [...sl].forEach((s, i) => { if (i === idx) { s.removeAttribute("aria-hidden"); s.inert = false; } else { s.setAttribute("aria-hidden", "true"); s.inert = true; } });
  tr.parentElement.querySelectorAll(".car-dots button").forEach((d, i) => i === idx ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current"));
  if (sl[idx]) tr.style.height = sl[idx].offsetHeight + "px";
}
function carGo(tr, idx, anim) {
  if (isBig()) { carRail(tr).style.transform = tr.style.height = ""; return; }
  idx = Math.max(0, Math.min(carRail(tr).children.length - 1, idx)); carI = idx;
  carPlace(tr, idx, 0, anim); carSync(tr, idx);
}
function carRestore(root) { const tr = root.querySelector(".car-t"); if (tr) carGo(tr, carI, false); }
let carD = null, carNoClick = false;
document.addEventListener("pointerdown", e => {
  const tr = e.target.closest && e.target.closest("#view .car-t"); if (!tr || e.button > 0 || isBig()) return;
  carD = {tr, x: e.clientX, y: e.clientY, dx: 0, on: false, pid: e.pointerId, t: performance.now(), vx: 0, lx: e.clientX, lt: performance.now()};
});
document.addEventListener("pointermove", e => {
  const d = carD; if (!d || e.pointerId !== d.pid) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { carD = null; return; } if (Math.abs(dx) < 8) return; d.on = true; try { d.tr.setPointerCapture(e.pointerId); } catch (_) {} }
  const now = performance.now(); if (now > d.lt) { d.vx = (e.clientX - d.lx) / (now - d.lt); d.lx = e.clientX; d.lt = now; }
  const n = carRail(d.tr).children.length, fwd = carRtl(d.tr) ? dx : -dx, edge = (carI === 0 && fwd < 0) || (carI === n - 1 && fwd > 0);
  d.dx = edge ? dx / 3 : dx; carPlace(d.tr, carI, d.dx, false);
});
function carEnd(e) {
  const d = carD; if (!d || e.pointerId !== d.pid) return; carD = null;
  if (!d.on) return;
  carNoClick = true; setTimeout(() => { carNoClick = false; }, 0);
  const w = d.tr.clientWidth, sign = carRtl(d.tr) ? 1 : -1, fwd = sign * d.dx, v = sign * d.vx;
  const step = e.type === "pointercancel" ? 0 : fwd > w * .2 || v > .35 ? 1 : fwd < -w * .2 || v < -.35 ? -1 : 0;
  carGo(d.tr, carI + step, true);
}
document.addEventListener("pointerup", carEnd); document.addEventListener("pointercancel", carEnd);
document.addEventListener("click", e => { if (carNoClick && e.target.closest && e.target.closest(".car-t")) { e.stopPropagation(); e.preventDefault(); carNoClick = false; } }, true);
/* pavé tactile : un mouvement horizontal fait passer d'un graphique à l'autre */
let carW = 0, carWl = 0, carWlock = false;
document.addEventListener("wheel", e => {
  const tr = e.target.closest && e.target.closest("#view .car-t"); if (!tr || isBig() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault(); const now = performance.now(), gap = now - carWl; carWl = now;
  if (gap > 250) { carWlock = false; carW = 0; } if (carWlock) return;
  carW += e.deltaX; if (Math.abs(carW) < 30) return;
  carWlock = true; const dir = (carW > 0 ? 1 : -1) * (carRtl(tr) ? -1 : 1); carW = 0; carGo(tr, carI + dir, true);
}, {passive: false});
addEventListener("resize", () => { const tr = document.querySelector("#view .car-t"); if (tr) carGo(tr, carI, false); });

/* Accueil : un seul bandeau à la fois. D'abord ce qui protège les données ou lance l'appli, puis ce qui se ferme d'un geste
   (fin de mois, résumé de l'année), enfin le rappel de sauvegarde qui revient chaque jour. */
const oneBanner = () => demo || (!allTx().length && firstSteps()) ? "" : installBlock() || (firstSteps() ? "" : eomCard() || eomRead() || yrBanner() || dailyBlock());
/* Premiers pas : trois étapes pour qui vient de commencer. La carte disparaît une fois tout fait, après une dizaine d'opérations, ou avec « Masquer ». */
function firstSteps() {
  if (demo || P.stepsOff) return "";
  const n = allTx().length, st = [
    [n > 0 || S.meta.accounts.some(a => a.initial), L("Indiquer combien j'ai aujourd'hui"), 'href="#comptes"'],
    [n > 0, L("Ajouter ma première dépense"), 'data-act="new-tx" data-k="dep"'],
    [S.meta.budgets.length > 0, L("Fixer un budget pour le mois"), 'href="#budgets"']];
  if (n >= 10 || st.every(x => x[0])) return "";
  const next = st.findIndex(x => !x[0]);
  return `<section class="card steps" aria-labelledby="steps-t"><div class="st-h"><h2 id="steps-t">${L("Premiers pas")}</h2><button type="button" class="link" data-act="steps-off">${L("Masquer")}</button></div>
    <ol class="plain">${st.map(([ok, t, at], i) => { const tag = at.startsWith("href") ? "a" : "button";
      return `<li class="${ok ? "ok" : i === next ? "next" : ""}">${ok ? `<span class="st-l"><i aria-hidden="true">✓</i><span>${t}<span class="sr"> (${L("fait")})</span></span></span>` : `<${tag} class="st-l" ${tag === "button" ? 'type="button" ' : ""}${at}><i aria-hidden="true">${i + 1}</i><span>${t}</span><span class="chev" aria-hidden="true">›</span></${tag}>`}</li>`; }).join("")}</ol></section>`;
}
/* vue d'ensemble, dans l'onglet Comptes : total des comptes converti, prêts et emprunts, patrimoine net */
const ovCur = () => P.ovCur && S.meta.currencies.some(c => c.code === P.ovCur) ? P.ovCur : base();
function overviewBlock() {
  const {lent: lentM, bor: borM} = loanNets(), hasLoans = Object.keys(lentM).length + Object.keys(borM).length > 0;
  const oc = ovCur(), list = usedCurs();
  const totB = S.meta.accounts.reduce((s, a) => s + conv(balance(a), a.cur, oc), 0), net = totB + sumBase(lentM, oc) - sumBase(borM, oc);
  if (S.meta.accounts.length < 2 && !hasLoans) return "";
  return `<h2 class="sec-h">${L("Vue d'ensemble en ")}${esc(plural(oc))}</h2>
    <div class="card">${S.meta.currencies.length > 1 ? `<label class="f" style="margin-bottom:12px"><span>${L("Afficher en")}</span><select id="ov-cur">${curOpts(oc)}</select></label>` : ""}<dl class="kv">
      <div><dt>${L("Total des comptes")}${list.some(c => c !== oc) ? L(", converti") : ""}</dt><dd>${fmtH(totB, oc)}</dd></div>
      ${hasLoans ? `<div><dt>${L("On vous doit")}</dt><dd>${hideAmt() ? MASK : listAmounts(lentM)}</dd></div><div><dt>${L("Vous devez")}</dt><dd>${hideAmt() ? MASK : listAmounts(borM)}</dd></div>` : ""}
      <div class="strong"><dt>${L("Patrimoine net")}${hasLoans ? L(", prêts compris") : ""}</dt><dd>${fmtH(net, oc)}</dd></div></dl>
      ${list.some(c => c !== oc) ? `<small class="hint">${L("Conversion au cours du ")}${dm(S.meta.ratesDate)}. <a class="link" href="#devises">${L("Modifier les cours")}</a></small>` : ""}</div>`;
}
/* Accueil : saisir en un toucher (le bouton + y fait double emploi, il n'y est pas affiché) */
function quickActs() {
  const b = (k, s, l) => `<button type="button" class="qa-b ${k}" data-act="new-tx" data-k="${k}"><i aria-hidden="true">${s}</i><span>${l}</span></button>`;
  return `<div class="qa" role="group" aria-label="${esc(L("Ajouter une opération"))}">${b("dep", "−", L("Dépense"))}${b("rev", "+", L("Revenu"))}${b("vir", "⇄", L("Virement"))}</div>`;
}
/* Accueil : ce qu'il reste à dépenser ce mois-ci, d'après le budget « Toutes les dépenses » (un par devise) */
const globBuds = () => S.meta.budgets.filter(b => !b.per && !b.cat);
function leftBlock() {
  const ym = today().slice(0, 7), bs = globBuds(); if (!bs.length) return "";
  const days = Math.round((new Date(lastDay(ym)) - new Date(today())) / 864e5) + 1, h = hideAmt();
  return `<ul class="card rows left">${bs.map(b => { const s = budgetState(b, ym), rest = s.lim - s.spent, over = rest < 0, t = over ? L("Budget du mois dépassé de") : L("Il vous reste ce mois");
    const day = over || h ? "" : Lf("environ {n} par jour", {n: fmtB(Math.floor(rest / days / 100) * 100, b.cur)});
    return `<li><a class="lf" href="#budgets"><span class="lf-h"><span>${t}</span><b class="num${over ? " neg" : ""}">${h ? MASK : fmtB(Math.abs(rest), b.cur)}</b></span><span class="track" aria-hidden="true"><i class="${s.cls}" style="width:${h ? 0 : Math.min(100, s.r * 100)}%"></i></span><small><span class="phr">${day}</span><span class="phr">${plur(days, L("jour restant"), L("jours restants"))}</span></small></a></li>`; }).join("")}</ul>`;
}
function vAccueil() {
  const nowYm = today().slice(0, 7), list = usedCurs(), inBan = new Set(banAccs().map(a => a.cur)), banL = list.filter(c => inBan.has(c) || !inBan.size);
  const colH = c => {
    const {name, v: total, f} = banCur(c, nowYm);
    return `<div role="group" aria-label="${esc(name)}"><span class="lab" aria-hidden="true">${esc(name)}</span><span class="big"><span class="sr">${L("Solde total : ")}${hideAmt() ? L("Montants cachés") : ""}</span><span class="bn" aria-hidden="${hideAmt()}"${hideAmt() ? "" : cntA(total, "cur:" + c)}>${hideAmt() ? MASK : NF.format(total / 100)}</span><span> ${esc(sym(c))}</span></span>
      <span class="flow"><span class="fl-m" aria-hidden="true">${L("Ce mois")}</span><span><span aria-hidden="true">${L("Revenus")}</span><span class="sr">${L("Revenus du mois ")}</span><b class="num"${hideAmt() ? "" : cntA(f.rev, "rv:" + c, {pre: "+", cur: c})}>${hideAmt() ? MASK : "+" + fmt(f.rev, c)}</b></span><span><span aria-hidden="true">${L("Dépenses")}</span><span class="sr">${L("Dépenses du mois ")}</span><b class="num"${hideAmt() ? "" : cntA(f.dep, "dp:" + c, {pre: "−", cur: c})}>${hideAmt() ? MASK : "−" + fmt(f.dep, c)}</b></span></span></div>`;
  };
  const oc = ovCur();
  const al = S.meta.budgets.filter(b => budLive(b)).map(b => ({b, s: budgetState(b, nowYm)})).filter(x => x.s.r >= .8 && (x.b.per || x.b.cat)); /* le budget global a déjà son encadré */
  const fold = (key, title, extra, body, defOpen) => { const o = P.fold && key in P.fold ? P.fold[key] : defOpen; return `<details class="fold" data-fold="${key}" ${o ? "open" : ""}><summary><span class="ft">${title}</span>${extra ? `<span class="fx">${extra}</span>` : ""}<span class="chev" aria-hidden="true">›</span></summary><div class="fold-b">${body}</div></details>`; };
  return (demo ? banner() : "") + cols((isFissa() ? fisHero(oc, banL, nowYm) + fisActions() : `<section class="ledger ${banL.length === 1 ? "one" : ""}" aria-label="${L("Soldes par devise")}">${banL.map(colH).join("")}${banPart() ? banBtn() : ""}${eyeBtn()}</section>` + quickActs()) + bankBlock() + duesBlock() + firstSteps() + leftBlock() + accCards(), quickBlock() + oneBanner() +
    (al.length ? fold("budgets", L("Budgets à surveiller"), `<span class="state ${al.some(x => x.s.cls === "crit") ? "crit" : "warn"}">${al.length}</span>`, `<ul class="card rows">${al.map(x => `<li class="alert"><span>${esc(budName(x.b))} <small class="num" style="color:var(--muted)">${fmt(x.s.spent, x.b.cur)}${L(" sur ")}${fmt(x.s.lim, x.b.cur)}</small></span><span class="state ${x.s.cls}">${x.s.label}</span></li>`).join("")}</ul><a class="link" href="#budgets">${L("Voir les budgets")}</a>`, true) : "") +
    (GOALS().length ? fold(bigKey("goals"), L("Objectifs d'épargne"), plur(GOALS().length, L("objectif"), L("objectifs")), `<ul class="card rows">${GOALS().map(goalRow).join("")}</ul><a class="link" href="#budgets">${L("Voir les objectifs")}</a>`, isBig()) : "") +
    fcFold(fold)) + SJL;
}

let dayFilter = "";
const opsFilter = src => {
  if (!opRange) opRange = presetRange("month");
  const q = norm(query.trim()), qa = q.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."), wide = (q || opTag) && searchAll;
  const amtTxt = t => (Math.abs(t.amt) / 100).toFixed(2);
  return src.filter(t => (wide || (t.plan && opPreset === "all") || (t.date >= opRange.from && t.date <= opRange.to)) && (!opAcc || t.acc === opAcc || t.to === opAcc) && (!opCat || inCat(t, opCat)) && (filter === "all" || t.t === filter) && (!opTag || tagsOf(t).includes(opTag))
    && (!q || norm([t.note, t.pn, catLabel(t.cat), acc(t.acc)?.name, loan(t.loan)?.person, t.dar && daret(t.dar)?.name, tagsOf(t).map(x => "#" + x).join(" ")].join(" ")).includes(q) || (/\d/.test(qa) && amtTxt(t).includes(qa))));
};
const opsList = () => opsFilter(allTx());
/* Opérations : boutons-icônes du haut (recherche, bascule liste / calendrier) */
let opSearch = false;
const IC_SEARCH = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>`,
  IC_CAL = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`,
  IC_LIST = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="17.5" r="1.2"/></svg>`,
  IC_BARS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10M4 12h16M4 18h7"/></svg>`,
  IC_PIE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15.5 3.6a8.5 8.5 0 0 1 4.9 4.9h-4.9z"/></svg>`;
function opViewBtn() {
  const cal = P.opView === "cal";
  return `<button type="button" class="icb" data-act="op-view" data-v="${cal ? "list" : "cal"}" aria-label="${esc(L("Affichage des opérations") + " : " + (cal ? L("Liste") : L("Calendrier")))}">${cal ? IC_LIST : IC_CAL}</button>`;
}
let calM = today().slice(0, 7), calDay = today();
function calData(ym) {
  const from = ym + "-01", to = lastDay(ym), days = {}, day = d => (days[d] = days[d] || {dep: 0, rev: 0, mv: 0, due: [], dar: [], plan: [], tx: []});
  for (const t of allTx()) { if (t.date < from || t.date > to || (opAcc && t.acc !== opAcc && t.to !== opAcc)) continue; const x = day(t.date); x.tx.push(t); if (t.t === "dep") x.dep++; else if (t.t === "rev") x.rev++; else x.mv++; }
  const have = txIds();
  for (const r of S.meta.recurring) {
    if (r.paused || !acc(r.acc) || (opAcc && r.acc !== opAcc && r.to !== opAcc)) continue;
    const set = new Set(recOccs(r, from, to)); (r.open || []).forEach(d => { if (d >= from && d <= to) set.add(d); });
    for (const d of set) if (recState(r, d, have) === "due") day(d).due.push(r);
  }
  for (const g of planGroups()) if (g[0].date >= from && g[0].date <= to && (!opAcc || g.some(t => t.acc === opAcc))) day(g[0].date).plan.push(g);
  for (const x of darDue(from, to)) day(x.date).dar.push(x);
  return days;
}
function vCalendar() {
  const ym = calM, [y, m] = ym.split("-").map(Number), nd = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, t0 = today(), data = calData(ym);
  if (calDay.slice(0, 7) !== ym) calDay = ym === t0.slice(0, 7) ? t0 : ym + "-01";
  const wd = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(LOCALE, {weekday: "short"}).format(new Date(2024, 0, 1 + i)).replace(".", ""));
  let cells = ""; for (let i = 0; i < lead; i++) cells += `<span class="mc-x" aria-hidden="true"></span>`;
  for (let d = 1; d <= nd; d++) {
    const v = ym + "-" + pad(d), x = data[v], parts = [];
    if (x) { if (x.dep) parts.push(plur(x.dep, L("dépense"), L("dépenses"))); if (x.rev) parts.push(plur(x.rev, L("revenu"), L("revenus"))); if (x.mv) parts.push(plur(x.mv, L("autre opération"), L("autres opérations"))); if (x.due.length + x.dar.length + x.plan.length) parts.push(plur(x.due.length + x.dar.length + x.plan.length, L("échéance à payer"), L("échéances à payer"))); }
    const dueDep = x && (x.plan.length || x.due.some(r => r.t === "dep") || x.dar.some(y => y.kind === "pay")), dueRev = x && (x.due.some(r => r.t !== "dep") || x.dar.some(y => y.kind === "recv"));
    const dots = x ? `${x.dep ? '<i class="dt dep"></i>' : ""}${x.rev ? '<i class="dt rev"></i>' : ""}${x.mv ? '<i class="dt mv"></i>' : ""}${dueDep ? '<i class="dt due dep"></i>' : ""}${dueRev ? '<i class="dt due rev"></i>' : ""}` : "";
    cells += `<button type="button" class="mc-d${v === calDay ? " sel" : ""}${v === t0 ? " today" : ""}${x && x.due.length + x.plan.length && v < t0 ? " late" : ""}" data-act="cal-day" data-d="${v}" tabindex="${v === calDay ? 0 : -1}" aria-pressed="${v === calDay}"${v === t0 ? ' aria-current="date"' : ""} aria-label="${esc(cap1(dayName(v)) + (v === t0 ? ", " + L("aujourd'hui") : "") + (parts.length ? ", " + parts.join(", ") : ", " + L("rien")))}"><span class="n">${d}</span><span class="dots" aria-hidden="true">${dots}</span></button>`;
  }
  const x = data[calDay] || {tx: [], due: [], dar: [], plan: []}, have = txIds();
  const dueSt = (late, pay) => late ? L("En retard") : pay ? L("À payer") : L("À recevoir");
  const dueRows = x.due.map(r => dueRow({...recDue(r, calDay, 1), key: "cal:" + r.id + ":" + calDay, sub: dueSt(calDay < t0, r.t !== "rev") + " · " + freqLabel(r), payAct: "rec-pay", skip: true, edit: false})).join("")
    + x.dar.map(y => dueRow({...darDueX(y), key: "cal:dar:" + y.d.id + ":" + y.k + y.kind, sub: dueSt(y.date < t0, y.kind === "pay") + " · " + L("tour ") + (y.k + 1)})).join("")
    + x.plan.map(g => dueRow({...planDue(g), sub: dueSt(calDay < t0, true) + " · " + L("prévisionnelle")})).join("");
  const txs = x.tx.slice().sort((a, b) => (a.grp || a.id).localeCompare(b.grp || b.id));
  const txRows = txs.map(t => { const rd = recDateOf(t), r = rd && recOf(t.rec);
    if (!r) return null;
    return `<li class="with-pay">${txRow(t).replace(/^<li[^>]*>/, "").replace(/<\/li>$/, "").replace(/<span class="sw-bg"[^>]*>.*?<\/span>/, "")}<button type="button" class="btn sm ghost paybtn paid" data-act="rec-unpay" data-id="${esc(r.id)}" data-d="${rd}" data-tx="${esc(t.id)}" aria-label="${esc((r.t === "rev" ? L("Reçue. Marquer non reçue : ") : L("Payée. Marquer impayée : ")) + recTitle(r) + L(" du ") + longDate(rd))}">✓ ${paidW(r)}</button></li>`; });
  const plain = txs.filter((t, i) => txRows[i] === null), recPaid = txRows.filter(Boolean).join("");
  const sums = {}; x.tx.forEach(t => { if (t.t !== "dep" && t.t !== "rev") return; const a = acc(t.acc); if (!a) return; sums[a.cur] = (sums[a.cur] || 0) + (t.t === "rev" ? t.amt : -t.amt); });
  return cols(`<div class="bar-line nowrap"><label class="f accsel"><span class="sr">${L("Filtrer par compte")}</span><select id="op-acc"><option value="">${L("Tous les comptes")}</option>${accOpts(opAcc)}</select></label>${opViewBtn()}</div>
    <div class="card mcal">
      <div class="cal-h"><button type="button" class="cal-n" data-act="calm" data-n="-1" aria-label="${esc(L("Mois précédent"))}">‹</button><h2 aria-live="polite">${esc(cap1(monthName(ym)))}</h2><button type="button" class="cal-n" data-act="calm" data-n="1" aria-label="${esc(L("Mois suivant"))}">›</button></div>
      <div class="mc-g" role="group" aria-label="${esc(cap1(monthName(ym)) + ". " + L("Flèches pour changer de jour."))}">${wd.map(w => `<span class="cal-w" aria-hidden="true">${esc(w)}</span>`).join("")}${cells}</div>
      <div class="mc-leg" aria-hidden="true"><span><i class="dt dep"></i>${L("Dépense")}</span><span><i class="dt rev"></i>${L("Revenu")}</span><span><i class="dt mv"></i>${L("Virement, prêt")}</span><span><i class="dt due dep"></i>${L("À payer")}</span></div>
      ${ym !== t0.slice(0, 7) || calDay !== t0 ? `<button type="button" class="link" data-act="cal-today">${L("Revenir à aujourd'hui")}</button>` : ""}
    </div>`,
    `<div class="sec-h"><h2 id="cal-day-h">${esc(cap1(dayName(calDay)))}</h2>${Object.keys(sums).length ? `<span class="num ${Object.values(sums).every(v => v >= 0) ? "pos" : "neg"}" style="font-weight:700">${Object.entries(sums).map(([c, v]) => (v < 0 ? "−" : "+") + fmt(Math.abs(v), c)).join(" · ")}</span>` : ""}</div>
    ${dueRows ? `<section class="dues"><div class="card"><ul class="rows" aria-label="${esc(L("Échéances à payer"))}">${dueRows}</ul></div></section>` : ""}
    ${recPaid || plain.length ? `<div class="card" id="tx-list"><ul class="rows">${recPaid}${plain.length ? txByDay(plain).replace(/^<h3 class="day">.*?<\/h3><ul class="rows">/, "").replace(/<\/ul>$/, "") : ""}</ul></div>` : ""}
    ${!dueRows && !x.tx.length ? `<p class="empty card">${L("Aucune opération ni échéance ce jour-là.")}</p>` : ""}
    <button type="button" class="btn ghost" data-act="new-on-day" data-d="${calDay}">＋ ${L("Ajouter une opération le ")}${esc(dm(calDay))}</button>`);
}
/* écran encore vide : une phrase et un seul bouton, sans filtres ni réglages */
const emptyStart = (t, d) => `<div class="card start-empty"><h2>${t}</h2><p>${d}</p><button type="button" class="btn" data-act="new-tx" data-k="dep">＋ ${L("Ajouter une opération")}</button></div>`;
function vOperations() {
  if (opAcc && !acc(opAcc)) opAcc = "";
  if (opCat && !cat(opCat)) catOpsEnd();
  if (opCat) { if (opPreset === "all") opRange = presetRange("all"); if (opFrom) backLink(opFrom); }
  if (!keptTx().length && !S.meta.recurring.length) return emptyStart(L("Aucune opération pour l'instant"), L("Notez une dépense ou un revenu : ils apparaîtront ici, jour par jour."));
  if (P.opView === "cal" && !opCat) return vCalendar();
  if (opTag && !allTags().includes(opTag)) opTag = "";
  const tagsAll = allTags();
  const list = opsList(), q = query.trim(), nr = S.meta.recurring.length, np = pendingRecs().length, a = acc(opAcc);
  const F = [["all", L("Tout")], ["dep", L("Dépenses")], ["rev", L("Revenus")], ["vir", L("Virements")], ["pret", L("Prêts")]];
  const lab = rangeLabel(opPreset, opRange);
  let tagSum = "";
  if (opTag) { const m = {}; list.forEach(t => { if (t.t !== "dep" && t.t !== "rev") return; const a0 = acc(t.acc); if (!a0) return; m[a0.cur] = (m[a0.cur] || 0) + (t.t === "dep" ? t.amt : -t.amt); });
    tagSum = `<div class="card tag-sum"><span>${L("Coût total de")} <b>#${esc(opTag)}</b></span><b class="num">${Object.keys(m).length ? Object.entries(m).map(([c, v]) => fmt(v, c)).join(" · ") : fmt(0, base())}</b></div>`; }
  let head2 = "";
  if (a) {
    let inn = 0, out = 0;
    for (const t of list) { if (t.acc === a.id) { const dl = isIn(t) ? t.amt : -t.amt; if (dl > 0) inn += dl; else out -= dl; } if (t.t === "vir" && t.to === a.id) inn += (t.amtTo ?? t.amt); }
    head2 = `<div class="card acc-head" style="--ac:${esc(a.color || "var(--accent)")}"><div class="ah-top">${accChip(a)}<div class="t"><b>${esc(a.name)}</b><small>${L("Solde actuel")}</small></div><b class="num ah-bal">${fmt(balance(a), a.cur)}</b></div>
      <div class="ah-io"><span><small>${L("Entrées")}</small><b class="num pos">+${fmt(inn, a.cur)}</b></span><span><small>${L("Sorties")}</small><b class="num neg">−${fmt(out, a.cur)}</b></span><button type="button" class="btn ghost sm" data-act="edit-acc" data-id="${esc(a.id)}">${L("Modifier le compte")}</button></div></div>`;
  }
  if (opCat) {
    const c = cat(opCat), par = c.parent && cat(c.parent), nk = kids(c.id).length, m = {};
    for (const t of list) { const x = acc(t.acc); if (x) m[x.cur] = (m[x.cur] || 0) + (t.t === c.kind ? t.amt : -t.amt); }
    head2 += `<div class="card cat-head" style="--ac:${esc(c.color || "var(--accent)")}">${chipHtml(c)}<div class="t"><b>${esc(c.name)}</b>${par ? `<small>${esc(par.name)}</small>` : nk ? `<small>${L("Sous-catégories comprises")}</small>` : ""}</div><b class="num ch-tot">${Object.keys(m).length ? Object.entries(m).map(([k, v]) => `<span>${fmt(v, k)}</span>`).join("") : fmt(0, base())}</b><button type="button" class="ch-x" data-act="cat-ops-end" aria-label="${esc(L("Voir les opérations de toutes les catégories"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  }
  const plans = planGroups(opsFilter(planTx()));
  const srch = opSearch || q || opTag, recLab = np ? np + " " + L("À payer").toLowerCase() : nr ? plur(nr, L("récurrence"), L("récurrences")) : L("Opérations récurrentes");
  return `<div class="bar-line nowrap opbar"><button type="button" class="navb" data-act="op-month" data-n="-1" aria-label="${esc(L("Mois précédent"))}">‹</button>
      <button type="button" class="period" data-act="period" data-t="ops" aria-label="${esc(lab + L(", du ") + longDate(opRange.from) + L(" au ") + longDate(opRange.to) + L(". Changer"))}"><b>${esc(lab)}</b><small>${esc(rangeShort(opRange.from, opRange.to))}</small><span aria-hidden="true">${CHEV}</span></button>
      <button type="button" class="navb" data-act="op-month" data-n="1" aria-label="${esc(L("Mois suivant"))}">›</button>
      <button type="button" class="icb" data-act="op-search" aria-expanded="${!!srch}" aria-label="${esc(L("Rechercher une opération"))}">${IC_SEARCH}</button>${opCat ? "" : opViewBtn()}</div>
    ${srch ? `<label class="f"><span class="sr">${L("Rechercher une opération")}</span><input type="search" id="q" placeholder="${esc(L("Rechercher : libellé, montant, catégorie, #étiquette"))}" value="${esc(query)}"></label>
    ${tagsAll.length ? `<div class="filters scroll" role="group" aria-label="${esc(L("Étiquettes"))}">${tagsAll.slice(0, 15).map(g => `<button type="button" class="pill-btn" data-act="op-tag" data-v="${esc(g)}" aria-pressed="${opTag === g}">#${esc(g)}</button>`).join("")}</div>` : ""}` : ""}
    ${q || opTag ? `<div class="srch-info"><label class="check"><input type="checkbox" id="q-all" ${searchAll ? "checked" : ""}><span>${L("Chercher sur toutes les dates")}</span></label><b role="status">${plur(list.length, L("résultat"), L("résultats"))}</b></div>${tagSum}` : ""}
    <div class="filters scroll opf"><label class="f accsel${opAcc ? " on" : ""}"><span class="sr">${L("Filtrer par compte")}</span><select id="op-acc"><option value="">${L("Tous les comptes")}</option>${accOpts(opAcc)}</select></label>
      ${opCat ? "" : `<span class="opf-g" role="group" aria-label="${L("Type d'opération")}">${F.map(([k, l]) => `<button type="button" class="pill-btn" data-act="filter" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join("")}</span>`}</div>
    ${head2}
    ${plans.length ? `<section class="dues plans" aria-labelledby="plan-t"><div class="sec-h"><h2 id="plan-t">${L("Dépenses prévisionnelles")}</h2></div><div class="card"><ul class="rows">${plans.map(g => dueRow(planDue(g))).join("")}</ul></div></section>` : ""}
    <div class="op-sum"><h2>${plur(list.length, L("opération"), L("opérations"))}</h2><a class="link" href="#recurrentes" aria-label="${esc(L("Opérations récurrentes : ") + nr + (np ? L(", dont ") + np + L(" à payer") : ""))}"><span aria-hidden="true">↻ ${esc(recLab)} <span class="chev">›</span></span></a></div>
    <div class="card" id="tx-list">${list.length ? txByDay(list.sort(txCmp).slice(0, opMax)) : `<p class="empty">${L("Aucune opération sur cette période")}${q || filter !== "all" || opAcc || opCat ? L(" avec ces filtres") : ""}.</p>`}</div>
    ${list.length > opMax ? `<button type="button" class="btn ghost" data-act="op-more">${esc(Lf("Afficher la suite ({n})", {n: list.length - opMax}))}</button>` : list.length ? `<p class="hint" style="text-align:center">${L("Astuce : balayez une opération vers la gauche pour la supprimer (touche Suppr au clavier).")}</p>` : ""}`;
}

/* ---------- comptes en évidence sur l'accueil ---------- */
function accSpark(a, bal) {
  const t = today(), from = ymd(new Date(Date.now() - 29 * 864e5)), per = {};
  for (const x of allTx()) { if (x.date < from) continue; let dl = 0; if (x.acc === a.id) dl += isIn(x) ? x.amt : -x.amt; if (x.t === "vir" && x.to === a.id) dl += (x.amtTo ?? x.amt); if (dl) { const k = soldDate(x, t); per[k] = (per[k] || 0) + dl; } }
  let v = bal; const now = v, vals = []; let d = new Date();
  for (let i = 0; i < 30; i++) { vals.unshift(v); v -= per[ymd(d)] || 0; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1); }
  const lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  const pts = vals.map((y, i) => (i / 29 * 100).toFixed(1) + "," + (26 - (y - lo) / sp * 22).toFixed(1)).join(" ");
  return {now, diff: now - vals[0], svg: `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="gSp-${esc(a.id)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ac);stop-opacity:.34"/><stop offset="1" style="stop-color:var(--ac);stop-opacity:0"/></linearGradient></defs><polygon points="0,30 ${pts} 100,30" fill="url(#gSp-${esc(a.id)})"/><polyline points="${pts}" fill="none" stroke="var(--ac)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`};
}
function ratesLine() {
  const b = base(), cs = S.meta.currencies.filter(c => c.code !== b);
  if (!cs.length) return "";
  return `<a class="rates" href="#devises" aria-label="${esc(L("Cours des devises") + " : " + cs.map(c => "1 " + L(c.name) + L(" vaut ") + NF4.format(c.rate) + " " + plural(b)).join(", ") + L(". Modifier"))}"><span class="rl" aria-hidden="true">${L("Cours")}</span>${cs.map(c => `<span class="rc" aria-hidden="true"><b>1 ${esc(c.sym)}</b> = ${NF4.format(c.rate)} ${esc(sym(b))}</span>`).join("")}<span class="chev" aria-hidden="true">›</span></a>`;
}
function accCards() {
  const pins = S.meta.accounts.filter(a => a.pin !== false);
  return `<div class="sec-h"><h2>${L("Comptes")}</h2><a class="link" href="#comptes" aria-label="${esc(L("Voir tous les comptes"))}">${L("Tout voir")} ›</a></div>` +
    (pins.length ? `<ul class="acards plain">${pins.map(a => { const b = balance(a), s = accSpark(a, b);
      const flat = !allTx().some(t => t.acc === a.id || t.to === a.id); /* compte sans opération : ni courbe ni évolution */
      return `<li><button type="button" class="acard${flat ? " flat" : ""}" style="--ac:${esc(a.color || "var(--accent)")}" data-act="acc-ops" data-id="${esc(a.id)}" aria-label="${esc(a.name + L(", solde ") + sayH(b, a.cur) + ". " + L("Voir les opérations"))}"><span class="an">${esc(a.name)}</span><b class="num"${hideAmt() ? "" : cntA(b, "acc:" + a.id, {cur: a.cur})}>${fmtH(b, a.cur)}</b></button>${flat ? "" : `<button type="button" class="aspark" style="--ac:${esc(a.color || "var(--accent)")}" data-act="fs" data-k="acc:${esc(a.id)}" aria-label="${esc(L("Agrandir le graphique") + " : " + a.name + ", " + L("Évolution du solde"))}">${s.svg}<span class="asx" aria-hidden="true">${FS_SVG}</span></button>`}</li>`; }).join("")}</ul>${accBig(pins)}`
    : `<p class="hint">${L("Aucun compte en évidence.")}</p>`);
}
/* courbe d'un compte de l'Accueil, en grand (toucher sa petite courbe) : 30 jours, 90 jours ou 12 mois */
let accBigN = 30;
function accBig(pins) {
  const a = fsKey.startsWith("acc:") && pins.find(x => "acc:" + x.id === fsKey); if (!a) return "";
  const N = [[30, L("30 jours")], [90, L("90 jours")], [365, L("12 mois")]], cur = N.find(x => x[0] === accBigN) || N[0], t = today();
  const F = {has: x => !!x && x.id === a.id, out: a.cur};
  return `<div class="card fsw acc-big" data-fs="acc:${esc(a.id)}" data-fs-t="${esc(a.name)}" data-fs-s="${esc(L("Évolution du solde") + " · " + cur[1])}">
    <div class="seg" role="group" aria-label="${esc(L("Période affichée"))}">${N.map(([n, l]) => `<button type="button" data-act="acc-big-n" data-v="${n}" aria-pressed="${n === cur[0]}">${l}</button>`).join("")}</div>
    ${balanceChart(F, {fk: "acc:" + a.id, rg: {from: addDays(t, 1 - cur[0]), to: t}})}
    <button type="button" class="btn ghost" data-act="acc-ops" data-id="${esc(a.id)}">${L("Voir les opérations")}</button></div>`;
}
function openPins() {
  openSheet(head(L("Comptes en évidence sur l'Accueil")) + `<form novalidate><fieldset><legend>${L("Cochez les comptes à afficher en cartes sur l'Accueil.")}</legend>${S.meta.accounts.map(a => `<label class="check"><input type="checkbox" name="pin" value="${esc(a.id)}" ${a.pin !== false ? "checked" : ""}>${accChip(a)}<span>${esc(a.name)}</span></label>`).join("")}</fieldset>
    <div class="actions"><button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const on = new Set([...document.querySelectorAll('input[name="pin"]:checked')].map(x => x.value));
    S.meta.accounts.forEach(a => a.pin = on.has(a.id)); touch("meta"); closeSheet(); render();
  }, "#sheet-title");
}

/* ---------- opération répartie sur plusieurs lignes ---------- */
const signBtn = id => `<button type="button" class="signb" data-act="neg" data-for="${id}" aria-label="${esc(L("Changer le signe du montant"))}">±</button>`;
function splitTotal(d) { const m = {}; d.parts.forEach(pt => { const v = parseAmt(pt.amtS), a = acc(pt.acc); if (v && a) m[a.cur] = (m[a.cur] || 0) + v; }); return L("Total net :") + " " + (Object.keys(m).length ? Object.entries(m).map(([c, v]) => fmt(v, c)).join(" + ") : fmt(0, base())); }
function splitHtml(d) {
  return `<fieldset class="boxed"><legend>${L("Répartition")}</legend>
    ${d.parts.map((pt, i) => `<div class="part" role="group" aria-label="${esc(L("Ligne") + " " + (i + 1))}">
      <div class="f"><label for="p-amt-${i}">${L("Montant")} ${i + 1}${acc(pt.acc) ? " (" + esc(sym(acc(pt.acc).cur)) + ")" : ""}</label><div class="amtrow"><input type="text" inputmode="decimal" id="p-amt-${i}" placeholder="0,00" value="${esc(pt.amtS)}" autocomplete="off">${signBtn("p-amt-" + i)}</div></div>
      <label class="f"><span>${L("Catégorie")}</span><select id="p-cat-${i}">${catOptsTx(d.t, pt.cat)}</select></label>
      <label class="f"><span>${L("Compte")}</span><select id="p-acc-${i}">${accOptsTx(pt.acc)}</select></label>
      ${d.parts.length > 1 ? `<label class="f pnote"><span class="sr">${L("Note de la ligne (facultatif)")}</span><input type="text" id="p-note-${i}" maxlength="40" placeholder="${esc(L("Note de la ligne (facultatif)"))}" value="${esc(pt.pn || "")}"></label>` : ""}
      ${d.parts.length > 1 ? `<button type="button" class="pdel" data-act="part-del" data-i="${i}" aria-label="${esc(L("Supprimer la ligne") + " " + (i + 1))}">×</button>` : ""}</div>`).join("")}
    <button type="button" class="btn ghost sm" data-act="part-add">${L("Ajouter une ligne")}</button>
    <p class="ptotal num" id="p-total" aria-live="polite">${splitTotal(d)}</p>
    <small class="hint" style="margin:0">${L("Un montant négatif correspond à un remboursement. Exemple : addition de 120 payée par carte, puis une ligne de −30 en Espèces pour chaque ami qui vous rend sa part.")}</small></fieldset>`;
}
function saveSplit(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return err(L("Choisissez une date."), "f-date-btn");
  const parts = [];
  for (let i = 0; i < d.parts.length; i++) { const pt = d.parts[i]; if (!pt.amtS.trim()) continue; const v = parseAmt(pt.amtS); if (!v) return err(L("Saisissez un montant différent de zéro."), "p-amt-" + i); if (needCat(d.t, pt.cat)) return err(L("Choisissez une catégorie."), "p-cat-" + i); if (!acc(pt.acc)) return err(L("Choisissez un compte."), "p-acc-" + i); parts.push({amt: v, cat: pt.cat, acc: pt.acc, pn: (pt.pn || "").trim()}); }
  if (!parts.length) return err(L("Saisissez un montant différent de zéro."), "p-amt-0");
  const ch = new Set(), grp = parts.length > 1 ? (d.grp || "g-" + uid()) : "", tg = parseTags(d.tagsS), bud0 = budSnap(d.date.slice(0, 7)); let key = "";
  (d.grp ? keptTx().filter(t => t.grp === d.grp).map(t => t.id) : d.id ? [d.id] : []).forEach(id => { const m = removeTx(id); if (m) ch.add("tx-" + m); });
  /* une échéance récurrente payée que l'on répartit reste « payée » : la 1re ligne garde son identifiant */
  const keep = !d.grp && d.id && d.rec ? {id: d.id, rec: d.rec} : null;
  parts.forEach((pt, i) => { const x = {id: i === 0 && keep ? keep.id : uid() + i, t: d.t, amt: pt.amt, acc: pt.acc, cat: pt.cat, date: d.date, note: d.note.trim()}; if (okHM(d.time)) x.time = d.time; if (i === 0 && keep) x.rec = keep.rec; if (grp) x.grp = grp; if (isPlan(d)) x.plan = 1; if (pt.pn) x.pn = pt.pn; if (tg.length) x.tags = tg; if (d.photo) x.ph = 1; if (!key) key = grp || x.id; putTx(x).forEach(k => ch.add(k)); });
  phSave(d, key);
  bankDone(d); touch(...ch); closeSheet(); month = d.date.slice(0, 7); showInOps(d.date); render();
  toast((parts.length > 1 ? L("Opération répartie en") + " " + parts.length + " " + L("lignes") : L("Opération ajoutée")) + budAlert(bud0, d.date.slice(0, 7)));
}
function showInOps(date) { if (opRange && (date < opRange.from || date > opRange.to)) { const m = date.slice(0, 7); opRange = {from: m + "-01", to: lastDay(m)}; opPreset = m === today().slice(0, 7) ? "month" : "custom"; } }

/* ---------- statistiques : analyse ---------- */
function insights(F, f, dc) {
  const dayN = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1;
  const addD = (d, n) => { const [y, m, x] = d.split("-").map(Number); return ymd(new Date(y, m - 1, x + n)); };
  const v = t => conv(t.amt, acc(t.acc).cur, dc);
  const txs = statTx(F).filter(t => (t.t === "dep" || t.t === "rev") && t.date >= range.from && t.date <= range.to && F.has(acc(t.acc))), deps = txs.filter(t => t.t === "dep");
  const t0 = today(), end = range.to < t0 ? range.to : (t0 < range.from ? range.to : t0), days = Math.max(1, dayN(range.from, end)), len = dayN(range.from, range.to);
  const pTo = addD(range.from, -1), pFrom = addD(pTo, -(len - 1)), pf = flowsBetween(pFrom, pTo, F);
  const rate = f.rev > 0 ? Math.round((f.rev - f.dep) / f.rev * 100) : null, rc = rate == null ? 0 : Math.max(0, Math.min(100, rate)), C = 2 * Math.PI * 30;
  const delta = (now, prev, goodUp) => { if (!prev) return `<span class="delta">–</span>`; const pc = Math.round((now - prev) / prev * 100), up = pc > 0; return `<span class="delta ${pc === 0 ? "" : up === goodUp ? "good" : "bad"}">${up ? "+" : pc < 0 ? "−" : ""}${Math.abs(pc)} %</span>`; };
  const wd = Array(7).fill(0); deps.forEach(t => { const [y, m, d] = t.date.split("-").map(Number); wd[(new Date(y, m - 1, d).getDay() + 6) % 7] += v(t); }); for (let i = 0; i < 7; i++) wd[i] = Math.max(0, wd[i]);
  const wmax = Math.max(...wd, 1), wnames = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(LOCALE, {weekday: "short"}).format(new Date(2024, 0, 1 + i)).replace(".", "")), wlong = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(LOCALE, {weekday: "long"}).format(new Date(2024, 0, 1 + i))), wtop = wd.indexOf(Math.max(...wd));
  const byAcc = {}; deps.forEach(t => byAcc[t.acc] = (byAcc[t.acc] || 0) + v(t)); const accRows = Object.entries(byAcc).sort((a, b) => b[1] - a[1]), amax = accRows.length ? accRows[0][1] : 1;
  const top = bigDeps(deps, dc);
  return `<!--s:epargne--><h2 class="sec-h">${L("Taux d'épargne")}</h2>
    <div class="card ring-card"><svg viewBox="0 0 76 76" class="ring" aria-hidden="true"><circle cx="38" cy="38" r="30" fill="none" stroke="var(--track)" stroke-width="9"/><circle class="arc" cx="38" cy="38" r="30" fill="none" stroke="${rate != null && rate < 0 ? "var(--crit)" : "var(--accent)"}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(rc / 100 * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 38 38)"/><text x="38" y="43" text-anchor="middle">${rate == null ? "–" : rate + " %"}</text></svg>
      <p>${rate == null ? L("Aucun revenu sur la période") : rate < 0 ? L("Dépenses supérieures aux revenus") + " : " + fmt(f.dep - f.rev, dc) : `<b>${rate} %</b> ${L("des revenus mis de côté")} : ${fmt(f.rev - f.dep, dc)}`}</p></div>
    <!--s:cles--><h2 class="sec-h">${L("Chiffres clés")}</h2>
    <div class="card"><dl class="kv">
      <div><dt>${L("Dépense moyenne par jour")}</dt><dd>${fmt(Math.round(f.dep / days), dc)}</dd></div>
      <div><dt>${L("Dépense moyenne par opération")}</dt><dd>${fmt(deps.length ? Math.round(f.dep / deps.length) : 0, dc)}</dd></div>
      <div><dt>${L("Nombre d'opérations")}</dt><dd>${txs.length}</dd></div>
      ${top.length ? `<div><dt>${L("Plus grosse dépense")}</dt><dd>${esc(top[0].g.length > 1 ? (top[0].t.note || L("Opération répartie")) : txInfo(top[0].t).title)} · ${fmt(top[0].v, dc)}</dd></div>` : ""}</dl></div>
    <!--s:cmp--><h2 class="sec-h">${L("Par rapport à la période précédente")}</h2>
    <div class="card"><dl class="kv cmp">
      <div><dt>${L("Dépenses")}<small>${fmt(pf.dep, dc)} ${L("avant")}</small></dt><dd>${fmt(f.dep, dc)} ${delta(f.dep, pf.dep, false)}</dd></div>
      <div><dt>${L("Revenus")}<small>${fmt(pf.rev, dc)} ${L("avant")}</small></dt><dd>${fmt(f.rev, dc)} ${delta(f.rev, pf.rev, true)}</dd></div></dl>
      <small class="hint">${dm(pFrom)} – ${dm(pTo)}</small></div>
    <!--s:chg-->${changesBlock(f, pf, dc)}
    <!--s:wk--><h2 class="sec-h">${L("Dépenses par jour de la semaine")}</h2>
    <div class="card">${f.dep ? `<p class="sr">${wlong.map((n, i) => n + " : " + say(wd[i], dc)).join(". ")}</p><div class="wk"${rdOn("wk2", {at: i => ({t: cap1(wlong[i]), r: [{v: fmt(wd[i], dc), c: "var(--s2)"}]})})} aria-hidden="true">${wd.map((x, i) => `<div class="wkc${i === wtop ? " top" : ""}"><span class="num">${x ? Math.round(x / f.dep * 100) + "%" : ""}</span><div class="wkb"><i style="height:${Math.max(3, x / wmax * 100)}%;--i:${i}"></i></div><small>${esc(wnames[i])}</small></div>`).join("")}</div>
      <small class="hint">${L("Jour le plus dépensier :")} <b>${esc(wlong[wtop])}</b></small>` : `<p class="empty">${L("Aucune dépense")}</p>`}</div>
    ${accRows.length > 1 ? `<!--s:acc--><h2 class="sec-h">${L("Dépenses par compte")}</h2><div class="card"><ul class="rows">${accRows.map(([id, x]) => { const a = acc(id); return `<li><div class="rank" style="--cc:${esc(a.color || "var(--s1)")}">${accChip(a)}<span>${esc(a.name)} <small class="num">${Math.round(x / f.dep * 100)} %</small></span><span class="amt">${fmt(x, dc)}</span><span class="track"><i style="width:${Math.max(2, x / amax * 100)}%"></i></span></div></li>`; }).join("")}</ul></div>` : ""}
    ${top.length ? `<!--s:top--><h2 class="sec-h">${L("Les 5 plus grosses dépenses")}</h2><div class="card"><ul class="rows">${top.map(x => bigRow(x, dc)).join("")}</ul></div>` : ""}` + insights2(F, f, dc);
}
function insights2(F, f, dc) {
  const dayN = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1;
  const addD = (d, n) => { const [y, m, x] = d.split("-").map(Number); return ymd(new Date(y, m - 1, x + n)); };
  const v = t => conv(t.amt, acc(t.acc).cur, dc), t0 = today(), len = dayN(range.from, range.to), pTo = addD(range.from, -1), pFrom = addD(pTo, -(len - 1));
  const all = statTx(F).filter(t => t.t === "dep" && F.has(acc(t.acc))), deps = all.filter(t => t.date >= range.from && t.date <= range.to), prev = all.filter(t => t.date >= pFrom && t.date <= pTo);
  const perDay = {}; deps.forEach(t => perDay[t.date] = (perDay[t.date] || 0) + v(t));
  const perPrev = {}; prev.forEach(t => perPrev[t.date] = (perPrev[t.date] || 0) + v(t));
  const end = range.to < t0 ? range.to : (t0 < range.from ? range.to : t0), elapsed = Math.max(1, dayN(range.from, end));
  // cumul
  const n = Math.min(len, 400), cur = [], prv = []; let a1 = 0, a2 = 0;
  for (let i = 0; i < n; i++) { const d = addD(range.from, i); a2 += perPrev[addD(pFrom, i)] || 0; prv.push(a2); if (d <= end) { a1 += perDay[d] || 0; cur.push(a1); } }
  const cmax = niceMax(Math.max(a1, a2, 1)), X0 = 40, W = 290, Y0 = 8, H = fsH("cumul", 100), px = i => n === 1 ? X0 + W / 2 : X0 + i / (n - 1) * W, py = y => Y0 + H - y / cmax * H;
  const line = arr => arr.map((y, i) => (i ? "L" : "M") + px(i).toFixed(1) + " " + py(y).toFixed(1)).join(" ");
  const cumul = `<svg class="chart"${rdOn("cumul", {n, x: px, at: i => ({t: dm(addD(range.from, i)), r: rdCumul(cur, prv, i, py, dc)})})} viewBox="0 0 340 ${H + 28}" aria-hidden="true">${[0, .5, 1].map(k => `<line class="grid" x1="${X0}" x2="${X0 + W}" y1="${py(cmax * k)}" y2="${py(cmax * k)}"/><text x="${X0 - 5}" y="${py(cmax * k) + 3}" text-anchor="end">${compact(cmax * k)}</text>`).join("")}
    <path d="${line(prv)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4"/><path class="line" pathLength="1" d="${line(cur)}" fill="none" stroke="var(--s2)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    <text x="${X0}" y="${Y0 + H + 16}">${dm(range.from).slice(0, 5)}</text><text x="${X0 + W}" y="${Y0 + H + 16}" text-anchor="end">${dm(range.to).slice(0, 5)}</text></svg>`;
  // calendrier du dernier mois de la période
  const hm = end.slice(0, 7), [hy, hmo] = hm.split("-").map(Number), nd = new Date(hy, hmo, 0).getDate(), lead = (new Date(hy, hmo - 1, 1).getDay() + 6) % 7;
  const mdays = [...Array(nd)].map((_, i) => hm + "-" + pad(i + 1)), mvals = mdays.map(d => Math.max(0, all.filter(t => t.date === d).reduce((z, t) => z + v(t), 0))), mmax = Math.max(...mvals, 1);
  const wn = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(LOCALE, {weekday: "narrow"}).format(new Date(2024, 0, 1 + i)));
  const heat = `<div class="heat" aria-hidden="true">${wn.map(w => `<span class="hw">${esc(w)}</span>`).join("")}${"<span></span>".repeat(lead)}${mvals.map((x, i) => `<span class="hc${mdays[i] === t0 ? " today" : ""}" style="--p:${x ? Math.round(18 + x / mmax * 72) : 0}%" title="${esc(dm(mdays[i]) + " : " + fmt(x, dc))}">${i + 1}</span>`).join("")}</div>`;
  // record, jours sans dépense
  const days = Object.entries(perDay).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]), rec = days[0];
  let zero = 0; for (let i = 0; i < elapsed; i++) if (!(perDay[addD(range.from, i)] > 0)) zero++;
  const isCurMonth = range.from === t0.slice(0, 7) + "-01" && range.to === lastDay(t0.slice(0, 7)), months = len / 30.44;
  // charges fixes
  const fixed = deps.filter(t => t.rec).reduce((z, t) => z + v(t), 0), tot = Math.max(1, f.dep), fp = Math.max(0, Math.min(100, Math.round(fixed / tot * 100)));
  // libellés
  const lab = {}; deps.forEach(t => { const k = norm(t.note); if (!k) return; (lab[k] = lab[k] || {name: t.note, n: 0, v: 0}); lab[k].n++; lab[k].v += v(t); });
  const labs = Object.values(lab).sort((x, y) => y.v - x.v).slice(0, 5), lmax = labs.length ? labs[0].v : 1;
  const subs = Object.entries(f.byCat).filter(([c, x]) => cat(c) && cat(c).kind === "dep" && cat(c).parent && x > 0).sort((x, y) => y[1] - x[1]).slice(0, 5), smax = subs.length ? subs[0][1] : 1;
  const revs = Object.entries(f.byTop.rev).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]), rmax = revs.length ? revs[0][1] : 1;
  const bar = (chip, name, extra, x, max, col) => `<li><div class="rank" style="--cc:${col}">${chip}<span>${esc(name)} <small class="num">${esc(extra)}</small></span><span class="amt">${fmt(x, dc)}</span><span class="track"><i style="width:${Math.max(2, x / max * 100)}%"></i></span></div></li>`;
  return `<!--s:cumul--><h2 class="sec-h">${L("Dépenses cumulées")}</h2>
    <div class="card fsw" data-fs="cumul" data-fs-t="${esc(L("Dépenses cumulées"))}" data-fs-s="${esc(presetLabel() + " · " + dm(range.from) + " – " + dm(range.to))}"><p class="sr">${L("Dépenses cumulées")} : ${say(a1, dc)}. ${L("Période précédente")} : ${say(a2, dc)}.</p><div class="legend" aria-hidden="true"><span><i style="background:var(--s2)"></i>${L("Cette période")}</span><span><i style="background:var(--muted)"></i>${L("Période précédente")}</span></div>${zoomWrap(cumul, "cumul", L("Dépenses cumulées"))}</div>
    <!--s:cal--><h2 class="sec-h">${L("Calendrier des dépenses")} · ${esc(cap1(monthName(hm)))}</h2>
    <div class="card">${heat}<p class="hint">${rec ? L("Jour record :") + " <b>" + esc(cap1(dayName(rec[0]))) + "</b> · " + fmt(rec[1], dc) + ". " : ""}${L("Jours sans dépense :")} <b>${zero}</b> / ${elapsed}</p></div>
    <!--s:fixe--><h2 class="sec-h">${L("Charges fixes et dépenses variables")}</h2>
    <div class="card"><div class="stack" aria-hidden="true"><i style="width:${fp}%;background:var(--c7,#6250d6)"></i><i style="width:${100 - fp}%;background:var(--s2)"></i></div>
      <dl class="kv" style="margin-top:10px"><div><dt><span class="dot" style="background:#6250d6"></span>${L("Charges fixes (opérations récurrentes)")}</dt><dd>${fmt(fixed, dc)} · ${fp} %</dd></div><div><dt><span class="dot" style="background:var(--s2)"></span>${L("Dépenses variables")}</dt><dd>${fmt(f.dep - fixed, dc)} · ${100 - fp} %</dd></div></dl></div>
    ${isCurMonth || months > 1.5 ? `<!--s:tend--><h2 class="sec-h">${L("Tendances")}</h2><div class="card"><dl class="kv">
      ${isCurMonth ? `<div><dt>${L("Dépenses prévues à la fin du mois, à ce rythme")}</dt><dd>${fmt(Math.round(f.dep / elapsed * len), dc)}</dd></div>` : ""}
      ${months > 1.5 ? `<div><dt>${L("Dépenses moyennes par mois")}</dt><dd>${fmt(Math.round(f.dep / months), dc)}</dd></div><div><dt>${L("Revenus moyens par mois")}</dt><dd>${fmt(Math.round(f.rev / months), dc)}</dd></div>` : ""}</dl></div>` : ""}
    ${labs.length ? `<!--s:lab--><h2 class="sec-h">${L("Où part l'argent : principaux libellés")}</h2><div class="card"><ul class="rows">${labs.map(x => bar("", x.name, "× " + x.n, x.v, lmax, "var(--s2)")).join("")}</ul></div>` : ""}
    ${subs.length ? `<!--s:subs--><h2 class="sec-h">${L("Principales sous-catégories")}</h2><div class="card"><ul class="rows">${subs.map(([c, x]) => bar(chipHtml(cat(c)), catLabel(c), Math.round(x / tot * 100) + " %", x, smax, esc(cat(c).color || "var(--s1)"))).join("")}</ul></div>` : ""}
    ${(() => { const tt = tagTotals(range.from, range.to, F); if (!tt.length) return ""; const mx = Math.max(1, ...tt.map(x => x[1].dep)); return `<!--s:tags--><h2 class="sec-h">${L("Par étiquette")}</h2><div class="card"><ul class="rows">${tt.slice(0, 8).map(([g, x]) => bar("", "#" + g, plur(x.n, L("opération"), L("opérations")), x.dep, mx, "var(--s1)")).join("")}</ul></div>`; })()}
    ${revs.length ? `<!--s:revs--><h2 class="sec-h">${L("Sources de revenus")}</h2><div class="card"><ul class="rows">${revs.map(([c, x]) => bar(chipHtml(cat(c)), catName(c), Math.round(x / Math.max(1, f.rev) * 100) + " %", x, rmax, esc(cat(c)?.color || "var(--s1)"))).join("")}</ul></div>` : ""}`;
}
/* Opérations récurrentes : filtre par compte. Seuls les comptes qui ont une récurrence sont proposés, et le filtre n'apparaît qu'à partir de deux ;
   un virement récurrent se trouve sous ses deux comptes. */
let recAcc = "";
const recOn = r => !recAcc || r.acc === recAcc || (r.t === "vir" && r.to === recAcc);
const recAccs = () => { const ids = new Set(S.meta.recurring.flatMap(r => r.t === "vir" ? [r.acc, r.to] : [r.acc])); return accSorted().filter(a => ids.has(a.id)); };
const recList = () => S.meta.recurring.filter(recOn);
/* Total des récurrences affichées, ramené au mois (une dépense annuelle compte pour un douzième), dans la devise des comptes concernés ou, s'il y en a
   plusieurs, dans la devise de référence. Ni les virements (l'argent reste à vous), ni ce qui est en pause ou terminé. */
const perMonth = r => ({d: 365.25 / 12, w: 365.25 / 84, m: 1, y: 1 / 12})[r.unit] / r.every;
function recTotals(list) {
  const on = list.filter(r => !r.paused && acc(r.acc) && nextOcc(r) && !(r.end && r.end < today())), l = on.filter(r => r.t !== "vir");
  const curs = [...new Set(l.map(r => acc(r.acc).cur))], dc = curs.length === 1 ? curs[0] : base();
  const sum = t => Math.round(l.filter(r => r.t === t).reduce((s, r) => s + conv(r.amt, acc(r.acc).cur, dc) * perMonth(r), 0));
  return {n: l.length, dep: sum("dep"), rev: sum("rev"), cur: dc, mixed: curs.length > 1, scaled: l.some(r => perMonth(r) !== 1), vir: on.length > l.length, paused: list.some(r => r.paused)};
}
/* à droite du titre de la liste : le total ; dessous, le détail s'il mêle dépenses et revenus ; sous la liste, ce qui est compté ou non */
function recTotalParts(list) {
  const x = recTotals(list); if (!x.n) return {tot: "", det: "", notes: ""};
  const net = x.rev - x.dep, amt = v => (v < 0 ? "−" : "+") + fmt(Math.abs(v), x.cur);
  const notes = [x.scaled ? L("Les autres fréquences sont ramenées au mois : une opération annuelle compte pour un douzième.") : "", x.vir ? L("Les virements ne sont pas comptés.") : "", x.paused ? L("Les récurrences en pause ne sont pas comptées.") : "",
    x.mixed ? L("Montants convertis en") + " " + esc(plural(x.cur)) + " " + L("au cours enregistré dans les Réglages.") : ""].filter(Boolean);
  return {tot: `<span class="rec-tot" id="rec-tot"><small>${L("Total par mois")}</small> <b class="num ${net < 0 ? "neg" : "pos"}">${amt(net)}</b></span>`,
    det: x.dep && x.rev ? `<p class="hint rec-det" id="rec-det"><span>${L("Dépenses")} <bdi class="num">${amt(-x.dep)}</bdi></span><span>${L("Revenus")} <bdi class="num">${amt(x.rev)}</bdi></span></p>` : "",
    notes: notes.length ? `<p class="hint" id="rec-notes">${notes.join(" ")}</p>` : ""};
}
function vRecurrentes() {
  const accs = recAccs(); if (accs.length < 2 || !accs.some(a => a.id === recAcc)) recAcc = "";
  const list = recList().sort((a, b) => (nextOcc(a) || "9").localeCompare(nextOcc(b) || "9")), T = recTotalParts(list);
  return backLink("operations") +
    (accs.length > 1 ? `<div class="filters opf"><label class="f accsel${recAcc ? " on" : ""}"><span class="sr">${L("Filtrer par compte")}</span><select id="rec-acc"><option value="">${L("Tous les comptes")}</option>${accOpts(recAcc, accs)}</select></label></div>` : "") + pendingBlock() +
    `<div class="sec-h rec-h"><h2>${recAcc ? plur(list.length, L("récurrence"), L("récurrences")) : L("Toutes les récurrences")}</h2>${T.tot}</div>${T.det}
    <ul class="card rows">${list.length ? list.map(r => {
      const nx = nextOcc(r), st = r.paused ? L("En pause") : !nx ? L("Terminée") : L("Prochaine le ") + dm(nx), md = r.mode === "auto" ? L("automatique") : L("à marquer payée");
      const sr = `${recTitle(r)}, ${recSign(r).replace("−", L("moins") + " ")}, ${freqLabel(r).toLowerCase()}, ${md}. ${r.paused ? L("En pause") : !nx ? L("Terminée") : L("Prochaine échéance le ") + longDate(nx)}${L(". Modifier")}`;
      return `<li><button type="button" class="row" data-act="edit-rec" data-id="${esc(r.id)}" aria-label="${esc(sr)}">${r.t === "vir" ? chipHtml(null, "⇄") : chipHtml(cat(r.cat))}<span class="t"><b>${esc(recTitle(r))}</b><small>${esc(freqLabel(r))} · ${md} · ${esc(st)}</small></span><span class="amt ${r.t}">${esc(recSign(r))}</span></button></li>`;
    }).join("") : `<li class="empty">${L("Aucune opération récurrente. Loyer, salaire, abonnements : créez-les ici ou cochez « Répéter » en saisissant une opération.")}</li>`}</ul>${T.notes}
    ${addBtn("new-rec", L("Nouvelle opération récurrente"), !list.length)}
    ${how(`${L("Une échéance n'est comptée dans vos dépenses ou revenus que lorsque vous la marquez « Payée » : depuis l'Accueil, le calendrier des opérations ou cet écran. Vous pouvez la remettre « impayée » à tout moment. Le mode automatique, à choisir exprès, sert aux prélèvements : l'échéance est alors enregistrée d'elle-même le jour venu.")}`)}`;
}

function budRow(b, s) {
  const n = budName(b), c = cat(b.cat), rest = s.lim - s.spent, p = b.per, now = today();
  const pst = p ? (now < p.from ? L("À venir") : now > p.to ? L("Terminé") : "") : "";
  const label = pst && s.r <= 1 ? pst : s.label, cls = pst === L("À venir") && s.r <= 1 ? "" : s.cls;
  const sub = p ? (p.name ? (b.cat ? catLabel(b.cat) : L("Toutes les dépenses")) + " · " : "") + shortDate(p.from) + " – " + shortDate(p.to) : "";
  const days = p && now >= p.from && now <= p.to ? Math.round((new Date(p.to) - new Date(now)) / 864e5) + 1 : 0;
  const extra = [sub, days ? plur(days, L("jour restant"), L("jours restants")) : "", s.carry > 0 ? L("Report du mois précédent : ") + fmt(s.carry, b.cur) : ""].filter(Boolean);
  const sr = `${n}${p ? ", " + sub : ""}${c && !c.parent && kids(c.id).length ? L(", sous-catégories comprises") : ""} : ${say(s.spent, b.cur)}${L(" dépensés sur ")}${say(s.lim, b.cur)}, ${Math.round(s.r * 100)} %. ${label}. ${rest >= 0 ? L("Reste ") + say(rest, b.cur) : L("Dépassement de ") + say(-rest, b.cur)}${s.carry > 0 ? ". " + L("Report du mois précédent : ") + say(s.carry, b.cur) : ""}${L(". Modifier")}`;
  return `<li><button type="button" class="budget${p ? " per" : ""}" data-act="edit-budget" data-id="${esc(b.id)}" aria-label="${esc(sr)}"><span class="h"><b>${c ? chipHtml(c) : ""}${esc(n)}${b.carry && !p ? ` <span class="bud-carry" aria-hidden="true" title="${esc(L("Report du reste activé"))}">↪</span>` : ""}</b>${cls || pst ? `<span class="state ${cls}">${label}</span>` : `<span class="amt"><small class="rst">${L("Reste")}</small> ${fmtB(rest, b.cur)}</span>`}</span>${extra.length ? `<small class="bud-x">${extra.map(x => `<span>${esc(x)}</span>`).join("")}</small>` : ""}<span class="track"><i class="${cls}" style="width:${Math.min(100, s.r * 100)}%"></i></span><small><span class="phr">${fmtB(s.spent, b.cur)}${L(" sur ")}${fmtB(s.lim, b.cur)}</span><span class="phr">${cls || pst ? (rest >= 0 ? L("Reste ") + fmtB(rest, b.cur) : L("Dépassement de ") + fmtB(-rest, b.cur)) : `<bdi class="num">${Math.round(s.r * 100)} %</bdi>`}</span></small></button></li>`;
}
/* carte du haut : le budget « Toutes les dépenses » du mois et la part déjà répartie entre les catégories, ou l'invitation à le fixer.
   Une sous-catégorie dont la catégorie principale a son propre budget n'est pas comptée deux fois. */
function budAll(glob, list) {
  if (!glob.length) return `<ul class="card rows"><li><button type="button" class="row" data-act="new-budget-all">${chipHtml(null, "＋")}<span class="t bud-all"><b>${L("Budget pour toutes les dépenses")}</b><small>${L("Un seul plafond pour tout le mois")}</small></span><span class="chev" aria-hidden="true">›</span></button></li></ul>`;
  const has = new Set(list.map(b => b.cat)), lim = budgetState(glob[0], month).lim;
  const part = list.reduce((s, b) => { const c = cat(b.cat); return c && c.parent && has.has(c.parent) ? s : s + budgetState(b, month).lim; }, 0);
  return `<ul class="card rows">${glob.map(b => budRow(b, budgetState(b, month))).join("")}</ul>` +
    (part ? `<p class="hint bud-part">${part > lim ? Lf("Vos budgets par catégorie dépassent ce plafond de {n}.", {n: fmtB(part - lim, cur)}) : Lf("Réparti entre les catégories : {n}. Reste à répartir : {r}.", {n: fmtB(part, cur), r: fmtB(lim - part, cur)})}</p>` : "");
}
function vBudgets() {
  const list0 = [...new Set([...usedCurs(), ...S.meta.budgets.map(b => b.cur)])];
  if (!list0.includes(cur)) cur = list0.includes(base()) ? base() : list0[0];
  const all = S.meta.budgets.filter(b => b.cur === cur), glob = all.filter(b => !b.per && !b.cat), list = all.filter(b => !b.per && b.cat), now = today();
  const rank = b => now < b.per.from ? 1 : now > b.per.to ? 2 : 0;
  const pers = all.filter(b => b.per).sort((x, y) => rank(x) - rank(y) || (rank(x) === 2 ? y.per.to.localeCompare(x.per.to) : x.per.from.localeCompare(y.per.from)));
  const st = list.map(b => budgetState(b, month)), tot = st.reduce((s, x) => s + x.lim, 0), sp = st.reduce((s, x) => s + x.spent, 0);
  return cols((S.meta.budgets.length ? `<div class="bar-line">${monthSwitch()}${curSeg(list0)}</div>` : "") + budAll(glob, list) +
    (list.length && !glob.length ? `<div class="card"><div class="budget" style="padding:0;border:0"><div class="h"><h2 style="margin:0;font-size:15px">${L("Total des budgets")}</h2>${tot - sp >= 0 ? `<span class="amt"><small class="rst">${L("Reste")}</small> ${fmtB(tot - sp, cur)}</span>` : `<span class="state crit">${L("Dépassé")}</span>`}</div><div class="track" aria-hidden="true"><i class="${sp > tot ? "crit" : sp >= .8 * tot ? "warn" : ""}" style="width:${Math.min(100, tot ? sp / tot * 100 : 0)}%"></i></div><small><span class="phr">${fmtB(sp, cur)}${L(" sur ")}${fmtB(tot, cur)}</span><span class="phr">${tot - sp >= 0 ? `<bdi class="num">${tot ? Math.round(sp / tot * 100) : 0} %</bdi>` : L("Dépassement de ") + fmtB(sp - tot, cur)}</span></small></div></div>` : "") +
    (list.length || !pers.length && !glob.length ? `<h2 class="${glob.length ? "sec-h" : "sr"}">${L("Budgets par catégorie")}</h2><ul class="card rows">${list.length ? list.map((b, i) => budRow(b, st[i])).join("") : `<li class="empty">${Lf("Aucun budget en {n}. Fixez un plafond mensuel par catégorie pour être averti avant de le dépasser.", {n: esc(plural(cur))})}</li>`}</ul>` : "") +
    (pers.length ? `<h2 class="sec-h">${L("Budgets sur une période")}</h2><ul class="card rows">${pers.map(b => budRow(b, budgetState(b, month))).join("")}</ul>` : "") +
    `${proLimit(addBtn("new-budget", L("Nouveau budget"), !S.meta.budgets.length), "＋ " + L("Nouveau budget"), "bud", budCount(), FREE.bud, L("budget"), L("budgets"))}
    ${how(`${L("Le budget « Toutes les dépenses » compte tout ce que vous dépensez dans le mois, même dans les catégories sans budget.")} ${L("Le budget d'une catégorie principale compte aussi les dépenses de ses sous-catégories.")} ${L("Un budget peut reporter au mois suivant ce qui n'a pas été dépensé, ou couvrir une période précise : Ramadan, vacances, rentrée.")}`)}`, goalSection());
}

/* ---------- prêts ---------- */
function loanRow(l, byKind) { /* byKind === true : dans le détail d'une personne, le titre dit « Prêt accordé » ou « Emprunt » au lieu du nom, sans bouton d'action */
  const s = loanState(l), lent = l.kind === "lent", late = l.due && !s.done && l.due < today();
  const pct = s.principal ? Math.min(100, s.repaid / s.principal * 100) : 0;
  const sr = `${l.person}, ${lent ? L("prêt accordé de") : L("emprunt de")} ${say(s.principal, l.cur)}. ${s.done ? L("Entièrement remboursé") : Lf("Reste {n} à rembourser", {n: say(s.rest, l.cur)})}${l.due && !s.done ? L(", échéance le ") + longDate(l.due) : ""}${late ? L(", en retard") : ""}${L(". Ouvrir")}`;
  const name = byKind === true ? (lent ? L("Prêt accordé") : L("Emprunt")) : esc(l.person);
  /* à droite du nom : ce qui reste (vert : on me doit, rouge : je dois) ; un prêt soldé garde sa pastille « Remboursé » */
  const right = s.done ? `<span class="state">${L("Remboursé")}</span>` : `<span class="amt ${lent ? "pos" : "neg"}"><small class="rst">${L("Reste")}</small> ${fmtB(s.rest, l.cur)}</span>`;
  const info = l.due && !s.done ? `<span class="${late ? "ln-late" : ""}">${late ? L("En retard") + " · " : ""}${L("Échéance ")}${dm(l.due)}</span>` : `<span>${esc(l.note)}</span>`;
  const act = s.done || byKind === true ? "" : `<div class="ln-act"><button type="button" class="btn sm ghost" data-act="move" data-id="${esc(l.id)}" data-mv="remb" aria-label="${esc((lent ? L("Remboursement reçu") : L("Rembourser")) + " : " + l.person + ", " + say(s.rest, l.cur))}">${lent ? L("Remboursement reçu") : L("Rembourser")}</button></div>`;
  return `<li class="ln"><button type="button" class="budget" data-act="loan" data-id="${esc(l.id)}" aria-label="${esc(sr)}"><span class="h"><b>${name}${byKind === true ? "" : ' <span class="chev" aria-hidden="true">›</span>'}</b>${right}</span>
    <span class="track"><i style="width:${pct}%;background:var(--accent)"></i></span>
    <small><span class="phr">${s.done ? L("Remboursé ") + fmtB(s.principal, l.cur) : L(" sur ").trim() + " " + fmtB(s.principal, l.cur)}</span>${info}</small></button>${act}</li>`;
}
/* Prêts : liste avec un titre que l'on touche pour la plier ou la déplier ; dépliée au départ, puis l'état est retenu sur l'appareil (P.fold) */
function loanFold(key, title, n, list) {
  const o = !(P.fold && P.fold[key] === false);
  return `<details class="fold in ln-f" data-fold="${key}" ${o ? "open" : ""}><summary><h2 class="sec-h">${title}</h2><span class="fx num">${n}</span><span class="chev" aria-hidden="true">›</span></summary><div class="fold-b">${list}</div></details>`;
}
/* solde par personne : ce qu'elle vous doit moins ce que vous lui devez (prêts et emprunts en cours regroupés par nom) */
function loanPeople() {
  const m = new Map();
  for (const l of S.meta.loans) { const st = loanState(l); if (st.rest <= 0) continue;
    const k = norm(l.person), p = m.get(k) || {key: k, name: l.person, lent: {}, bor: {}, n: 0}; m.set(k, p); p.n++;
    const side = l.kind === "lent" ? p.lent : p.bor; side[l.cur] = (side[l.cur] || 0) + st.rest; }
  return [...m.values()].map(p => { const net = {}; for (const [c, v] of Object.entries(p.lent)) net[c] = (net[c] || 0) + v; for (const [c, v] of Object.entries(p.bor)) net[c] = (net[c] || 0) - v; return {...p, net}; })
    .sort((a, b) => Math.abs(sumBase(b.net)) - Math.abs(sumBase(a.net)));
}
/* totaux « On me doit » / « Je dois » : le solde net de chaque personne, devise par devise (prêts et emprunts avec la même personne se compensent) */
function loanNets() {
  const lent = {}, bor = {};
  for (const p of loanPeople()) for (const [c, v] of Object.entries(p.net)) { if (v > 0) lent[c] = (lent[c] || 0) + v; else if (v < 0) bor[c] = (bor[c] || 0) - v; }
  return {lent, bor};
}
function loanPeopleBlock() {
  /* avec un seul prêt, la ligne du prêt dit déjà tout : le solde par personne n'est montré que s'il regroupe plusieurs prêts ou emprunts */
  const ps = loanPeople().filter(p => p.n > 1); if (!ps.length) return "";
  const btn = (p, c, v) => `<button type="button" class="btn sm ghost" data-act="settle" data-p="${esc(p.key)}" data-c="${c}" aria-label="${esc((v > 0 ? L("Remboursement reçu") : v < 0 ? L("Rembourser") : L("Compenser")) + " : " + p.name + ", " + say(Math.abs(v), c))}">${v > 0 ? L("Remboursement reçu") : v < 0 ? L("Rembourser") : L("Compenser")}</button>`;
  const line = (c, v) => v > 0 ? `<span class="pp-v pos">${L("vous doit")} <b class="num">${fmt(v, c)}</b></span>` : v < 0 ? `<span class="pp-v neg">${L("vous lui devez")} <b class="num">${fmt(-v, c)}</b></span>` : `<span class="pp-v">${L("vous êtes quittes")} <b class="num">${fmt(0, c)}</b></span>`;
  return loanFold("ln-people", L("Solde par personne"), ps.length, `<ul class="card rows pp-list">${ps.map(p => { const both = Object.keys(p.lent).length && Object.keys(p.bor).length;
    const sr = p.name + ", " + Object.entries(p.net).map(([c, v]) => v > 0 ? L("vous doit") + " " + say(v, c) : v < 0 ? L("vous lui devez") + " " + say(-v, c) : L("vous êtes quittes")).join(", ") + L(". Voir le détail");
    return `<li class="pp"><button type="button" class="pp-n" data-act="person" data-p="${esc(p.key)}" aria-label="${esc(sr)}" style="text-align:start;flex:1 1 auto;align-self:stretch;justify-content:center"><b>${esc(p.name)} <span class="chev" aria-hidden="true">›</span></b><small>${both ? `${L("Prêté")} ${listAmounts(p.lent)} − ${L("emprunté")} ${listAmounts(p.bor)}` : p.n > 1 ? `${p.n} ${Object.keys(p.lent).length ? L("prêts en cours") : L("emprunts en cours")}` : Object.keys(p.lent).length ? L("Prêt en cours") : L("Emprunt en cours")}</small></button><span class="pp-a">${Object.entries(p.net).map(([c, v]) => line(c, v) + btn(p, c, v)).join("")}</span></li>`; }).join("")}</ul>`);
}
function vPrets() {
  const howL = how(`${L("Un prêt fait sortir l'argent d'un de vos comptes et chaque remboursement reçu l'y fait revenir ; un emprunt fait l'inverse. Ces mouvements modifient les soldes mais ne comptent ni comme dépenses ni comme revenus.")}`);
  if (!S.meta.loans.length) return `<div class="card"><p class="empty">${L("Notez ici l'argent que vous prêtez ou empruntez à un proche.")}</p></div>${addBtn("new-loan", L("Nouveau prêt ou emprunt"), true)}${darSection()}${howL}`;
  const anyDone = S.meta.loans.some(l => loanState(l).done); if (!anyDone) loanFilter = "open";
  const show = S.meta.loans.filter(l => loanFilter === "open" ? !loanState(l).done : loanState(l).done);
  const sec = (k, title, empty) => { const it = show.filter(l => l.kind === k); return it.length ? loanFold("ln-" + k, title, it.length, `<ul class="card rows">${it.map(loanRow).join("")}</ul>`) : show.length ? "" : `<h2 class="sec-h">${title}</h2><ul class="card rows"><li class="empty">${empty}</li></ul>`; };
  const nets = loanNets();
  return cols(`<div class="tiles two"><div class="tile"><small>${L("On me doit")}</small><b>${listAmounts(nets.lent)}</b></div><div class="tile"><small>${L("Je dois")}</small><b>${listAmounts(nets.bor)}</b></div></div>
    ${anyDone ? `<div class="seg wide" role="group" aria-label="${L("Afficher")}"><button type="button" data-act="loanfilter" data-v="open" aria-pressed="${loanFilter === "open"}">${L("En cours")}</button><button type="button" data-act="loanfilter" data-v="done" aria-pressed="${loanFilter === "done"}">${L("Remboursés")}</button></div>` : ""}
    ${loanFilter === "open" ? loanPeopleBlock() : ""}
    ${sec("lent", L("Prêts accordés"), loanFilter === "open" ? L("Personne ne vous doit d'argent.") : L("Aucun prêt entièrement remboursé."))}
    ${sec("borrowed", L("Emprunts"), loanFilter === "open" ? L("Vous ne devez d'argent à personne.") : L("Aucun emprunt entièrement remboursé."))}
    ${addBtn("new-loan", L("Nouveau prêt ou emprunt"), false)}`,
    `${darSection()}
    ${howL}`);
}

/* ---------- statistiques ---------- */
function niceMax(v) { if (v <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p; return 10 * p; }
const compact = c => { const v = c / 100; return Math.abs(v) >= 1000 ? NF.format(v / 1000).replace(/,00$/, "").replace(/(,\d)0$/, "$1") + " k" : String(Math.round(v)); };
function barPath(x, y, w, h) { const r = Math.min(5, h, w / 2); return h <= 0 ? "" : `M${x},${y + h}V${y + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${y + h}z`; }
let range = null, preset = "month", catView = "bars", statView = "cat", statKind = "dep", statAccs = null, bal = null, anaSel = "", catAll = false;
/* opérations masquées dans « Par catégorie » (le temps de la visite, rien n'est enregistré) : pour voir la répartition sans une dépense exceptionnelle */
const statHide = new Set();
/* catégories principales masquées de la même façon (le temps de la visite) : pour voir la répartition sans le loyer, par exemple */
const statHideCat = new Set();
/* catégories et sous-catégories choisies (le temps de la visite, comme les comptes) ; vide = toutes. Une catégorie principale vaut pour toutes ses sous-catégories.
   Le filtre ne vaut que dans l'écran Stats : statF() le donne à statTx par F.cats. Les bilans, l'année en résumé et l'Accueil comptent toujours tout. */
const statCats = new Set();
const statCatIds = () => [...statCats].filter(id => cat(id));
function statCatLabel(ids = statCatIds()) { return !ids.length ? L("Toutes les catégories") : ids.length < 3 ? ids.map(catName).join(", ") : Lf("{n} catégories", {n: ids.length}); }
/* applique un choix : une catégorie choisie n'est plus masquée, et Revenus / Dépenses suit s'il n'y a que l'un des deux */
function statCatSet(ids) {
  statCats.clear(); ids.forEach(id => { statCats.add(id); statHideCat.delete(topOf(id)); });
  const ks = new Set(ids.map(id => cat(id).kind)); if (ks.size === 1) statKind = [...ks][0];
}
function statCatBar() {
  const ids = statCatIds(), l = statCatLabel(ids);
  return `<div class="bar-line nowrap st-cats"><button type="button" class="period${ids.length ? " on" : ""}" id="st-cats" data-act="stat-cats" aria-label="${esc(L("Catégories") + " : " + l + L(". Changer"))}"><b>${esc(l)}</b>${ids.length ? `<small>${L("Chiffres limités à ce choix")}</small>` : ""}<span aria-hidden="true">${CHEV}</span></button>${ids.length ? `<button type="button" class="navb" data-act="stat-cats-off" aria-label="${esc(L("Revenir à toutes les catégories"))}">×</button>` : ""}</div>`;
}
const hideKindL = (one, n) => statKind === "dep" ? (one ? L("dépense masquée") : L("dépenses masquées")) : (one ? L("revenu masqué") : L("revenus masqués"));
/* opérations de la période, du type affiché et des comptes choisis, de la plus grosse à la plus petite */
const statOps = F => statTx(F).filter(t => t.t === statKind && t.date >= range.from && t.date <= range.to && F.has(acc(t.acc))).sort((a, b) => conv(b.amt, acc(b.acc).cur, F.out) - conv(a.amt, acc(a.acc).cur, F.out));
/* opérations retirées de « Par catégorie » : celles cochées une à une, plus toutes celles des catégories masquées */
const statHidden = F => statOps(F).filter(t => statHide.has(t.id) || statHideCat.has(topOf(t.cat)));
/* Revenus ou dépenses : on touche le montant du résumé (tuiles, ou légende du style Majorelle) ; depuis une autre vue, il ouvre les catégories */
const kindAt = k => `data-act="statkind" data-v="${k}" aria-pressed="${statView === "cat" && statKind === k}"`;
/* menu ⋯ du graphique par catégorie : type de graphique, plein écran, masquer */
let statMenu = false;
function statMore(title, any, hideable) {
  const it = (at, t, on) => `<button type="button" ${at}${on == null ? "" : ` aria-pressed="${on}"`}><span>${t}</span>${on ? '<span class="mm-ok" aria-hidden="true">✓</span>' : ""}</button>`;
  return `<div class="more-m"><button type="button" class="icb" id="stat-more" data-act="stat-more" aria-expanded="${statMenu}" aria-controls="stat-mm" aria-label="${esc(L("Options du graphique"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/></svg></button>
    <div class="mm" id="stat-mm" role="group" aria-label="${esc(L("Options du graphique"))}"${statMenu ? "" : " hidden"}>${it('data-act="catview" data-v="bars"', L("Barres"), catView === "bars")}${it('data-act="catview" data-v="pie"', L("Camembert"), catView === "pie")}${any ? it(`data-act="fs" data-k="cat" aria-label="${esc(L("Plein écran") + " : " + title)}"`, L("Plein écran")) : ""}${hideable ? it('data-act="stat-hide"', statKind === "dep" ? L("Masquer une dépense ou une catégorie") : L("Masquer un revenu ou une catégorie")) : ""}</div></div>`;
}
function statMenuSet(on, focus) {
  statMenu = on; const b = $("#stat-more"), m = $("#stat-mm"); if (!b || !m) return;
  b.setAttribute("aria-expanded", on); m.hidden = !on; if (focus) (on ? m.querySelector("button") : b).focus();
}
/* un choix ou un appui ailleurs referme le menu ; le focus revient au bouton ⋯ avant que l'écran soit redessiné */
document.addEventListener("click", e => { if (statMenu && !e.target.closest("#stat-more")) statMenuSet(false, !!e.target.closest("#stat-mm button")); }, true);
document.addEventListener("keydown", e => { if (statMenu && e.key === "Escape") { e.preventDefault(); statMenuSet(false, true); } });
function hideBar(F, dc) {
  if (fsKey) return "";
  const ops = statOps(F), hid = ops.filter(t => statHide.has(t.id) || statHideCat.has(topOf(t.cat)));
  const nc = [...new Set(ops.map(t => topOf(t.cat)))].filter(c => statHideCat.has(c)).length, n = ops.filter(t => statHide.has(t.id) && !statHideCat.has(topOf(t.cat))).length;
  if (!hid.length) return ""; /* rien de masqué : la commande est dans le menu ⋯ (statMore) */
  const v = hid.reduce((s, t) => s + conv(t.amt, acc(t.acc).cur, dc), 0);
  const what = [nc ? nc + " " + (nc === 1 ? L("catégorie masquée") : L("catégories masquées")) : "", n ? n + " " + hideKindL(n === 1) : ""].filter(Boolean).join(L(" et "));
  return `<div class="hide-bar" role="status"><span><b>${what}</b> · ${fmt(v, dc)} ${L("mis de côté")}</span><span class="hide-acts"><button type="button" class="pill-btn" data-act="stat-hide">${L("Modifier")}</button><button type="button" class="pill-btn" data-act="stat-unhide">${L("Tout réafficher")}</button></span></div>`;
}
const PRESETS = [["month", L("Ce mois")], ["prev", L("Mois dernier")], ["q", L("3 derniers mois")], ["year", L("Cette année")], ["all", L("Tout l'historique")]];
const presetLabel = () => (PRESETS.find(p => p[0] === preset) || [0, L("Période choisie")])[1];
function presetRange(p) {
  const t = today(), ym = t.slice(0, 7);
  if (p === "prev") { const m = shiftMonth(ym, -1); return {from: m + "-01", to: lastDay(m)}; }
  if (p === "q") return {from: shiftMonth(ym, -2) + "-01", to: lastDay(ym)};
  if (p === "year") return {from: t.slice(0, 4) + "-01-01", to: t.slice(0, 4) + "-12-31"};
  if (p === "all") { const ds = allTx().map(x => x.date).sort(); return {from: ds[0] || t, to: ds.length && ds[ds.length - 1] > t ? ds[ds.length - 1] : t}; }
  return {from: ym + "-01", to: lastDay(ym)};
}
function setPreset(p) { preset = p; range = presetRange(p); }
/* Période des Stats : la dernière choisie reste, même après fermeture de l'appli (P.statPer). Une période toute faite (« Ce mois »,
   « Cette année »…) est gardée par son nom et suit donc le calendrier ; des dates choisies restent telles quelles. */
function perLoad() {
  const o = P.statPer, d = x => /^\d{4}-\d\d-\d\d$/.test(x || "");
  if (o && o.p === "custom" && d(o.from) && d(o.to) && o.from <= o.to) { preset = "custom"; range = {from: o.from, to: o.to}; }
  else setPreset(o && PRESETS.some(x => x[0] === o.p) ? o.p : "month");
}
function statPer(p, r) { preset = p; range = r || presetRange(p); P.statPer = p === "custom" ? {p, from: range.from, to: range.to} : {p}; savePrefs(); }
/* données remplacées (fin de l'exemple) : on repart du mois en cours */
function perReset() { delete P.statPer; setPreset("month"); }
/* avant chaque affichage : le jour a pu changer, ou des opérations plus anciennes arriver */
function perFresh() { if (preset !== "custom") range = presetRange(preset); }
let opRange = null, opPreset = "month", opAcc = "", opCat = "", opMax = 300, periodTarget = "stats";
const fullMonth = r => r.from.slice(8) === "01" && r.to === lastDay(r.from.slice(0, 7));
const rangeLabel = (pr, r) => { const f = PRESETS.find(x => x[0] === pr); return f ? f[1] : fullMonth(r) ? cap1(monthName(r.from.slice(0, 7))) : L("Période choisie"); };
/* filtre imposé le temps d'ouvrir une fenêtre depuis un rapport (js/rapports.js, repDetail) */
let statCur = null, statForce = null;
function statF() {
  if (statForce) return statForce;
  let ids = (statAccs || []).filter(id => acc(id));
  if (!ids.length) ids = S.meta.accounts.map(a => a.id);
  const cs = [...new Set(ids.map(id => acc(id).cur))];
  const F = mkF(ids, statCur && S.meta.currencies.some(c => c.code === statCur) ? statCur : cs.length === 1 ? cs[0] : base());
  const ch = tab === "stats" ? statCatIds() : []; if (ch.length) F.cats = new Set(ch);
  return F;
}
function statAccLabel(F) {
  const all = S.meta.accounts;
  if (F.ids.length === all.length) return L("Tous les comptes");
  if (F.ids.length === 1) return acc(F.ids[0]).name;
  for (const c of usedCurs()) { const ids = all.filter(a => a.cur === c).map(a => a.id); if (ids.length === F.ids.length && ids.every(i => F.ids.includes(i))) return L("Comptes en ") + plural(c); }
  return F.ids.length + " comptes";
}
function zoomWrap(svg, fk, ft) {
  const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), ar = vb ? (vb[1] / vb[2]).toFixed(3) : "";
  return `<div class="zoomable"${ar ? ` style="--ar:${ar}"` : ""}>${'<div class="zin">' + svg + "</div>"}</div><div class="zbar">${fk ? fsBtn(fk, ft) : ""}<button type="button" data-act="zoom" data-z="in" aria-label="${L("Agrandir le graphique")}">+</button><button type="button" data-act="zoom" data-z="out" aria-label="${L("Réduire le graphique")}">−</button><button type="button" data-act="zoom" data-z="reset" aria-label="${L("Taille normale du graphique")}">1:1</button></div>`;
}
/* Économies (revenus − dépenses) de chaque mois : verte au-dessus de zéro, rouge en dessous. Toujours les 12 derniers mois jusqu'à la fin de la période,
   en mois entiers, même si la période est d'un seul mois : une courbe a besoin de plusieurs points. Le mois en cours, incomplet, est en pointillé et hors moyenne. */
function savingsSeries(F) {
  const t0 = today().slice(0, 7), endM = range.to.slice(0, 7) < t0 ? range.to.slice(0, 7) : t0;
  const first = allTx().reduce((m, t) => (t.t === "dep" || t.t === "rev") && F.has(acc(t.acc)) && t.date.slice(0, 7) < m ? t.date.slice(0, 7) : m, "9999-99");
  const out = []; for (let i = 11; i >= 0; i--) { const m = shiftMonth(endM, -i); if (m < first) continue; const f = flowsBetween(m + "-01", lastDay(m), F); out.push({m, v: f.rev - f.dep, now: m === t0}); }
  return out;
}
const savLab = (p, dc) => `<span>${esc(cap1(monthName(p.m)))} · ${p.v < 0 ? L("Pertes") : L("Économies")}</span><b class="num ${p.v < 0 ? "neg" : "pos"}">${p.v < 0 ? "−" : "+"}${fmt(Math.abs(p.v), dc)}</b>`;
function savingsChart(F, title) {
  const dc = F.out, ser = savingsSeries(F), n = ser.length;
  if (n < 2) return `<p class="empty">${L("La courbe apparaîtra dès que vous aurez des opérations sur deux mois.")}</p>`;
  const up = Math.max(0, ...ser.map(p => p.v)), dn = Math.max(0, ...ser.map(p => -p.v)), hi = up || !dn ? niceMax(up) : 0, lo = dn ? -niceMax(dn) : 0;
  const X0 = 36, W = 300, Y0 = 16, H = fsH("save", 120), gw = W / n, x = i => X0 + (i + .5) * gw, y = v => Y0 + (hi - v) / (hi - lo) * H, z = y(0);
  const pt = i => x(i).toFixed(1) + "," + y(ser[i].v).toFixed(1), all = ser.map((p, i) => pt(i)), nowI = ser[n - 1].now ? n - 1 : -1, full = nowI > 0 ? all.slice(0, -1) : all;
  const done = nowI > 0 ? ser.slice(0, -1) : ser, avg = Math.round(done.reduce((a, p) => a + p.v, 0) / done.length), best = done.reduce((a, p) => p.v > a.v ? p : a), worst = done.reduce((a, p) => p.v < a.v ? p : a), loss = done.filter(p => p.v < 0).length;
  const side = (k, col) => `<g clip-path="url(#sv-${k})"><polygon class="area" points="${x(0).toFixed(1)},${z.toFixed(1)} ${all.join(" ")} ${x(n - 1).toFixed(1)},${z.toFixed(1)}" fill="${col}" fill-opacity=".17"/>${full.length > 1 ? `<path class="line" pathLength="1" d="M${full.join(" L")}" fill="none" stroke="${col}" stroke-linejoin="round" stroke-linecap="round"/>` : ""}${nowI > 0 ? `<path class="sv-now" d="M${all[n - 2]} L${all[n - 1]}" fill="none" stroke="${col}"/>` : ""}</g>`;
  const ticks = [hi, 0, lo].filter((v, i, a) => a.indexOf(v) === i && (v === 0 || Math.abs(y(v) - z) > 11));
  const rd = rdOn("save", {n, x, at: i => ({t: cap1(monthName(ser[i].m)), r: [{n: ser[i].v < 0 ? L("Pertes") : L("Économies"), v: (ser[i].v < 0 ? "−" : "+") + fmt(Math.abs(ser[i].v), dc), c: ser[i].v < 0 ? "var(--neg)" : "var(--pos)", y: y(ser[i].v)}]}), show: (i, el) => savShow(el.querySelectorAll(".svm")[i])});
  const svg = `<svg class="chart sv"${rd} viewBox="0 0 340 ${H + 42}" aria-hidden="true"><defs><clipPath id="sv-up"><rect x="0" y="0" width="340" height="${z.toFixed(1)}"/></clipPath><clipPath id="sv-dn"><rect x="0" y="${z.toFixed(1)}" width="340" height="${(H + 42 - z).toFixed(1)}"/></clipPath></defs>
    ${ticks.map(v => `<line class="${v ? "grid" : "sv-0"}" x1="${X0}" x2="${X0 + W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${X0 - 5}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${compact(v)}</text>`).join("")}
    ${side("up", "var(--pos)")}${side("dn", "var(--neg)")}
    ${ser.map((p, i) => { const ext = p === best || p === worst && worst !== best, below = p === worst && p !== best; return `<g class="svm ${p.v < 0 ? "lo" : "hi"}${i === n - 1 ? " on" : ""}" data-act="sav-m" data-i="${i}"><rect x="${(X0 + i * gw).toFixed(1)}" y="0" width="${gw.toFixed(1)}" height="${H + 42}" fill="transparent"/><circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.2"/>${ext ? `<text class="sv-x" x="${x(i).toFixed(1)}" y="${(y(p.v) + (below ? 14 : -7)).toFixed(1)}" text-anchor="middle">${compact(p.v)}</text>` : ""}<text x="${x(i).toFixed(1)}" y="${Y0 + H + 24}" text-anchor="middle">${monthName(p.m, true)}</text></g>`; }).join("")}
  </svg>`;
  sav = {ser, dc};
  return `<p class="sr">${ser.map(p => `${cap1(monthName(p.m))} : ${p.v < 0 ? L("Pertes") : L("Économies")} ${say(Math.abs(p.v), dc)}`).join(". ")}.</p>
    <div class="cap" id="sav-cap" aria-hidden="true">${savLab(ser[n - 1], dc)}</div>${zoomWrap(svg, "save", title)}
    <dl class="kv sv-kv"><div><dt>${L("Moyenne par mois")}</dt><dd class="${avg < 0 ? "neg" : "pos"}">${avg < 0 ? "−" : "+"}${fmt(Math.abs(avg), dc)}</dd></div><div><dt>${L("Meilleur mois")}</dt><dd>${esc(cap1(monthName(best.m)))}</dd></div><div><dt>${L("Mois à perte")}</dt><dd><bdi dir="auto">${Lf("{n} sur {t}", {n: loss, t: done.length})}</bdi></dd></div></dl>
    <small class="hint">${L("Revenus moins dépenses, sur 12 mois au plus. Glissez le doigt sur la courbe pour lire chaque mois.")}${nowI > 0 ? L(" Le mois en cours est en pointillé et ne compte pas dans la moyenne.") : ""}</small>`;
}
let sav = null;
function savShow(g) {
  const p = sav && sav.ser[+g.dataset.i], c = document.getElementById("sav-cap"); if (!p || !c) return;
  c.innerHTML = savLab(p, sav.dc); g.parentNode.querySelectorAll(".svm.on").forEach(x => x.classList.remove("on")); g.classList.add("on");
}
/* nw : patrimoine net. Prêter ou emprunter ne change pas ce que l'on possède (l'argent sorti devient une créance, l'argent reçu une dette) :
   le patrimoine net, c'est donc le solde des comptes sans les mouvements de prêts, ce qui revient à ajouter ce qu'on vous doit et retirer ce que vous devez. */
function balanceSeries(F, nw, rg = range) {
  const range = rg, txs = nw ? allTx().filter(t => !(t.t === "pret" && t.loan)) : allTx(), last = allTx().reduce((m, t) => t.date > m ? t.date : m, today());
  const end = range.to < last ? range.to : last;
  if (range.from > end) return [];
  let v = S.meta.accounts.reduce((s, a) => F.has(a) ? s + conv(a.initial, a.cur, F.out) : s, 0); const per = {}, t0 = today();
  for (const t of txs) { const d = delta(t, F); if (!d) continue; const k = soldDate(t, t0); if (k < range.from) v += d; else if (k <= end) per[k] = (per[k] || 0) + d; }
  const out = []; out.start = v;
  for (let d = range.from, n = 0; d <= end && n < 3700; d = nextDay(d), n++) { v += per[d] || 0; out.push({d, v}); }
  return out;
}
/* o (facultatif) : courbe d'un seul compte, sur la période o.rg, en plein écran sous la clé o.fk (Accueil) */
function balanceChart(F, o = {}) {
  const fk = o.fk || "bal", nw = !o.fk && balMode === "nw" && S.meta.loans.length > 0, dc = F.out, ser = balanceSeries(F, nw, o.rg), T = nw ? L("Patrimoine net") : L("Évolution du solde"), atL = nw ? L("Patrimoine au ") : L("Solde au ");
  const modeSeg = S.meta.loans.length && !o.fk ? `<div class="seg bal-mode" role="group" aria-label="${esc(L("Courbe affichée"))}"><button type="button" data-act="balmode" data-v="acc" aria-pressed="${!nw}">${L("Solde des comptes")}</button><button type="button" data-act="balmode" data-v="nw" aria-pressed="${nw}">${L("Patrimoine net")}</button></div>` : "";
  if (!ser.length) { bal = null; return modeSeg + `<p class="empty">${L("Cette période commence après la dernière opération.")}</p>`; }
  let lo = Math.min(...ser.map(p => p.v)), hi = Math.max(...ser.map(p => p.v));
  const minP = ser.find(p => p.v === lo), maxP = ser.find(p => p.v === hi);
  if (hi === lo) { hi += 10000; lo -= 10000; } const padv = (hi - lo) * .1; lo -= padv; hi += padv;
  const X0 = 42, W = 288, Y0 = 10, H = fsH(fk, 104), n = ser.length;
  const x = i => n === 1 ? X0 + W / 2 : X0 + i / (n - 1) * W, y = v => Y0 + H - (v - lo) / (hi - lo) * H;
  const pts = ser.map((p, i) => x(i).toFixed(1) + "," + y(p.v).toFixed(1)).join(" ");
  const e = ser[n - 1], diff = e.v - ser.start;
  bal = {ser, X0, W, Y0, H, lo, hi, cur: dc, at: atL};
  const lentM = {}, borM = {}; if (nw) for (const l of S.meta.loans) { let r = 0; for (const t of allTx()) if (t.t === "pret" && t.loan === l.id && soldDate(t) <= e.d && F.has(acc(t.acc))) r += t.mv === "base" ? t.amt : -t.amt; if (r > 0) { const m = l.kind === "lent" ? lentM : borM; m[l.cur] = (m[l.cur] || 0) + r; } }
  return modeSeg + `<h2 class="sr">${T}</h2>
  <p class="sr">${L("Du ")}${longDate(ser[0].d)}${L(" au ")}${longDate(e.d)}${L(" : solde de départ ")}${say(ser.start, dc)}${L(", solde final ")}${say(e.v, dc)}${L(", soit une variation de ")}${diff < 0 ? L("moins") : L("plus")} ${say(Math.abs(diff), dc)}${L(". Le plus bas : ")}${say(minP.v, dc)}${L(" le ")}${longDate(minP.d)}${L(". Le plus haut : ")}${say(maxP.v, dc)}${L(" le ")}${longDate(maxP.d)}.</p>
  <div id="bal-cap" class="cap" aria-live="polite"><span>${atL}${dm(e.d)}</span><b class="num">${fmt(e.v, dc)}</b></div>
  ${zoomWrap(`<svg class="chart" id="bal"${rdOn("bal", {n, x, own: 1, at: i => ({t: dm(ser[i].d), r: [{n: nw ? L("Patrimoine net") : L("Solde"), v: fmt(ser[i].v, dc), c: "var(--s1)"}]}), show: balShow})} viewBox="0 0 340 ${H + 36}" aria-hidden="true">
    ${[0, .5, 1].map(k => { const v = lo + (hi - lo) * k; return `<line class="grid" x1="${X0}" x2="${X0 + W}" y1="${y(v)}" y2="${y(v)}"/><text x="${X0 - 5}" y="${y(v) + 3}" text-anchor="end">${compact(v)}</text>`; }).join("")}
    ${lo < 0 && hi > 0 ? `<line x1="${X0}" x2="${X0 + W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--muted)" stroke-dasharray="3 3"/>` : ""}
    <defs><linearGradient id="gBal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--s1);stop-opacity:.32"/><stop offset="1" style="stop-color:var(--s1);stop-opacity:0"/></linearGradient></defs>
    ${n > 2 ? [[maxP, "hi"], [minP, "lo"]].map(([p, k]) => { const i = ser.indexOf(p), px = x(i), py = y(p.v), up = k === "hi"; return `<g class="ext ${k}"><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3"/><text x="${Math.min(X0 + W - 2, Math.max(X0 + 2, px)).toFixed(1)}" y="${(up ? py - 6 : py + 12).toFixed(1)}" text-anchor="${px < X0 + 30 ? "start" : px > X0 + W - 30 ? "end" : "middle"}">${compact(p.v)}</text></g>`; }).join("") : ""}
    ${n > 1 ? `<polygon points="${X0},${Y0 + H} ${pts} ${X0 + W},${Y0 + H}" fill="url(#gBal)" class="area"/><path class="line" pathLength="1" d="M${pts.split(" ").join(" L")}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ""}
    <line id="bal-x" y1="${Y0}" y2="${Y0 + H}" x1="${x(n - 1)}" x2="${x(n - 1)}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/>
    <circle id="bal-dot" cx="${x(n - 1)}" cy="${y(e.v)}" r="4.5" fill="var(--s1)" stroke="var(--surface)" stroke-width="2"/>
    <text x="${X0}" y="${Y0 + H + 16}">${dm(ser[0].d)}</text><text x="${X0 + W}" y="${Y0 + H + 16}" text-anchor="end">${dm(e.d)}</text>
    <rect x="${X0}" y="${Y0}" width="${W}" height="${H}" fill="transparent"/>
  </svg>`, fk, T)}
  ${nw ? `<dl class="kv nw-kv"><div><dt>${L("Comptes")}</dt><dd>${fmt(e.v - sumBase(lentM, dc) + sumBase(borM, dc), dc)}</dd></div><div><dt>${L("On vous doit")}</dt><dd class="pos">+${fmt(sumBase(lentM, dc), dc)}</dd></div><div><dt>${L("Vous devez")}</dt><dd class="neg">−${fmt(sumBase(borM, dc), dc)}</dd></div></dl>` : ""}
  <div class="f inline"><span id="bal-date-lab">${nw ? L("Lire le patrimoine au") : L("Lire le solde au")}</span>${dateInput("bal-date", e.d, {min: ser[0].d, max: e.d})}</div>
  <small class="hint" aria-hidden="true">${L("Variation sur la période : ")}<b class="num">${diff < 0 ? "−" : "+"}${fmt(Math.abs(diff), dc)}${ser.start ? ` (${diff < 0 ? "−" : "+"}${Math.abs(Math.round(diff / Math.abs(ser.start) * 1000) / 10).toString().replace(".", DEC)} %)` : ""}</b>${nw ? L(". Le patrimoine net ajoute aux comptes l'argent qu'on vous doit et retire celui que vous devez.") : L(". Glissez le doigt sur la courbe pour lire le solde à chaque date, pincez pour zoomer.")}</small>`;
}
function balShow(i) {
  if (!bal) return; const n = bal.ser.length, p = bal.ser[i];
  const px = n === 1 ? bal.X0 + bal.W / 2 : bal.X0 + i / (n - 1) * bal.W, py = bal.Y0 + bal.H - (p.v - bal.lo) / (bal.hi - bal.lo) * bal.H;
  const l = document.getElementById("bal-x"), d = document.getElementById("bal-dot"); if (!l) return;
  l.setAttribute("x1", px); l.setAttribute("x2", px); l.setAttribute("visibility", "visible"); d.setAttribute("cx", px); d.setAttribute("cy", py);
  document.getElementById("bal-cap").innerHTML = `<span>${bal.at || L("Solde au ")}${dm(p.d)}</span><b class="num">${fmt(p.v, bal.cur)}</b>`;
}
/* teinte éclaircie (k > 0) ou assombrie (k < 0) d'une couleur, pour les faces du camembert */
const pieTone = (c, k) => `color-mix(in srgb,${c} ${Math.round((1 - Math.abs(k)) * 100)}%,${k >= 0 ? "#fff" : "#05040f"})`;
/* Camembert en 3D : un anneau épais vu en perspective. Chaque catégorie est faite de plusieurs faces (dessus, bord extérieur, bord intérieur,
   tranches) qui portent toutes la classe « arc » et le même data-k ; le total est écrit dessous, les pourcentages sur les parts. */
let pieId = 0;
/* o (facultatif, rapports) : col(id) et name(id), couleur et nom d'une part quand ce ne sont pas ceux de la catégorie (sous-catégories) ; max, nombre de parts avant « Autres » */
function pieChart(sp, total, dc, o = {}) {
  const mx = o.max || 8, segs = sp.slice(0, mx).map(([c, v]) => ({id: c, v, color: o.col && o.col(c) || cat(c)?.color || "var(--other)", n: o.name && o.name(c) || catName(c)}));
  const rest = sp.slice(mx).reduce((x, y) => x + y[1], 0); if (rest > 0) segs.push({v: rest, color: "var(--other)", n: L("Autres")});
  const CX = 150, CY = 92, R = 124, R0 = 66, KY = .6, TH = 30, T = 2 * Math.PI, u = "pg" + ++pieId, RY = R * KY, YB = CY + RY + TH + 40;
  const pcs = v => { const p = v / total * 100; return p >= 10 || p < 1 ? Math.round(p) : Math.round(p * 10) / 10; };
  const pt = (r, a, z = 0) => (CX + r * Math.cos(a)).toFixed(2) + " " + (CY + r * KY * Math.sin(a) + z).toFixed(2);
  const back = [], sides = [], front = [], tops = [], labs = []; let off = -T / 4;
  segs.forEach((sg, k) => {
    const len = sg.v / total * T, one = segs.length === 1, gap = one ? 0 : Math.min(.035, len * .4), a0 = off + gap / 2, a1 = off + len - gap / 2, am = off + len / 2, pc = pcs(sg.v), col = esc(sg.color);
    const at = `class="arc" style="--i:${k}" data-k="${k}" ${sg.id ? `data-act="cat-detail" data-id="${esc(sg.id)}"` : ""} data-n="${esc(sg.n)}" data-p="${pc}" data-v="${esc(fmt(sg.v, dc))}"`;
    const face = (d, tone, ...over) => `<g ${at}><path d="${d}" fill="${pieTone(col, tone)}"/>${over.map(o => `<path d="${d}" fill="url(#${u}-${o})"/>`).join("")}</g>`;
    const wall = (r, a, b) => `M${pt(r, a)}A${r} ${r * KY} 0 0 1 ${pt(r, b)}L${pt(r, b, TH)}A${r} ${r * KY} 0 0 0 ${pt(r, a, TH)}Z`;
    /* partie de la part comprise entre deux angles : seule la moitié avant du bord extérieur et la moitié arrière du bord intérieur se voient */
    const cut = (lo, hi) => { const out = []; for (let j = -1; j <= 1; j++) { const a = Math.max(a0, lo + j * T), b = Math.min(a1, hi + j * T); if (b - a > .002) out.push([a, b]); } return out; };
    cut(Math.PI, T).forEach(([a, b]) => back.push(face(wall(R0, a, b), -.42, "v")));
    if (!one) [[a0, -1], [a1, 1]].forEach(([a, sn]) => { if (Math.cos(a) * sn > .02) sides.push([Math.sin(a), face(`M${pt(R0, a)}L${pt(R, a)}L${pt(R, a, TH)}L${pt(R0, a, TH)}Z`, -.45, "v")]); });
    cut(0, Math.PI).forEach(([a, b]) => front.push(face(wall(R, a, b), -.2, "w", "v")));
    const big = a1 - a0 > Math.PI ? 1 : 0, ell = (r, sw) => `M${CX - r} ${CY}A${r} ${r * KY} 0 1 ${sw} ${CX + r} ${CY}A${r} ${r * KY} 0 1 ${sw} ${CX - r} ${CY}Z`;
    const top = one ? ell(R, 1) + ell(R0, 0) : `M${pt(R, a0)}A${R} ${RY} 0 ${big} 1 ${pt(R, a1)}L${pt(R0, a1)}A${R0} ${R0 * KY} 0 ${big} 0 ${pt(R0, a0)}Z`;
    tops.push(`<g ${at}><path d="${top}" fill="${col}"/><path d="${top}" fill="url(#${u}-g)"/><path d="${top}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.1"/></g>`);
    /* pourcentage écrit sur la part, si elle est assez grande */
    if (sg.v / total >= .055) labs.push(`<text class="pl" style="--i:${k}" x="${(CX + (R + R0) / 2 * Math.cos(am)).toFixed(1)}" y="${(CY + (R + R0) / 2 * KY * Math.sin(am) + 4.2).toFixed(1)}" text-anchor="middle">${String(pc).replace(".", DEC)}%</text>`);
    off += len;
  });
  sides.sort((x, y) => x[0] - y[0]);
  const word = statKind === "dep" ? L("dépensés") : L("reçus"), dk = "#05040f";
  return `<div class="donut">${zoomWrap(`<svg viewBox="0 0 300 ${YB + 40}" aria-hidden="true" data-t1="${esc(compact(total))}" data-t2="${esc(sym(dc) + " " + word)}" data-t3="${esc(plur(o.n || sp.length, L("catégorie"), L("catégories")))}"><defs>
    <filter id="${u}-b" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
    <linearGradient id="${u}-w" gradientUnits="userSpaceOnUse" x1="${CX - R}" x2="${CX + R}" y1="0" y2="0"><stop offset="0" stop-color="${dk}" stop-opacity=".5"/><stop offset=".2" stop-color="${dk}" stop-opacity=".14"/><stop offset=".34" stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="${dk}" stop-opacity=".12"/><stop offset="1" stop-color="${dk}" stop-opacity=".62"/></linearGradient>
    <linearGradient id="${u}-v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${dk}" stop-opacity="0"/><stop offset="1" stop-color="${dk}" stop-opacity=".38"/></linearGradient>
    <linearGradient id="${u}-g" gradientUnits="userSpaceOnUse" x1="${CX - R * .7}" y1="${CY - RY}" x2="${CX + R * .5}" y2="${CY + RY}"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="${dk}" stop-opacity=".16"/></linearGradient></defs>
    <ellipse class="psh" cx="${CX + 6}" cy="${CY + TH + 12}" rx="${R}" ry="${RY}" filter="url(#${u}-b)"/>
    <g class="ring">${back.join("")}${sides.map(x => x[1]).join("")}${front.join("")}${tops.join("")}</g><g class="plabs">${labs.join("")}</g>
    <text x="${CX}" y="${YB}" text-anchor="middle" class="c1" id="dn-1">${compact(total)}</text><text x="${CX}" y="${YB + 17}" text-anchor="middle" class="c2" id="dn-2">${esc(sym(dc))} ${word}</text><text x="${CX}" y="${YB + 32}" text-anchor="middle" class="c2" id="dn-3">${plur(o.n || sp.length, L("catégorie"), L("catégories"))}</text></svg>`)}</div>`;
}
/* survol d'une part : sous le camembert s'affichent sa catégorie, son % et son montant ; toutes les faces de la part sont mises en avant */
function donutFocus(arc) {
  const svg = arc && arc.closest("svg"); if (!svg) return;
  const t = id => svg.querySelector("#" + id);
  svg.querySelectorAll(".arc.on").forEach(x => x.classList.remove("on"));
  if (arc.classList && arc.classList.contains("arc")) { svg.classList.add("hov"); svg.querySelectorAll(`.arc[data-k="${arc.dataset.k}"]`).forEach(x => x.classList.add("on"));
    t("dn-1").textContent = String(arc.dataset.p).replace(".", DEC) + " %"; t("dn-2").textContent = arc.dataset.n; t("dn-3").textContent = arc.dataset.v; }
  else { svg.classList.remove("hov"); t("dn-1").textContent = svg.dataset.t1; t("dn-2").textContent = svg.dataset.t2; t("dn-3").textContent = svg.dataset.t3; }
}
document.addEventListener("pointerover", e => { const a = e.target.closest && e.target.closest(".donut .arc"); if (a) donutFocus(a); });
document.addEventListener("pointerout", e => { const a = e.target.closest && e.target.closest(".donut .arc"); if (a && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".donut .arc"))) donutFocus(a.closest("svg")); });
/* col, after (facultatifs, rapports) : couleur d'une ligne ; lignes ajoutées sous une catégorie dépliée */
function rankList(sp, tot, dc, lim, col, after) {
  const top = sp.length ? sp[0][1] : 1, more = lim && sp.length > lim + 1 ? sp.length - lim : 0;
  return `<ul class="rows">${(more ? sp.slice(0, lim) : sp).map(([c, v]) => { const n = catName(c), pc = Math.round(v / tot * 100), cc = col && cat(c) ? {...cat(c), color: col(c)} : cat(c); return `<li><button type="button" class="rank" data-act="cat-detail" data-id="${esc(c)}" style="--cc:${esc(cc?.color || "var(--s1)")}" aria-label="${esc(n + ", " + pc + " %, " + say(v, dc) + L(". Voir le détail"))}">${chipHtml(cc)}<span class="rk-n">${esc(n)}</span><span class="amt">${fmt(v, dc)} <span class="chev" aria-hidden="true">›</span></span><span class="rk-b"><span class="track"><i style="width:${Math.max(2, v / top * 100)}%"></i></span><span class="pct num">${pc} %</span></span></button>${after ? after(c) : ""}</li>`; }).join("")}</ul>${more ? `<button type="button" class="btn ghost more-b" data-act="cat-all" data-v="1">${L("Afficher les")} ${more} ${L("autres catégories")}</button>` : lim === 0 && catAll && sp.length > 7 && !fsKey ? `<button type="button" class="btn ghost more-b" data-act="cat-all" data-v="0">${L("Afficher moins")}</button>` : ""}`;
}
/* des catégories choisies n'ont pas d'épargne : le résumé montre à la place la part de ce choix dans toutes les dépenses (ou tous les revenus) de la période */
function statPart(F, f) {
  const all = flowsBetween(range.from, range.to, {...F, cats: null})[statKind], v = f[statKind];
  return {v, pc: all > 0 ? Math.round(v / all * 100) : 0};
}
function vStats() {
  if (!allTx().length) return emptyStart(L("Pas encore de statistiques"), L("Dès votre première opération, vous verrez ici où part votre argent."));
  const F = statF(), dc = F.out, word = plural(dc), f = flowsBetween(range.from, range.to, F), net = f.rev - f.dep;
  const fh = statHide.size || statHideCat.size ? flowsBetween(range.from, range.to, F, new Set(statHidden(F).map(t => t.id))) : f;
  const tot = statKind === "dep" ? fh.dep : fh.rev, sp = Object.entries(fh.byTop[statKind]).sort((a, b) => b[1] - a[1]), top = sp.length ? sp[0][1] : 1;
  const conv1 = F.ids.some(id => acc(id).cur !== dc);
  let ms = []; for (let m = range.from.slice(0, 7); m <= range.to.slice(0, 7) && ms.length < 600; m = shiftMonth(m, 1)) ms.push(m);
  const cut = ms.length > 12; if (cut) ms = ms.slice(-12);
  const data = ms.map(m => flowsBetween(m + "-01" < range.from ? range.from : m + "-01", lastDay(m) > range.to ? range.to : lastDay(m), F));
  const max = niceMax(Math.max(...data.map(d => Math.max(d.rev, d.dep)))), X0 = 36, W = 300, Y0 = 12, H = fsH("months", 120), gw = W / ms.length, bw = Math.max(4, Math.min(14, gw / 2 - 3));
  const y = v => Y0 + H - v / max * H;
  const rd = rdOn("months", {n: ms.length, x: i => X0 + (i + .5) * gw, band: gw, at: i => ({t: cap1(monthName(ms[i])), r: rdFlows(data[i], dc)})});
  const svg = `<svg class="chart"${rd} viewBox="0 0 340 ${H + 38}" aria-hidden="true"><defs><linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,var(--s1) 82%,#fff)"/><stop offset="1" style="stop-color:var(--s1)"/></linearGradient><linearGradient id="gDep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,var(--s2) 82%,#fff)"/><stop offset="1" style="stop-color:var(--s2)"/></linearGradient></defs>
    ${[0, .5, 1].map(k => `<line class="grid" x1="${X0}" x2="${X0 + W}" y1="${y(max * k)}" y2="${y(max * k)}"/><text x="${X0 - 5}" y="${y(max * k) + 3}" text-anchor="end">${compact(max * k)}</text>`).join("")}
    ${data.map((d, i) => { const gx = X0 + i * gw; return `<g class="m" data-act="pick-month" data-m="${ms[i]}"><rect x="${gx}" y="${Y0 - 6}" width="${gw}" height="${H + 26}" fill="transparent"/><path d="${barPath(gx + gw / 2 - bw - 1, y(d.rev), bw, d.rev / max * H)}" fill="url(#gRev)" class="bar" style="--i:${i}"/><path d="${barPath(gx + gw / 2 + 1, y(d.dep), bw, d.dep / max * H)}" fill="url(#gDep)" class="bar" style="--i:${i}"/><text x="${gx + gw / 2}" y="${Y0 + H + 14}" text-anchor="middle">${monthName(ms[i], true)}</text></g>`; }).join("")}
  </svg>`;
  const pr = prevRange(range), pf = flowsBetween(pr.from, pr.to, F);
  const evo = (now, before, goodUp) => { if (!before) return ""; const p = Math.round((now - before) / before * 100); if (!p) return `<span class="evo">= ${L("comme avant")}</span>`;
    const good = goodUp ? p > 0 : p < 0; return `<span class="evo ${good ? "pos" : "neg"}" title="${esc(L("Par rapport à la période précédente"))}">${p > 0 ? "▲" : "▼"} ${Math.abs(p)} %<span class="sr"> ${L("par rapport à la période précédente")}</span></span>`; };
  const rate = f.rev > 0 ? Math.round(net / f.rev * 100) : null;
  const tiles = `<div class="tiles"><button type="button" class="tile tb" ${kindAt("rev")}><small>${L("Revenus")}</small><b data-count="${f.rev}" data-f="int">${fmtInt(f.rev)}<span>${esc(sym(dc))}</span></b>${evo(f.rev, pf.rev, true)}</button><button type="button" class="tile tb" ${kindAt("dep")}><small>${L("Dépenses")}</small><b data-count="${f.dep}" data-f="int">${fmtInt(f.dep)}<span>${esc(sym(dc))}</span></b>${evo(f.dep, pf.dep, false)}</button>${F.cats ? `<div class="tile"><small>${statKind === "dep" ? L("Part des dépenses") : L("Part des revenus")}</small><b>${statPart(F, f).pc}<span>%</span></b></div>` : `<div class="tile"><small>${L("Solde")}</small><b data-count="${net}" data-sign="1" data-f="int">${net < 0 ? "−" : "+"}${fmtInt(Math.abs(net))}<span>${esc(sym(dc))}</span></b>${rate !== null ? `<span class="evo ${rate >= 0 ? "pos" : "neg"}">${L("Épargne")} ${rate} %</span>` : ""}</div>`}</div>`;
  const V = [["cat", L("Catégories")], ["bal", L("Solde")], ["months", L("Par mois")], ["more", L("Analyse")]];
  let body;
  const fsS = presetLabel() + " · " + dm(range.from) + " – " + dm(range.to) + " · " + statAccLabel(F) + (F.cats ? " · " + statCatLabel() : ""), fsA = (k, t) => `data-fs="${k}" data-fs-t="${esc(t)}" data-fs-s="${esc(fsS)}"`;
  const catT = statKind === "dep" ? L("Dépenses par catégorie") : L("Revenus par catégorie");
  if (statView === "cat") body = `<div class="fsw" ${fsA("cat", catT)}><h2 class="sr">${catT}</h2>${fsKey !== "cat" ? "" : `<div class="stat-bar"><div class="seg" role="group" aria-label="${L("Dépenses ou revenus")}"><button type="button" data-act="statkind" data-v="dep" aria-pressed="${statKind === "dep"}">${L("Dépenses")}</button><button type="button" data-act="statkind" data-v="rev" aria-pressed="${statKind === "rev"}">${L("Revenus")}</button></div>
      <div class="seg icseg" role="group" aria-label="${L("Type de graphique")}"><button type="button" data-act="catview" data-v="bars" aria-pressed="${catView === "bars"}" aria-label="${esc(L("Barres"))}">${IC_BARS}</button><button type="button" data-act="catview" data-v="pie" aria-pressed="${catView === "pie"}" aria-label="${esc(L("Camembert"))}">${IC_PIE}</button></div></div>`}
    <div class="card">${!sp.length ? `<p class="empty">${statKind === "dep" ? L("Aucune dépense") : L("Aucun revenu")}${F.cats ? L(" sur cette période pour ces catégories.") : L(" sur cette période pour ces comptes.")}</p>` : (catView === "pie" ? pieChart(sp.filter(x => x[1] > 0), sp.reduce((z, x) => z + Math.max(0, x[1]), 0) || 1, dc) : "") + rankList(sp, tot, dc, fsKey === "cat" || catAll ? 0 : 6) + `<small class="hint" aria-hidden="true">${L("Touchez une catégorie pour voir ses sous-catégories et ses opérations.")}</small>`}${f.byTop[statKind] && Object.keys(f.byTop[statKind]).length ? hideBar(F, dc) : ""}</div></div>`;
  else if (statView === "bal") body = `<div class="card fsw" ${fsA("bal", balMode === "nw" && S.meta.loans.length ? L("Patrimoine net") : L("Évolution du solde"))}>${F.cats ? `<p class="hint" style="margin-top:0">${L("Le solde d'un compte tient compte de toutes ses opérations : le choix de catégories ne le change pas.")}</p>` : ""}${balanceChart(F)}</div>`;
  else if (statView === "more") body = anaView(F, f, dc);
  else body = `${F.cats ? "" : `<h2 class="sec-h">${L("Économies et pertes par mois")}</h2><div class="card fsw" ${fsA("save", L("Économies et pertes par mois"))}>${savingsChart(F, L("Économies et pertes par mois"))}</div>`}
      <h2 class="sec-h">${L("Revenus et dépenses par mois")}</h2><div class="card fsw" ${fsA("months", L("Revenus et dépenses par mois"))}><div class="legend" aria-hidden="true"><span><i style="background:var(--s1)"></i>${L("Revenus")}</span><span><i style="background:var(--s2)"></i>${L("Dépenses")}</span></div>${zoomWrap(svg, "months", L("Revenus et dépenses par mois"))}
      <details class="tbl-more"${fsKey === "months" ? " open" : ""}><summary>${L("Voir le détail en tableau")}</summary><table class="mini"><caption class="sr">${L("Revenus, dépenses et solde par mois, en ")}${esc(word)}</caption><thead><tr><th scope="col">${L("Mois")}</th><th scope="col">${L("Revenus")}</th><th scope="col">${L("Dépenses")}</th>${F.cats ? "" : `<th scope="col">${L("Solde")}</th><th scope="col">${L("Épargne")}</th>`}</tr></thead><tbody>${ms.map((m, i) => `<tr><th scope="row"><button type="button" class="linkbtn" data-act="pick-month" data-m="${m}" aria-label="${esc(monthName(m))}${L(", limiter la période à ce mois")}">${monthName(m, true)}${ms.length > 1 && m.slice(5) === "01" || i === 0 ? " " + m.slice(0, 4) : ""}</button></th><td>${NF.format(data[i].rev / 100)}</td><td>${NF.format(data[i].dep / 100)}</td>${F.cats ? "" : `<td>${NF.format((data[i].rev - data[i].dep) / 100)}</td><td class="${data[i].rev && data[i].rev >= data[i].dep ? "pos" : "neg"}">${data[i].rev ? Math.round((data[i].rev - data[i].dep) / data[i].rev * 100) + " %" : "–"}</td>`}</tr>`).join("")}</tbody></table></details>
      <small class="hint">${L("Glissez le doigt sur les barres pour lire les montants.")} ${L("Choisissez un mois pour limiter la période à ce mois.")}${cut ? L(" Seuls les 12 derniers mois de la période sont affichés.") : ""}</small></div>`;
  if (!isPro() && (statView === "bal" || statView === "months")) body = proPeek(statView === "bal" ? L("Évolution du solde") : L("Revenus et dépenses par mois"), statView === "bal" ? balanceChart(F) : svg, L("Ce graphique est calculé avec vos opérations. CozyMoney Premium l'affiche en entier.") + " " + L("La répartition par catégorie reste gratuite."), L("Voir mon graphique avec Premium"), "stats");
  const al = statAccLabel(F);
  return cols(`<div class="bar-line"><button type="button" class="period" data-act="period" aria-label="${esc(presetLabel() + L(", du ") + longDate(range.from) + L(" au ") + longDate(range.to) + L(". Changer"))}"><b>${esc(presetLabel())}</b><small>${esc(rangeShort(range.from, range.to))}</small><span aria-hidden="true">${CHEV}</span></button>
      <button type="button" class="period" data-act="stat-accs" aria-label="${esc(al + L(". Changer"))}"><b>${esc(al)}</b><small>${plur(F.ids.length, L("compte"), L("comptes"))} · ${esc(sym(dc))}</small><span aria-hidden="true">${CHEV}</span></button></div>${statCatBar()}
    <h2 class="sr">${L("Résumé de la période, en ")}${esc(word)}</h2>${statCarousel(F, f, dc, isFissa() ? fisSave(F, f, dc, rate) : tiles)}${askEntry()}`,
    `<div class="stat-v"><div class="seg wide" role="group" aria-label="${L("Vue")}">${V.map(([k, l]) => `<button type="button" data-act="statview" data-v="${k}" aria-pressed="${statView === k}">${l}</button>`).join("")}</div>${statView === "cat" ? statMore(catT, sp.length, Object.keys(f.byTop[statKind]).length && !statHide.size && !statHideCat.size) : ""}</div>
    ${body}
    ${conv1 ? `<p class="hint">${L("Montants convertis en")} ${esc(word)} ${L("au cours enregistré dans les Réglages.")}</p>` : ""}`);
}
/* Analyse : un sommaire de thèmes, chacun sur sa propre page, au lieu d'une longue page */
const ANA = () => [
  {k: "save", e: "💰", t: L("Épargne et chiffres clés"), d: L("Taux d'épargne, moyennes, prévision de fin de mois"), s: ["epargne", "cles", "tend"]},
  {k: "chg", e: "📈", t: L("Ce qui a changé"), d: L("Hausses et baisses par catégorie, dépenses cumulées"), s: ["cmp", "chg", "cumul"]},
  {k: "when", e: "📅", t: L("Quand je dépense"), d: L("Jours de la semaine, calendrier des dépenses"), s: ["wk", "cal"]},
  {k: "where", e: "📊", t: L("Où part l'argent"), d: L("Plus grosses dépenses, libellés, sous-catégories, étiquettes"), s: ["top", "lab", "subs", "tags"]},
  {k: "fixed", e: "🔁", t: L("Charges fixes et variables"), d: L("Part des opérations récurrentes dans vos dépenses"), s: ["fixe"]},
  {k: "src", e: "🏦", t: L("Comptes et revenus"), d: L("Dépenses par compte, sources de revenus"), s: ["acc", "revs"]}
];
function anaInfo(F, f, dc) {
  const v = t => conv(t.amt, acc(t.acc).cur, dc), dayN = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1;
  const addD = (d, n) => { const [y, m, x] = d.split("-").map(Number); return ymd(new Date(y, m - 1, x + n)); };
  const deps = statTx(F).filter(t => t.t === "dep" && t.date >= range.from && t.date <= range.to && F.has(acc(t.acc)));
  const len = dayN(range.from, range.to), pTo = addD(range.from, -1), pf = flowsBetween(addD(pTo, -(len - 1)), pTo, F);
  const rate = f.rev > 0 ? Math.round((f.rev - f.dep) / f.rev * 100) : null, dp = pf.dep ? Math.round((f.dep - pf.dep) / pf.dep * 100) : null;
  const wd = Array(7).fill(0); deps.forEach(t => { const [y, m, d] = t.date.split("-").map(Number); wd[(new Date(y, m - 1, d).getDay() + 6) % 7] += v(t); }); for (let i = 0; i < 7; i++) wd[i] = Math.max(0, wd[i]);
  const wtop = wd.indexOf(Math.max(...wd)), big = bigDeps(deps, dc, 1)[0];
  const fp = f.dep > 0 ? Math.max(0, Math.min(100, Math.round(deps.filter(t => t.rec).reduce((z, t) => z + v(t), 0) / f.dep * 100))) : null;
  const rv = Object.entries(f.byTop.rev).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0], net = f.rev - f.dep;
  return {
    save: F.cats ? [`${statCatLabel()} · ${statPart(F, f).pc} % ${statKind === "dep" ? L("des dépenses") : L("des revenus")}`, ""] : rate == null ? [L("Aucun revenu sur la période"), ""] : [`${L("Épargne")} ${rate} % · ${net < 0 ? "−" : "+"}${fmt(Math.abs(net), dc)}`, rate < 0 ? "neg" : "pos"],
    chg: dp == null ? [L("Rien à comparer sur la période d'avant"), ""] : [`${L("Dépenses")} ${dp > 0 ? "▲" : dp < 0 ? "▼" : "="} ${Math.abs(dp)} % ${L("par rapport à avant")}`, dp > 0 ? "neg" : dp < 0 ? "pos" : ""],
    when: f.dep ? [`${L("Jour le plus dépensier :")} ${new Intl.DateTimeFormat(LOCALE, {weekday: "long"}).format(new Date(2024, 0, 1 + wtop))}`, ""] : [L("Aucune dépense"), ""],
    where: big ? [`${big.g.length > 1 ? (big.t.note || L("Opération répartie")) : txInfo(big.t).title} · ${fmt(big.v, dc)}`, ""] : [L("Aucune dépense"), ""],
    fixed: fp != null ? [`${L("Charges fixes :")} ${fp} % ${L("des dépenses")}`, ""] : [L("Aucune dépense"), ""],
    src: rv ? [`${catName(rv[0])} · ${Math.round(rv[1] / Math.max(1, f.rev) * 100)} % ${L("des revenus")}`, ""] : [L("Aucun revenu sur la période"), ""]
  };
}
function anaView(F, f, dc) {
  const th = ANA().map(x => F.cats && x.k === "save" ? {...x, t: L("Chiffres clés"), s: x.s.filter(k => k !== "epargne")} : x), pro = isPro(), cur = pro && th.find(x => x.k === anaSel);
  if (!cur) {
    const info = pro ? anaInfo(F, f, dc) : null;
    const item = x => { const [t, cl] = info ? info[x.k] : [x.d, ""];
      return `<li><button type="button" class="menu-b" ${pro ? `data-act="ana" data-v="${x.k}"` : `data-act="pro" data-why="ana"`} aria-label="${esc(x.t + ". " + t + (pro ? "" : ". CozyMoney Premium"))}">${icChip(x.e)}<span><b>${esc(x.t)}</b><small class="${cl}">${esc(t)}</small></span><span class="chev" aria-hidden="true">${pro ? "›" : `<span class="pro-badge">Premium</span>`}</span></button></li>`; };
    return `<h2 class="sr">${L("Analyse")}</h2>
      ${pro ? "" : `<p class="hint ana-free">${L("L'analyse détaillée fait partie de CozyMoney Premium. Touchez un thème pour en savoir plus.")}</p>`}
      <ul class="card plain menu ana-menu">${th.map(item).join("")}
      <li>${pro ? `<a href="#bilan"` : `<button type="button" class="menu-b" data-act="pro" data-why="ana"`}>${icChip("📄")}<span><b>${L("Bilan imprimable")}</b><small>${L("Mois ou année, à imprimer ou enregistrer en PDF")}</small></span><span class="chev" aria-hidden="true">${pro ? "›" : `<span class="pro-badge">Premium</span>`}</span>${pro ? "</a>" : "</button>"}</li>
      <li><a href="#annee" data-act="yr-open">${icChip("🎉")}<span><b>${L("Votre année en résumé")}</b><small>${L("Une carte à partager avec vos chiffres de l'année")}</small></span><span class="chev" aria-hidden="true">›</span></a></li></ul>`;
  }
  const parts = {}, bits = insights(F, f, dc).split(/<!--s:([a-z]+)-->/); for (let i = 1; i < bits.length; i += 2) parts[bits[i]] = bits[i + 1];
  let html = cur.s.map(k => parts[k] || "").join(""); const i = th.indexOf(cur), pv = th[i - 1], nx = th[i + 1];
  html = html.replace(`<h2 class="sec-h">${cur.t}</h2>`, ""); /* pas de titre en double */
  if (cur.s.length === 1) html = html.replace(/^\s*<h2 class="sec-h">[^<]*<\/h2>/, "");
  return `<div class="ana-top"><button type="button" class="link" data-act="ana" data-v=""><span aria-hidden="true">‹</span> ${L("Tous les thèmes")}</button></div>
    <h2 class="ana-t"><span aria-hidden="true">${cur.e}</span> ${esc(cur.t)}</h2>
    <div class="ana-body">${html || `<div class="card"><p class="empty">${L("Rien à afficher sur cette période.")}</p></div>`}</div>
    <nav class="ana-nav" aria-label="${esc(L("Autres thèmes"))}">${pv ? `<button type="button" class="btn ghost" data-act="ana" data-v="${pv.k}"><span aria-hidden="true">‹</span> ${esc(pv.t)}</button>` : "<span></span>"}${nx ? `<button type="button" class="btn ghost" data-act="ana" data-v="${nx.k}">${esc(nx.t)} <span aria-hidden="true">›</span></button>` : ""}</nav>`;
}

/* ---------- comptes et réglages ---------- */
function vComptes() {
  return banner() + `<h2 class="sr">${L("Mes comptes")}</h2>
    <ul class="card rows cats accs">${accSorted().map((a, i, all) => `<li data-acc="${esc(a.id)}"><div class="cat-line"><button type="button" class="row" data-act="edit-acc" data-id="${esc(a.id)}" aria-label="${esc(a.name + L(", solde ") + say(balance(a), a.cur) + L(". Modifier"))}">${accChip(a)}<span class="t"><b>${esc(a.name)}</b></span><span class="amt">${fmt(balance(a), a.cur)}</span></button><button type="button" class="drag" data-drag="${esc(a.id)}" data-act="grip-acc" data-id="${esc(a.id)}" aria-label="${esc(L("Déplacer") + " " + a.name + ", " + L("Position") + " " + (i + 1) + " / " + all.length + ". " + L("Activez pour changer l'ordre"))}">${GRIP}</button></div></li>`).join("")}</ul>
    ${proLimit(addBtn("new-acc", L("Nouveau compte"), !S.meta.accounts.length), "＋ " + L("Nouveau compte"), "acc", S.meta.accounts.length, FREE.acc, L("compte"), L("comptes"))}
    ${overviewBlock()}
    ${S.meta.accounts.length > 1 ? `<button type="button" class="btn ghost" data-act="ban-accs">${L("Choisir les comptes du bandeau")}</button>${S.meta.accounts.length > 2 ? `<button type="button" class="btn ghost" data-act="pins">${L("Choisir les comptes de l'Accueil")}</button>` : ""}${how(`${L("Faites glisser la poignée ")}<span aria-hidden="true">⋮⋮</span>${L(" pour changer l'ordre des comptes. Les comptes en évidence sur l'Accueil restent en tête des listes.")}`)}` : ""}`;
}
function vReglages() {
  const nc = S.meta.categories.length, nr = S.meta.recurring.length, ncur = S.meta.currencies.length;
  const SC = {"s:pro": "#b8860b", "s:cur": "#1c8a6a", "s:cat": "#c2571a", "s:rec": "#2a78d6", "s:zak": "#6a4fc4", "s:tpl": "#c79100", "s:app": "#c0398a", "s:lock": "#44566c", "s:bell": "#d4572a", "s:data": "#1b7fa3", "s:move": "#3d7a2e", "s:sync": "#0e7c86", "s:tuto": "#6250d6", "🏦": "#2f6f4f"};
  const ico = k => `<span class="chip ic set-ic" style="--cc:${SC[k]}" aria-hidden="true">${svgIcon(k)}</span>`;
  const item = (h, e, t, d) => `<li><a href="#${h}">${ico(e)}<span><b>${t}</b><small>${d}</small></span><span class="chev" aria-hidden="true">›</span></a></li>`;
  const proBan = `<button type="button" class="pro-ban" data-act="pro" data-why="menu"><span class="pb-i" aria-hidden="true">${svgIcon("s:pro")}</span><span><b>${isPro() ? "CozyMoney Premium" : L("Passer à CozyMoney Premium")}</b><small>${isPro() ? L("Actif") : L("Prévisions, aucune limite, personnalisation")}</small></span><span class="chev" aria-hidden="true">›</span></button>`;
  const group = (t, rows) => `<h2 class="sec-h">${t}</h2><ul class="card plain menu">${rows.join("")}</ul>`;
  return cols(proBan + group(L("Mon argent"), [
    item("devises", "s:cur", L("Devises et cours"), `${plur(ncur, L("devise"), L("devises"))}${L(", référence : ")}${esc(L(curOf(base()).name))}`),
    item("categories", "s:cat", L("Catégories"), `${plur(nc, L("catégorie"), L("catégories"))}`),
    item("recurrentes", "s:rec", L("Opérations récurrentes"), plur(nr, L("récurrence"), L("récurrences"))),
    bankHere() ? item("banque", "🏦", L("Paiements de ma banque"), esc(bankSummary())) : "",
    item("modeles", "s:tpl", L("Modèles d'opérations"), plur(TPL().length, L("modèle"), L("modèles"))),
    item("zakat", "s:zak", L("Zakat"), (() => { const r = zakatCalc(ZK()); return r.noPrice ? L("Calculer ma zakat") : r.due ? L("À verser : ") + fmt(r.due, ZK().cur) : L("Pas de zakat due"); })())
  ]), group(L("Mes données"), [
    item("donnees", "s:data", L("Sauvegarde et import"), L("Fichier de sauvegarde, import et export CSV")),
    SYP() ? item("synchro", "s:sync", L("Synchronisation"), sySummary()) : "",
    item("transfert", "s:move", L("Changer de téléphone"), L("Transférer vos données"))
  ]) + group(L("L'appli"), [
    item("apparence", "s:app", L("Apparence"), `${L("Thème ")}${P.mode === "auto" ? L("automatique") : P.mode === "dark" ? L("sombre") : L("clair")}${L(", couleurs ")}${esc(curTheme().name)}`),
    item("verrouillage", "s:lock", L("Verrouillage"), LOCK() ? L("Code activé") + (P.lock.bio ? " · Face ID" : "") : L("Désactivé")),
    item("rappels", "s:bell", L("Rappels"), notifSummary()),
    `<li><button type="button" class="menu-b" data-act="tuto">${ico("s:tuto")}<span><b>${L("Revoir le tutoriel")}</b><small>${L("Les bases en quelques étapes")}</small></span><span class="chev" aria-hidden="true">›</span></button></li>`
  ])) + SJL;
}
function setBase(code) {
  const obj = S.meta.currencies.find(x => x.code === code); if (!obj || code === base()) return;
  const old = clone(S.meta.currencies), ob = base(), r = obj.rate; S.meta.currencies.forEach(x => x.rate = x.rate / r); obj.rate = 1; S.meta.base = code;
  touch("meta"); render(); toastUndo(L("Devise de référence : ") + L(obj.name), () => { S.meta.currencies = old; S.meta.base = ob; touch("meta"); render(); announce(L("Modification annulée")); });
}
function vDevises() {
  const b = base();
  return backLink("reglages") + `<div class="card"><label class="f"><span>${L("Devise de référence")}</span><select id="base-cur">${curOpts(b)}</select></label></div>${how(`${L("Devise de référence : ")}${esc(L(curOf(b).name))}${L(". Les cours servent à convertir les totaux et à proposer le montant reçu lors d'un virement entre devises.")}`)}
    ${fxCard()}
    <ul class="card rows">${S.meta.currencies.map(c => { const isB = c.code === b, fx = !isB && !P.fxOff && c.fix ? L("cours fixé à la main") : "", rt = "1 " + c.sym + " = " + NF4.format(c.rate) + " " + sym(b);
      return `<li><button type="button" class="row" data-act="edit-cur" data-c="${esc(c.code)}" aria-label="${esc(c.name + ", " + (isB ? L("devise de référence") : "1 " + c.name + L(" vaut ") + NF4.format(c.rate) + " " + plural(b)) + (fx ? ", " + fx : "") + L(". Modifier"))}"><span class="chip" aria-hidden="true">${esc(c.sym)}</span><span class="t"><b>${esc(c.name)}</b><small>${esc(c.code)}${isB ? L(" · devise de référence") : fx ? " · " + fx : ""}</small></span><span class="amt">${isB ? L("Référence") : esc(rt)}</span></button></li>`; }).join("")}</ul>
    ${proLimit(`<button type="button" class="btn ghost add" data-act="new-cur">＋ ${L("Nouvelle devise")}</button>`, "＋ " + L("Nouvelle devise"), "cur", S.meta.currencies.length, FREE.cur, L("devise"), L("devises"))}`;
}
const GRIP = `<svg viewBox="0 0 20 20"><circle cx="7" cy="5" r="1.6"/><circle cx="13" cy="5" r="1.6"/><circle cx="7" cy="10" r="1.6"/><circle cx="13" cy="10" r="1.6"/><circle cx="7" cy="15" r="1.6"/><circle cx="13" cy="15" r="1.6"/></svg>`;
/* catégories principales pliées dans Réglages › Catégories : dépliées au départ, puis l'état est retenu sur l'appareil (P.fold) */
const catShut = id => !!(P.fold && P.fold["cat-" + id] === false);
function catFold(ids, open) { P.fold = {...P.fold}; ids.forEach(id => { if (open) delete P.fold["cat-" + id]; else P.fold["cat-" + id] = false; }); savePrefs(); }
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>`;
/* recherche dans Réglages › Catégories : elle dure le temps de la visite (voir route()) ; le nom de la catégorie principale compte aussi pour ses sous-catégories */
let catQ = "";
const catHits = (kind, q) => cats(kind).filter(c => norm(c.name).includes(q) || (c.parent && cat(c.parent) && norm(cat(c.parent).name).includes(q)));
const catHitsSay = n => n ? plur(n, L("résultat"), L("résultats")) : L("Aucun résultat");
function vCategories() {
  return backLink("reglages") + `<div class="seg wide" role="group" aria-label="${L("Type de catégorie")}"><button type="button" data-act="catkind" data-v="dep" aria-pressed="${catKind === "dep"}">${L("Dépenses")}</button><button type="button" data-act="catkind" data-v="rev" aria-pressed="${catKind === "rev"}">${L("Revenus")}</button></div>
    ${catQ || S.meta.categories.length > 10 ? `<input type="search" id="cat-q" placeholder="${esc(L("Rechercher une catégorie"))}" aria-label="${esc(L("Rechercher une catégorie"))}" autocomplete="off" enterkeyhint="search" value="${esc(catQ)}">` : ""}
    <div id="cat-res">${catListHtml()}</div>
    <button type="button" class="btn ghost add" data-act="new-cat" data-k="${catKind}">＋ ${L("Nouvelle catégorie ")}${catKind === "dep" ? L("de dépense") : L("de revenu")}</button>
    ${cats(catKind).length > 1 ? `<button type="button" class="btn ghost add" data-act="merge-cat" data-k="${catKind}">${L("Fusionner des catégories")}</button>` : ""}
    ${how(`${P.catMan ? `${L("Faites glisser la poignée ")}<span aria-hidden="true">⋮⋮</span>${L(" pour changer l'ordre des catégories : cet ordre est repris dans les listes de choix. Ouvrez une catégorie pour changer son icône, sa couleur dans les graphiques, lui ajouter des sous-catégories ou la fusionner avec une autre.")} ${L("Les catégories favorites restent en haut de la liste.")}` : `${L("Touchez l'étoile d'une catégorie pour en faire une favorite : elle passe en haut de la liste, ici et quand vous saisissez une opération. Pour choisir l'ordre vous-même, décochez « Ordre alphabétique ».")} ${L("Ouvrez une catégorie pour changer son icône, sa couleur dans les graphiques, lui ajouter des sous-catégories ou la fusionner avec une autre.")}`} ${L("Touchez le nombre à droite d'une catégorie pour voir toutes ses opérations, et la flèche à gauche pour plier ou déplier ses sous-catégories.")}`)}`;
}
/* la liste seule : redessinée à chaque lettre, sans toucher au champ de recherche */
function catListHtml() {
  const q = norm(catQ), hits = q ? new Set(catHits(catKind, q).map(c => c.id)) : null;
  const counts = {}; allTx().forEach(t => { if (!t.cat) return; const p = topOf(t.cat); counts[t.cat] = (counts[t.cat] || 0) + 1; if (p !== t.cat) counts[p] = (counts[p] || 0) + 1; });
  const row = (c, sub) => { const n = counts[c.id] || 0, k = kids(c.id).length, info = k ? plur(k, L("sous-catégorie"), L("sous-catégories")) : "";
    return `<button type="button" class="row" data-act="edit-cat" data-id="${esc(c.id)}" aria-label="${esc((sub ? L("Sous-catégorie ") : "") + c.name + (info ? ", " + info : "") + L(". Modifier"))}">${chipHtml(c)}<span class="t"><b>${esc(c.name)}${c.fav && P.catMan && !hits ? ` <span class="fav-m">${STAR}<span class="sr">${L("Favorite")}</span></span>` : ""}</b>${info ? `<small>${esc(info)}</small>` : ""}</span></button>
      ${n ? `<button type="button" class="cat-n" data-act="cat-ops" data-id="${esc(c.id)}" aria-label="${esc(c.name + ", " + plur(n, L("opération"), L("opérations")) + ". " + L("Voir les opérations"))}"><span class="num">${n}</span><span class="chev" aria-hidden="true">›</span></button>` : ""}`; };
  const star = c => `<button type="button" class="cat-s" data-act="cat-fav" data-id="${esc(c.id)}" aria-pressed="${!!c.fav}" aria-label="${esc(L("Favorite") + " : " + c.name)}">${STAR}</button>`;
  const grip = (c, i, n) => !P.catMan ? star(c) : `<button type="button" class="drag" data-drag="${esc(c.id)}" data-act="grip" data-id="${esc(c.id)}" aria-label="${esc(L("Déplacer") + " " + c.name + ", " + L("Position") + " " + (i + 1) + " / " + n + ". " + L("Activez pour changer l'ordre"))}">${GRIP}</button>`;
  const tops = catTops(catKind), withKids = tops.filter(c => kids(c.id).length), allShut = withKids.every(c => catShut(c.id));
  const fold = c => { const o = !catShut(c.id); return `<button type="button" class="cat-f" data-act="cat-fold" data-id="${esc(c.id)}" aria-expanded="${o}" aria-label="${esc(L("Sous-catégories de ") + c.name)}">${CHEV}</button>`; };
  if (hits) { /* liste partielle : ni pliage ni poignées, car changer l'ordre n'aurait pas de sens */
    const ot = catKind === "dep" ? "rev" : "dep", no = catHits(ot, q).length;
    const li = tops.map(c => { const ks = kidsSorted(c.id).filter(k => hits.has(k.id)); return hits.has(c.id) || ks.length ? `<li data-cat="${esc(c.id)}"><div class="cat-line">${row(c)}${star(c)}</div>${ks.length ? `<ul class="sub" aria-label="${esc(L("Sous-catégories de ") + c.name)}">${ks.map(k => `<li data-cat="${esc(k.id)}"><div class="cat-line">${row(k, true)}${star(k)}</div></li>`).join("")}</ul>` : ""}</li>` : ""; }).join("");
    return `<ul class="card rows cats">${li || `<li class="empty">${L("Aucun résultat")}</li>`}</ul>
    ${no ? `<button type="button" class="btn ghost add" data-act="catkind" data-v="${ot}">${ot === "dep" ? L("Dépenses") : L("Revenus")} : ${esc(catHitsSay(no))}</button>` : ""}`;
  }
  return `${(n => n ? `<button type="button" class="btn ghost add sim-b" data-act="sim-cat" data-k="${catKind}">${esc(plur(n, L("groupe de catégories qui se ressemblent : vérifier"), L("groupes de catégories qui se ressemblent : vérifier")))}</button>` : "")(simGroups(catKind).length)}
    ${tops.length ? `<div class="cat-all"><label class="check"><input type="checkbox" id="cat-az" ${P.catMan ? "" : "checked"}><span>${L("Ordre alphabétique")}</span></label>${withKids.length ? `<button type="button" class="link" data-act="cat-fold-all" data-v="${allShut ? "open" : "shut"}">${allShut ? L("Tout déplier") : L("Tout plier")}</button>` : ""}</div>` : ""}
    <ul class="card rows cats${withKids.length ? " has-f" : ""}">${tops.length ? tops.map((c, i) => { const ks = kidsSorted(c.id); return `<li data-cat="${esc(c.id)}"><div class="cat-line">${ks.length ? fold(c) : ""}${row(c)}${grip(c, i, tops.length)}</div>${ks.length && !catShut(c.id) ? `<ul class="sub" aria-label="${esc(L("Sous-catégories de ") + c.name)}">${ks.map((k, j) => `<li data-cat="${esc(k.id)}"><div class="cat-line">${row(k, true)}${grip(k, j, ks.length)}</div></li>`).join("")}</ul>` : ""}</li>`; }).join("") : `<li class="empty">${L("Aucune catégorie.")}</li>`}</ul>`;
}
function vApparence() {
  const radio = (name, v, label, cur) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${cur === v ? "checked" : ""}><span>${label}</span></label>`, lockA = !isPro();
  return backLink("reglages") + `<form class="card" style="display:flex;flex-direction:column;gap:16px" onsubmit="return false">
    <fieldset><legend>${L("Langue")}</legend><div class="seg wide">${radio("plang", "fr", '<bdi lang="fr">Français</bdi>', LANG)}${radio("plang", "en", '<bdi lang="en">English</bdi>', LANG)}${radio("plang", "es", '<bdi lang="es">Español</bdi>', LANG)}${radio("plang", "ar", '<bdi lang="ar">العربية</bdi>', LANG)}</div>
      <small class="hint">${L("Le changement de langue recharge l'appli. Les noms que vous avez saisis (comptes, catégories, notes) ne sont pas traduits.")}</small></fieldset>
    <fieldset><legend>${L("Thème")}</legend><div class="seg wide">${radio("pmode", "auto", L("Automatique"), P.mode)}${radio("pmode", "light", L("Clair"), P.mode)}${radio("pmode", "dark", L("Sombre"), P.mode)}</div>
      <small class="hint">${L("Automatique suit le réglage de votre téléphone ou de l'application Claude.")}</small></fieldset>
    <fieldset ${lockA ? "disabled" : ""}><legend>${L("Style")}</legend><div class="seg wide seg-style">${radio("pstyle", "classic", L("Classique"), lockA ? "classic" : P.style || "classic")}${radio("pstyle", "glass", L("Verre liquide"), lockA ? "classic" : P.style || "classic")}${radio("pstyle", "fissa", L("Majorelle"), lockA ? "classic" : P.style || "classic")}${radio("pstyle", "ramadan", L("Ramadan"), lockA ? "classic" : P.style || "classic")}</div>
      <small class="hint">${L("Verre liquide : panneaux translucides et flous sur un fond coloré.")}</small><small class="hint">${L("Majorelle : fond de zellige et accueil redessiné. Ses couleurs se choisissent à part, ci-dessous.")}</small><small class="hint">${L("Ramadan : nuit étoilée, croissant et lanternes, avec ses propres couleurs.")}</small></fieldset>
    ${lockA ? `<button type="button" class="pro-lock" data-act="pro" data-why="theme"><span class="pl-t">${L("Débloquer le style et les couleurs")}</span><span class="pro-badge">Premium</span></button>` : ""}<fieldset id="accent-fs" ${lockA ? "disabled" : P.style === "ramadan" ? "hidden" : ""}><legend>${L("Couleurs")}</legend><div class="swatches">${Object.entries(THEMES).map(([k, t]) => `<label><input type="radio" name="paccent" id="paccent-${k}" value="${k}" ${(lockA ? "sapin" : accentKey()) === k ? "checked" : ""}><span class="dot" style="--c:${t.dot || t.l[0]}" aria-hidden="true"></span><span>${t.name}</span></label>`).join("")}</div></fieldset>
    <fieldset><legend>${L("Zoom")}</legend><label class="check"><input type="checkbox" id="pzoom" ${P.zoom ? "checked" : ""} aria-describedby="zoom-hint"><span>${L("Autoriser le zoom de toute la page")}</span></label>
      <small class="hint" id="zoom-hint" style="margin-top:0">${L("Désactivé, seuls les graphiques s'agrandissent (pincer, ou boutons + et −). Activez-le si vous avez besoin d'agrandir le texte. Dans l'application Claude, c'est elle qui décide du zoom de la page.")}</small></fieldset>
  </form>`;
}
/* changer de téléphone : les données passent par un fichier de sauvegarde, CozyMoney Premium par le compte Apple ou Google */
function vTransfert() {
  const step = (n, t, body) => `<li class="tr-step"><span class="tr-n" aria-hidden="true">${n}</span><div><b>${t}</b>${body}</div></li>`;
  const mail = typeof SUPPORT_MAIL === "string" && SUPPORT_MAIL ? `<a class="link" href="mailto:${esc(SUPPORT_MAIL)}?subject=${encodeURIComponent("CozyMoney Premium")}">${esc(SUPPORT_MAIL)}</a>` : `<a class="link" href="${PRO_PRIVACY}" target="_blank" rel="noopener">${L("l'adresse indiquée dans la politique de confidentialité")}</a>`;
  return backLink("reglages") + `<p class="hint" style="margin:2px 2px 10px">${L("Vos données sont enregistrées sur ce téléphone, pas sur un serveur : pour les retrouver sur un nouveau téléphone, on les emporte dans un fichier de sauvegarde.")}</p>
    <h2 class="sec-h">${L("Sur l'ancien téléphone")}</h2>
    <ol class="card plain tr-steps">
      ${step(1, L("Préparer le transfert"), `<p class="hint">${L("CozyMoney crée un fichier qui contient tout : comptes, opérations, catégories, budgets, prêts, daret, récurrences et photos des tickets.")}</p><button type="button" class="btn" data-act="transfer-prep">${L("Préparer le transfert")}</button>`)}
      ${step(2, L("Envoyer le fichier vers le nouveau téléphone"), `<p class="hint">${L("Par e-mail, par messagerie, ou en l'enregistrant dans un espace de stockage en ligne.")}${P.lastBackup ? " " + L("Dernière sauvegarde : ") + longDate(P.lastBackup) + "." : ""}</p>`)}
    </ol>
    <h2 class="sec-h">${L("Sur le nouveau téléphone")}</h2>
    <ol class="card plain tr-steps" start="3">
      ${step(3, L("Installer CozyMoney et restaurer le fichier"), `<p class="hint">${L("Ouvrez cette page sur le nouveau téléphone (Réglages › Changer de téléphone), puis choisissez le fichier reçu.")}</p>
        <p class="tr-warn" role="note">⚠️ ${L("La restauration remplace tout ce qui se trouve déjà dans CozyMoney sur ce téléphone. Faites-la avant de saisir de nouvelles opérations.")}</p>
        <label class="filebtn"><input type="file" id="backup-file" accept=".json,application/json"><span class="btn ghost">${L("Restaurer une sauvegarde (fichier .json)…")}</span></label>`)}
      ${NATIVE ? step(4, L("Retrouver CozyMoney Premium"), `<p class="hint">${PLATFORM === "android" ? L("Utilisez le même compte Google que sur l'ancien téléphone : CozyMoney Premium revient tout seul à l'ouverture. Sinon, touchez « Restaurer mes achats ».") : L("Utilisez le même identifiant Apple que sur l'ancien téléphone : CozyMoney Premium revient tout seul à l'ouverture. Sinon, touchez « Restaurer mes achats ».")}</p>
        ${isPro() ? `<p class="pro-on">✓ ${L("CozyMoney Premium est actif")}.</p>` : `<button type="button" class="btn ghost" data-act="pro-restore">${L("Restaurer mes achats")}</button>`}`) : ""}
    </ol>
    ${NATIVE ? `<h2 class="sec-h">${L("Passer à un téléphone d'une autre marque")}</h2>
    <div class="card"><p class="hint" style="margin:0">${L("Vos données passent sans problème avec le fichier de sauvegarde. L'abonnement ou l'achat à vie, lui, reste attaché au magasin d'applications où il a été payé : il ne peut pas être transféré vers un autre magasin.")} ${L("Écrivez-nous à")} ${mail} ${L("en indiquant votre ancien et votre nouveau téléphone : nous vous offrirons la période qu'il vous restait.")}</p></div>` : ""}`;
}
function vDonnees() {
  const where = demo ? L("Mode exemple : rien n'est enregistré.") : syncState === "cloud" ? L("Vos données sont enregistrées sur cet appareil et dans votre compte Claude, en privé ; elles vous suivent sur vos appareils.") : syncState === "error" ? L("La dernière sauvegarde en ligne a échoué. Vos données restent sur cet appareil ; elles seront renvoyées à la prochaine modification.") : syncState === "toolarge" ? L("Vos données sont trop volumineuses pour la sauvegarde en ligne, souvent à cause des images de catégories. Elles restent sur cet appareil.") : L("Vos données sont enregistrées sur cet appareil uniquement.");
  return backLink("reglages") + `<div class="card"><p style="margin:0;font-size:14px;color:var(--ink-2)">${where}</p></div>
    <h2 class="sec-h">${L("Sauvegarde sur l'appareil")}</h2>
    <div class="card" style="display:flex;flex-direction:column;gap:10px">
      <p style="margin:0;font-size:13px">${L("Dernière sauvegarde : ")}<b>${P.lastBackup ? longDate(P.lastBackup) : L("jamais")}</b></p>
      ${canCloud() ? `<button type="button" class="btn" data-act="cloud-backup">${L("Enregistrer dans")} ${cloudName()}…</button>` : ""}
      <button type="button" class="btn${canCloud() ? " ghost" : ""}" data-act="backup">${L("Enregistrer une sauvegarde sur l'appareil")}</button>
      <label class="check"><input type="checkbox" id="pdaily" ${P.daily ? "checked" : ""}><span><b>${L("Rappel de sauvegarde quotidienne")}</b></span></label>
      <label class="filebtn"><input type="file" id="backup-file" accept=".json,application/json"><span class="btn ghost">${L("Restaurer une sauvegarde (fichier .json)…")}</span></label>
      <a class="link" href="#transfert">${L("Vous changez de téléphone ?")}</a>
    </div>
    <h2 class="sec-h">${L("Sauvegardes automatiques")}</h2>
    <div class="card" style="display:flex;flex-direction:column;gap:8px">
      ${NATIVE ? `<label class="check"><input type="checkbox" id="pautocopy" ${P.autoCopy !== false ? "checked" : ""}><span><b>${L("Copie quotidienne dans Fichiers")}</b></span></label><p class="hint">${L("Cette copie n'est pas protégée par le code de CozyMoney : toute personne qui ouvre les fichiers du téléphone peut la lire.")}</p>${P.autoDoc ? `<p class="hint">${L("Dernière copie : ")}${longDate(P.autoDoc)}.</p>` : ""}` : ""}
      ${snaps.length ? `<ul class="rows">${snaps.slice().reverse().map(d => `<li class="row">${icChip("⏳")}<span class="t"><b>${esc(cap1(longDate(d)))}</b></span><button type="button" class="btn ghost sm" data-act="snap-restore" data-d="${d}" aria-label="${esc(L("Restaurer la copie du") + " " + longDate(d))}">${L("Restaurer")}</button></li>`).join("")}</ul>` : `<p class="empty" style="padding:8px">${L("Aucune copie pour l'instant.")}</p>`}
    </div>
    <h2 class="sec-h">${L("Importer et exporter")}</h2>
    <div class="card" style="display:flex;flex-direction:column;gap:10px">
      <label class="filebtn"><input type="file" id="csv-file" accept=".csv,text/csv,text/plain"><span class="btn">${L("Importer un fichier CSV…")}</span></label>
      <label class="filebtn"><input type="file" id="mp-file" multiple><span class="btn ghost">${L("Importer depuis Money Pro…")}</span></label>
      <button type="button" class="btn ghost" data-act="export">${L("Exporter les opérations (CSV pour Excel)")}</button>
    </div>
    ${demo ? "" : `<h2 class="sec-h">${L("Zone sensible")}</h2><button type="button" class="btn danger" data-act="reset">${L("Tout effacer")}</button>`}${backupHow()}`;
}
/* explications de « Sauvegarde et import », réunies sous « Comment ça marche ». L'avertissement sur la copie non protégée par le code reste, lui, toujours visible. */
function backupHow() {
  const p = (t, ...x) => `<b>${t}</b><br>${x.filter(Boolean).join(" ")}`;
  return how([
    p(L("Sauvegarde sur l'appareil"), L("Un fichier de sauvegarde contient tout : comptes, opérations, catégories, budgets, prêts et récurrences. Gardez-le en lieu sûr pour restaurer vos données sur un autre appareil ou après une erreur."),
      canCloud() && (IS_APPLE ? L("La première fois, choisissez « Enregistrer dans Fichiers », puis iCloud Drive, et créez un dossier CozyMoney. Les fois suivantes, l'iPhone repropose ce dossier.") : L("Choisissez l'application de stockage où garder le fichier."))),
    p(L("Rappel de sauvegarde quotidienne"), L("Chaque jour où vous ouvrez CozyMoney, l'Accueil propose d'enregistrer la sauvegarde en un geste."), !NATIVE && L("Une appli web ne peut pas l'enregistrer toute seule : votre confirmation reste nécessaire.")),
    p(L("Sauvegardes automatiques"), L("CozyMoney garde une copie de vos données par jour sur cet appareil, pendant 10 jours, en plus de la copie principale. Une mise à jour de l'appli n'efface pas vos données."),
      NATIVE && (IS_APPLE ? L("Chaque jour, CozyMoney range une sauvegarde complète dans l'app Fichiers › Sur mon iPhone › CozyMoney (14 derniers jours). Elle est aussi incluse dans la sauvegarde iCloud de l'iPhone.") : L("Chaque jour, CozyMoney range une sauvegarde complète dans le dossier Documents › CozyMoney du téléphone (14 derniers jours). Copiez-la de temps en temps sur Drive ou un ordinateur."))),
    p(L("Importer un fichier CSV…").replace("…", ""), L("Relevé bancaire, export Excel ou d'une autre appli : vous indiquerez ensuite à quoi correspond chaque colonne.")),
    p(L("Importer depuis Money Pro…").replace("…", ""), L("Dans Money Pro : Rapports › Transactions, choisissez toute la période, touchez l'entonnoir puis CSV. Si l'export contient plusieurs fichiers, sélectionnez-les tous ensemble."))
  ].join('</p><p class="hint">'));
}
