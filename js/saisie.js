"use strict";
/* ================= fenêtres de saisie ================= */
let onSubmit = null, draft = null, opener = null, moveCtx = null, catDraft = null, impCtx = null;
function openSheet(html, submit, focusSel) {
  const w = $("#wrap");
  if (tutoI >= 0) tutoClose(); /* saisie demandée par le widget pendant le tutoriel : la saisie passe devant */
  if (w.hidden) opener = focusKey(document.activeElement);
  $("#sheet").innerHTML = html; enhanceSelects($("#sheet")); w.hidden = false; $("#app").inert = true; onSubmit = submit; $("#sheet").scrollTop = 0;
  const t0 = (focusSel && $("#sheet").querySelector(focusSel)) || $("#sheet").querySelector("input:not([type=radio]):not([type=checkbox]):not([type=file]),select") || $("#sheet-title");
  const t = t0.tagName === "SELECT" && t0._pk ? t0._pk : t0;
  t.focus();
}
function closeSheet() {
  if ($("#wrap").hidden) return;
  if (typeof proRestoreSheet === "function" && proRestoreSheet()) return;
  ditStop(); $("#wrap").hidden = true; $("#sheet").innerHTML = ""; $("#app").inert = false; onSubmit = null; draft = null; moveCtx = null; catDraft = null; impCtx = null;
  const el = opener && document.querySelector(opener); (el || $("#title")).focus(); opener = null;
}
const head = t => `<h2 id="sheet-title" tabindex="-1">${t}<button type="button" data-act="close" aria-label="${L("Fermer")}">×</button></h2>`;
function err(m, fieldId) {
  const e = $("#f-err"); if (e) e.textContent = m;
  $("#sheet").querySelectorAll("[aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
  const f00 = fieldId && document.getElementById(fieldId), f0 = f00 && f00.hasAttribute("data-nopk") ? (document.getElementById(fieldId + "-btn") || $("#f-amt")) : f00, f = f0 && f0._pk ? f0._pk : f0;
  if (f) { f.setAttribute("aria-invalid", "true"); const d = (f.getAttribute("aria-describedby") || "").split(" ").filter(x => x && x !== "f-err"); d.push("f-err"); f.setAttribute("aria-describedby", d.join(" ")); f.focus(); }
  else if (e) announce(m);
}
function confirmSheet(msg, label, fn) {
  openSheet(head(L("Confirmer")) + `<p style="margin:0;color:var(--ink-2)">${esc(msg)}</p><form><div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Annuler")}</button><button type="submit" class="btn danger">${esc(label)}</button></div></form>`, () => { closeSheet(); undoSnap = clone(S); fn(); }, "#sheet-title");
}
let undoSnap = null;
function toastDel(m) {
  const snap = undoSnap; undoSnap = null; if (!snap) return toast(m);
  toastUndo(m, () => { S = snap; if (!demo) touch(...docIds()); render(); announce(L("Suppression annulée")); });
}
const accSorted = () => [...S.meta.accounts].sort((a, b) => (b.pin !== false) - (a.pin !== false));
const accOpts = (sel, list) => (list || accSorted()).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>${esc(a.name)} (${esc(sym(a.cur))})</option>`).join("");
/* devises du monde proposées à la création d'un compte ou d'une devise (nom et symbole donnés par le téléphone, dans la langue de l'appli) */
const hasCur = c => S.meta.currencies.some(x => x.code === c);
const WORLD_CUR = "MAD EUR USD GBP CHF CAD AUD NZD JPY CNY INR PKR BDT IDR MYR SGD HKD KRW THB PHP VND TRY RUB UAH PLN CZK HUF RON BGN SEK NOK DKK ISK DZD TND EGP LYD MRU SDG SAR AED QAR KWD BHD OMR JOD LBP SYP IQD YER ILS IRR XOF XAF NGN GHS KES ZAR ETB MXN BRL ARS CLP COP PEN".split(" ");
function curInfo(code) {
  let name = code, sym = code;
  try { name = new Intl.DisplayNames([LOCALE], {type: "currency"}).of(code) || code; } catch (e) {}
  try { sym = (new Intl.NumberFormat(LOCALE, {style: "currency", currency: code, currencyDisplay: "narrowSymbol"}).formatToParts(1).find(p => p.type === "currency") || {}).value || code; } catch (e) {}
  return {code, name: name.charAt(0).toUpperCase() + name.slice(1), plural: name.toLowerCase(), sym: sym.slice(0, 4)};
}
const worldOthers = () => WORLD_CUR.filter(c => !hasCur(c)).map(curInfo).sort((a, b) => a.name.localeCompare(b.name, LOCALE));
/* liste « mes devises » puis « autres devises » : en choisir une autre l'ajoute à l'enregistrement */
const curOptsAll = sel => `<optgroup label="${esc(L("Mes devises"))}">${curOpts(sel)}</optgroup><optgroup label="${esc(L("Autres devises"))}">${worldOthers().map(c => `<option value="${c.code}">${esc(c.name)} (${esc(c.code)})</option>`).join("")}</optgroup>`;
/* modifier un cours à la main coche « Garder ce cours » ; la case reste modifiable */
document.addEventListener("input", e => { if (e.target.id === "f-rate") { const k = document.getElementById("f-fix"); if (k) k.checked = true; } });
document.addEventListener("change", e => {
  if (e.target.id === "f-cur") { const w = document.getElementById("f-newrate-w"); if (w) { w.hidden = hasCur(e.target.value); if (!w.hidden) { const i = curInfo(e.target.value); document.getElementById("f-newrate-l").textContent = L("Valeur de 1") + " " + i.plural + " " + L("en") + " " + plural(base()); fxFill(e.target.value, "f-newrate"); } } }
  if (e.target.id === "f-pick" && e.target.value) { const i = curInfo(e.target.value); $("#f-code").value = i.code; $("#f-name").value = i.name; $("#f-plural").value = i.plural; $("#f-sym").value = i.sym; $("#f-rate").focus(); fxFill(i.code, "f-rate"); }
});
/* compte d'une saisie : jamais choisi d'office pour une dépense, l'utilisateur doit le choisir ; pour un revenu ou un virement, le premier de la liste */
const startAcc = kind => kind === "dep" ? "" : accSorted()[0].id;
/* liste où il faut choisir : une ligne vide (jamais proposée dans le panneau) tant que rien n'est choisi */
const accOptsTx = sel => (acc(sel) ? "" : `<option value="" hidden selected>${L("Choisir")}</option>`) + accOpts(sel);
/* après un changement de type (t0 : l'ancien) : le compte mis d'office (d.accAuto) s'efface en revenant à une dépense */
function accForType(d, t0) {
  if (d.t === "dep") { if (t0 !== "dep" && d.acc === d.accAuto) d.acc = ""; }
  else if (!acc(d.acc)) d.acc = d.accAuto = startAcc(d.t);
}
const autoTo = (s, a, b) => { const v = parseAmt(s); return v > 0 ? plain(a.cur === b.cur ? v : conv(v, a.cur, b.cur)) : ""; };
const curOpts = sel => S.meta.currencies.map(c => `<option value="${esc(c.code)}" ${c.code === sel ? "selected" : ""}>${esc(c.name)} (${esc(c.sym)})</option>`).join("");
const radios = (name, legend, opts, sel, vis) => `<fieldset class="f"><legend class="${vis ? "" : "sr"}">${legend}</legend><div class="seg">${opts.map(([k, l]) => `<label><input type="radio" name="${name}" id="f-${name}-${k}" value="${k}" ${sel === k ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></fieldset>`;
const freqSelect = (sel, withNone) => `<select id="f-rep">${withNone ? `<option value="none" ${sel === "none" ? "selected" : ""}>${L("Jamais")}</option>` : ""}${FREQS.map(([k, l]) => `<option value="${k}" ${sel === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;

/* ---------- opérations (et modèles de récurrence) ---------- */
/* catégories proposées d'un toucher : les plus utilisées (sous-catégories comprises) parmi les 200 dernières opérations du même type,
   complétées par les catégories principales. La liste reste la même tant que la fenêtre est ouverte : rien ne bouge sous le doigt.
   Une catégorie choisie ailleurs (« Toutes », modèle, note) prend la dernière place. */
const CAT_N = 7;
function usualCats(d) {
  const key = d.t + ":" + cats(d.t).length;
  if (!d.usual || d.usual.key !== key) {
    const n = {}, rank = {}, past = allTx().filter(t => t.t === d.t && cat(t.cat)).sort(txCmp).slice(0, 200);
    past.forEach((t, i) => { n[t.cat] = (n[t.cat] || 0) + 1; if (!(t.cat in rank)) rank[t.cat] = i; });
    const used = Object.keys(n).sort((a, b) => n[b] - n[a] || rank[a] - rank[b]);
    d.usual = {key, ids: [...new Set([...used, ...catTops(d.t).map(c => c.id)])].slice(0, CAT_N)};
  }
  const ids = d.usual.ids.filter(cat);
  return !cat(d.cat) || ids.includes(d.cat) ? ids : [...ids.slice(0, CAT_N - 1), d.cat];
}
function catTiles(d) {
  const c0 = cat(d.cat), auto = d.catAuto && !d.catTouched, ids = usualCats(d), foc = c0 ? d.cat : ids[0];
  return `<div class="fq" id="f-cat-box"><div class="fq-h"><span class="fl" id="f-cat-lab">${L("Catégorie")}</span>${c0 ? `<span class="fq-v" id="f-cat-v">${esc(catLabel(d.cat))}${auto ? ` <span class="cauto">${L("Proposée")}</span>` : ""}</span>` : ""}</div>
    <div class="ctiles" role="radiogroup" aria-labelledby="f-cat-lab">${ids.map(id => { const c = cat(id), on = id === d.cat;
    return `<button type="button" class="ctile" role="radio" aria-checked="${on}" data-act="cat-tile" data-id="${esc(id)}" tabindex="${id === foc ? 0 : -1}" aria-label="${esc(catLabel(id) + (on && auto ? ", " + L("proposée d'après vos opérations passées") : ""))}">${chipHtml(c)}<span class="cn">${esc(c.name)}</span></button>`; }).join("")}
    <button type="button" class="ctile all" id="f-cat-btn" data-act="cat-open" aria-haspopup="listbox" aria-label="${esc(L("Toutes les catégories"))}"><span class="chip" aria-hidden="true">•••</span><span class="cn">${L("Toutes")}</span></button></div></div>`;
}
/* comptes : un bouton par compte ; la liste cachée « f-acc » garde la valeur */
function accPills(d) {
  return `<div class="fq" id="f-acc-box"><div class="fq-h"><span class="fl" id="f-acc-lab">${L("Compte")}</span></div><select id="f-acc" hidden data-nopk aria-hidden="true" tabindex="-1">${accOptsTx(d.acc)}</select>
    <div class="apills" id="f-acc-btn" role="radiogroup" tabindex="-1" aria-labelledby="f-acc-lab">${accSorted().map((a, i) => `<button type="button" class="apill" role="radio" aria-checked="${a.id === d.acc}" tabindex="${a.id === d.acc || (!acc(d.acc) && !i) ? 0 : -1}" data-act="acc-pill" data-id="${esc(a.id)}" style="--ac:${esc(a.color || "var(--accent)")}" aria-label="${esc(a.name + ", " + L(curOf(a.cur).name))}"><span class="ad" aria-hidden="true"></span>${esc(a.name)}<small>${esc(sym(a.cur))}</small></button>`).join("")}</div></div>`;
}
/* le compte choisi reste visible dans la rangée qui défile */
function accSeen() { const b = $("#sheet .apill[aria-checked=true]"), r = b && b.parentElement; if (r) r.scrollLeft += b.getBoundingClientRect().left - r.getBoundingClientRect().left - (r.clientWidth - b.offsetWidth) / 2; }
/* date : aujourd'hui ou hier d'un toucher ; le calendrier pour le reste (la date n'y est écrite que si elle est autre, ou avec une heure) */
const dateFar = (v, tm) => !!tm || (v !== today() && v !== addDays(today(), -1));
function dateQuick(d) {
  const t0 = today(), y1 = addDays(t0, -1), p = (v, l) => `<button type="button" class="pill-btn" data-act="date-q" data-d="${v}" aria-pressed="${d.date === v}">${l}</button>`;
  return `<div class="dq${dateFar(d.date, d.time) ? " far" : ""}" role="group" aria-labelledby="f-date-lab">${p(t0, L("Aujourd'hui"))}${p(y1, L("Hier"))}${dateInput("f-date", esc(d.date), {time: d.time || ""})}</div>`;
}
function setDateField(id, v) {
  const inp = document.getElementById(id); if (!inp) return; inp.value = v;
  const sp = document.getElementById(id + "-val"); if (sp) sp.textContent = dateLbl(id, v);
  document.querySelectorAll(`[data-act="date-q"]`).forEach(b => b.setAttribute("aria-pressed", b.dataset.d === v));
  const q = inp.closest(".dq"), tm = document.getElementById(id + "-tm"); if (q) q.classList.toggle("far", dateFar(v, tm && tm.value));
}
/* prévisionnelle : une dépense simple, pas une récurrence (ses échéances se marquent déjà payées une à une) */
const canPlan = d => d.kind !== "rec" && d.t === "dep" && !d.rec && d.rep === "none";
const isPlan = d => !!d.plan && canPlan(d);
function renderTx(focusId) {
  const d = draft, isRec = d.kind === "rec", a = acc(d.acc), b = acc(d.to), vir2 = d.t === "vir" && a && b && a.id !== b.id, cross = vir2 && a.cur !== b.cur;
  /* montant reçu : égal au montant envoyé (même devise) ou converti au cours (devises différentes), tant qu'on ne l'a pas modifié */
  if (vir2 && d.autoTo !== false) d.amtToS = autoTo(d.amtS, a, b);
  const SPL = !isRec && d.split && d.t !== "vir", DIT = !isRec && !d.id;
  const PLN = isPlan(d), showRep = (isRec || !d.rec) && !SPL && !PLN, repOn = isRec || d.rep !== "none";
  const title = isRec ? (d.id ? L("Modifier la récurrence") : L("Nouvelle opération récurrente")) : d.id ? L("Modifier l'opération") : L("Nouvelle opération");
  const tplRow = !d.id && !isRec && TPL().length ? `<div class="filters scroll tpls" role="group" aria-label="${esc(L("Modèles"))}">${tplChips("tpl-use")}</div>` : "";
  const known = allTags().filter(g => !parseTags(d.tagsS).includes(g)).slice(0, 8);
  const rd = !isRec && recDateOf(d), rr = rd && recOf(d.rec);
  const moreOpen = !isRec && (SPL || PLN || (showRep && repOn) || !!parseTags(d.tagsS).length || (!!d.photo && !d.tk) || d.moreOpen);
  const repDetail = showRep && repOn ? `<div class="fgrp sub">
      ${radios("mode", L("Enregistrement des échéances"), [["manual", L("Je la marque payée")], ["auto", L("Prélèvement automatique")]], d.mode, true)}
      <small class="hint" style="margin:0">${d.mode === "auto" ? L("Chaque échéance est enregistrée d'elle-même le jour venu, comme un prélèvement.") : L("Chaque échéance apparaît dans le calendrier et sur l'Accueil ; elle n'est comptée qu'une fois marquée « Payée ».")}</small>
      ${!isRec && !d.id && d.mode !== "auto" ? `<label class="check switch"><input type="checkbox" id="f-paid" ${(d.paidNow ?? d.date <= today()) ? "checked" : ""}><span>${L("L'échéance de cette date est déjà payée")}</span></label>` : ""}
      <div class="frow"><span class="fl" id="f-end-lab">${L("Jusqu'au")}</span>${dateInput("f-end", esc(d.end), {opt: true, placeholder: L("Sans fin")})}</div>
      ${isRec && d.id ? `<label class="check switch"><input type="checkbox" id="f-pause" ${d.paused ? "checked" : ""}><span>${L("Mettre en pause")}</span></label>` : ""}
    </div>` : "";
  const repRow = `<label class="frow"><span class="fl"><span class="ricon" aria-hidden="true">↻</span>${isRec ? L("Fréquence") : L("Répéter")}</span>${freqSelect(d.rep, !isRec)}</label>`;
  const moreSub = !showRep ? L("Étiquettes, photo du ticket, répartition, modèle") : d.t === "dep" ? L("Répéter, prévisionnelle, étiquettes, photo, répartition") : L("Répéter, étiquettes, photo, modèle");
  openSheet(head(title) + `<form novalidate class="txf">${tplRow}
    ${rr ? `<div class="paid-box"><span><b>✓ ${paidW(rr)}</b> · ${L("échéance du ")}${esc(dm(rd))} (${esc(freqLabel(rr).toLowerCase())})</span><button type="button" class="btn sm ghost" data-act="rec-unpay" data-id="${esc(rr.id)}" data-d="${rd}" data-tx="${esc(d.id)}">${rr.t === "rev" ? L("Marquer non reçue") : L("Marquer impayée")}</button></div>` : ""}
    ${d.id && PLN ? `<div class="paid-box plan"><span><b>${L("Dépense prévisionnelle")}</b> · ${L("pas encore payée")}</span><button type="button" class="btn sm" data-act="plan-pay-form">${L("Marquer payée")}</button></div>` : ""}
    <fieldset class="f tsel"><legend class="sr">${L("Type d'opération")}</legend><div class="seg big">${[["dep", L("Dépense")], ["rev", L("Revenu")], ["vir", L("Virement")]].map(([k, l]) => `<label><input type="radio" name="t" id="f-t-${k}" value="${k}" ${d.t === k ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></fieldset>
    ${SPL ? splitHtml(d) : `<div class="amt-hero t-${d.t}"><label for="f-amt" class="sr">${L("Montant")}${a ? " (" + esc(L(curOf(a.cur).name)) + ")" : ""}</label><span class="sgn" aria-hidden="true">${d.t === "rev" ? "+" : d.t === "dep" ? "−" : ""}</span><input class="amount-in" type="text" inputmode="${d.calc ? "none" : "decimal"}" id="f-amt" placeholder="0,00" value="${esc(d.amtS)}" autocomplete="off" enterkeyhint="done" aria-describedby="f-amt-res"><span class="amt-cur" aria-hidden="true">${a ? esc(sym(a.cur)) : ""}</span></div>
      <p class="calc-res num" id="f-amt-res" aria-live="polite">${calcRes(d.amtS, a)}</p>
      ${d.t === "vir" ? `<p class="amt-cap">${L("Montant envoyé")}</p>` : ""}
      <div class="amt-tools"><button type="button" class="signb calc-tg" id="f-calc" data-act="calc" aria-expanded="${d.calc ? "true" : "false"}" aria-controls="f-calc-pad" aria-label="${esc(L("Calculette"))}">${CALC_ICON}</button>${!isRec && d.t !== "vir" ? `${signBtn("f-amt")}<small id="f-neg" ${/^[-−]/.test(d.amtS) ? "" : "hidden"}>${L("Montant négatif : un remboursement")}</small>` : ""}${DIT ? ditBtn(d) : ""}${d.bank || d.tk ? "" : tkBox(d)}</div>
      ${DIT ? ditBox(d) : ""}
      ${d.calc ? calcPad() : ""}${bankBox(d)}${d.bank || !d.tk ? "" : tkBox(d)}`}
    <div class="fgrp">
      ${SPL ? "" : d.t !== "vir" ? `${catTiles(d)}<select id="f-cat" hidden data-nopk aria-hidden="true" tabindex="-1">${catOptsTx(d.t, d.cat)}</select>${accPills(d)}`
      : `<label class="frow"><span class="fl">${L("Depuis")}</span><select id="f-acc" aria-label="${esc(L("Depuis le compte"))}">${accOpts(d.acc)}</select></label><label class="frow"><span class="fl">${L("Vers")}</span><select id="f-to" aria-label="${esc(L("Vers le compte"))}">${accOpts(d.to)}</select></label>
      ${vir2 ? `<label class="frow"><span class="fl">${L("Montant reçu")} (${esc(sym(b.cur))})</span><input class="fin" type="text" inputmode="decimal" id="f-amt-to" placeholder="0,00" value="${esc(d.amtToS)}" autocomplete="off" aria-describedby="rate-hint"></label>` : ""}`}
      <div class="frow"><span class="fl" id="f-date-lab">${isRec ? (d.id ? L("Prochaine échéance") : L("Première échéance")) : L("Date")}</span>${isRec ? dateInput("f-date", esc(d.date), {}) : dateQuick(d)}</div>
      <label class="frow"><span class="fl">${L("Note")}</span><input class="fin" type="text" id="f-note" maxlength="80" placeholder="${esc(L("Ajouter une note"))}" value="${esc(d.note)}" autocomplete="off" enterkeyhint="done" aria-describedby="${isRec ? "" : "f-sug"}"></label>
      ${isRec ? repRow : rr || (d.rec && recOf(d.rec)) ? `<div class="frow"><span class="fl"><span class="ricon" aria-hidden="true">↻</span>${L("Répéter")}</span><button type="button" class="fv" data-act="edit-rec" data-id="${esc(d.rec)}"><span class="fvt">${esc(freqLabel(recOf(d.rec)))}</span><span class="chev" aria-hidden="true">›</span></button></div>` : ""}
    </div>
    ${vir2 && !cross ? `<small class="hint" id="rate-hint" style="margin:-6px 4px 0">${L("Égal au montant envoyé. Modifiez-le si la banque a prélevé des frais.")}</small>` : ""}
    ${cross ? `<small class="hint" id="rate-hint" style="margin:-6px 4px 0">${L("Calculé au cours 1 ")}${esc(sym(a.cur))} = ${NF4.format(curOf(a.cur).rate / curOf(b.cur).rate)} ${esc(sym(b.cur))}${L(". Modifiez-le si votre banque a appliqué un autre cours.")}</small>` : ""}
    ${!isRec && d.t !== "vir" ? `<div class="sugs" id="f-sug" role="group" aria-label="${esc(L("Libellés déjà utilisés"))}" hidden></div>` : ""}
    ${isRec ? repDetail : ""}
    ${!isRec ? `<details class="more" id="f-more" ${moreOpen ? "open" : ""}><summary>${L("Plus d'options")}<small class="sr">${moreSub}</small></summary><div class="more-b">
      ${showRep ? `<div class="fgrp">${repRow}</div>${repDetail}` : ""}
    ${canPlan(d) ? `<label class="check switch"><input type="checkbox" id="f-plan" ${PLN ? "checked" : ""}${PLN ? ' aria-describedby="plan-hint"' : ""}><span>${L("Dépense prévisionnelle")}</span></label>
    ${PLN ? `<small class="hint" id="plan-hint" style="margin:-6px 4px 0">${L("Elle ne compte ni dans les soldes, ni dans les budgets, ni dans les statistiques tant que vous ne l'avez pas marquée « Payée ».")}</small>` : ""}` : ""}
      ${d.t !== "vir" ? (r => d.split ? r : proLock(r, L("Répartir sur plusieurs catégories ou comptes"), "split"))(`<label class="check switch"><input type="checkbox" id="f-split" ${d.split ? "checked" : ""}><span>${L("Répartir sur plusieurs catégories ou comptes")}</span></label>`) : ""}
      ${(r => (d.tagsS || "").trim() ? r : proLock(r, L("Étiquettes"), "tags"))(`<div class="f"><label for="f-tags">${L("Étiquettes")}</label><input type="text" id="f-tags" maxlength="120" placeholder="${esc(L("Facultatif, par ex. Vacances, Travaux"))}" value="${esc(d.tagsS || "")}" autocomplete="off" aria-describedby="tags-hint">
        <small class="hint" id="tags-hint" style="margin:0">${L("Séparez les étiquettes par des virgules. Elles regroupent des dépenses de catégories différentes, par exemple tout un voyage.")}</small>
        ${known.length ? `<div class="filters scroll" role="group" aria-label="${esc(L("Étiquettes existantes"))}">${known.map(g => `<button type="button" class="pill-btn" data-act="tag-add" data-v="${esc(g)}" aria-label="${esc(L("Ajouter l'étiquette") + " " + g)}">+ #${esc(g)}</button>`).join("")}</div>` : ""}</div>`)}
      ${(r => d.photo ? r : proLock(r, btnIc("📷") + " " + L("Ajouter une photo du ticket"), "photo"))(`<div class="f"><span>${L("Photo du ticket")}</span><div id="ph-box">${phBox(d)}</div></div>`)}
      ${!SPL ? `<button type="button" class="link tpl-save" id="f-tpl" data-act="tpl-save">☆ ${L("Enregistrer comme modèle")}</button>` : ""}
      ${!d.id ? `<small class="hint" style="margin:0">${L("Pour un prêt ou un emprunt, utilisez l'onglet ")}<a class="link" href="#prets">${L("Prêts")}</a>${L(" : les remboursements y sont suivis.")}</small>` : ""}
    </div></details>` : ""}
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions sticky">${d.id ? `<button type="button" class="btn danger" data-act="${isRec ? "del-rec" : "del-tx"}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, saveTx, focusId ? (focusId.startsWith("[") || focusId.startsWith(".") ? focusId : "#" + focusId) : null);
  accSeen();
  if (!isRec && d.t !== "vir" && d.note && !d.id) updateSugs();
}
/* ---- calculette de la saisie : un pavé + − × ÷ qui écrit dans le montant ; le calcul est fait à l'enregistrement (parseAmt) ---- */
const CALC_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7.5h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5v.01M8.5 18h.01M12 18h.01M15.5 18h.01"/></svg>`;
const calcRes = (s, a) => { if (!isCalc(s)) return ""; const v = parseAmt(s); return isFinite(v) ? "= " + (a ? fmt(v, a.cur) : NF.format(v / 100)) : L("Calcul impossible"); };
function calcPad() {
  const k = (v, t, lab, cl) => `<button type="button" class="ck${cl ? " " + cl : ""}" data-act="calc-k" data-k="${v}"${lab ? ` aria-label="${esc(lab)}"` : ""}>${t}</button>`;
  const ks = [k("7", "7"), k("8", "8"), k("9", "9"), k("÷", "÷", L("Divisé par"), "op"),
    k("4", "4"), k("5", "5"), k("6", "6"), k("×", "×", L("Multiplié par"), "op"),
    k("1", "1"), k("2", "2"), k("3", "3"), k("−", "−", L("Moins"), "op"),
    k(DEC, DEC, L("Virgule décimale")), k("0", "0"), k("back", "⌫", L("Effacer le dernier caractère")), k("+", "+", L("Plus"), "op"),
    k("clr", "C", L("Tout effacer"), "wide"), k("eq", "=", L("Calculer le résultat"), "wide eq")];
  return `<div class="calc" id="f-calc-pad" role="group" aria-label="${esc(L("Calculette"))}">${ks.join("")}</div>`;
}
function calcKey(key) {
  const inp = $("#f-amt"); if (!inp) return; let v = inp.value;
  if (key === "clr") v = "";
  else if (key === "back") v = v.replace(/\s+$/, "").slice(0, -1).replace(/\s+$/, "");
  else if (key === "eq") { const r = parseAmt(v); if (!isFinite(r)) { announce(L("Calcul impossible")); return; } v = plain(r); }
  else if (/^[+−×÷]$/.test(key)) { v = v.replace(/\s*[+−×÷\-*\/]\s*$/, ""); if (!v && key !== "−") return; v = v ? v + " " + key + " " : "−"; }
  else v = v + key;
  inp.value = v; inp.dispatchEvent(new Event("input", {bubbles: true}));
  if (key === "eq") { const a = acc(draft.acc), r = parseAmt(v); announce(L("Résultat : ") + (a ? say(r, a.cur) : NF.format(r / 100))); }
}
function readTx() {
  const d = draft, t0 = d.t, g = id => { const e = document.getElementById(id); return e ? e.value : undefined; };
  const t = document.querySelector('input[name="t"]:checked'); if (t) d.t = t.value;
  const md = document.querySelector('input[name="mode"]:checked'); if (md) d.mode = md.value;
  d.amtS = g("f-amt") ?? d.amtS; d.acc = g("f-acc") ?? d.acc; d.to = g("f-to") ?? d.to; d.amtToS = g("f-amt-to") ?? d.amtToS;
  d.cat = g("f-cat") ?? d.cat; d.date = g("f-date") ?? d.date; d.time = g("f-date-tm") ?? d.time; d.note = g("f-note") ?? d.note; d.tagsS = g("f-tags") ?? d.tagsS; d.rep = g("f-rep") ?? d.rep; d.end = g("f-end") ?? d.end;
  const rp = document.getElementById("f-repeat"); if (rp) { if (!rp.checked) { if (d.rep !== "none") d.lastRep = d.rep; d.rep = "none"; } else if (d.rep === "none") d.rep = d.lastRep || "m1"; }
  const p = document.getElementById("f-pause"); if (p) d.paused = p.checked;
  const pd = document.getElementById("f-paid"); if (pd) d.paidNow = pd.checked;
  d.ditS = g("f-dit") ?? d.ditS;
  const pn = document.getElementById("f-plan"); if (pn) d.plan = pn.checked;
  const mo = document.getElementById("f-more"); if (mo) d.moreOpen = mo.open;
  accForType(d, t0);
  if (d.t === "vir" && (!d.to || d.to === d.acc)) d.to = (S.meta.accounts.find(a => a.id !== d.acc) || {}).id || "";
  if (d.t !== "vir" && !cats(d.t).some(c => c.id === d.cat)) { d.cat = ""; d.catAuto = d.catTouched = false; }
  if (d.parts && document.getElementById("p-amt-0")) d.parts.forEach((pt, i) => { pt.amtS = g("p-amt-" + i) ?? pt.amtS; pt.cat = g("p-cat-" + i) ?? pt.cat; pt.acc = g("p-acc-" + i) ?? pt.acc; pt.pn = g("p-note-" + i) ?? pt.pn; });
  const sp = document.getElementById("f-split");
  if (sp && sp.checked && !d.split) { d.split = true; if (!d.parts || !d.parts.length) d.parts = [{amtS: d.amtS, cat: d.cat, acc: d.acc}]; }
  else if (sp && !sp.checked && d.split) { d.split = false; const p0 = d.parts[0]; d.amtS = p0.amtS; d.cat = p0.cat; d.acc = p0.acc; }
  if (d.parts && d.t !== "vir") d.parts.forEach(pt => { if (!cats(d.t).some(c => c.id === pt.cat)) pt.cat = ""; });
}
function openTx(t, kind) {
  if (t && t.t === "pret" && t.dar) { darSel = t.dar; location.hash = "daret"; return; }
  if (t && t.t === "pret") { const l = loan(t.loan); if (l) return openMove(l, t.mv, t); }
  if (!S.meta.accounts.length) { toast(L("Créez d'abord un compte dans l'onglet Comptes.")); return; }
  draft = t ? {...t, kind: "tx", amtS: plain(t.amt), amtToS: t.amtTo != null ? plain(t.amtTo) : "", autoTo: t.amtTo != null ? false : undefined, rep: "none", mode: "manual", end: "", tagsS: tagsOf(t).join(", "), catTouched: true}
    : {kind: "tx", t: kind || "dep", amtS: "", acc: startAcc(kind || "dep"), accAuto: startAcc(kind || "dep"), to: "", cat: "", date: today(), time: "", note: "", amtToS: "", rep: "none", mode: "manual", end: "", tagsS: ""};
  draft.photo = null; draft.photoOld = null; draft.phKey = "";
  if (t && t.ph) { const k = phKeyOf(t); draft.phKey = k; if (PHOTOS[k]) draft.photo = draft.photoOld = PHOTOS[k];
    else IDB.get("ph-" + k).then(v => { if (v && draft && draft.phKey === k && !draft.photo) { PHOTOS[k] = v; draft.photo = draft.photoOld = v; const b = $("#ph-box"); if (b) b.innerHTML = phBox(draft); } }); }
  if (t && t.grp) { const g = keptTx().filter(x => x.grp === t.grp); if (g.length > 1) { draft.split = true; draft.parts = g.map(x => ({amtS: plain(x.amt), cat: x.cat, acc: x.acc, pn: x.pn || ""})); } }
  draft.calc = !!P.calc; draft.ditOn = !!P.dit; renderTx();
}
function openRec(r) {
  if (!S.meta.accounts.length) { toast(L("Créez d'abord un compte dans l'onglet Comptes.")); return; }
  draft = r ? {kind: "rec", id: r.id, t: r.t, amtS: plain(r.amt), acc: r.acc, to: r.to || "", cat: r.cat, date: nextOcc(r) || occ(r, r.k), note: r.note, amtToS: r.amtTo != null ? plain(r.amtTo) : "", autoTo: r.amtTo != null ? false : undefined, rep: freqKey(r), mode: r.mode, end: r.end || "", paused: !!r.paused, tagsS: tagsOf(r).join(", "), catTouched: true}
    : {kind: "rec", t: "dep", amtS: "", acc: (tab === "recurrentes" && recAcc) || "", to: "", cat: "", date: today(), note: "", amtToS: "", rep: "m1", mode: "manual", end: "", tagsS: ""};
  draft.calc = !!P.calc; renderTx();
}
function removeTx(id) { flowsDirty(); for (const m of Object.keys(S.months)) { const i = S.months[m].items.findIndex(x => x.id === id); if (i >= 0) { S.months[m].items.splice(i, 1); return m; } } return null; }
function putTx(t, oldId) { flowsDirty();
  const ids = new Set(), old = oldId ? removeTx(oldId) : null; if (old) ids.add("tx-" + old);
  const ym = t.date.slice(0, 7); (S.months[ym] = S.months[ym] || {items: [], updatedAt: 0}).items.push(t); ids.add("tx-" + ym);
  return [...ids];
}
function saveTx() {
  if (ditPending()) return ditApply();
  readTx(); if (draft.kind !== "rec" && draft.split && draft.t !== "vir") return saveSplit(draft);
  const d = draft, isRec = d.kind === "rec", a = acc(d.acc), b = acc(d.to), amt = parseAmt(d.amtS);
  if (!(amt > 0) && !(amt < 0 && !isRec && d.t !== "vir")) return err(L("Saisissez un montant supérieur à zéro, par exemple 125,50."), "f-amt");
  if (needCat(d.t, d.cat)) return err(L("Choisissez une catégorie."), "f-cat");
  if (!a) return err(L("Choisissez un compte."), "f-acc");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return err(L("Choisissez une date."), "f-date");
  const base0 = {t: d.t, amt, acc: d.acc, cat: "", note: d.note.trim()}, tg = parseTags(d.tagsS); if (tg.length) base0.tags = tg;
  if (isPlan(d)) base0.plan = 1;
  const hm = !isRec && okHM(d.time) ? {time: d.time} : {};
  const bud0 = budSnap(d.date.slice(0, 7));
  if (d.t === "vir") {
    if (!b || b.id === a.id) return err(L("Choisissez deux comptes différents pour le virement."), "f-to");
    base0.to = b.id;
    const r = d.amtToS.trim() ? parseAmt(d.amtToS) : a.cur === b.cur ? amt : NaN;
    if (!(r > 0)) return err(a.cur !== b.cur ? L("Indiquez le montant reçu en ") + sym(b.cur) + L(" : les deux comptes n'ont pas la même devise.") : L("Le montant reçu doit être supérieur à zéro."), "f-amt-to");
    if (a.cur !== b.cur || r !== amt) base0.amtTo = r; /* même devise et même montant : rien à garder en plus */
  } else base0.cat = d.cat;
  const repOn = isRec || d.rep !== "none";
  if (repOn && d.end && d.end < d.date) return err(L("La dernière échéance doit être après la première."), "f-end");
  const mkRec = (id, start, k) => ({id, ...base0, unit: d.rep[0], every: +d.rep.slice(1), start, end: d.end || "", k, mode: d.mode, paused: !!d.paused});
  if (isRec) {
    const r = mkRec(d.id || "rc-" + uid(), d.date, 0);
    if (d.id) { const i = S.meta.recurring.findIndex(x => x.id === d.id), o = S.meta.recurring[i]; if (o.skip) r.skip = o.skip; if (o.open) r.open = o.open; S.meta.recurring[i] = r; } else S.meta.recurring.push(r);
    recAdvance(r);
    touch("meta"); closeSheet(); const n = runAuto(true); render();
    return toast((d.id ? L("Récurrence modifiée") : L("Récurrence créée")) + (n ? ". " + plur(n, L("échéance ajoutée"), L("échéances ajoutées")) : ""));
  }
  const ids = [], ph = d.photo ? {ph: 1} : {}; let sid;
  /* opération répartie ramenée à une seule ligne (case « Répartir » décochée, ou passage en virement) :
     les autres lignes du groupe sont retirées, sinon elles resteraient comptées en plus */
  if (d.id && d.grp) keptTx().filter(t => t.grp === d.grp && t.id !== d.id).map(t => t.id).forEach(id => { const m = removeTx(id); if (m) ids.push("tx-" + m); });
  if (d.id && repOn && !d.rec) {
    const r = mkRec("rc-" + uid(), d.date, 1); S.meta.recurring.push(r);
    sid = d.id; ids.push("meta", ...putTx({...base0, ...ph, ...hm, id: d.id, date: d.date, rec: r.id}, d.id));
  }
  else if (d.id) { const t = {...base0, ...ph, ...hm, id: d.id, date: d.date}; if (d.rec) t.rec = d.rec; if (d.goal && d.t === "vir") t.goal = d.goal; sid = d.id; ids.push(...putTx(t, d.id)); }
  else if (repOn) {
    const paid = d.paidNow ?? (d.date <= today()), r = mkRec("rc-" + uid(), d.date, paid ? 1 : 0); S.meta.recurring.push(r);
    if (paid) { const t = {...recTx(r, d.date), ...ph, ...hm}; sid = t.id; ids.push("meta", ...putTx(t)); } else ids.push("meta");
  } else { sid = uid(); ids.push(...putTx({...base0, ...ph, ...hm, id: sid, date: d.date})); }
  if (sid) phSave(d, sid);
  bankDone(d);
  touch(...ids); closeSheet(); month = d.date.slice(0, 7); showInOps(d.date); const n = repOn ? runAuto(true) : 0; render();
  const ba = budAlert(bud0, d.date.slice(0, 7));
  if (repOn && !sid) return toast(Lf("Récurrence créée : l'échéance du {n} est à marquer « Payée » le moment venu.", {n: longDate(d.date)}));
  if (base0.plan && !d.id) return toast(L("Dépense prévisionnelle ajoutée : marquez-la « Payée » le moment venu."));
  /* datée dans le futur : elle est payée, donc déjà dans le solde ; on le dit, car une dépense pas encore payée se note « prévisionnelle » */
  const fut = d.date > today() && !base0.plan ? " " + L("Elle compte déjà dans le solde.") : "";
  toast((d.id && !repOn ? L("Opération modifiée") : repOn ? L("Opération ajoutée et répétée ") + freqLabel({unit: d.rep[0], every: +d.rep.slice(1)}).toLowerCase() + (n ? ". " + plur(n, L("échéance passée ajoutée"), L("échéances passées ajoutées")) : "") : L("Opération ajoutée")) + fut + ba);
}

/* ---------- prêts ---------- */
function openNewLoan() {
  if (!S.meta.accounts.length) return toast(L("Créez d'abord un compte dans l'onglet Comptes."));
  openSheet(head(L("Nouveau prêt ou emprunt")) + `<form novalidate>
    ${radios("k", L("Type"), [["lent", L("J'ai prêté")], ["borrowed", L("J'ai emprunté")]], "lent")}
    <label class="f"><span>${L("Personne ou organisme")}</span><input type="text" id="f-person" maxlength="40" autocomplete="off" placeholder="${L("Par exemple : Youssef, banque")}"></label>
    <label class="f"><span>${L("Montant")}</span><input class="amount-in" type="text" inputmode="decimal" id="f-amt" placeholder="0,00" autocomplete="off"></label>
    <label class="f"><span id="f-acc-lab">${L("Compte d'où sort l'argent")}</span><select id="f-acc">${accOpts(accSorted()[0].id)}</select></label>
    <div class="f2"><div class="f"><span id="f-date-lab">${L("Date")}</span>${dateInput("f-date", today(), {})}</div>
    <div class="f"><span id="f-due-lab">${L("Échéance (facultative)")}</span>${dateInput("f-due", "", {opt: true})}</div></div>
    <label class="f"><span>${L("Note")}</span><input type="text" id="f-note" maxlength="80" placeholder="${L("Facultatif")}"></label>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const kind = document.querySelector('input[name="k"]:checked').value, person = $("#f-person").value.trim(), amt = parseAmt($("#f-amt").value), a = acc($("#f-acc").value), date = $("#f-date").value;
    if (!person) return err(L("Indiquez à qui vous avez prêté ou auprès de qui vous avez emprunté."), "f-person");
    if (!(amt > 0)) return err(L("Saisissez un montant supérieur à zéro."), "f-amt");
    if (!a) return err(L("Choisissez un compte."), "f-acc");
    if (!date) return err(L("Choisissez une date."), "f-date");
    const l = {id: "l-" + uid(), kind, person, cur: a.cur, due: $("#f-due").value || "", note: $("#f-note").value.trim()};
    S.meta.loans.push(l);
    touch("meta", ...putTx({id: uid(), t: "pret", loan: l.id, mv: "base", dir: kind === "lent" ? "out" : "in", amt, acc: a.id, cat: "", date, note: ""}));
    closeSheet(); loanFilter = "open"; if (tab !== "prets") location.hash = "prets"; else render();
    toast(kind === "lent" ? Lf("Prêt à {n} enregistré", {n: person}) : Lf("Emprunt auprès de {n} enregistré", {n: person}));
  }, "#f-person");
}
function openLoanDetail(id) {
  const l = loan(id); if (!l) return;
  const s = loanState(l), lent = l.kind === "lent", items = s.items.slice().sort((a, b) => b.date.localeCompare(a.date));
  openSheet(head(esc(l.person)) + `<p style="margin:0;color:var(--ink-2)">${lent ? L("Vous avez prêté de l'argent") : L("Vous avez emprunté de l'argent")}${l.note ? " · " + esc(l.note) : ""}</p>
    <div class="card"><dl class="kv">
      <div><dt>${lent ? L("Montant prêté") : L("Montant emprunté")}</dt><dd>${fmt(s.principal, l.cur)}</dd></div>
      <div><dt>${L("Déjà remboursé")}</dt><dd>${fmt(s.repaid, l.cur)}</dd></div>
      <div class="strong"><dt>${L("Reste à rembourser")}</dt><dd>${fmt(Math.max(0, s.rest), l.cur)}</dd></div>
      ${l.due ? `<div><dt>${L("Échéance")}</dt><dd>${longDate(l.due)}${!s.done && l.due < today() ? L(" (en retard)") : ""}</dd></div>` : ""}</dl>
      <div class="track" style="margin-top:10px" aria-hidden="true"><i style="width:${s.principal ? Math.min(100, s.repaid / s.principal * 100) : 0}%;background:var(--accent)"></i></div></div>
    <div class="actions">${s.done ? "" : `<button type="button" class="btn" data-act="move" data-id="${esc(l.id)}" data-mv="remb">${lent ? L("Enregistrer un remboursement reçu") : L("Enregistrer un remboursement")}</button>`}
      <button type="button" class="btn ghost" data-act="move" data-id="${esc(l.id)}" data-mv="base">${lent ? L("Prêter un montant de plus") : L("Emprunter un montant de plus")}</button></div>
    <h3 class="day" style="padding-top:2px"><span>${L("Historique")}</span></h3>
    <div class="card"><ul class="rows">${items.map(t => txRow(t, true)).join("")}</ul></div>
    ${s.off.length ? `<h3 class="day" style="padding-top:2px"><span>${L("Remboursements annulés")}</span></h3>
    <div class="card"><ul class="rows">${s.off.slice().sort((a, b) => b.date.localeCompare(a.date)).map(t => `<li class="off-row"><span class="t"><b><s>${fmt(t.amt, l.cur)}</s></b><small>${dm(t.date)}${t.note ? " · " + esc(t.note) : ""} · ${L("ne compte plus")}</small></span><button type="button" class="btn sm ghost" data-act="move-on" data-id="${esc(t.id)}" aria-label="${esc(L("Rétablir") + " : " + say(t.amt, l.cur) + ", " + longDate(t.date))}">${L("Rétablir")}</button></li>`).join("")}</ul></div>` : ""}
    <button type="button" class="btn ghost" data-act="edit-loan" data-id="${esc(l.id)}">${L("Modifier ou supprimer ")}${lent ? L("ce prêt") : L("cet emprunt")}</button>`, null, "#sheet-title");
}
function openMove(l, mv, t) {
  const lent = l.kind === "lent", s = loanState(l), accs = S.meta.accounts.filter(a => a.cur === l.cur);
  if (!accs.length) return toast(`${Lf("Aucun compte en {n}. Créez-en un dans l'onglet Comptes.", {n: plural(l.cur)})}`);
  const dir = (mv === "base") === lent ? "out" : "in";
  const title = mv === "remb" ? (lent ? L("Remboursement reçu de ") : L("Remboursement à ")) + l.person : (lent ? L("Nouveau prêt à ") : L("Nouvel emprunt auprès de ")) + l.person;
  const restBefore = s.rest + (t && t.mv === "remb" ? t.amt : 0);
  moveCtx = {l, mv, t, dir};
  const pre = t ? plain(t.amt) : (mv === "remb" && s.rest > 0 ? plain(s.rest) : "");
  openSheet(head(esc(title)) + `<form novalidate>
    ${mv === "remb" ? `<p class="hint" id="rest-hint">${L("Reste à rembourser : ")}${fmt(Math.max(0, restBefore), l.cur)}${L(". Le montant est prérempli avec ce reste ; modifiez-le pour un remboursement partiel.")}</p>` : ""}
    <label class="f"><span>${L("Montant en ")}${esc(sym(l.cur))}</span><input class="amount-in" type="text" inputmode="decimal" id="f-amt" placeholder="0,00" value="${pre}" autocomplete="off" ${mv === "remb" ? `aria-describedby="rest-hint"` : ""}></label>
    <label class="f"><span>${dir === "out" ? L("Payé depuis le compte") : L("Reçu sur le compte")}</span><select id="f-acc">${accOpts(t ? t.acc : accs[0].id, accs)}</select></label>
    <div class="f2"><div class="f"><span id="f-date-lab">${L("Date")}</span>${dateInput("f-date", t ? t.date : today(), {})}</div>
    <label class="f"><span>${L("Note")}</span><input type="text" id="f-note" maxlength="80" placeholder="${L("Facultatif")}" value="${esc(t ? t.note : "")}"></label></div>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions">${t ? `<button type="button" class="btn danger" data-act="del-move">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div>
    ${t && mv === "remb" ? `<button type="button" class="btn ghost" data-act="move-off">${L("Annuler ce remboursement (sans le supprimer)")}</button><small class="hint" style="margin:0">${L("Il ne comptera plus, mais restera dans l'historique du prêt, où vous pourrez le rétablir.")}</small>` : ""}</form>`, () => {
    const amt = parseAmt($("#f-amt").value), date = $("#f-date").value;
    if (!(amt > 0)) return err(L("Saisissez un montant supérieur à zéro."), "f-amt");
    if (!date) return err(L("Choisissez une date."), "f-date");
    const old = t ? t.amt : 0, principal = s.principal - (t && t.mv === "base" ? old : 0) + (mv === "base" ? amt : 0), repaid = s.repaid - (t && t.mv === "remb" ? old : 0) + (mv === "remb" ? amt : 0);
    if (repaid > principal) return err(mv === "remb" ? `${L("Ce remboursement dépasse le reste dû (")}${fmt(Math.max(0, restBefore), l.cur)}).` : L("Le montant total ne peut pas être inférieur à ce qui a déjà été remboursé."), "f-amt");
    touch(...putTx({id: t ? t.id : uid(), t: "pret", loan: l.id, mv, dir, amt, acc: $("#f-acc").value, cat: "", date, note: $("#f-note").value.trim()}, t && t.id));
    closeSheet(); render();
    const ns = loanState(l);
    toast(ns.done ? (lent ? Lf("{n} vous a tout remboursé", {n: l.person}) : Lf("Emprunt auprès de {n} entièrement remboursé", {n: l.person})) : Lf("Enregistré. Reste {n} à rembourser", {n: say(ns.rest, l.cur)}));
  }, "#f-amt");
}
/* rembourser depuis le solde d'une personne : le montant est réparti sur ses prêts (ou emprunts) en cours, du plus ancien au plus récent */
function openSettle(key, c) {
  const p = loanPeople().find(x => x.key === key); if (!p) return;
  const lentT = p.lent[c] || 0, borT = p.bor[c] || 0, net = lentT - borT, even = net === 0, dom = net >= 0 ? "lent" : "borrowed", domT = dom === "lent" ? lentT : borT, oppT = dom === "lent" ? borT : lentT;
  const accs = S.meta.accounts.filter(a => a.cur === c);
  if (!accs.length) return toast(`${Lf("Aucun compte en {n}. Créez-en un dans l'onglet Comptes.", {n: plural(c)})}`);
  const title = even ? L("Compenser avec ") + p.name : dom === "lent" ? L("Remboursement reçu de ") + p.name : L("Remboursement à ") + p.name;
  const hint = even ? `${L("Vous vous devez la même somme :")} ${fmt(lentT, c)}. ${L("Les prêts et emprunts en cours avec cette personne seront marqués remboursés, sans changer le solde de votre compte.")}`
    : `${dom === "lent" ? L("Solde : cette personne vous doit") : L("Solde : vous devez à cette personne")} ${fmt(Math.abs(net), c)}.${oppT ? " " + L("Si vous réglez tout le solde, le prêt et l'emprunt se compensent et sont tous marqués remboursés.") : ""} ${L("Le montant est réparti sur les prêts en cours, du plus ancien au plus récent.")}`;
  openSheet(head(esc(title)) + `<form novalidate><p class="hint" id="rest-hint">${hint}</p>
    ${even ? "" : `<label class="f"><span>${L("Montant en ")}${esc(sym(c))}</span><input class="amount-in" type="text" inputmode="decimal" id="f-amt" placeholder="0,00" value="${plain(Math.abs(net))}" autocomplete="off" aria-describedby="rest-hint"></label>`}
    <label class="f"><span>${even ? L("Compte") : dom === "lent" ? L("Reçu sur le compte") : L("Payé depuis le compte")}</span><select id="f-acc">${accOpts(accs[0].id, accs)}</select></label>
    <div class="f"><span id="f-date-lab">${L("Date")}</span>${dateInput("f-date", today(), {})}</div>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="submit" class="btn">${even ? L("Compenser") : L("Enregistrer")}</button></div></form>`, () => {
    const amt = even ? 0 : parseAmt($("#f-amt").value), date = $("#f-date").value, a = $("#f-acc").value;
    if (!even && !(amt > 0)) return err(L("Saisissez un montant supérieur à zéro."), "f-amt");
    if (!date) return err(L("Choisissez une date."), "f-date");
    if (!even && amt > domT) return err(`${L("Ce remboursement dépasse le reste dû (")}${fmt(domT, c)}).`, "f-amt");
    const ids = [], apply = (kind, left) => { /* du plus ancien au plus récent */
      const ls = S.meta.loans.filter(l => l.kind === kind && l.cur === c && norm(l.person) === key).map(l => ({l, s: loanState(l)})).filter(x => x.s.rest > 0)
        .sort((x, y) => (x.s.items.map(t => t.date).sort()[0] || "").localeCompare(y.s.items.map(t => t.date).sort()[0] || ""));
      for (const {l, s} of ls) { if (left <= 0) break; const v = Math.min(s.rest, left); left -= v;
        ids.push(...putTx({id: uid(), t: "pret", loan: l.id, mv: "remb", dir: kind === "lent" ? "in" : "out", amt: v, acc: a, cat: "", date, note: ""})); } };
    const all = even || (oppT > 0 && amt === Math.abs(net));
    apply(dom, all ? domT : amt); if (all && oppT) apply(dom === "lent" ? "borrowed" : "lent", oppT);
    touch(...new Set(ids)); closeSheet(); render();
    const left = loanPeople().find(x => x.key === key), nv = left ? left.net[c] || 0 : 0, open = left && ((left.lent[c] || 0) || (left.bor[c] || 0));
    toast(!open ? L("Tout est réglé avec ") + p.name : Lf("Enregistré. Reste {n} à rembourser", {n: say(Math.abs(nv), c)}));
  }, even ? "#f-acc" : "#f-amt");
}
/* détail d'une personne : tous ses prêts et emprunts (en cours et remboursés), totaux par devise et historique des mouvements */
function openPersonDetail(key) {
  const ls = S.meta.loans.filter(l => norm(l.person) === key); if (!ls.length) return;
  const name = ls[0].person, by = {};
  for (const l of ls) { const s = loanState(l), m = by[l.cur] || (by[l.cur] = {lent: 0, lentBack: 0, bor: 0, borBack: 0}), lent = l.kind === "lent";
    m[lent ? "lent" : "bor"] += s.principal; m[lent ? "lentBack" : "borBack"] += s.repaid; }
  const items = ls.flatMap(l => loanState(l).items).sort((a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || ""));
  const open = ls.filter(l => !loanState(l).done), done = ls.filter(l => loanState(l).done);
  const card = ([c, m]) => { const net = (m.lent - m.lentBack) - (m.bor - m.borBack);
    return `<div class="card"><dl class="kv">
      ${m.lent ? `<div><dt>${L("Montant prêté")}</dt><dd>${fmt(m.lent, c)}</dd></div><div><dt>${L("Remboursements reçus")}</dt><dd>${fmt(m.lentBack, c)}</dd></div>` : ""}
      ${m.bor ? `<div><dt>${L("Montant emprunté")}</dt><dd>${fmt(m.bor, c)}</dd></div><div><dt>${L("Remboursements versés")}</dt><dd>${fmt(m.borBack, c)}</dd></div>` : ""}
      <div class="strong"><dt>${net > 0 ? L("Solde : cette personne vous doit") : net < 0 ? L("Solde : vous devez à cette personne") : cap1(L("vous êtes quittes"))}</dt><dd>${fmt(Math.abs(net), c)}</dd></div></dl>
      ${open.some(l => l.cur === c) ? `<div class="actions" style="margin-top:12px"><button type="button" class="btn" data-act="settle" data-p="${esc(key)}" data-c="${c}">${net > 0 ? L("Remboursement reçu") : net < 0 ? L("Rembourser") : L("Compenser")}</button></div>` : ""}</div>`; };
  const sec = (t, arr) => arr.length ? `<h3 class="day" style="padding-top:2px"><span>${t}</span></h3><ul class="card rows">${arr.map(l => loanRow(l, true)).join("")}</ul>` : "";
  openSheet(head(esc(name)) + Object.entries(by).map(card).join("")
    + sec(L("En cours"), open) + sec(L("Remboursés"), done)
    + `<h3 class="day" style="padding-top:2px"><span>${L("Historique")}</span></h3><div class="card"><ul class="rows">${items.map(t => txRow(t, true)).join("")}</ul></div>`, null, "#sheet-title");
}
function openLoanEdit(l) {
  openSheet(head(l.kind === "lent" ? L("Modifier le prêt") : L("Modifier l'emprunt")) + `<form novalidate>
    <label class="f"><span>${L("Personne ou organisme")}</span><input type="text" id="f-person" maxlength="40" value="${esc(l.person)}"></label>
    <div class="f"><span id="f-due-lab">${L("Échéance (facultative)")}</span>${dateInput("f-due", esc(l.due), {opt: true})}</div>
    <label class="f"><span>${L("Note")}</span><input type="text" id="f-note" maxlength="80" value="${esc(l.note)}"></label>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="button" class="btn danger" data-act="del-loan" data-id="${esc(l.id)}">${L("Supprimer")}</button><button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const p = $("#f-person").value.trim(); if (!p) return err(L("Indiquez un nom."), "f-person");
    l.person = p; l.due = $("#f-due").value || ""; l.note = $("#f-note").value.trim(); touch("meta"); closeSheet(); render(); toast(L("Modifications enregistrées"));
  });
}

/* ---------- comptes, budgets, devises ---------- */
/* Premier lancement : la devise et ce qu'on a aujourd'hui, rien d'autre. Rien n'est créé avant « Commencer ». */
function openStart() {
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; } })();
  const guess = /^Europe\/(Paris|Brussels|Madrid|Rome|Berlin|Amsterdam|Luxembourg|Lisbon|Dublin|Vienna|Helsinki|Athens|Monaco)$/.test(tz) ? "EUR" : "MAD";
  const cs = WORLD_CUR.map(c => { const d = DEF_CURS.find(x => x.code === c); return d ? {...curInfo(c), name: L(d.name), sym: d.sym} : curInfo(c); });
  const top = cs.filter(c => c.code === "MAD" || c.code === "EUR"), rest = cs.filter(c => !top.includes(c)).sort((a, b) => a.name.localeCompare(b.name, LOCALE));
  const field = (id, t) => `<label class="f"><span>${t}</span><input type="text" inputmode="decimal" id="${id}" placeholder="0,00" autocomplete="off"></label>`;
  /* appli installée : proposer les rappels dès le départ (iOS ne montre sa demande d'autorisation qu'une fois) */
  const askNotif = NATIVE && !!NP("LocalNotifications") && !P.notif;
  openSheet(head(L("Combien avez-vous aujourd'hui ?")) + `<form novalidate>
    <p class="hint" style="margin:0">${L("Un montant approximatif suffit. Vous pourrez tout changer plus tard.")}</p>
    <label class="f"><span>${L("Ma devise")}</span><select id="st-cur">${[...top, ...rest].map(c => `<option value="${c.code}" ${c.code === guess ? "selected" : ""}>${esc(c.name)} (${esc(c.sym)})</option>`).join("")}</select></label>
    <div class="f2">${field("st-cash", L("Espèces"))}${field("st-bank", L("Compte bancaire"))}</div>
    ${askNotif ? `<label class="check switch"><input type="checkbox" id="st-notif" checked aria-describedby="st-notif-h"><span>${L("Me rappeler mes échéances par notification")}</span></label>
    <small class="hint" id="st-notif-h" style="margin-top:-6px">${L("Le téléphone vous demandera votre accord. Vous pourrez changer d'avis dans Réglages › Rappels.")}</small>` : ""}
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="submit" class="btn">${L("Commencer")}</button></div></form>`, () => {
    const v = ["st-cash", "st-bank"].map(id => { const s = $("#" + id).value.trim(); return s ? parseAmt(s) : 0; }), bad = v.findIndex(x => !isFinite(x));
    if (bad >= 0) return err(L("Le solde de départ doit être un nombre, par exemple 1500,00."), ["st-cash", "st-bank"][bad]);
    const code = $("#st-cur").value, wantNotif = askNotif && $("#st-notif").checked;
    demo = false; S = {meta: startMeta(code, ...v), months: {}}; flowsDirty(); localSave(); push("meta"); setSync(col ? "cloud" : "local"); fxSoon();
    cur = code; month = today().slice(0, 7); perReset(); statAccs = null; opAcc = ""; delete P.stepsOff; savePrefs();
    closeSheet(); if (tab !== "accueil") { location.hash = "accueil"; route(); } else render(); $("#view").scrollTop = 0; $("#title").focus();
    announce(L("C'est prêt. Vous pouvez ajouter votre première dépense."));
    if (wantNotif) setTimeout(() => notifEnable(true, true), 600);
  }, "#sheet-title");
}
function openAcc(a) {
  const used = a && keptTx().some(t => t.acc === a.id || t.to === a.id);
  openSheet(head(a ? L("Modifier le compte") : L("Nouveau compte")) + `<form novalidate>
    <label class="f"><span>${L("Nom du compte")}</span><input type="text" id="f-name" maxlength="40" value="${esc(a ? a.name : "")}" placeholder="${L("Par exemple : Livret, CIH, Espèces")}"></label>
    <div class="f2"><label class="f"><span>${L("Devise")}</span><select id="f-cur" ${used ? `disabled aria-describedby="cur-lock"` : ""}>${used ? curOpts(a.cur) : curOptsAll(a ? a.cur : base())}</select></label>
    <label class="f"><span>${L("Solde de départ")}</span><input type="text" inputmode="decimal" id="f-init" value="${a ? plain(a.initial) : ""}" placeholder="0,00"></label></div>
    <div id="f-newrate-w" hidden><label class="f"><span id="f-newrate-l"></span><input type="text" inputmode="decimal" id="f-newrate" placeholder="${L("Par exemple : 12,45")}" aria-describedby="f-newrate-h"></label><small class="hint" id="f-newrate-h" style="margin:0">${L("Cette devise sera ajoutée à vos devises. Son cours reste modifiable dans Réglages › Devises.")}</small></div>
    ${used ? `<small class="hint" id="cur-lock" style="margin:0">${L("La devise ne peut plus changer : ce compte contient déjà des opérations.")}</small>` : ""}
    <fieldset><legend>${L("Couleur du compte")}</legend><div class="swatches">${COLORS.map(([h, n]) => `<label><input type="radio" name="acolor" value="${h}" ${(a ? a.color : COLORS[(S.meta.accounts.length * 3) % COLORS.length][0]) === h ? "checked" : ""}><span class="dot" style="--c:${h}" aria-hidden="true"></span><span class="sr">${n}</span></label>`).join("")}</div></fieldset>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions">${a ? `<button type="button" class="btn danger" data-act="del-acc" data-id="${esc(a.id)}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const name = $("#f-name").value.trim(), init = $("#f-init").value.trim() === "" ? 0 : parseAmt($("#f-init").value);
    if (!name) return err(L("Donnez un nom au compte."), "f-name");
    if (isNaN(init)) return err(L("Le solde de départ doit être un nombre, par exemple 1500,00."), "f-init");
    const color = (document.querySelector('input[name="acolor"]:checked') || {}).value || COLORS[0][0];
    const cc = used ? a.cur : $("#f-cur").value;
    if (!hasCur(cc)) { /* devise pas encore dans l'appli : on l'ajoute avec le cours saisi */
      const rate = parseNum($("#f-newrate").value); if (!(rate > 0)) return err(L("Saisissez un cours supérieur à zéro, par exemple 12,45."), "f-newrate");
      if (overLimit("cur", S.meta.currencies.length)) return;
      S.meta.currencies.push({...curInfo(cc), rate, fix: fxFix("f-newrate")});
    }
    if (a) { a.name = name; a.initial = init; a.color = color; if (!used) a.cur = $("#f-cur").value; }
    else S.meta.accounts.push({id: "a-" + uid(), name, cur: $("#f-cur").value, initial: init, color});
    touch("meta"); closeSheet(); render(); toast(a ? L("Compte modifié") : L("Compte ajouté"));
  });
}
/* `tout` : budget pour toutes les dépenses du mois, sans choix de catégorie ni de type. Il est offert en plus des budgets gratuits :
   en le modifiant, on ne peut donc pas en faire un budget de catégorie. */
