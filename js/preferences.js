"use strict";
/* ================= préférences de l'appareil ================= */
const PK = "carnet-prefs";
let P = {style: "classic", mode: "auto", accent: "ocean", zoom: true, lastBackup: ""};
/* P_LOST : aucun réglage enregistré ici (première ouverture, ou stockage du navigateur effacé par le système) */
let P_LOST = true;
try { const p = JSON.parse(localStorage.getItem(PK)); if (p) { P_LOST = false; Object.assign(P, p); } } catch (e) {}
/* Le zoom de la page est autorisé par défaut (accessibilité : agrandir le texte en pinçant). Les réglages enregistrés avant ce
   changement valaient « désactivé » sans que personne l'ait choisi : on les passe une fois à « autorisé » ; le réglage reste modifiable. */
if (P.zoomV !== 1) { P.zoom = true; P.zoomV = 1; }
const savePrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} if (typeof prefsNative === "function") prefsNative(); };
const THEMES = {
  sapin:   {name: L("Sapin"),   l: ["#0E5F57", "#12302D", "#EDF1EE"], d: ["#56BDB1", "#1C2D2A", "#0E1514", "#172120"]},
  ocean:   {name: L("Océan"),   l: ["#1D5FA6", "#132A44", "#ECF0F5"], d: ["#6EA8EC", "#1A2840", "#0D1219", "#151D28"]},
  prune:   {name: L("Prune"),   l: ["#6A3D9E", "#2B1F3D", "#F1EEF5"], d: ["#B699E8", "#2A2240", "#120F18", "#1C1826"]},
  grenat:  {name: L("Grenat"),  l: ["#A1303E", "#3A1B21", "#F5EEEF"], d: ["#EE8C96", "#3A2328", "#170E10", "#221719"]},
  ambre:   {name: L("Ambre"),   l: ["#8F5300", "#33271A", "#F5F1EA"], d: ["#F0B45C", "#30281E", "#15110C", "#211C15"]},
  ardoise: {name: L("Ardoise"), l: ["#3C4B59", "#1D252D", "#EEF0F2"], d: ["#A8B8C8", "#242C35", "#101317", "#191E24"]},
  majorelle:  {name: L("Majorelle"),  l: ["#3B3FB6", "#30336E", "#F4EFE6"], d: ["#9EA1FF", "#2A2D5E", "#12111C", "#1D1C2B"]},
  jaune:      {name: L("Jaune"),      l: ["#8F6B00", "#4A3A06", "#FBF6E3"], d: ["#F5CC45", "#3A3010", "#14120A", "#201D12"], dot: "#F2C230"}
};
/* Le style « Majorelle » (valeur "fissa") garde son propre choix de couleurs (P.fAccent, par défaut « majorelle »),
   pour ne pas changer les couleurs du style classique quand on passe de l'un à l'autre. */
const accentKey = () => P.style === "fissa" ? (THEMES[P.fAccent] ? P.fAccent : "majorelle") : (THEMES[P.accent] ? P.accent : "ocean");
/* Le style « Ramadan » a ses propres couleurs, fixes : nuit bleu pétrole et or des lanternes. Le bandeau (2e valeur) a la même
   couleur que la ville de css/ramadan.svg, en clair comme en sombre. */
const RAMADAN = {name: L("Ramadan"), l: ["#0F5F6B", "#0C2233", "#F3F1EA"], d: ["#E9B95A", "#0C2233", "#071521", "#10283A"]};
const STYLES = ["glass", "fissa", "ramadan"]; /* en plus du classique ; réservés à Premium */
/* couleurs réellement affichées (version gratuite : le bleu du logo) */
const curTheme = () => typeof isPro === "function" && !isPro() ? THEMES.ocean : P.style === "ramadan" ? RAMADAN : THEMES[accentKey()];
function applyPrefs() {
  const pro = typeof isPro !== "function" || isPro(), root = document.documentElement, t = curTheme();
  if (P.mode === "light" || P.mode === "dark") root.setAttribute("data-mode", P.mode); else root.removeAttribute("data-mode");
  const dk = `--accent:${t.d[0]};--hero:${t.d[1]};--bg:${t.d[2]};--surface:${t.d[3]};--accent-ink:#0B1210`;
  $("#theme-style").textContent = `:root{--accent:${t.l[0]};--hero:${t.l[1]};--bg:${t.l[2]};--accent-ink:#FFFFFF}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]):not([data-mode="light"]){${dk}}}
:root[data-theme="dark"]:not([data-mode="light"]),:root[data-mode="dark"]{${dk}}`;
  if (pro && STYLES.includes(P.style)) root.setAttribute("data-style", P.style); else root.removeAttribute("data-style");
  root.classList.toggle("nozoom", !P.zoom);
  $("#vp").setAttribute("content", P.zoom ? "width=device-width, initial-scale=1, viewport-fit=cover" : "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
}
applyPrefs();
