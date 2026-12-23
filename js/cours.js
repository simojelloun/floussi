"use strict";
/* ================= cours des devises mis à jour automatiquement =================
   Source : Frankfurter (frankfurter.dev), moyennes de cours publiés par des banques centrales ; gratuit, sans clé.
   - La demande est la même pour tout le monde (tous les cours, en euros) : elle ne dit ni quelles devises vous utilisez, ni aucun montant.
   - Au plus une mise à jour par jour ; hors connexion ou en cas d'échec, les cours déjà enregistrés restent en place.
   - P.fxOff : mise à jour désactivée sur cet appareil. P.fx = {day, date, r: {code: unités pour 1 euro}} : derniers cours reçus.
   - c.fix (devise) : 1 = cours fixé à la main, jamais remplacé ; 0 = suit la mise à jour ; absent = pas encore décidé (voir fxApply). */
const FX_URL = "https://api.frankfurter.dev/v2/rates?base=EUR", FX_WAIT = 36e5, FX_GAP = .2;
let fxBusy = null, fxTimer = 0, fxTry = 0;
/* valeur de 1 unité de `code` dans la devise `b`, d'après les derniers cours reçus (0 si inconnue) */
function fxRate(code, b) {
  const r = P.fx && P.fx.r; if (!r || !(r[code] > 0) || !(r[b] > 0)) return 0;
  return +(r[b] / r[code]).toPrecision(6);
}
const fxFresh = () => !!P.fx && P.fx.day === today();
const fxAuto = c => !P.fxOff && c.code !== base() && !c.fix;
/* lit la réponse : [{date, base: "EUR", quote: "MAD", rate: 10.98}, …] */
function fxParse(rows) {
  if (!Array.isArray(rows)) return null;
  const r = {EUR: 1}, days = {};
  for (const x of rows) if (x && x.base === "EUR" && /^[A-Z]{3}$/.test(x.quote) && Number.isFinite(x.rate) && x.rate > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x.date)) { r[x.quote] = x.rate; days[x.date] = (days[x.date] || 0) + 1; }
  const l = Object.entries(days).sort((a, b) => b[1] - a[1]); if (!l.length) return null;
  r.EUR = 1; return {day: today(), date: l[0][0], r}; /* date : celle de la plupart des cours */
}
/* va chercher les cours ; une seule demande à la fois ; renvoie true si de nouveaux cours sont là */
function fxGet() {
  if (fxBusy) return fxBusy;
  fxTry = Date.now();
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
  return fxBusy = (async () => {
    try {
      const res = await fetch(FX_URL, {signal: ctl.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store"});
      const o = res.ok ? fxParse(await res.json()) : null; if (!o) return false;
      P.fx = o; savePrefs(); return true;
    } catch (e) { return false; }
    finally { clearTimeout(t); fxBusy = null; }
  })();
}
/* on ne change pas les cours pendant une saisie : le formulaire ouvert garderait l'ancien */
function fxFree() {
  return new Promise(ok => { const go = () => { const a = document.activeElement;
    if ($("#wrap").hidden && !(a && a.matches("#view input, #view select"))) ok(); else setTimeout(go, 800); }; go(); });
}
/* Reporte les cours reçus sur les devises. La première fois, un cours très éloigné du marché (plus de 20 %) a sûrement été choisi
   exprès, par exemple un cours parallèle : on le garde et on le marque « fixé à la main ». */
function fxApply() {
  const b = base(); let n = 0, chg = false;
  for (const c of S.meta.currencies) {
    if (c.code === b) continue;
    const v = fxRate(c.code, b); if (!v) continue;
    if (c.fix == null) { c.fix = Math.abs(c.rate / v - 1) > FX_GAP ? 1 : 0; chg = true; }
    if (c.fix) continue;
    n++; if (c.rate !== v) { c.rate = v; chg = true; }
  }
  if (n && S.meta.ratesDate !== P.fx.date) { S.meta.ratesDate = P.fx.date; chg = true; }
  if (chg) touch("meta");
  return chg;
}
async function fxUpdate() {
  if (!(await fxGet())) return false;
  await fxFree(); if (demo || P.fxOff) return false;
  if (fxApply() || tab === "devises") render();
  return true;
}
/* appelée au démarrage, au retour dans l'appli et après chaque modification : ne fait rien si les cours du jour sont déjà là */
function fxSoon() {
  clearTimeout(fxTimer);
  fxTimer = setTimeout(() => {
    if (!S || demo || loading || P.fxOff || fxFresh() || fxBusy || navigator.onLine === false || Date.now() - fxTry < FX_WAIT) return;
    if (S.meta.currencies.length > 1) fxUpdate();
  }, 600);
}
async function fxNow() {
  const el = $("#fx-now"); if (el) { el.disabled = true; el.textContent = L("Mise à jour…"); }
  const ok = await fxUpdate(); if (!ok) render();
  toast(ok ? L("Cours mis à jour") : L("Les cours n'ont pas pu être mis à jour. Vérifiez votre connexion à Internet."));
  const b = $("#fx-now"); if (b) b.focus();
}
function fxToggle(on) {
  P.fxOff = !on; savePrefs(); render(); const el = $("#fx-auto"); if (el) el.focus();
  if (on) fxUpdate();
}
/* nouvelle devise : propose le cours du jour dans le champ, tant que rien n'y est saisi */
async function fxFill(code, id) {
  const inp = document.getElementById(id); if (!inp || P.fxOff) return;
  const put = () => { const v = fxRate(code, base()); if (!v || !inp.isConnected) return false; inp.value = String(v).replace(".", DEC); inp.dataset.fx = inp.value; return true; };
  if (inp.value && inp.value !== inp.dataset.fx) return;
  inp.value = ""; inp.dataset.code = code;
  if (fxFresh() ? put() : false) return;
  if (await fxGet() && inp.dataset.code === code && !inp.value) put();
}
/* c.fix d'une devise ajoutée : suit la mise à jour si le cours proposé n'a pas été changé */
const fxFix = id => { const e = document.getElementById(id); return e && e.dataset.fx && e.dataset.fx === e.value.trim() ? 0 : 1; };
function fxCard() {
  const on = !P.fxOff;
  return `<div class="card fx"><label class="check switch"><input type="checkbox" id="fx-auto" ${on ? "checked" : ""} aria-describedby="fx-hint"><span>${L("Mettre les cours à jour automatiquement")}</span></label>
    <p class="hint" id="fx-hint">${on ? L("Une fois par jour, avec Internet. Aucune de vos données n'est envoyée.") : L("Les cours restent ceux que vous saisissez.")} ${esc(Lf("Cours du {d}.", {d: dm(S.meta.ratesDate)}))}${on ? ` ${L("Source :")} <a class="link" href="https://frankfurter.dev" target="_blank" rel="noopener">Frankfurter</a>` : ""}</p>
    ${on && !demo ? `<button type="button" class="btn ghost sm" id="fx-now" data-act="fx-now">${L("Mettre à jour maintenant")}</button>` : ""}</div>`;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) fxSoon(); });
window.addEventListener("online", fxSoon);
