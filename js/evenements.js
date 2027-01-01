"use strict";
/* ================= événements ================= */
document.addEventListener("click", e => {
  if (e.target.id === "wrap") return closeSheet();
  if (e.target.id === "pick") return closePick();
  if (e.target.id === "phv") return closePhoto();
  const el = e.target.closest("[data-act]"); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (e.target.id === "cal") return closeCal();
  if (a === "pick") return openPick(el.dataset.for);
  if (a === "pick-opt") return pickOpt(+el.dataset.i);
  if (a === "pick-sub") { pkCtx.sub = el.dataset.v; renderPickTree(true); announce(el.dataset.v && cat(el.dataset.v) ? cat(el.dataset.v).name : ""); return; }
  if (a === "pick-add") { pkCtx.add = {par: el.dataset.par || "", name: el.dataset.name || ""}; renderPickTree(); return; }
  if (a === "pick-add-cancel") { pkCtx.add = null; renderPickTree(true); const b = $("#pick").querySelector(".pk-add"); if (b) b.focus(); return; }
  if (a === "pick-back") { const v = pkCtx.sub; pkCtx.sub = ""; renderPickTree(false); const b = $("#pick").querySelector(`[data-v="${CSS.escape(v)}"]`); if (b) b.focus(); return; }
  if (a === "pick-close") return closePick();
  if (a === "pin") return pinPress(el.dataset.k);
  if (a === "pin-forgot") return renderLock("forgot");
  if (a === "lock-back") { renderLock(); return $("#lock-t").focus(); }
  if (a === "lock-erase") { try { localStorage.removeItem(LS); delete P.lock; delete P.bank; savePrefs(); indexedDB.deleteDatabase("flousi"); } catch (x) {} return (NATIVE ? syForget().then(bankForget).then(() => NFS.del("floussi/donnees.json")).then(() => NFS.del(WIDGET_FILE)).then(() => NFS.list("floussi/instantanes")).then(ls => Promise.all(ls.map(n => NFS.del("floussi/instantanes/" + n)))).then(() => NFS.list("floussi/photos")).then(ls => Promise.all(ls.map(n => NFS.del("floussi/photos/" + n)))) : Promise.resolve()).finally(() => location.reload()); }
  if (a === "pin-on" || a === "pin-change" || a === "pin-off") return openPin(a.slice(4));
  if (a === "lock-now") return showLock();
  if (a === "copy-stop") { P.autoCopy = false; savePrefs(); closeSheet(); render(); return toast(L("Copie quotidienne désactivée. Les copies déjà rangées restent dans Fichiers : supprimez-les si vous le souhaitez.")); }
  if (a === "fc") { fcH = el.dataset.v; return render(); }
  if (a === "cal") openCal(el.dataset.for);
  else if (a === "cal-pick") pickDate(el.dataset.d);
  else if (a === "cal-ok") pickDate(calCtx.sel || $("#" + CSS.escape(calCtx.id)).value);
  else if (a === "cal-nav") { const n = +el.dataset.n; calCtx.view = shiftMonth(calCtx.view, n); calCtx.focus = shiftMonth(calCtx.focus.slice(0, 7), n) + calCtx.focus.slice(7); renderCal(false); }
  else if (a === "cal-close") closeCal();
  else if (a === "day-clear") { dayFilter = ""; render(); announce(L("Tout le mois")); }
  else if (a === "close") closeSheet();
  else if (a === "skip") { e.preventDefault(); const t = $("#view").querySelector("h2, button, a, input") || $("#title"); if (!t.matches("button,a,input")) t.setAttribute("tabindex", "-1"); t.focus(); }
  else if (a === "new-tx") openTx(null, el.dataset.k);
  else if (a === "edit-tx") openTx(keptTx().find(t => t.id === id));
  else if (a === "tpl-new") { const tp = TPL().find(x => x.id === id); if (!tp) return; openTx(null, tp.t); tplApply(tp); renderTx("f-amt"); announce(Lf("Modèle « {n} » repris. Vérifiez puis enregistrez.", {n: tplLabel(tp)})); }
  else if (a === "tpl-use") { const tp = TPL().find(x => x.id === id); if (!tp || !draft) return; readTx(); tplApply(tp); renderTx("f-amt"); announce(Lf("Modèle « {n} » repris. Vérifiez puis enregistrez.", {n: tplLabel(tp)})); }
  else if (a === "tpl-save") saveTemplate();
  else if (a === "zakat-pay") zakatPay();
  else if (a.startsWith("dar-")) darAction(a, el);
  else if (a.startsWith("goal-")) goalAction(a, el);
  else if (a.startsWith("rep-")) repAction(a, el);
  else if (a === "cat-open") { if (!draft) return; readTx(); const c = cat(draft.cat); openPick("f-cat", c && c.parent ? c.parent : ""); }
  else if (a === "cat-tile") { if (!draft) return; const c = el.dataset.id;
    readTx(); draft.cat = c; draft.catTouched = true; draft.catAuto = false; markTiles(); const tb = $("#sheet").querySelector(`.ctile[data-id="${CSS.escape(c)}"]`); if (tb) tb.focus({preventScroll: true}); announce(L("Catégorie : ") + catLabel(c)); }
  else if (a === "acc-pill") { if (!draft) return; readTx(); draft.acc = el.dataset.id; const top = $("#sheet").scrollTop; renderTx(`.apill[data-id="${CSS.escape(el.dataset.id)}"]`); $("#sheet").scrollTop = top; announce(L("Compte : ") + acc(el.dataset.id).name); }
  else if (a === "date-q") { setDateField("f-date", el.dataset.d); if (draft) draft.date = el.dataset.d; announce(longDate(el.dataset.d)); }
  else if (a === "op-view") { P.opView = el.dataset.v; savePrefs(); render(); const b = $("#view").querySelector('[data-act="op-view"]'); if (b) b.focus(); announce(el.dataset.v === "cal" ? L("Calendrier") : L("Liste")); }
  else if (a === "cal-day") { calDay = el.dataset.d; render(); const b = $("#view").querySelector(`.mc-d[data-d="${calDay}"]`); if (b) b.focus(); const x = calData(calM)[calDay]; announce(x ? plur(x.tx.length, L("opération"), L("opérations")) + (x.due.length + x.plan.length ? ", " + plur(x.due.length + x.plan.length, L("échéance à payer"), L("échéances à payer")) : "") : L("Rien ce jour-là")); }
  else if (a === "calm") { calM = shiftMonth(calM, +el.dataset.n); calDay = calM === today().slice(0, 7) ? today() : calM + "-01"; render(); const b = $("#view").querySelector(`[data-act="calm"][data-n="${el.dataset.n}"]`); if (b) b.focus(); }
  else if (a === "cal-today") { calM = today().slice(0, 7); calDay = today(); render(); const b = $("#view").querySelector(".mc-d.sel"); if (b) b.focus(); }
  else if (a === "new-on-day") { openTx(null, "dep"); readTx(); draft.date = el.dataset.d; renderTx("f-amt"); }
  else if (a === "tpl-edit") { const tp = TPL().find(x => x.id === id); if (!tp) return;
    openSheet(head(L("Renommer le modèle")) + `<form novalidate><label class="f"><span>${L("Nom affiché")}</span><input type="text" id="tp-name" maxlength="30" value="${esc(tplLabel(tp))}"></label><div class="err" id="f-err" role="alert"></div><div class="actions"><button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`,
      () => { const v = $("#tp-name").value.trim(); if (!v) return err(L("Donnez un nom au modèle."), "tp-name"); tp.name = v; touch("meta"); closeSheet(); render(); toast(L("Modèle renommé")); }, "#tp-name"); }
  else if (a === "tpl-del") { const i = TPL().findIndex(x => x.id === id); if (i < 0) return; const tp = TPL().splice(i, 1)[0]; touch("meta"); render();
    toastUndo(L("Modèle supprimé"), () => { TPL().splice(i, 0, tp); touch("meta"); render(); announce(L("Modification annulée")); }); }
  else if (a === "sug") { const t = allTx().find(x => x.id === id); if (!t || !draft) return; readTx(); draft.note = t.note; if (cats(draft.t).some(c => c.id === t.cat)) draft.cat = t.cat; if (acc(t.acc)) draft.acc = t.acc; if (!parseAmt(draft.amtS)) draft.amtS = plain(Math.abs(t.amt)); draft.catTouched = !!draft.cat; if (!draft.tagsS && tagsOf(t).length) draft.tagsS = tagsOf(t).join(", "); renderTx("f-amt"); announce(L("Repris : ") + t.note + ", " + catLabel(draft.cat)); }
  else if (a === "tag-add") { readTx(); const cur0 = parseTags(draft.tagsS); cur0.push(el.dataset.v); draft.tagsS = parseTags(cur0.join(",")).join(", "); renderTx("f-tags"); announce(L("Étiquette ajoutée : ") + el.dataset.v); }
  else if (a === "due-x") { dueOpen = dueOpen === el.dataset.k ? "" : el.dataset.k; render(); }
  else if (a === "op-search") { const on = !(opSearch || query.trim() || opTag); opSearch = on; if (!on) { query = ""; opTag = ""; } render(); const t = on ? $("#q") : $("#view").querySelector('[data-act="op-search"]'); if (t) t.focus(); if (!on) announce(plur(opsList().length, L("opération"), L("opérations"))); }
  else if (a === "op-tag") { opTag = opTag === el.dataset.v ? "" : el.dataset.v; render(); announce(opTag ? "#" + opTag + ", " + plur(opsList().length, L("opération"), L("opérations")) : L("Toutes les étiquettes")); }
  else if (a === "tk-amt") tkAmt(+el.dataset.v);
  else if (a === "ph-view") openPhoto(draft && draft.photo);
  else if (a === "phv-close") closePhoto();
  else if (a === "ph-del") { if (!draft) return; draft.photo = null; $("#ph-box").innerHTML = phBox(draft); $("#f-photo").focus(); announce(L("Photo retirée. Elle sera supprimée à l'enregistrement.")); }
  else if (a === "bil-month") { const n = +el.dataset.n, nm = shiftMonth(bilM, n); if (nm > today().slice(0, 7)) return; bilM = nm; render(); announce(monthName(bilM)); }
  else if (a === "print") { try { window.print(); } catch (x) { toast(L("L'impression n'est pas disponible ici.")); } }
  else if (a === "del-tx") { const t = draft.id, g = draft.grp; confirmSheet(L("Supprimer cette opération ? Les soldes seront recalculés."), L("Supprimer"), () => { const ms = new Set(); (g ? keptTx().filter(x => x.grp === g).map(x => x.id) : [t]).forEach(i => { const m = removeTx(i); if (m) ms.add("tx-" + m); }); touch(...ms); render(); toastDel(L("Opération supprimée")); }); }
  else if (a === "new-rec") openRec();
  else if (a === "edit-rec") openRec(recOf(id));
  else if (a === "del-rec") { const rid = draft.id; confirmSheet(L("Supprimer cette récurrence ? Les opérations déjà créées sont conservées."), L("Supprimer"), () => { S.meta.recurring = S.meta.recurring.filter(r => r.id !== rid); touch("meta"); render(); toastDel(L("Récurrence supprimée")); }); }
  else if (a === "rec-ok" || a === "rec-pay" || a === "rec-skip" || a === "rec-unpay") {
    const r = recOf(id); if (!r) return; const d = el.dataset.d || (dues(r)[0] || {}).date; if (!d) return;
    const snap = clone(S), key = focusKey(el);
    if (a === "rec-skip") recSkip(r, d); else if (a === "rec-unpay") recUnpay(r, d, el.dataset.tx); else recPay(r, d);
    if (draft && a === "rec-unpay" && !$("#wrap").hidden) closeSheet();
    render(); const back = key && document.querySelector(key); if (back) back.focus();
    const msg = (a === "rec-skip" ? L("Échéance ignorée : ") : a === "rec-unpay" ? (r.t === "rev" ? L("Marquée non reçue : ") : L("Marquée impayée : ")) : (r.t === "rev" ? L("Marquée reçue : ") : L("Marquée payée : "))) + recTitle(r) + L(" du ") + longDate(d);
    toastUndo(msg, () => { S = snap; touch(...docIds()); render(); announce(L("Modification annulée")); });
  }
  else if (a === "plan-pay") {
    const t = planTx().find(x => x.id === id); if (!t) return; const snap = clone(S), key = focusKey(el), early = t.date > today(), ttl = planDue(planGroups([t])[0]).title;
    planPay(t); render(); const back = key && document.querySelector(key); if (back) back.focus();
    toastUndo(L("Marquée payée : ") + ttl + (early ? L(", à la date d'aujourd'hui") : ""), () => { S = snap; touch(...docIds()); render(); announce(L("Modification annulée")); });
  }
  else if (a === "plan-pay-form") { const c = $("#f-plan"); if (!draft || !c) return; c.checked = false; if ($("#f-date").value > today()) setDateField("f-date", today()); saveTx(); }
  else if (a === "month") { month = shiftMonth(month, +el.dataset.n); dayFilter = ""; render(); announce(cap1(monthName(month))); }
  else if (a === "pick-month") { const m = el.dataset.m; statPer("custom", {from: m + "-01", to: lastDay(m)}); render(); announce(L("Période : ") + monthName(m)); }
  else if (a === "cur") { cur = el.dataset.c; render(); }
  else if (a === "filter") { filter = el.dataset.f; render(); announce(plur(opsList().length, L("opération"), L("opérations"))); }
  else if (a === "loan") openLoanDetail(id);
  else if (a === "new-loan") openNewLoan();
  else if (a === "loanfilter") { loanFilter = el.dataset.v; render(); }
  else if (a === "move") { const l = loan(id); if (l) openMove(l, el.dataset.mv); }
  else if (a === "edit-loan") { const l = loan(id); if (l) openLoanEdit(l); }
  else if (a === "del-loan") {
    const l = loan(id); if (!l) return;
    confirmSheet(l.kind === "lent" ? L("Supprimer ce prêt et tous ses mouvements ? Les soldes des comptes seront recalculés.") : L("Supprimer cet emprunt et tous ses mouvements ? Les soldes des comptes seront recalculés."), L("Supprimer"), () => {
      const ms = new Set(); rawTx().filter(t => t.t === "pret" && t.loan === l.id).forEach(t => { const m = removeTx(t.id); if (m) ms.add("tx-" + m); });
      S.meta.loans = S.meta.loans.filter(x => x.id !== l.id); touch("meta", ...ms); render(); toastDel(L("Supprimé"));
    });
  }
  else if (a === "del-move") {
    const {l, t} = moveCtx || {}; if (!t) return;
    const s = loanState(l); if (t.mv === "base" && s.principal - t.amt < s.repaid) return err(L("Supprimez d'abord les remboursements : ils dépasseraient le montant restant."));
    confirmSheet(L("Supprimer ce mouvement ? Les soldes seront recalculés."), L("Supprimer"), () => { const m = removeTx(t.id); if (m) touch("tx-" + m); render(); toastDel(L("Mouvement supprimé")); });
  }
  else if (a === "move-off") { /* annuler un remboursement sans le supprimer */
    const {l, t} = moveCtx || {}; if (!t || t.mv !== "remb") return;
    touch(...putTx({...t, off: true}, t.id)); closeSheet(); render(); openLoanDetail(l.id); toast(L("Remboursement annulé. Il reste dans l'historique et peut être rétabli."));
  }
  else if (a === "move-on") { /* rétablir un remboursement annulé */
    const t = rawTx().find(x => x.id === id), l = t && loan(t.loan); if (!l) return;
    const s = loanState(l); if (s.repaid + t.amt > s.principal) return toast(L("Impossible de le rétablir : il dépasserait le reste dû."));
    const n = {...t}; delete n.off; touch(...putTx(n, t.id)); render(); openLoanDetail(l.id); toast(L("Remboursement rétabli"));
  }
  else if (a === "settle") openSettle(el.dataset.p, el.dataset.c);
  else if (a === "person") openPersonDetail(el.dataset.p);
  else if (a === "car-go") { const tr = el.closest(".car").querySelector(".car-t"); carGo(tr, +el.dataset.n, true); }
  else if (a === "statview") { statView = el.dataset.v; anaSel = ""; $("#view").scrollTop = 0; render(); }
  else if (a === "ana") { anaSel = el.dataset.v; render(); const h = $("#view .ana-t") || $("#view .seg.wide"); if (h) { h.setAttribute("tabindex", "-1"); h.scrollIntoView({block: "start"}); h.focus({preventScroll: true}); } }
  else if (a === "cat-all") { catAll = el.dataset.v === "1"; render(); }
  else if (a === "statkind") { statKind = el.dataset.v; statView = "cat"; render(); }
  else if (a === "stat-more") statMenuSet(!statMenu, true);
  else if (a === "stat-hide") openStatHide();
  else if (a === "stat-unhide") { statHide.clear(); statHideCat.clear(); render(); announce(L("Tout est affiché")); const b = $("#stat-more"); if (b) b.focus(); }
  else if (a === "period") openPeriod(el.dataset.t);
  else if (a === "op-month") { const m = shiftMonth(opRange.from.slice(0, 7), +el.dataset.n); opRange = {from: m + "-01", to: lastDay(m)}; opPreset = m === today().slice(0, 7) ? "month" : "custom"; render(); announce(cap1(monthName(m)) + ", " + plur(opsList().length, L("opération"), L("opérations"))); }
  else if (a === "acc-ops") accOps(id);
  else if (a === "acc-big-n") { accBigN = +el.dataset.v || 30; render(); }
  else if (a === "cur-ops") curOps(el.dataset.c);
  else if (a === "hide-amt") { P.hideAmt = !P.hideAmt; savePrefs(); render(); const b = $("#view").querySelector(".eye-b"); if (b) b.focus(); announce(P.hideAmt ? L("Montants cachés") : L("Montants affichés")); }
  else if (a === "pins") openPins();
  else if (a === "ban-accs") openBanAccs();
  else if (a === "ban-all") { document.querySelectorAll('input[name="ban"]').forEach(x => x.checked = true); announce(L("Tous les comptes cochés")); }
  else if (a === "neg") { const inp = document.getElementById(el.dataset.for); if (inp) { const x = inp.value.trim().replace(/^−/, "-"); inp.value = x.startsWith("-") ? x.slice(1) : "-" + x; inp.dispatchEvent(new Event("input", {bubbles: true})); inp.focus(); announce(inp.value.startsWith("-") ? L("Montant négatif") : L("Montant positif")); } }
  else if (a === "calc") { readTx(); draft.calc = P.calc = !draft.calc; savePrefs(); renderTx("f-calc"); announce(draft.calc ? L("Calculette ouverte") : L("Calculette fermée")); }
  else if (a === "calc-k") calcKey(el.dataset.k);
  else if (a === "dit") ditToggle();
  else if (a === "dit-go") ditApply();
  else if (a === "bank-open") bankOpen(el.dataset.id);
  else if (a === "bank-drop") { const was = bankP().list; bankDrop(el.dataset.id); render(); toastUndo(L("Proposition ignorée"), () => { bankP().list = was; savePrefs(); render(); }); }
  else if (a === "dit-mic") ditMic();
  else if (a === "part-add") { readTx(); const l = draft.parts[draft.parts.length - 1]; draft.parts.push({amtS: "", cat: l.cat, acc: l.acc}); renderTx("p-amt-" + (draft.parts.length - 1)); }
  else if (a === "part-del") { readTx(); draft.parts.splice(+el.dataset.i, 1); renderTx("p-amt-0"); }
  else if (a === "preset") { const pp = el.dataset.p; if (periodTarget === "ops") { opPreset = pp; opRange = presetRange(pp); } else statPer(pp); closeSheet(); render(); announce(L("Période : ") + (PRESETS.find(x => x[0] === pp) || [0, ""])[1]); }
  else if (a === "stat-accs") openStatAccs();
  else if (a === "stat-cats") openStatCats();
  else if (a === "stat-cats-off") { statCats.clear(); render(); announce(statCatLabel()); const b = $("#st-cats"); if (b) b.focus(); }
  else if (a === "sc-none") { document.querySelectorAll('input[name="sc"]').forEach(x => x.checked = false); announce(L("Toutes les catégories")); }
  else if (a === "sa-pick") { const c = el.dataset.c; document.querySelectorAll('input[name="sa"]').forEach(x => x.checked = c === "ALL" || acc(x.value).cur === c); announce(c === "ALL" ? L("Tous les comptes cochés") : Lf("Comptes en {n} cochés", {n: plural(c)})); }
  else if (a === "catview") { catView = el.dataset.v; render(); }
  else if (a === "sav-m") savShow(el);
  else if (a === "balmode") { balMode = el.dataset.v; render(); }
  else if (a === "bilmode") { bilMode = el.dataset.v; render(); }
  else if (a === "yr-year") { const ny = yrY + (+el.dataset.n); if (ny > +today().slice(0, 4)) return; yrY = ny; render(); announce(String(yrY)); }
  else if (a === "yr-share") yrShare();
  else if (a === "yr-open") { yrY = el.dataset.y ? +el.dataset.y : yrDefault(); location.hash = "annee"; }
  else if (a === "yr-later") { P.yrSeen = yrDefault(); savePrefs(); render(); $("#title").focus(); }
  else if (a === "bil-year") { const ny = bilY + (+el.dataset.n); if (ny > +today().slice(0, 4)) return; bilY = ny; render(); announce(String(bilY)); }
  else if (a === "cat-fold") { const o = catShut(id); catFold([id], o); render(); announce(catName(id) + " : " + (o ? L("sous-catégories affichées") : L("sous-catégories masquées"))); }
  else if (a === "cat-fold-all") { const o = el.dataset.v === "open"; catFold(cats(catKind).filter(c => !c.parent && kids(c.id).length).map(c => c.id), o); render(); $("#view").querySelector('[data-act="cat-fold-all"]').focus({preventScroll: true}); announce(o ? L("sous-catégories affichées") : L("sous-catégories masquées")); }
  else if (a === "cat-fav") { const c = cat(id); if (!c) return; if (c.fav) delete c.fav; else c.fav = true; touch("meta"); render(); toast(c.fav ? Lf("{n} : ajoutée aux favorites", {n: c.name}) : Lf("{n} : retirée des favorites", {n: c.name})); }
  else if (a.startsWith("ask-")) askAction(a, el);
  else if (a.startsWith("sm-")) smAction(a, el);
  else if (a === "cat-ops") catOps(id);
  else if (a === "cat-ops-end") { catOpsEnd(); render(); $("#title").focus(); announce(plur(opsList().length, L("opération"), L("opérations"))); }
  else if (a === "op-more") { const n = opMax; opMax += 300; render(); const r = $("#tx-list").querySelectorAll("[data-act=edit-tx]")[n]; if (r) r.focus({preventScroll: true}); }
  else if (a === "catkind") { catKind = el.dataset.v; render(); }
  else if (a === "grip") { if (!dgBlock) openCatOrder(id); }
  else if (a === "grip-acc") { if (!dgBlock) openAccOrder(id); }
  else if (a === "mv-acc") {
    const ac = acc(id); if (!ac) return;
    const ids = accSorted().map(x => x.id), i = ids.indexOf(id), v = el.dataset.v;
    ids.splice(i, 1); const j = v === "up" ? Math.max(0, i - 1) : v === "down" ? Math.min(ids.length, i + 1) : v === "first" ? 0 : ids.length; ids.splice(j, 0, id);
    const ok = reorderAccs(ids); touch("meta"); render(); openAccOrder(id);
    const nb = $("#sheet").querySelector(`[data-act="mv-acc"][data-v="${v}"]:not([disabled])`) || $("#sheet").querySelector('[data-act="mv-acc"]:not([disabled])'); if (nb) nb.focus();
    const k = accSorted().map(x => x.id).indexOf(id);
    announce(ac.name + " " + L("en position") + " " + (k + 1) + " / " + ids.length + (ok ? "" : ". " + L("Les comptes en évidence sur l'Accueil restent en tête des listes.")));
  }
  else if (a === "mv-cat") {
    const c = cat(id); if (!c) return;
    const {l, lo, hi} = catSib(c), sib = l.map(x => x.id), i = sib.indexOf(id), v = el.dataset.v;
    sib.splice(i, 1); const j = v === "up" ? Math.max(lo, i - 1) : v === "down" ? Math.min(hi, i + 1) : v === "first" ? lo : hi; sib.splice(j, 0, id);
    reorderCats(sib); touch("meta"); render(); openCatOrder(id);
    const nb = $("#sheet").querySelector(`[data-act="mv-cat"][data-v="${v}"]:not([disabled])`) || $("#sheet").querySelector('[data-act="mv-cat"]:not([disabled])'); if (nb) nb.focus();
    announce(c.name + " " + L("en position") + " " + (j + 1) + " / " + sib.length);
  }
  else if (a === "cat-detail" && tab === "rapports") el.closest(".donut") ? repSlice(id) : repDetail(id);
  else if (a === "cat-detail") { if (el.dataset.k) statKind = el.dataset.k; openCatDetail(id); }
  else if (a === "fs") fsOpen(el.dataset.k);
  else if (a.startsWith("sync-")) syAction(a, el);
  else if (a === "pro" || a === "pro-mark") openPro(el.dataset.why);
  else if (a === "pro-buy") proBuy(el.dataset.plan);
  else if (a === "pro-plan") proPick(el.dataset.plan);
  else if (a === "eom-later") { P.eomSeen = shiftMonth(today().slice(0, 7), -1); savePrefs(); render(); $("#title").focus(); }
  else if (a === "transfer-prep") { if (canCloud()) doCloudBackup(); else doBackup(); }
  else if (a === "go-transfer") { proBack = null; closeSheet(); location.hash = "transfert"; }
  else if (a === "pro-restore") proRestore();
  else if (a === "pro-manage") proManage();
  else if (a === "pro-go") proGo(el.dataset.h);
  else if (a === "pro-code") proCode();
  else if (a === "fs-close") fsClose();
  else if (a === "zoom") { const z = el.parentElement.previousElementSibling; if (!z || !z.classList.contains("zoomable")) return; const r = z.getBoundingClientRect(), s = zGet(z).s; el.dataset.z === "reset" ? zSet(z, 1, 0, 0) : zAround(z, el.dataset.z === "in" ? s * 1.5 : s / 1.5, r.width / 2, r.height / 2); }
  else if (a === "new-acc") { if (!overLimit("acc", S.meta.accounts.length)) openAcc(); }
  else if (a === "edit-acc") openAcc(acc(id));
  else if (a === "del-acc") {
    if (keptTx().some(t => t.acc === id || t.to === id) || S.meta.recurring.some(r => r.acc === id || r.to === id)) return err(L("Ce compte est utilisé par des opérations ou des récurrences. Supprimez-les ou déplacez-les d'abord."));
    confirmSheet(L("Supprimer ce compte ?"), L("Supprimer"), () => { S.meta.accounts = S.meta.accounts.filter(x => x.id !== id); touch("meta"); render(); toastDel(L("Compte supprimé")); });
  }
  else if (a === "new-cat") openCat(null, el.dataset.k);
  else if (a === "new-subcat") { const p = cat(id); if (p) openCat(null, p.kind, p.id); }
  else if (a === "edit-cat") openCat(cat(id));
  else if (a === "sim-cat") openCatSim(el.dataset.k);
  else if (a === "merge-cat") openCatMerge(el.dataset.k, id);
  else if (a === "del-cat") { const c = cat(id); if (c) openCatDelete(c); }
  else if (a === "new-budget") { if (overLimit("bud", budCount())) return; if (!cats("dep").length) return toast(L("Créez d'abord une catégorie de dépense.")); openBudget(); }
  else if (a === "new-budget-all") openBudget(null, true);
  else if (a === "edit-budget") openBudget(S.meta.budgets.find(b => b.id === id));
  else if (a === "del-budget") confirmSheet(L("Supprimer ce budget ?"), L("Supprimer"), () => { S.meta.budgets = S.meta.budgets.filter(b => b.id !== id); touch("meta"); render(); toastDel(L("Budget supprimé")); });
  else if (a === "new-cur") { if (!overLimit("cur", S.meta.currencies.length)) openCur(); }
  else if (a === "fx-now") fxNow();
  else if (a === "edit-cur") openCur(curOf(el.dataset.c));
  else if (a === "del-cur") {
    const code = el.dataset.c; if (curUsed(code)) return err(L("Cette devise est utilisée par un compte, un budget ou un prêt."));
    confirmSheet(L("Supprimer cette devise ?"), L("Supprimer"), () => { S.meta.currencies = S.meta.currencies.filter(c => c.code !== code); touch("meta"); render(); toastDel(L("Devise supprimée")); });
  }
  else if (a === "mp-csv") { const r = mpLast; mpLast = null; closeSheet(); if (r) openImport(r); }
  else if (a === "export") { if (!allTx().length) return toast(L("Aucune opération à exporter.")); offerFile("operations-" + today() + ".csv", csv(), L("Fichier CSV exporté")); }
  else if (a === "backup") doBackup();
  else if (a === "cloud-backup") doCloudBackup();
  else if (a === "inst-skip") { const d = new Date(); d.setDate(d.getDate() + 7); P.instSkip = ymd(d); savePrefs(); render(); $("#title").focus(); }
  else if (a === "off-skip") { const d = new Date(); d.setDate(d.getDate() + 30); P.offSkip = ymd(d); savePrefs(); render(); $("#title").focus(); }
  else if (a === "daily-skip") { P.skipDay = today(); savePrefs(); render(); $("#title").focus(); }
  else if (a === "snap-restore") { const d = el.dataset.d; IDB.get("snap-" + d).then(data => { if (data) restoreBackup({data, exportedAt: d + "T12:00:00"}); else toast(L("Cette copie est introuvable.")); }); }
  else if (a === "start") openStart();
  else if (a === "tuto") tutoOpen();
  else if (a === "tuto-go") tutoGo(+el.dataset.n);
  else if (a === "tuto-end") tutoClose();
  else if (a === "steps-off") { P.stepsOff = 1; savePrefs(); render(); $("#title").focus(); }
  else if (a === "reset") confirmSheet(L("Effacer tous les comptes, opérations, prêts, récurrences et budgets, ainsi que les copies de sécurité et les photos de tickets ? Cette action est définitive. Pensez à enregistrer une sauvegarde avant.") + (NATIVE ? " " + L("Les sauvegardes rangées dans Fichiers ne sont pas effacées.") : "") + (syOn() ? " " + L("La synchronisation s'arrête sur cet appareil ; vos autres appareils gardent leurs données.") : ""), L("Tout effacer"), () => {
    syForget(); bankForget();
    const ids = Object.keys(S.months).map(m => "tx-" + m), ph = [...new Set(rawTx().filter(t => t.ph).map(phKeyOf))];
    ids.forEach(i => getDoc(i).items = []); S.meta = startMeta(base()); cur = base(); undoSnap = null; flowsDirty(); render(); toast(L("Données effacées"));
    /* les copies de sécurité et les photos d'abord, l'enregistrement ensuite : la copie du jour repart ainsi des données vides */
    purgeCopies(ph).finally(() => { touch("meta", ...ids); if (tab === "donnees") render(); });
  });
});
document.addEventListener("toggle", e => { const k = e.target.dataset && e.target.dataset.fold; if (!k) return; P.fold = P.fold || {}; P.fold[k] = e.target.open; savePrefs(); }, true);
document.addEventListener("submit", e => { e.preventDefault(); if (e.target.id === "q-form") return askRun($("#q-in").value, true); if (onSubmit) onSubmit(); });
document.addEventListener("change", async e => {
  const id = e.target.id, nm = e.target.name;
  if (draft && (id === "f-split" || nm === "t" || nm === "mode" || id === "f-acc" || id === "f-to" || id === "f-rep" || id === "f-plan" || id === "f-repeat")) { readTx(); renderTx(id || (nm && document.querySelector(`input[name="${nm}"]:checked`)?.id)); return; }
  if (nm === "bk") { const p = e.target.value === "p"; $("#bk-p").hidden = !p; $("#bk-m").hidden = p; $("#f-lim-lab").textContent = p ? L("Plafond pour la période") : L("Plafond par mois"); }
  if (nm === "k") { const l = $("#f-acc-lab"); if (l) l.textContent = e.target.value === "lent" ? L("Compte d'où sort l'argent") : L("Compte où arrive l'argent"); }
  if (id === "m-keep" || nm === "mc") { mergeSync(); return; }
  if (id === "ov-cur") { P.ovCur = e.target.value; savePrefs(); render(); announce(L("Vue d'ensemble en ") + plural(e.target.value)); return; }
  if (id === "fx-auto") { fxToggle(e.target.checked); return; }
  if (id === "base-cur") { setBase(e.target.value); return; }
  if (draft && id === "f-cat") { draft.catTouched = true; draft.cat = e.target.value; markTiles(); const tb = $("#f-cat-btn"); if (tb) tb.focus(); announce(L("Catégorie : ") + catLabel(draft.cat)); return; }
  if (draft && id === "f-date") { setDateField("f-date", e.target.value); draft.date = e.target.value; const tm = document.getElementById("f-date-tm"); if (tm) draft.time = tm.value; }
  if (id === "yr-hide") { yrHide = e.target.checked; render(); const b = $("#yr-hide"); if (b) b.focus(); announce(yrHide ? L("Montants cachés") : L("Montants affichés")); return; }
  if (id === "bank-acc") { bankP().acc = e.target.value; savePrefs(); return; }
  if (e.target.name === "sc") { statCatTick(e.target); return; }
  if (id === "yr-loans") { P.yrLoan = e.target.checked; savePrefs(); render(); announce(P.yrLoan ? L("Prêts et emprunts comptés") : L("Prêts et emprunts non comptés")); return; }
  if (id === "cat-az") { P.catMan = !e.target.checked; savePrefs(); render(); return; }
  if (id === "q-all") { searchAll = e.target.checked; render(); announce(plur(opsList().length, L("résultat"), L("résultats"))); return; }
  if ((id === "f-ticket" || id === "f-ticket2") && e.target.files[0] && draft) { tkFile(e.target.files[0]); return; }
  if (id === "f-photo" && e.target.files[0] && draft) {
    try { readTx(); draft.photo = await toPhoto(e.target.files[0]); $("#ph-box").innerHTML = phBox(draft); const b = $("#sheet").querySelector(".ph-thumb"); if (b) b.focus(); announce(L("Photo ajoutée")); }
    catch (x) { err(L("Cette image n'a pas pu être lue. Essayez une photo au format JPEG ou PNG.")); }
    return;
  }
  if (id === "rec-acc") { recAcc = e.target.value; render(); announce(plur(recList().length, L("récurrence"), L("récurrences"))); return; }
  if (id === "op-acc") { opAcc = e.target.value; render(); announce(plur(opsList().length, L("opération"), L("opérations"))); return; }
  if (draft && /^p-(acc|cat)-/.test(id || "")) { readTx(); if (/^p-acc-/.test(id)) return renderTx(id); const pt = $("#p-total"); if (pt) pt.textContent = splitTotal(draft); return; }
  if (id === "ops-day") { dayFilter = e.target.value; if (dayFilter) month = dayFilter.slice(0, 7); render(); const n = opsList().length; announce(n ? plur(n, L("opération"), L("opérations")) : L("Aucune opération")); return; }
  if (id === "bal-date" && bal) { const i = bal.ser.findIndex(p => p.d === e.target.value); if (i >= 0) balShow(i); }
  if (nm === "pmode") { P.mode = e.target.value; savePrefs(); applyPrefs(); announce(L("Thème ") + e.target.nextElementSibling.textContent.toLowerCase()); }
  if (id === "lock-delay") { P.lock.delay = +e.target.value; savePrefs(); announce(e.target.selectedOptions[0].textContent); return; }
  if (id === "lock-bio") { const nm = bioName(); if (e.target.checked) { const ok = await bioRegister(); if (!ok) { e.target.checked = false; toast(nm + " " + L("n'a pas pu être activé ici.")); } else toast(nm + " " + L("activé")); } else { delete P.lock.bio; savePrefs(); toast(nm + " " + L("désactivé")); } return; }
  if (nm === "plang") { P.lang = e.target.value; savePrefs(); location.reload(); return; }
  if (nm === "pstyle") { P.style = e.target.value; savePrefs(); applyPrefs(); const sw = document.getElementById("paccent-" + accentKey()); if (sw) sw.checked = true; const cf = document.getElementById("accent-fs"); if (cf) cf.hidden = P.style === "ramadan"; announce(L("Style ") + e.target.nextElementSibling.textContent.toLowerCase()); }
  if (nm === "paccent") { if (P.style === "fissa") P.fAccent = e.target.value; else P.accent = e.target.value; savePrefs(); applyPrefs(); announce(L("Couleurs ") + THEMES[accentKey()].name); }
  if (id === "pautocopy") { P.autoCopy = e.target.checked; savePrefs(); announce(P.autoCopy ? L("Copie quotidienne activée") : L("Copie quotidienne désactivée")); return; }
  if (id === "pdaily") { P.daily = e.target.checked; savePrefs(); announce(P.daily ? L("Rappel quotidien activé") : L("Rappel quotidien désactivé")); return; }
  if (id === "pnotif") { notifEnable(e.target.checked); return; }
  if (id === "notif-h") { P.notifH = +e.target.value; savePrefs(); notifSync(); render(); announce(L("Heure des rappels : ") + hourLabel(notifH())); return; }
  if (id === "notif-when") { P.notifWhen = e.target.value; savePrefs(); notifSync(); render(); return; }
  if (id === "fc-ia") { P.fcIA = e.target.checked; savePrefs(); render(); const x = $("#fc-ia"); if (x) x.focus(); return announce(P.fcIA ? L("Habitudes comprises dans les prévisions") : L("Prévisions sans les habitudes")); }
  if (id === "pzoom") { P.zoom = e.target.checked; savePrefs(); applyPrefs(); announce(P.zoom ? L("Zoom de la page autorisé") : L("Zoom de la page désactivé, sauf graphiques")); }
  if (id === "c-img" && e.target.files[0] && catDraft) {
    try { catDraft.img = await toThumb(e.target.files[0]); const r = $("#cicon-img"); r.disabled = false; r.checked = true; $("#img-prev").innerHTML = `<img src="${catDraft.img}" alt="">`; announce(L("Image choisie comme icône")); }
    catch (x) { err(L("Cette image n'a pas pu être lue. Essayez une photo au format JPEG ou PNG.")); }
  }
  if (id === "csv-file" && e.target.files[0]) {
    const f = e.target.files[0]; e.target.value = "";
    try { if (await mpFiles([f])) return; const rows = parseCSV(decodeText(await f.arrayBuffer())); if (rows.length < 1 || rows[0].length < 2) return toast(L("Ce fichier ne ressemble pas à un CSV : il faut au moins deux colonnes.")); if (!S.meta.accounts.length) return toast(L("Créez d'abord un compte.")); openImport(rows); }
    catch (x) { toast(L("Le fichier n'a pas pu être lu.")); }
  }
  if (id === "mp-file" && e.target.files[0]) {
    const fs = [...e.target.files]; e.target.value = "";
    try { await mpFiles(fs, true); } catch (x) { toast(L("Le fichier n'a pas pu être lu.")); }
  }
  if (impCtx && impCtx.mp) { if (id && /^mp-(cur-|acc-|cat-|keep$)/.test(id)) mpChange(e.target); return; }
  if (id === "backup-file" && e.target.files[0]) {
    const f = e.target.files[0]; e.target.value = "";
    try { restoreBackup(JSON.parse(decodeText(await f.arrayBuffer()))); } catch (x) { toast(L("Ce fichier n'est pas une sauvegarde valide.")); }
  }
  if (impCtx && id && id.startsWith("imp-")) {
    if (id === "imp-head") { impCtx.head = e.target.checked; impCtx.map = impCtx.head ? guessMap(impCtx.rows[0]) : impCtx.map; readImport(); renderImport(); $("#imp-head").focus(); return; }
    readImport(); $("#imp-sum").innerHTML = impSummaryHtml();
  }
});
let selOnUp = false;
document.addEventListener("focusin", e => {
  const t = e.target; if (!t.matches || !t.matches('input[inputmode="decimal"]')) return;
  selOnUp = true; setTimeout(() => { try { t.select(); t.setSelectionRange(0, t.value.length); } catch (x) {} }, 0);
});
document.addEventListener("mouseup", e => { if (selOnUp && e.target.matches && e.target.matches('input[inputmode="decimal"]')) { e.preventDefault(); } selOnUp = false; });
document.addEventListener("touchend", e => { if (selOnUp && e.target.matches && e.target.matches('input[inputmode="decimal"]')) { setTimeout(() => { try { e.target.setSelectionRange(0, e.target.value.length); } catch (x) {} }, 30); } selOnUp = false; });
let searchT;
document.addEventListener("input", e => {
  if (draft && e.target.id === "f-amt") { const r = $("#f-amt-res"); if (r) r.textContent = calcRes(e.target.value, acc(draft.acc)); const g = $("#f-neg"); if (g) g.hidden = !/^\s*[-−]/.test(e.target.value); }
  if (draft && e.target.id === "f-amt") { const to = $("#f-amt-to"), a = acc(draft.acc), b = acc(draft.to); if (to && a && b && draft.autoTo !== false) to.value = autoTo(e.target.value, a, b); }
  if (draft && e.target.id === "f-amt-to") draft.autoTo = false;
  if (draft && draft.parts && /^p-amt-/.test(e.target.id)) { readTx(); const pt = $("#p-total"); if (pt) pt.textContent = splitTotal(draft); return; }
  if (e.target.id === "pk-q" && pkCtx && pkCtx.tree) { pkCtx.q = e.target.value; renderPickTree(false); return; }
  if (e.target.id === "pk-q") { const q = norm(e.target.value); document.querySelectorAll("#pick li").forEach(li => li.hidden = !!q && !li.dataset.n.includes(q)); return; }
  if (e.target.id === "icon-q") {
    const q = norm(e.target.value); let n = 0, last = null, any = false;
    document.querySelectorAll("#icons > *").forEach(el => {
      if (el.dataset.g) { if (last) last.hidden = !any; last = el; any = false; return; }
      const ok = !q || (el.dataset.n || "").includes(q); el.hidden = !ok; if (ok) { n++; any = true; }
    });
    if (last) last.hidden = !any; $("#icon-n").textContent = plur(n, L("icône"), L("icônes")); return;
  }
  if (draft && e.target.id === "f-note") { updateSugs(); return; }
  if (e.target.id === "cat-q") {
    catQ = e.target.value; $("#cat-res").innerHTML = catListHtml();
    clearTimeout(searchT); if (norm(catQ)) searchT = setTimeout(() => announce(catHitsSay(catHits(catKind, norm(catQ)).length)), 800); return;
  }
  if (e.target.id !== "q") return;
  query = e.target.value; opSearch = true; const pos = e.target.selectionStart; render();
  const q = $("#q"); q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {}
  clearTimeout(searchT); searchT = setTimeout(() => { const n = opsList().length; announce(n ? plur(n, L("opération trouvée"), L("opérations trouvées")) : L("Aucune opération trouvée")); }, 800);
});
/* catégories : la touche « Rechercher » du clavier le referme, pour voir les résultats */
document.addEventListener("keydown", e => { if (e.target.id === "cat-q" && e.key === "Enter" && !e.isComposing) e.target.blur(); });
document.addEventListener("keydown", e => {
  const g = e.target.closest && e.target.closest(".ctiles,.apills"); if (!g || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  const items = [...g.querySelectorAll("[role=radio]")], i = items.indexOf(e.target), rtl = document.documentElement.dir === "rtl";
  const dl = {ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -1, ArrowDown: 1}[e.key], n = items[(i + dl + items.length) % items.length];
  e.preventDefault(); items.forEach(x => x.tabIndex = -1); n.tabIndex = 0; n.focus();
});
document.addEventListener("keydown", e => {
  if (!e.target.classList || !e.target.classList.contains("mc-d")) return;
  const rtl = document.documentElement.dir === "rtl", map = {ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7};
  if (!(e.key in map)) return; e.preventDefault();
  const n = addDays(calDay, map[e.key]); calDay = n; calM = n.slice(0, 7); render(); const b = $("#view").querySelector(`.mc-d[data-d="${n}"]`); if (b) b.focus();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#phv") && !$("#phv").hidden) { e.preventDefault(); return closePhoto(); } if (e.key === "Escape" && !$("#wrap").hidden) closeSheet(); });
window.addEventListener("beforeprint", () => document.documentElement.setAttribute("data-mode", "light"));
window.addEventListener("afterprint", () => applyPrefs());
document.addEventListener("visibilitychange", () => { if (!document.hidden && S) { if (lastAuto !== today()) { runAuto(); render(); } setTimeout(remindLate, 600); } });
window.addEventListener("hashchange", () => { closeSheet(); route(); });