function openBudget(b, tout) {
  if (b && isBudAll(b)) tout = true;
  const bc = b ? b.cur : cur, per = b && b.per, k0 = per ? "p" : "m", t0 = today();
  openSheet(head(b ? L("Modifier le budget") : tout ? L("Budget pour toutes les dépenses") : L("Nouveau budget")) + `<form novalidate>
    <div ${tout ? "hidden" : ""}>${radios("bk", L("Type de budget"), [["m", L("Chaque mois")], ["p", L("Sur une période")]], k0, false)}</div>
    ${tout ? `<p class="hint">${L("Un seul plafond pour tout ce que vous dépensez dans le mois, toutes catégories confondues.")}</p>` : ""}
    <div id="bk-p" ${per ? "" : "hidden"}>
      <label class="f"><span>${L("Nom (facultatif)")}</span><input type="text" id="f-bname" maxlength="30" value="${esc(per ? per.name : "")}" placeholder="${esc(L("Ex. : Ramadan, vacances, rentrée"))}"></label>
      <div class="f2"><div class="f"><span id="f-from-lab">${L("Du")}</span>${dateInput("f-from", per ? per.from : t0)}</div>
      <div class="f"><span id="f-to-lab">${L("Au")}</span>${dateInput("f-to", per ? per.to : addDays(t0, 29))}</div></div>
    </div>
    <div ${tout ? "hidden" : ""}><label class="f"><span>${L("Catégorie")}</span><select id="f-cat">${b || tout ? "" : `<option value="?" hidden selected>${L("Choisir")}</option>`}<option value="" ${tout || b && !b.cat ? "selected" : ""}>${L("Toutes les dépenses")}</option>${catOpts("dep", b ? b.cat : "")}</select></label></div>
    <div class="f2"><label class="f"><span id="f-lim-lab">${per ? L("Plafond pour la période") : L("Plafond par mois")}</span><input type="text" inputmode="decimal" id="f-lim" value="${b ? plain(b.limit) : ""}" placeholder="0,00"></label>
    <label class="f"><span>${L("Devise")}</span><select id="f-cur">${curOpts(bc)}</select></label></div>
    <div id="bk-m" ${per ? "hidden" : ""}><label class="check switch"><input type="checkbox" id="f-carry" ${b && b.carry ? "checked" : ""}><span>${L("Reporter le reste au mois suivant")}</span></label>
      <p class="hint">${L("Ce qui n'est pas dépensé dans le mois s'ajoute au plafond du mois suivant.")}</p></div>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions">${b ? `<button type="button" class="btn danger" data-act="del-budget" data-id="${esc(b.id)}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const lim = parseAmt($("#f-lim").value), c = $("#f-cat").value, k = $("#f-cur").value, isP = $("#f-bk-p").checked;
    let p = null;
    if (isP) {
      const from = $("#f-from").value, to = $("#f-to").value;
      if (!from) return err(L("Choisissez la date de début."), "f-from-btn");
      if (!to) return err(L("Choisissez la date de fin."), "f-to-btn");
      if (to < from) return err(L("La date de fin doit venir après la date de début."), "f-to-btn");
      p = {name: $("#f-bname").value.trim(), from, to};
    }
    if (c === "?") return err(L("Choisissez une catégorie."), "f-cat");
    if (!(lim > 0)) return err(L("Saisissez un plafond supérieur à zéro."), "f-lim");
    if (!isP && S.meta.budgets.some(x => x !== b && !x.per && x.cat === c && x.cur === k)) return err(tout ? L("Un budget pour toutes les dépenses existe déjà dans cette devise.") : L("Un budget existe déjà pour cette catégorie dans cette devise. Modifiez-le plutôt."), tout ? "f-cur" : "f-cat");
    const carry = !isP && $("#f-carry").checked, o = b || {id: "b-" + uid()};
    Object.assign(o, {cat: c, cur: k, limit: lim});
    if (p) o.per = p; else delete o.per;
    if (carry) { if (!o.carry || !o.since) o.since = t0.slice(0, 7); o.carry = true; } else { delete o.carry; delete o.since; }
    if (!b) S.meta.budgets.push(o);
    cur = k; touch("meta"); closeSheet(); render(); toast(b ? L("Budget modifié") : L("Budget ajouté"));
  });
}
const curUsed = code => S.meta.accounts.some(a => a.cur === code) || S.meta.budgets.some(b => b.cur === code) || S.meta.loans.some(l => l.cur === code);
function openCur(c) {
  const b = base(), isB = c && c.code === b;
  openSheet(head(c ? L("Modifier la devise ") + esc(c.name) : L("Nouvelle devise")) + `<form novalidate>
    ${c ? "" : `<label class="f"><span>${L("Choisir dans la liste")}</span><select id="f-pick"><option value="">${L("Autre devise (saisie libre)")}</option>${worldOthers().map(x => `<option value="${x.code}">${esc(x.name)} (${esc(x.code)})</option>`).join("")}</select></label>
    <label class="f"><span>${L("Code à trois lettres")}</span><input type="text" id="f-code" maxlength="3" autocomplete="off" placeholder="${L("Par exemple : GBP")}" style="text-transform:uppercase"></label>`}
    <div class="f2"><label class="f"><span>${L("Nom")}</span><input type="text" id="f-name" maxlength="30" value="${esc(c ? c.name : "")}" placeholder="${L("Livre sterling")}"></label>
    <label class="f"><span>${L("Nom au pluriel")}</span><input type="text" id="f-plural" maxlength="30" value="${esc(c ? c.plural : "")}" placeholder="${L("livres sterling")}" aria-describedby="plural-hint"></label></div>
    <small class="hint" id="plural-hint" style="margin:0">${L("Le pluriel sert à la lecture des montants par la synthèse vocale.")}</small>
    <label class="f"><span>${L("Symbole")}</span><input type="text" id="f-sym" maxlength="4" value="${esc(c ? c.sym : "")}" placeholder="£"></label>
    ${isB ? `<p class="hint">${L("C'est la devise de référence : les cours des autres devises sont exprimés en ")}${esc(plural(b))}.</p>` : `<label class="f"><span>${L("Valeur de 1 unité en ")}${esc(plural(b))}</span><input type="text" inputmode="decimal" id="f-rate" value="${c ? String(c.rate).replace(".", ",") : ""}" placeholder="${L("Par exemple : 12,45")}"></label>
    ${c && !P.fxOff ? `<label class="check"><input type="checkbox" id="f-fix" ${c.fix ? "checked" : ""}> <span>${L("Garder ce cours, sans mise à jour automatique")}</span></label>` : ""}
    <label class="check"><input type="checkbox" id="f-base"> <span>${L("En faire la devise de référence")}</span></label>`}
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions">${c && !isB ? `<button type="button" class="btn danger" data-act="del-cur" data-c="${esc(c.code)}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const code = c ? c.code : $("#f-code").value.trim().toUpperCase(), name = $("#f-name").value.trim(), pl = $("#f-plural").value.trim() || name.toLowerCase(), sy = symClean($("#f-sym").value.trim()) || code;
    if (!c) {
      if (!/^[A-Z]{3}$/.test(code)) return err(L("Le code doit contenir trois lettres, par exemple GBP."), "f-code");
      if (S.meta.currencies.some(x => x.code === code)) return err(L("Cette devise existe déjà."), "f-code");
    }
    if (!name) return err(L("Donnez un nom à la devise."), "f-name");
    let rate = 1;
    if (!isB) { rate = parseNum($("#f-rate").value); if (!(rate > 0)) return err(L("Saisissez un cours supérieur à zéro, par exemple 12,45."), "f-rate"); }
    const fixEl = $("#f-fix"), wasFix = c && c.fix, fix = isB ? 0 : !c ? fxFix("f-rate") : fixEl ? (fixEl.checked ? 1 : 0) : c.rate !== rate ? 1 : c.fix;
    const obj = c || {code}; if (fix != null) obj.fix = fix; Object.assign(obj, {name, plural: pl, sym: sy, rate: isB ? 1 : rate});
    if (!c) S.meta.currencies.push(obj);
    if (!isB && $("#f-base").checked) { const r = obj.rate; S.meta.currencies.forEach(x => x.rate = x.rate / r); obj.rate = 1; S.meta.base = obj.code; }
    if (fix) S.meta.ratesDate = today();
    touch("meta"); closeSheet(); if (wasFix && !fix && !demo && !P.fxOff) fxUpdate(); /* de nouveau automatique : cours du jour tout de suite */
    render(); toast(c ? L("Devise modifiée") : L("Devise ajoutée"));
  });
}

