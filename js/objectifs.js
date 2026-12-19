"use strict";
/* ================= objectifs d'épargne ================= *
   Un objectif (voyage, Aïd, voiture…) a une somme à atteindre, une date et un compte d'épargne.
   L'argent mis de côté est un virement ordinaire vers ce compte, marqué du champ goal (et un retrait,
   un virement depuis ce compte marqué de même) : le solde des comptes reste juste, rien n'est compté
   comme dépense ni comme revenu.
   Données : S.meta.goals = [{id, name, icon, color, target (centimes), date, acc, start (déjà mis de côté), created}]. */
const GOALS = () => S.meta.goals || (S.meta.goals = []);
const goal = id => GOALS().find(g => g.id === id);
const goalCur = g => (acc(g.acc) || {cur: base()}).cur;
const GOAL_ICONS = ["✈️", "🐑", "🚗", "🏠", "🕋", "🎓", "💒", "📱", "💻", "🏖️", "🎁", "🐷"];
const goalChip = g => chipHtml({icon: g.icon || "🐷", color: g.color || COLORS[2][0], name: g.name});
/* comptes qui peuvent alimenter l'objectif : même devise, autre que le compte d'épargne */
const goalOther = g => accSorted().filter(a => a.id !== g.acc && a.cur === goalCur(g));
const dayN = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
let goalSel = "";

function goalState(g) {
  let saved = g.start || 0; const moves = [];
  for (const t of allTx()) {
    if (t.goal !== g.id || t.t !== "vir") continue;
    const v = t.to === g.acc ? (t.amtTo ?? t.amt) : t.acc === g.acc ? -t.amt : 0;
    if (v) { saved += v; moves.push({t, v}); }
  }
  moves.sort((a, b) => b.t.date.localeCompare(a.t.date) || (b.t.time || "").localeCompare(a.t.time || ""));
  const t0 = today(), rest = Math.max(0, g.target - saved), done = saved >= g.target, late = !done && g.date < t0;
  const months = Math.max(1, (+g.date.slice(0, 4) * 12 + +g.date.slice(5, 7)) - (+t0.slice(0, 4) * 12 + +t0.slice(5, 7)));
  const perMonth = done || late ? 0 : Math.ceil(rest / months / 100) * 100;
  /* en bonne voie : au moins la part prévue à ce jour, en avançant régulièrement depuis la création */
  const from = g.created && g.created < g.date ? g.created : t0, span = dayN(g.date) - dayN(from), gone = Math.max(0, dayN(t0) - dayN(from));
  const s0 = g.start || 0, expected = span > 0 ? s0 + (g.target - s0) * Math.min(1, gone / span) : g.target;
  const st = done ? ["", L("Objectif atteint")] : late ? ["crit", L("Date dépassée")] : saved >= expected ? ["", L("En bonne voie")] : ["warn", L("En retard")];
  return {saved, rest, done, late, months, perMonth, moves, r: g.target ? Math.max(0, Math.min(1, saved / g.target)) : 0, cls: st[0], label: st[1]};
}

/* ---------- liste (écran Budgets et accueil) ---------- */
function goalRow(g) {
  const s = goalState(g), c = goalCur(g), pct = Math.round(s.r * 100);
  const sr = `${g.name} : ${say(s.saved, c)}${L(" mis de côté sur ")}${say(g.target, c)}, ${pct} %. ${s.label}. ${s.done ? "" : (s.late ? L("Il manque ") : L("Reste ")) + say(s.rest, c) + ", " + L("pour le ") + longDate(g.date) + ". "}${L("Ouvrir")}`;
  return `<li><button type="button" class="budget goal" data-act="goal-open" data-id="${esc(g.id)}" aria-label="${esc(sr)}"><span class="h"><span class="gl-n">${goalChip(g)}<b>${esc(g.name)}</b></span><span class="state ${s.cls}">${s.label}</span></span>
    <span class="track"><i class="${s.done ? "" : "gl"}" style="width:${pct}%"></i></span>
    <small><span class="num"><bdi>${fmt(s.saved, c)}</bdi>${L(" sur ")}<bdi>${fmt(g.target, c)}</bdi></span><span class="num">${s.done ? esc(L("Atteint, bravo !")) : `<bdi>${pct} %</bdi> · ${s.late ? `<span class="when soon">${esc(L("Date dépassée"))}</span>` : esc(dm(g.date))}`}</span></small></button></li>`;
}
function goalSection() {
  const list = GOALS();
  return `<h2 class="sec-h" id="goals-h">${L("Objectifs d'épargne")}</h2>
    ${list.length ? `<ul class="card rows" aria-labelledby="goals-h">${list.map(goalRow).join("")}</ul>` : `<p class="hint" style="margin:0 4px">${L("Mettez de l'argent de côté pour un projet : un voyage, l'Aïd, une voiture… Floussi suit vos progrès et vous dit combien mettre de côté chaque mois.")}</p>`}
    <button type="button" class="btn ghost" data-act="goal-new">＋ ${L("Nouvel objectif")}</button>`;
}

