"use strict";
/* ================= rappels en notification (appli installée) =================
   Les notifications sont programmées sur le téléphone lui-même (module LocalNotifications de Capacitor) :
   rien n'est envoyé sur Internet. Une notification par jour qui a des échéances (opérations récurrentes,
   remboursements de prêts, daret), le jour même et/ou la veille, à l'heure choisie.
   Réglages : P.notif (activé), P.notifH (heure, 9 par défaut), P.notifWhen ("day", "eve" ou "both"). */
const LN = () => NP("LocalNotifications");
const NOTIF_DAYS = 45, NOTIF_MAX = 60, NOTIF_RELAY = 1;  // iOS garde au plus 64 notifications programmées
const NOTIF_HOURS = [7, 8, 9, 10, 12, 14, 18, 19, 20, 21];
let notifPerm = "", notifSig = "", notifT = 0;
const notifH = () => NOTIF_HOURS.includes(P.notifH) ? P.notifH : 9;
const notifWhen = () => ["day", "eve", "both"].includes(P.notifWhen) ? P.notifWhen : "day";
const hourLabel = h => new Intl.DateTimeFormat(LOCALE, {hour: "numeric", minute: "2-digit"}).format(new Date(2000, 0, 1, h));

/* échéances groupées par jour, d'aujourd'hui à NOTIF_DAYS jours (même calcul que « À venir » sur l'Accueil) */
function notifItems(days) {
  const t = tab; tab = "";  // darDue() filtre par compte sur l'écran Opérations : on veut tout
  try { return upcoming(days || NOTIF_DAYS, true); } finally { tab = t; }
}
/* liste des notifications à programmer, à partir de maintenant */
function notifPlan(now) {
  now = now || new Date();
  const byDay = new Map(), h = notifH(), w = notifWhen(), hide = LOCK(), out = [];
  for (const x of notifItems()) { if (!byDay.has(x.date)) byDay.set(x.date, []); byDay.get(x.date).push(x); }
  for (const [d, xs] of byDay) {
    const n = xs.length, what = n === 1 && !hide ? xs[0].title : plur(n, L("échéance"), L("échéances"));
    const body = hide ? L("Ouvrez CozyMoney pour voir le détail.") : n === 1 ? xs[0].amt : xs.map(x => x.title + " : " + x.amt).join("\n");
    for (const eve of w === "both" ? [true, false] : [w === "eve"]) {
      const on = eve ? addDays(d, -1) : d, [y, m, j] = on.split("-").map(Number), at = new Date(y, m - 1, j, h, 0, 0);
      if (at <= now) continue;
      // identifiant stable et compris dans un entier 32 bits : AAMMJJ + 0 (jour même) ou 1 (veille)
      out.push({id: Number(d.slice(2).replace(/-/g, "")) * 10 + (eve ? 1 : 0), at, date: d, title: (eve ? L("Demain") : L("Aujourd'hui")) + " · " + what, body});
    }
  }
  const plan = out.sort((a, b) => a.at - b.at).slice(0, NOTIF_MAX);
  /* Le téléphone ne peut garder que les rappels des prochaines semaines, et la liste n'est refaite qu'à l'ouverture de l'appli.
     S'il reste des échéances plus loin, un dernier rappel invite à rouvrir CozyMoney : sans lui, les rappels s'arrêteraient sans rien dire. */
  const end = plan.length < out.length ? plan[plan.length - 1].date : addDays(ymd(now), NOTIF_DAYS);
  if (notifItems(NOTIF_DAYS + 62).some(x => x.date > end)) {
    const [y, m, j] = addDays(end, 1).split("-").map(Number);
    plan.push({id: NOTIF_RELAY, at: new Date(y, m - 1, j, h, 0, 0), date: addDays(end, 1), title: "CozyMoney", body: L("Ouvrez CozyMoney pour continuer à recevoir les rappels de vos échéances.")});
  }
  return plan;
}
/* reprogramme tout (après chaque modification, au retour dans l'appli, au changement de réglage) */
function notifSync(now) {
  clearTimeout(notifT);
  notifT = setTimeout(() => notifApply(now), now ? 0 : 800);
}
async function notifApply(now) {
  const ln = LN(); if (!NATIVE || !ln) return;
  try {
    const plan = P.notif && !demo && S ? notifPlan(now) : [];
    const sig = JSON.stringify(plan.map(x => [x.id, +x.at, x.title, x.body]));
    if (sig === notifSig) return;
    const pend = await ln.getPending();
    const ids = ((pend && pend.notifications) || []).map(x => ({id: x.id}));
    if (ids.length) await ln.cancel({notifications: ids});
    if (plan.length) await ln.schedule({notifications: plan.map(x => ({id: x.id, title: x.title, body: x.body, largeBody: x.body, schedule: {at: x.at, allowWhileIdle: true}, isExactNotification: false, extra: {date: x.date}}))});
    notifSig = sig;
  } catch (e) { notifSig = ""; }
}
/* activer : le téléphone demande l'autorisation la première fois */
async function notifEnable(on, quiet) {
  const ln = LN();
  if (!on) { P.notif = false; savePrefs(); notifSync(); announce(L("Rappels en notification désactivés")); render(); return; }
  if (!ln) return;
  let st = "denied";
  try { const r = await ln.checkPermissions(); st = r.display; if (st !== "granted") st = (await ln.requestPermissions()).display; } catch (e) {}
  notifPerm = st;
  P.notif = st === "granted"; savePrefs(); notifSync(); render();
  if (P.notif) toast(L("Rappels activés : CozyMoney vous préviendra des échéances, à ") + hourLabel(notifH()) + ".");
  else if (quiet) toast(L("Pas de rappels pour l'instant. Vous pourrez les activer dans Réglages › Rappels."));
  else toast(L("Les notifications sont refusées pour CozyMoney. Autorisez-les dans les réglages du téléphone, puis réessayez."));
}
function notifSummary() {
  if (!NATIVE) return L("Dans l'appli installée");
  return P.notif ? L("Activés, à ") + hourLabel(notifH()) : L("Désactivés");
}
function vRappels() {
  const ln = NATIVE && LN();
  if (!ln) return backLink("reglages") + `<div class="card"><p style="margin:0">${NATIVE ? L("Mettez CozyMoney à jour pour recevoir les rappels en notification.") : L("Les rappels en notification sont disponibles dans l'appli installée (App Store, Google Play).")}</p>
    <p class="hint">${L("Ici, les échéances dépassées vous sont rappelées à l'ouverture de CozyMoney, et celles de demain apparaissent sur l'Accueil.")}</p></div>`;
  const whens = [["day", L("Le jour même")], ["eve", L("La veille")], ["both", L("La veille et le jour même")]];
  const next = P.notif ? notifPlan() : [];
  return backLink("reglages") + `<div class="card" style="display:flex;flex-direction:column;gap:12px">
    <label class="check"><input type="checkbox" id="pnotif" ${P.notif ? "checked" : ""} aria-describedby="notif-hint"><span><b>${L("Recevoir les rappels en notification")}</b></span></label>
    <small class="hint" id="notif-hint" style="margin-top:-6px">${L("Opérations récurrentes à payer ou à recevoir, dépenses prévisionnelles, cotisations et cagnottes de daret, remboursements de prêts.")}</small>
    ${P.notif ? `<label class="f"><span>${L("Quand")}</span><select id="notif-when">${whens.map(([v, l]) => `<option value="${v}" ${notifWhen() === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="f"><span>${L("À quelle heure")}</span><select id="notif-h">${NOTIF_HOURS.map(h => `<option value="${h}" ${notifH() === h ? "selected" : ""}>${esc(hourLabel(h))}</option>`).join("")}</select></label>` : ""}
    ${notifPerm === "denied" && !P.notif ? `<p class="hint" role="status">${L("Les notifications sont refusées pour CozyMoney. Autorisez-les dans les réglages du téléphone, puis réessayez.")}</p>` : ""}
    <p class="hint">${L("Les rappels sont programmés sur ce téléphone : rien n'est envoyé sur Internet.")}${LOCK() ? " " + L("Le code étant activé, les notifications n'affichent ni noms ni montants.") : ""}</p></div>
    ${P.notif ? `<h2 class="sec-h">${L("Prochains rappels")}</h2>${next.length ? `<ul class="card rows notif-next">${next.slice(0, 5).map(x => `<li class="row">${icChip("🔔")}<span class="t"><b>${esc(x.title)}</b><small>${esc(cap1(longDate(x.at.getFullYear() + "-" + String(x.at.getMonth() + 1).padStart(2, "0") + "-" + String(x.at.getDate()).padStart(2, "0"))))} · ${esc(hourLabel(notifH()))}</small></span></li>`).join("")}</ul>` : `<p class="empty card">${L("Aucune échéance dans les 45 prochains jours.")}</p>`}` : ""}`;
}
if (NATIVE) {
  setTimeout(() => { const ln = LN(); if (ln) ln.checkPermissions().then(r => { notifPerm = r.display; if (P.notif && r.display !== "granted") { P.notif = false; savePrefs(); } if (P.notif) notifSync(); }).catch(() => {}); }, 1500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && P.notif) notifSync(); });
}