/* ---------- catégories ---------- */
function openCat(c, kind, parentId) {
  kind = c ? c.kind : kind;
  catDraft = {img: c && c.img || "", icon: c ? c.icon : "📦", color: c ? c.color : (parentId && cat(parentId) ? cat(parentId).color : COLORS[S.meta.categories.length % COLORS.length][0])};
  const hasKids = c && kids(c.id).length, par = c ? c.parent : (parentId || "");
  const tops = catTops(kind).filter(x => !c || x.id !== c.id);
  let ici = 0; const icons = ICON_GROUPS.map(g => `<p class="ig" data-g="1">${esc(L(g[0]))}</p>` + g[1].map(([e, n]) => `<label data-n="${esc(norm(L(n) + " " + L(g[0])))}"><input type="radio" name="cicon" id="cicon-${ici++}" value="${e}" ${catDraft.icon === e ? "checked" : ""}><span aria-hidden="true">${ICON_SVG[e] ? svgIcon(e) : e}</span><span class="sr">${esc(L(n))}</span></label>`).join("")).join("");
  const title = c ? L("Modifier « ") + esc(c.name) + " »" : par ? L("Nouvelle sous-catégorie de ") + esc(cat(par).name) : kind === "dep" ? L("Nouvelle catégorie de dépense") : L("Nouvelle catégorie de revenu");
  openSheet(head(title) + `<form novalidate>
    <label class="f"><span>${L("Nom")}</span><input type="text" id="f-name" maxlength="30" value="${esc(c ? c.name : "")}"></label>
    <label class="f"><span>${L("Catégorie parente")}</span><select id="f-parent" ${hasKids ? `disabled aria-describedby="par-hint"` : ""}><option value="">${L("Aucune, c'est une catégorie principale")}</option>${tops.map(x => `<option value="${esc(x.id)}" ${x.id === par ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    ${hasKids ? `<small class="hint" id="par-hint" style="margin:0">${L("Cette catégorie a des sous-catégories : elle reste une catégorie principale.")}</small>` : ""}
    <label class="check"><input type="checkbox" id="f-fav" ${c && c.fav ? "checked" : ""}><span>${L("Favorite : afficher en haut de la liste")}</span></label>
    <fieldset><legend>${L("Couleur dans les graphiques")}</legend><div class="swatches">${COLORS.map(([h, n]) => `<label><input type="radio" name="ccolor" value="${h}" ${catDraft.color === h ? "checked" : ""}><span class="dot" style="--c:${h}" aria-hidden="true"></span><span class="sr">${n}</span></label>`).join("")}</div></fieldset>
    <fieldset><legend>${L("Icône")}</legend><label class="f" style="margin-bottom:6px"><span class="sr">${L("Rechercher une icône")}</span><input type="search" id="icon-q" placeholder="${esc(L("Rechercher une icône"))}" autocomplete="off"></label><p class="sr" id="icon-n" aria-live="polite"></p><div class="icons" id="icons">${icons}<label data-n="image"><input type="radio" name="cicon" id="cicon-img" value="img" ${catDraft.icon === "img" ? "checked" : ""} ${catDraft.img ? "" : "disabled"}><span aria-hidden="true" id="img-prev">${catDraft.img ? `<img src="${esc(catDraft.img)}" alt="">` : "🖼️"}</span><span class="sr">${L("Image personnelle")}</span></label></div></fieldset>
    ${(r => catDraft.img ? r : proLock(r, L("Choisir une image (photo, logo)…"), "img"))(`<label class="filebtn"><input type="file" id="c-img" accept="image/*"><span class="btn ghost">${L("Choisir une image (photo, logo)…")}</span></label>`)}
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions">${c ? `<button type="button" class="btn danger" data-act="del-cat" data-id="${esc(c.id)}">${L("Supprimer")}</button>` : ""}<button type="submit" class="btn">${L("Enregistrer")}</button></div>
    ${c && !c.parent ? `<button type="button" class="btn ghost" data-act="new-subcat" data-id="${esc(c.id)}">${L("Ajouter une sous-catégorie à ")}${esc(c.name)}</button>` : ""}
    ${c && cats(kind).length > 1 ? `<button type="button" class="btn ghost" data-act="merge-cat" data-k="${kind}" data-id="${esc(c.id)}">${L("Fusionner avec d'autres catégories")}</button>` : ""}</form>`, () => {
    const name = $("#f-name").value.trim(); if (!name) return err(L("Donnez un nom à la catégorie."), "f-name");
    const ic = (document.querySelector('input[name="cicon"]:checked') || {}).value || "📦", co = (document.querySelector('input[name="ccolor"]:checked') || {}).value || catDraft.color;
    const parent = hasKids ? "" : $("#f-parent").value;
    const obj = c || {id: (kind === "dep" ? "c-" : "r-") + uid(), kind};
    Object.assign(obj, {name, parent, icon: ic, color: co});
    if ($("#f-fav").checked) obj.fav = true; else delete obj.fav;
    if (ic === "img" && catDraft.img) obj.img = catDraft.img; else delete obj.img;
    if (!c) S.meta.categories.push(obj);
    if (JSON.stringify(S.meta).length > 230000) { if (!c) S.meta.categories.pop(); else { obj.icon = "📦"; delete obj.img; } return err(L("Trop d'images enregistrées : choisissez plutôt une icône pour cette catégorie.")); }
    if (parent) catFold([parent], true); /* la sous-catégorie ajoutée ou déplacée reste visible */
    if (!c) catQ = ""; /* la catégorie ajoutée doit se voir, même si une recherche était en cours */
    touch("meta"); closeSheet(); catKind = kind; render(); toast(c ? L("Catégorie modifiée") : L("Catégorie ajoutée"));
  });
}
async function toThumb(file) {
  const url = URL.createObjectURL(file), img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const s = 64, cv = document.createElement("canvas"); cv.width = cv.height = s;
  const g = cv.getContext("2d"), r = Math.max(s / img.width, s / img.height), w = img.width * r, h = img.height * r;
  g.drawImage(img, (s - w) / 2, (s - h) / 2, w, h); URL.revokeObjectURL(url);
  let d = cv.toDataURL("image/webp", .8); if (!d.startsWith("data:image/webp")) d = cv.toDataURL("image/jpeg", .82);
  return d;
}
function catUse(id) {
  const ops = keptTx().filter(t => t.cat === id).length, recs = S.meta.recurring.filter(r => r.cat === id).length, buds = S.meta.budgets.filter(b => b.cat === id).length;
  return {ops, recs, buds, any: ops + recs + buds > 0};
}
const useParts = u => [u.ops ? plur(u.ops, L("opération"), L("opérations")) : "", u.recs ? plur(u.recs, L("récurrence"), L("récurrences")) : "", u.buds ? plur(u.buds, L("budget"), L("budgets")) : ""].filter(Boolean).join(", ");
/* Fusion : les catégories `ids` disparaissent dans `keep`. Leurs opérations, récurrences, modèles et budgets y passent ; leurs sous-catégories
   aussi, réunies avec celles qui portent déjà le même nom. S.meta.merged garde « ancienne → nouvelle » : une opération encore rangée dans
   l'ancienne sur un autre appareil suit le même chemin au lieu de la faire revenir (syRepair). */
function mergePlan(ids, keep) {
  const k = cat(keep), gone = new Map(ids.filter(id => id !== keep && cat(id)).map(id => [id, keep]));
  const up = k.parent && cat(k.parent) && !gone.has(k.parent) ? k.parent : "", home = up || keep, moved = [];
  const names = new Map(kids(home).filter(c => !gone.has(c.id)).map(c => [norm(c.name), c.id]));
  for (const id of [...gone.keys()]) for (const c of kids(id)) {
    if (c.id === keep || gone.has(c.id)) continue;
    const same = names.get(norm(c.name));
    if (same) gone.set(c.id, same); else { names.set(norm(c.name), c.id); moved.push(c.id); }
  }
  /* un budget mensuel par catégorie et par devise : celui de la catégorie gardée l'emporte */
  const has = new Set(S.meta.budgets.filter(b => !b.per && !gone.has(b.cat)).map(b => b.cat + "|" + b.cur)), lost = new Set();
  for (const b of S.meta.budgets) if (!b.per && gone.has(b.cat)) { const x = gone.get(b.cat) + "|" + b.cur; if (has.has(x)) lost.add(b); else has.add(x); }
  return {gone, up, home, moved, lost};
}
function mergeCats(ids, keep) {
  const {gone, up, home, moved, lost} = mergePlan(ids, keep), ch = new Set(["meta"]), m = S.meta;
  const to = x => { if (gone.has(x.cat)) { x.cat = gone.get(x.cat); return true; } };
  Object.entries(S.months).forEach(([ym, d]) => d.items.forEach(t => { if (to(t)) ch.add("tx-" + ym); }));
  m.budgets = m.budgets.filter(b => !lost.has(b));
  [...m.recurring, ...(m.templates || []), ...m.budgets].forEach(to);
  cat(keep).parent = up; moved.forEach(id => cat(id).parent = home);
  m.categories = m.categories.filter(c => !gone.has(c.id));
  m.merged = (m.merged || []).map(x => gone.has(x.to) ? {...x, to: gone.get(x.to)} : x).filter(x => !gone.has(x.id) && cat(x.to) && !cat(x.id)).concat([...gone].map(([id, to]) => ({id, to})));
  gone.forEach((to, id) => { statHideCat.delete(id); if (statCats.delete(id)) statCats.add(to); });
  touch(...ch);
}
/* fenêtre « Fusionner des catégories » : celle à garder, puis celles à y réunir */
function openCatMerge(kind, keep) {
  const l = cats(kind), n = {}; if (l.length < 2) return toast(L("Il faut au moins deux catégories pour en fusionner."));
  keptTx().forEach(t => { if (t.cat) n[t.cat] = (n[t.cat] || 0) + 1; });
  const tree = catSort(l.filter(c => !c.parent || !cat(c.parent))).flatMap(c => [c, ...kidsSorted(c.id)]);
  openSheet(head(L("Fusionner des catégories")) + `<form novalidate>
    ${simGroups(kind).length ? `<button type="button" class="btn ghost" data-act="sim-cat" data-k="${kind}">${L("Voir les catégories qui se ressemblent")}</button>` : ""}
    <label class="f"><span>${L("Catégorie à garder")}</span><select id="m-keep"><option value="">${L("Choisir…")}</option>${catOpts(kind, keep || "")}</select></label>
    <fieldset><legend>${L("Catégories à réunir dedans")}</legend>${tree.map(c => `<label class="check hide-op"${c.parent ? ` style="padding-inline-start:22px"` : ""}><input type="checkbox" name="mc" value="${esc(c.id)}" aria-label="${esc(catLabel(c.id) + ", " + plur(n[c.id] || 0, L("opération"), L("opérations")))}">${chipHtml(c)}<span class="t"><b>${esc(c.name)}</b><small class="m-near" hidden>${L("Nom proche de la catégorie gardée")}</small></span><span class="amt num">${n[c.id] || 0}</span></label>`).join("")}</fieldset>
    <p class="hint" id="m-sum" role="status" style="margin:0"></p>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Annuler")}</button><button type="submit" class="btn">${L("Fusionner")}</button></div></form>`, () => {
    const {to, ids} = mergeRead();
    if (!to) return err(L("Choisissez la catégorie à garder."), "m-keep");
    if (!ids.length) return err(L("Cochez au moins une catégorie à réunir."));
    const names = ids.map(catName); undoSnap = clone(S); mergeCats(ids, to); closeSheet(); render();
    toastDel(names.length === 1 ? Lf("« {a} » fusionnée dans « {b} »", {a: names[0], b: catLabel(to)}) : Lf("{n} catégories fusionnées dans « {b} »", {n: names.length, b: catLabel(to)}));
  }, "#sheet-title");
  mergeSync();
}
const mergeRead = () => ({to: $("#m-keep").value, ids: [...document.querySelectorAll('input[name="mc"]:checked')].map(x => x.value)});
/* la catégorie gardée n'est pas proposée dans la liste ; le résumé dit ce qui va se passer */
function mergeSync() {
  const to = $("#m-keep").value;
  document.querySelectorAll('input[name="mc"]').forEach(x => { const k = x.value === to; if (k) x.checked = false; x.closest("label").hidden = k; x.closest("label").querySelector(".m-near").hidden = !to || k || !simLink(cat(to), cat(x.value)); });
  const {ids} = mergeRead(), out = []; $("#f-err").textContent = "";
  if (to && ids.length) {
    const p = mergePlan(ids, to), u = {ops: 0, recs: 0, buds: 0}, b = catName(to);
    p.gone.forEach((_, id) => { const x = catUse(id); u.ops += x.ops; u.recs += x.recs; u.buds += x.buds; }); u.buds -= p.lost.size;
    const parts = useParts(u);
    out.push(parts ? Lf("Vont passer dans « {b} » : {n}.", {n: parts, b}) : L("Aucune opération à déplacer."));
    if (p.moved.length) out.push(Lf("Sous-catégories rangées dans « {b} » : {n}.", {n: p.moved.map(catName).join(", "), b: catName(p.home)}));
    if (p.lost.size) out.push(L("Quand les deux ont un budget mensuel, celui de la catégorie gardée reste."));
  }
  $("#m-sum").textContent = out.join(" ");
}
/* ---------- catégories qui se ressemblent ---------- */
/* nom ramené à l'essentiel : sans majuscules, accents, ponctuation ni pluriel */
const simKey = n => norm(n).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").map(w => w.length > 3 ? w.replace(/[sx]$/, "") : w).join("");
function simDist(a, b) {
  let p = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; }
  return p[b.length];
}
/* 2 : même nom au même endroit ; 1 : nom proche (une ou deux lettres d'écart, abréviation), ou même nom rangé ailleurs ; 0 : rien à voir.
   Deux sous-catégories de catégories différentes (« Divers » ici et là) ne sont jamais rapprochées. */