/* ---------- écran d'un objectif ---------- */
function vObjectif() {
  if (!goal(goalSel) && GOALS().length) goalSel = GOALS()[0].id;
  const g = goal(goalSel); if (!g) return backLink("budgets") + `<p class="empty card">${L("Cet objectif n'existe plus.")}</p>`;
  const s = goalState(g), c = goalCur(g), a = acc(g.acc), pct = Math.round(s.r * 100);
  const advice = s.done ? L("Objectif atteint, bravo ! Vous pouvez maintenant utiliser cet argent.")
    : s.late ? L("La date est passée. Il manque ") + fmt(s.rest, c) + L(" : choisissez une nouvelle date dans Modifier.")
    : L("Mettez de côté ") + fmt(s.perMonth, c) + (s.months > 1 ? L(" par mois pendant ") + plur(s.months, L("mois"), L("mois")) : L(" d'ici le ")+ dm(g.date)) + L(" pour y arriver.");
  const mv = ({t, v}) => {
    const o = acc(v > 0 ? t.acc : t.to), sr = (v > 0 ? L("Mis de côté") : L("Retiré")) + ", " + say(Math.abs(v), c) + ", " + longDate(t.date) + (o ? ", " + (v > 0 ? L("depuis ") : L("vers ")) + o.name : "") + ". " + L("Modifier");
    return `<li><button type="button" class="row" data-act="edit-tx" data-id="${esc(t.id)}" aria-label="${esc(sr)}">${chipHtml(null, v > 0 ? "＋" : "−")}<span class="t"><b>${v > 0 ? L("Mis de côté") : L("Retiré")}</b><small>${esc(dm(t.date))}${o ? " · " + (v > 0 ? L("depuis ") : L("vers ")) + esc(o.name) : ""}</small></span><span class="amt ${v > 0 ? "rev" : "dep"}">${v > 0 ? "+" : "−"}${fmt(Math.abs(v), c)}</span></button></li>`;
  };
  const startRow = g.start ? `<li><div class="row">${chipHtml(null, "🐷")}<span class="t"><b>${L("Déjà mis de côté au départ")}</b></span><span class="amt">${fmt(g.start, c)}</span></div></li>` : "";
  return backLink("budgets") + `<div class="card goal-top">
      ${goalChip(g)}
      <p class="dar-t">${esc(g.name)}</p>
      <p class="dar-pot num"${cntA(s.saved, "goal:" + g.id, {cur: c})}>${fmt(s.saved, c)}</p>
      <p class="hint" style="margin:0">${L("mis de côté sur ")}<bdi>${fmt(g.target, c)}</bdi> · <b><bdi>${pct} %</bdi></b></p>
      <span class="track gl-big" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(L("Progression"))}"><i class="${s.done ? "" : "gl"}" style="width:${pct}%"></i></span>
      <dl class="kv">
        <div><dt>${L("Date visée")}</dt><dd>${esc(longDate(g.date))}</dd></div>
        <div><dt>${L("Reste à mettre de côté")}</dt><dd class="num">${fmt(s.rest, c)}</dd></div>
        ${a ? `<div><dt>${L("Compte d'épargne")}</dt><dd>${esc(a.name)}</dd></div>` : ""}
        <div class="strong"><dt>${L("État")}</dt><dd><span class="state ${s.cls}">${s.label}</span></dd></div></dl>
      <p class="gl-adv">${esc(advice)}</p>
      <div class="actions gl-act"><button type="button" class="btn" data-act="goal-add" data-id="${esc(g.id)}">＋ ${L("Mettre de côté")}</button>${s.saved > 0 ? `<button type="button" class="btn ghost" data-act="goal-take" data-id="${esc(g.id)}">${L("Retirer")}</button>` : ""}</div>
    </div>
    <h2 class="sec-h">${L("Mouvements")}</h2>
    ${s.moves.length || startRow ? `<ul class="card rows">${s.moves.map(mv).join("")}${startRow}</ul>` : `<p class="empty card">${L("Rien de mis de côté pour l'instant. Touchez « Mettre de côté » pour faire le premier virement.")}</p>`}
    <div class="actions"><button type="button" class="btn ghost" data-act="goal-edit" data-id="${esc(g.id)}">${L("Modifier")}</button><button type="button" class="btn danger" data-act="goal-del" data-id="${esc(g.id)}">${L("Supprimer")}</button></div>
    <p class="hint">${L("Mettre de côté fait un virement vers le compte d'épargne choisi : vos soldes restent justes, et ce n'est compté ni comme dépense ni comme revenu.")}</p>`;
}

