"use strict";
/* ================= préférences de l'appareil ================= */
const PK = "carnet-prefs";
let P = {style: "classic", mode: "auto", accent: "ocean", zoom: false, lastBackup: ""};
try { Object.assign(P, JSON.parse(localStorage.getItem(PK)) || {}); } catch (e) {}
const savePrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} };
const THEMES = {
  sapin:   {name: L("Sapin"),   l: ["#0E5F57", "#12302D", "#EDF1EE"], d: ["#56BDB1", "#1C2D2A", "#0E1514", "#172120"]},
  ocean:   {name: L("Océan"),   l: ["#1D5FA6", "#132A44", "#ECF0F5"], d: ["#6EA8EC", "#1A2840", "#0D1219", "#151D28"]},
  prune:   {name: L("Prune"),   l: ["#6A3D9E", "#2B1F3D", "#F1EEF5"], d: ["#B699E8", "#2A2240", "#120F18", "#1C1826"]},
  grenat:  {name: L("Grenat"),  l: ["#A1303E", "#3A1B21", "#F5EEEF"], d: ["#EE8C96", "#3A2328", "#170E10", "#221719"]},
  ambre:   {name: L("Ambre"),   l: ["#8F5300", "#33271A", "#F5F1EA"], d: ["#F0B45C", "#30281E", "#15110C", "#211C15"]},
  ardoise: {name: L("Ardoise"), l: ["#3C4B59", "#1D252D", "#EEF0F2"], d: ["#A8B8C8", "#242C35", "#101317", "#191E24"]},
  majorelle:  {name: L("Majorelle"),  l: ["#3B3FB6", "#30336E", "#F4EFE6"], d: ["#9EA1FF", "#2A2D5E", "#12111C", "#1D1C2B"]},
  emeraude:   {name: L("Émeraude"),   l: ["#0B7A5B", "#0F3D30", "#ECF4F0"], d: ["#5FD0A8", "#17352C", "#0C1512", "#14201C"]},
  turquoise:  {name: L("Turquoise"),  l: ["#0E7C8C", "#113A42", "#EAF3F4"], d: ["#5CC8D8", "#17363C", "#0B1416", "#131F22"]},
  nuit:       {name: L("Nuit"),       l: ["#27348B", "#141B3D", "#EDEFF6"], d: ["#8E9BF0", "#1B2247", "#0C0E18", "#151826"]},
  rose:       {name: L("Rose"),       l: ["#B83A6B", "#45192B", "#F7EEF1"], d: ["#F28FB4", "#3F2230", "#170E12", "#22161B"]},
  terracotta: {name: L("Terracotta"), l: ["#B4502F", "#4A2418", "#F6EFEA"], d: ["#F09A78", "#3D261D", "#17100D", "#221813"]},
  olive:      {name: L("Olive"),      l: ["#5F6B1E", "#2B3014", "#F2F3EA"], d: ["#C3CF76", "#2C3119", "#12140C", "#1B1E13"]}
};
/* Le style « Majorelle » (valeur "fissa") garde son propre choix de couleurs (P.fAccent, par défaut « majorelle »),
   pour ne pas changer les couleurs du style classique quand on passe de l'un à l'autre. */
const accentKey = () => P.style === "fissa" ? (THEMES[P.fAccent] ? P.fAccent : "majorelle") : (THEMES[P.accent] ? P.accent : "sapin");
function applyPrefs() {
  const pro = typeof isPro !== "function" || isPro(), root = document.documentElement, t = pro ? THEMES[accentKey()] : THEMES.sapin;
  if (P.mode === "light" || P.mode === "dark") root.setAttribute("data-mode", P.mode); else root.removeAttribute("data-mode");
  const dk = `--accent:${t.d[0]};--hero:${t.d[1]};--bg:${t.d[2]};--surface:${t.d[3]};--accent-ink:#0B1210`;
  $("#theme-style").textContent = `:root{--accent:${t.l[0]};--hero:${t.l[1]};--bg:${t.l[2]};--accent-ink:#FFFFFF}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]):not([data-mode="light"]){${dk}}}
:root[data-theme="dark"]:not([data-mode="light"]),:root[data-mode="dark"]{${dk}}`;
  if (pro && (P.style === "glass" || P.style === "fissa")) root.setAttribute("data-style", P.style); else root.removeAttribute("data-style");
  root.classList.toggle("nozoom", !P.zoom);
  $("#vp").setAttribute("content", P.zoom ? "width=device-width, initial-scale=1, viewport-fit=cover" : "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
}
applyPrefs();