function simLink(a, b) {
  if (a.kind !== b.kind || (a.parent && b.parent && a.parent !== b.parent)) return 0;
  const x = simKey(a.name), y = simKey(b.name), s = x.length < y.length ? x : y, l = s === x ? y : x; if (!s) return 0;
  if (x === y) return (a.parent || "") === (b.parent || "") ? 2 : 1;
  return s.length >= 4 && (l.startsWith(s) || simDist(x, y) <= (l.length >= 8 ? 2 : 1)) ? 1 : 0;
}
/* groupes de catégories à réunir : `sure` si tous les noms sont identiques ; `keep` = la plus utilisée */
function simGroups(kind) {
  const l = cats(kind), g = l.map((_, i) => i), top = i => { while (g[i] !== i) i = g[i]; return i; }, weak = new Set(), n = {};
  keptTx().forEach(t => { if (t.cat) n[t.cat] = (n[t.cat] || 0) + 1; });
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const v = simLink(l[i], l[j]); if (!v) continue; const a = top(i), b = top(j); g[b] = a; if (v < 2 || weak.has(b)) weak.add(a); }
  const by = new Map(); l.forEach((c, i) => { const t = top(i); by.set(t, (by.get(t) || []).concat(c)); });
  return [...by].filter(([, m]) => m.length > 1).map(([t, m]) => {
    const keep = m.slice().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0) || !!a.parent - !!b.parent)[0];
    return {key: m.map(c => c.id).sort().join("|"), sure: ![...weak].some(w => top(w) === t), keep, list: [keep, ...m.filter(c => c !== keep)], n};
  }).filter(x => !(P.mergeNo || []).includes(x.key));
}
function openCatSim(kind) {
  const gs = simGroups(kind); if (!gs.length) return toast(L("Aucune catégorie ne ressemble à une autre."));
  openSheet(head(L("Catégories qui se ressemblent")) + `<form novalidate>
    <p class="hint" style="margin:0">${L("Cochez les groupes qui désignent bien la même chose : ils seront fusionnés. La catégorie la plus utilisée est gardée. Un groupe décoché ne sera plus proposé.")}</p>
    ${gs.map((x, i) => `<label class="check hide-op sim"><input type="checkbox" name="sg" value="${i}" ${x.sure ? "checked" : ""}>${chipHtml(x.keep)}<span class="t"><b>${x.list.map(c => esc(catLabel(c.id)) + ` <span class="num">(${x.n[c.id] || 0})</span>`).join(", ")}</b><small>${esc((x.sure ? L("Même nom") : L("Noms proches : est-ce la même ?")) + " · " + Lf("Garde « {n} »", {n: catLabel(x.keep.id)}))}</small></span></label>`).join("")}
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Annuler")}</button><button type="submit" class="btn">${L("Valider")}</button></div></form>`, () => {
    const on = new Set([...document.querySelectorAll('input[name="sg"]:checked')].map(x => +x.value)), before = S.meta.categories.length, snap = clone(S);
    /* une fusion précédente a pu emporter une catégorie d'un autre groupe : on suit où elle est passée */
    const now = id => { for (let k = 0; !cat(id) && k < 50; k++) { const m = S.meta.merged.find(x => x.id === id); if (!m) return ""; id = m.to; } return id; };
    const no = gs.filter((x, i) => !on.has(i)).map(x => x.key);
    if (no.length) { P.mergeNo = [...(P.mergeNo || []), ...no].slice(-300); savePrefs(); }
    gs.forEach((x, i) => { if (!on.has(i)) return; const keep = now(x.keep.id), ids = [...new Set(x.list.map(c => now(c.id)))].filter(id => id && id !== keep); if (keep && ids.length) mergeCats(ids, keep); });
    const n = before - S.meta.categories.length; closeSheet(); render();
    if (!n) return toast(L("Rien n'a été fusionné.")); undoSnap = snap; toastDel(plur(n, L("catégorie fusionnée"), L("catégories fusionnées")));
  }, "#sheet-title");
}
function openCatDelete(c) {
  if (kids(c.id).length) return err(L("Supprimez ou déplacez d'abord ses sous-catégories (changez leur catégorie parente)."));
  const u = catUse(c.id);
  if (!u.any) return confirmSheet(Lf("Supprimer la catégorie « {n} » ?", {n: c.name}), L("Supprimer"), () => { S.meta.categories = S.meta.categories.filter(x => x.id !== c.id); touch("meta"); render(); toastDel(L("Catégorie supprimée")); });
  const others = cats(c.kind).filter(x => x.id !== c.id);
  if (!others.length) return err(L("C'est la seule catégorie de ce type : renommez-la plutôt."));
  openSheet(head(L("Supprimer « ") + esc(c.name) + " »") + `<form novalidate>
    <p style="margin:0;color:var(--ink-2)">${Lf("Cette catégorie est utilisée par {n}. Choisissez la catégorie qui les recevra : c'est une fusion.", {n: esc(useParts(u))})}</p>
    <label class="f"><span>${L("Déplacer vers")}</span><select id="f-target">${catOptsTx(c.kind, "").replace(new RegExp(`<option value="${c.id}"[^<]*</option>`), "")}</select></label>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close">${L("Annuler")}</button><button type="submit" class="btn danger">${L("Fusionner et supprimer")}</button></div></form>`, () => {
    const to = $("#f-target").value; if (needCat(c.kind, to) || to === c.id) return err(L("Choisissez une autre catégorie."), "f-target");
    undoSnap = clone(S); mergeCats([c.id], to); closeSheet(); render(); toastDel(Lf("« {a} » fusionnée dans « {b} »", {a: c.name, b: catLabel(to)}));
  }, "#f-target");
}