/* ---------- création / modification ---------- */
function openGoalEdit(g) {
  const sav = S.meta.accounts.find(a => /pargn|saving|ahorro|ادخار|توفير/i.test(a.name)) || accSorted()[0];
  const d1 = new Date(); d1.setFullYear(d1.getFullYear() + 1);
  const e = g || {name: "", icon: "✈️", target: 0, date: ymd(d1), acc: sav.id, start: 0};
  const names = Object.fromEntries(ICONS);
  openSheet(head(g ? L("Modifier l'objectif") : L("Nouvel objectif")) + `<form novalidate>
    <label class="f"><span>${L("Nom")}</span><input type="text" id="gl-name" maxlength="40" value="${esc(e.name)}" placeholder="${esc(L("Ex. Voyage d'été, Aïd, voiture"))}"></label>
    <fieldset><legend>${L("Icône")}</legend><div class="icons gl-ics">${GOAL_ICONS.map((x, i) => `<label><input type="radio" name="gl-ic" id="gl-ic-${i}" value="${x}" ${x === e.icon ? "checked" : ""}><span aria-hidden="true">${svgIcon(x) || x}</span><span class="sr">${esc(L(names[x] || "Objectif"))}</span></label>`).join("")}</div></fieldset>
    <div class="f2"><label class="f"><span>${L("Somme à atteindre")}</span><input type="text" inputmode="decimal" id="gl-amt" value="${e.target ? esc(plain(e.target)) : ""}" placeholder="0,00" autocomplete="off"></label>
      <div class="f"><span id="gl-date-lab">${L("Date visée")}</span>${dateInput("gl-date", esc(e.date), {})}</div></div>
    <div class="f2"><label class="f"><span>${L("Compte d'épargne")}</span><select id="gl-acc">${accOpts(e.acc)}</select></label>
      <label class="f"><span>${L("Déjà mis de côté (facultatif)")}</span><input type="text" inputmode="decimal" id="gl-start" value="${e.start ? esc(plain(e.start)) : ""}" placeholder="0,00" autocomplete="off"></label></div>
    <small class="hint" style="margin:-4px 0 0">${L("L'argent mis de côté pour cet objectif sera viré sur ce compte.")}</small>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="submit" class="btn">${L("Enregistrer")}</button></div></form>`, () => {
    const name = $("#gl-name").value.trim(), target = parseAmt($("#gl-amt").value), date = $("#gl-date").value, sv = $("#gl-start").value.trim(), start = sv ? parseAmt(sv) : 0;
    const ic = ($("#sheet").querySelector('input[name="gl-ic"]:checked') || {}).value || "🐷";
    if (!name) return err(L("Donnez un nom à l'objectif."), "gl-name");
    if (!(target > 0)) return err(L("Indiquez la somme à atteindre."), "gl-amt");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err(L("Choisissez une date."), "gl-date");
    if (!(start >= 0)) return err(L("Saisissez un montant supérieur à zéro, par exemple 125,50."), "gl-start");
    const x = {id: g ? g.id : "goal-" + uid(), name, icon: ic, color: g ? g.color : COLORS[(GOALS().length * 3 + 2) % COLORS.length][0], target, date, acc: $("#gl-acc").value, start, created: g ? g.created || today() : today()};
    if (g) GOALS()[GOALS().indexOf(g)] = x; else GOALS().push(x);
    touch("meta"); closeSheet(); goalSel = x.id;
    if (location.hash !== "#objectif") location.hash = "objectif"; else render();
    toast(g ? L("Objectif modifié") : L("Objectif créé : ") + name);
  }, "#gl-name");
}

/* mettre de côté (vers le compte d'épargne) ou retirer (depuis ce compte) : un virement marqué goal */
function openGoalMove(g, out) {
  const s = goalState(g), c = goalCur(g), others = goalOther(g);
  if (!acc(g.acc)) return toast(L("Le compte d'épargne de cet objectif n'existe plus. Choisissez-en un autre dans Modifier."));
  if (!others.length) return toast(L("Ajoutez d'abord un autre compte en ") + plural(c) + L(" pour faire le virement."));
  const sug = out ? 0 : Math.min(s.rest, s.perMonth || s.rest);
  openSheet(head((out ? L("Retirer") : L("Mettre de côté")) + " · " + esc(g.name)) + `<form novalidate>
    <label class="f"><span>${L("Montant")} (${esc(sym(c))})</span><input type="text" inputmode="decimal" id="gm-amt" value="${sug > 0 ? esc(plain(sug)) : ""}" placeholder="0,00" autocomplete="off"></label>
    <label class="f"><span>${out ? L("Vers le compte") : L("Depuis le compte")}</span><select id="gm-acc">${accOpts(goalPick(g, s, out), others)}</select></label>
    <div class="f"><span id="gm-date-lab">${L("Date")}</span>${dateInput("gm-date", today(), {})}</div>
    <small class="hint" style="margin:-4px 0 0">${out ? L("Retiré de ") : L("Viré sur ")}${esc(acc(g.acc).name)}${out ? "" : ". " + L("Reste ") + fmt(s.rest, c)}</small>
    <div class="err" id="f-err" role="alert"></div>
    <div class="actions"><button type="submit" class="btn">${out ? L("Retirer") : L("Mettre de côté")}</button></div></form>`, () => {
    const amt = parseAmt($("#gm-amt").value), o = $("#gm-acc").value, date = $("#gm-date").value || today();
    if (!(amt > 0)) return err(L("Saisissez un montant supérieur à zéro, par exemple 125,50."), "gm-amt");
    if (out && amt > s.saved) return err(L("Vous ne pouvez pas retirer plus que ce qui est mis de côté : ") + fmt(s.saved, c) + ".", "gm-amt");
    const snap = clone(S), t = {id: uid(), t: "vir", amt, acc: out ? g.acc : o, to: out ? o : g.acc, cat: "", note: "", goal: g.id, date};
    touch(...putTx(t)); closeSheet(); render();
    const n = goalState(g), done = !out && n.done && !s.done;
    toastUndo(done ? L("Objectif atteint, bravo ! ") + g.name : (out ? L("Retiré : ") : L("Mis de côté : ")) + fmt(amt, c) + " · " + g.name, () => { S = snap; touch(...docIds()); render(); announce(L("Modification annulée")); });
  }, "#gm-amt");
}

/* compte proposé : celui du dernier mouvement de l'objectif, sinon le mieux pourvu */
function goalPick(g, s, out) {
  const others = goalOther(g), last = s.moves.find(m => (m.v > 0) !== out);
  const id = last && (out ? last.t.to : last.t.acc);
  return others.some(a => a.id === id) ? id : others.reduce((x, a) => balance(a) > balance(x) ? a : x).id;
}
function goalDelete(g) {
  confirmSheet(L("Supprimer l'objectif « ") + g.name + L(" » ? Les virements déjà faits restent dans vos opérations."), L("Supprimer"), () => {
    const snap = clone(S), ids = new Set(["meta"]);
    for (const [m, mo] of Object.entries(S.months)) for (const t of mo.items) if (t.goal === g.id) { delete t.goal; ids.add("tx-" + m); }
    GOALS().splice(GOALS().indexOf(g), 1); touch(...ids); location.hash = "budgets";
    toastUndo(L("Objectif supprimé"), () => { S = snap; touch(...docIds()); render(); announce(L("Suppression annulée")); });
  });
}

function goalAction(a, el) {
  if (a === "goal-new") return openGoalEdit(null);
  const g = goal(el.dataset.id); if (!g) return;
  if (a === "goal-open") { goalSel = g.id; if (location.hash === "#objectif") render(); else location.hash = "objectif"; return; }
  if (a === "goal-edit") return openGoalEdit(g);
  if (a === "goal-del") return goalDelete(g);
  if (a === "goal-add") return openGoalMove(g, false);
  if (a === "goal-take") return openGoalMove(g, true);
}