/* ---------- statistiques : fenêtres ---------- */
function openPeriod(target) {
  periodTarget = target === "ops" ? "ops" : "stats";
  const ops = periodTarget === "ops", R = ops ? opRange : range, PR = ops ? opPreset : preset;
  openSheet(head(ops ? L("Période des opérations") : L("Période des statistiques")) + `<div class="filters" role="group" aria-label="${L("Périodes prédéfinies")}">${PRESETS.map(([k, l]) => `<button type="button" class="pill-btn" data-act="preset" data-p="${k}" aria-pressed="${PR === k}">${l}</button>`).join("")}</div>
    <form novalidate><fieldset><legend>${L("Ou choisissez des dates")}</legend><div class="f2"><div class="f"><span id="s-from-lab">${L("Du")}</span>${dateInput("s-from", R.from, {})}</div><div class="f"><span id="s-to-lab">${L("Au")}</span>${dateInput("s-to", R.to, {})}</div></div></fieldset>
    <div class="err" id="f-err" role="alert"></div><div class="actions"><button type="submit" class="btn">${L("Appliquer ces dates")}</button></div></form>`, () => {
    let a = $("#s-from").value, b = $("#s-to").value; if (!a || !b) return err(L("Choisissez une date de début et une date de fin."), a ? "s-to" : "s-from");
    if (a > b) [a, b] = [b, a];
    if (periodTarget === "ops") { opRange = {from: a, to: b}; opPreset = "custom"; } else statPer("custom", {from: a, to: b});
    closeSheet(); render(); announce(L("Période du ") + longDate(a) + L(" au ") + longDate(b));
  }, "#sheet-title");
}
function openStatAccs() {
  const F = statF(), uc = usedCurs();
  openSheet(head(L("Comptes inclus dans les statistiques")) + `<div class="filters" role="group" aria-label="${L("Sélections rapides")}"><button type="button" class="pill-btn" data-act="sa-pick" data-c="ALL">${L("Tous les comptes")}</button>${uc.length > 1 ? uc.map(c => `<button type="button" class="pill-btn" data-act="sa-pick" data-c="${esc(c)}">${L("Seulement en ")}${esc(plural(c))}</button>`).join("") : ""}</div>
    <form novalidate><fieldset><legend>${L("Cochez un ou plusieurs comptes")}</legend>${accSorted().map(a => `<label class="check"><input type="checkbox" name="sa" value="${esc(a.id)}" ${F.ids.includes(a.id) ? "checked" : ""}><span class="chip acc" style="--ac:${esc(a.color)};width:28px;height:28px;font-size:12px;border-radius:8px" aria-hidden="true">${esc(sym(a.cur))}<i style="left:4px;top:5px;bottom:5px;width:3px"></i></span><span>${esc(a.name)}</span></label>`).join("")}</fieldset>
    <label class="f"><span>${L("Devise d'affichage")}</span><select id="sa-cur"><option value="">${L("Automatique")}</option>${curOpts(statCur || "")}</select></label>
    <p class="hint">${L("Automatique : la devise des comptes cochés, ou la devise de référence s'ils en mélangent plusieurs.")}</p>
    <div class="err" id="f-err" role="alert"></div><div class="actions"><button type="submit" class="btn">${L("Appliquer")}</button></div></form>`, () => {
    const ids = [...document.querySelectorAll('input[name="sa"]:checked')].map(x => x.value);
    if (!ids.length) return err(L("Cochez au moins un compte."), document.querySelector('input[name="sa"]').id);
    statCur = $("#sa-cur").value || null;
    statAccs = ids.length === S.meta.accounts.length ? null : ids; closeSheet(); render(); announce(L("Comptes : ") + statAccLabel(statF()));
  }, "#sheet-title");
}
/* choisir une ou plusieurs catégories dans les Statistiques (voir statCats). Rien de coché = toutes ; seules celles qui ont déjà servi sont proposées,
   avec leur montant sur la période, les sous-catégories en retrait sous la leur. */
function openStatCats() {
  const F = {...statF(), cats: null}, dc = F.out, used = new Set(statCatIds()), tots = {};
  statTx(F).forEach(t => {
    if ((t.t !== "dep" && t.t !== "rev") || !F.has(acc(t.acc)) || !cat(t.cat)) return;
    const v = t.date >= range.from && t.date <= range.to ? conv(t.amt, acc(t.acc).cur, dc) : 0;
    new Set([t.cat, topOf(t.cat)]).forEach(c => { used.add(c); tots[c] = (tots[c] || 0) + v; });
  });
  [...used].forEach(c => used.add(topOf(c)));
  const by = l => l.filter(c => used.has(c.id)).sort((a, b) => (tots[b.id] || 0) - (tots[a.id] || 0)), on = new Set(statCatIds());
  const box = (c, up) => `<label class="check hide-op${up ? " sub" : ""}"><input type="checkbox" name="sc" value="${esc(c.id)}"${up ? ` data-up="${esc(up)}"` : ""} ${on.has(c.id) || on.has(up) ? "checked" : ""}>${chipHtml(c)}<span class="t"><b>${esc(c.name)}</b></span><span class="amt num">${fmt(tots[c.id] || 0, dc)}</span></label>`;
  const part = (t, l) => l.length ? `<fieldset><legend>${t}</legend>${l.map(c => box(c) + by(kids(c.id)).map(k => box(k, c.id)).join("")).join("")}</fieldset>` : "";
  const tops = k => by(cats(k).filter(c => !c.parent));
  openSheet(head(L("Catégories incluses dans les statistiques")) + `<p class="hint" style="margin-top:0">${L("Cochez une ou plusieurs catégories : les chiffres et les graphiques ne comptent plus qu'elles. Rien de coché : toutes les catégories comptent.")}</p>
    <div class="filters" role="group" aria-label="${L("Sélections rapides")}"><button type="button" class="pill-btn" data-act="sc-none">${L("Toutes les catégories")}</button></div>
    <form novalidate>${part(L("Dépenses"), tops("dep"))}${part(L("Revenus"), tops("rev"))}
    <div class="actions sticky"><button type="submit" class="btn">${L("Appliquer")}</button></div></form>`, () => {
    const sel = [...document.querySelectorAll('input[name="sc"]:checked')], ids = new Set(sel.map(x => x.value));
    statCatSet(sel.filter(x => !ids.has(x.dataset.up)).map(x => x.value)); closeSheet(); render(); announce(L("Catégories") + " : " + statCatLabel());
  }, "#sheet-title");
}
/* cocher une catégorie coche ses sous-catégories ; en décocher une décoche la catégorie, les autres sous-catégories restent */
function statCatTick(x) {
  const all = [...document.querySelectorAll('input[name="sc"]')];
  if (x.dataset.up) { if (!x.checked) all.find(y => y.value === x.dataset.up).checked = false; } else all.forEach(y => { if (y.dataset.up === x.value) y.checked = x.checked; });
}
/* masquer des catégories entières ou des opérations exceptionnelles dans « Par catégorie » (voir statHide et statHideCat) */
function openStatHide() {
  const F = statF(), dc = F.out, ops = statOps(F), list = ops.slice(0, 40), dep = statKind === "dep";
  const tots = {}; ops.forEach(t => { const c = topOf(t.cat); tots[c] = (tots[c] || 0) + conv(t.amt, acc(t.acc).cur, dc); });
  const cats = Object.entries(tots).sort((a, b) => b[1] - a[1]);
  openSheet(head(dep ? L("Masquer des dépenses") : L("Masquer des revenus")) + `<p class="hint" style="margin-top:0">${L("Cochez les catégories ou les opérations à retirer du camembert et du classement, pour voir la répartition sans elles.")} ${L("Rien n'est supprimé : tout réapparaît en quittant l'appli.")}</p>
    <form novalidate><fieldset><legend>${L("Catégories")}</legend>${cats.map(([c, v]) => `<label class="check hide-op"><input type="checkbox" name="shc" value="${esc(c)}" ${statHideCat.has(c) ? "checked" : ""}>${chipHtml(cat(c))}<span class="t"><b>${esc(catName(c))}</b></span><span class="amt num">${fmt(v, dc)}</span></label>`).join("")}</fieldset>
    <fieldset><legend>${dep ? L("Plus grosses dépenses de la période") : L("Plus gros revenus de la période")}</legend>${list.map(t => { const i = txInfo(t); return `<label class="check hide-op"><input type="checkbox" name="sh" value="${esc(t.id)}" ${statHide.has(t.id) ? "checked" : ""}>${i.chip}<span class="t"><b>${esc(i.title)}</b><small>${dm(t.date)} · ${esc(catLabel(t.cat))}</small></span><span class="amt num">${fmt(conv(t.amt, acc(t.acc).cur, dc), dc)}</span></label>`; }).join("")}</fieldset>
    <div class="actions"><button type="submit" class="btn">${L("Appliquer")}</button></div></form>`, () => {
    document.querySelectorAll('input[name="shc"]').forEach(x => x.checked ? statHideCat.add(x.value) : statHideCat.delete(x.value));
    document.querySelectorAll('input[name="sh"]').forEach(x => x.checked ? statHide.add(x.value) : statHide.delete(x.value));
    closeSheet(); render();
    const b = document.querySelector("#view .hide-bar b");
    announce(b ? b.textContent : L("Tout est affiché"));
  }, "#sheet-title");
}
function openCatDetail(id) {
  const F = statF(), dc = F.out, c = cat(id), ks = kids(id);
  const list = statTx(F).filter(t => t.t === statKind && topOf(t.cat) === id && t.date >= range.from && t.date <= range.to && F.has(acc(t.acc)));
  const v = t => conv(t.amt, acc(t.acc).cur, dc), total = list.reduce((s, t) => s + v(t), 0);
  let subs = "";
  if (ks.length) {
    const by = {}; list.forEach(t => by[t.cat] = (by[t.cat] || 0) + v(t));
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
    subs = `<h3 class="day" style="padding-top:0"><span>${L("Par sous-catégorie")}</span></h3><ul class="card rows">${rows.map(([k, x]) => `<li class="row">${chipHtml(cat(k))}<span class="t"><b>${esc(k === id ? L("Sans sous-catégorie") : catName(k))}</b><small>${Math.round(x / total * 100)} %</small></span><span class="amt">${fmt(x, dc)}</span></li>`).join("")}</ul>`;
  }
  openSheet(head(esc(c ? c.name : L("Sans catégorie"))) + `<div class="cap" style="margin:0"><span>${plur(list.length, L("opération"), L("opérations"))} · ${dm(range.from)} – ${dm(range.to)}</span><b class="num">${fmt(total, dc)}</b></div>
    ${(ce => ce ? proLock(ce, L("Évolution sur 12 mois"), "stats") : "")(catEvolution(id, statKind, F))}
    ${subs}<h3 class="day" style="padding-top:0"><span>${L("Opérations")}</span></h3>
    <div class="card">${list.length ? txByDay(list) : `<p class="empty">${L("Aucune opération.")}</p>`}</div>
    ${c ? `<button type="button" class="btn ghost" data-act="cat-ops" data-id="${esc(id)}">${L("Voir tout l'historique de cette catégorie")}</button>` : ""}`, null, "#sheet-title");
}
