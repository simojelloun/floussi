"use strict";
/* ================= rendu et focus ================= */
function focusKey(el) {
  if (!el || el === document.body || !el.getAttribute) return null;
  if (el.id) return "#" + CSS.escape(el.id);
  const a = el.getAttribute("data-act"); if (!a) return el.getAttribute("href") ? `[href="${CSS.escape(el.getAttribute("href"))}"]` : null;
  let s = `[data-act="${a}"]`;
  for (const k of ["id", "n", "c", "v", "p", "f", "m", "mv", "k", "z"]) { const v = el.dataset[k]; if (v != null) s += `[data-${k}="${CSS.escape(v)}"]`; }
  return s;
}
let drawing = false;
function render() {
  /* remplacer le contenu retire le champ en cours de saisie : le navigateur lui envoie alors « blur » puis « change »,
     et un gestionnaire qui redessine à ce moment-là casserait le remplacement en cours. L'affichage en cours suffit. */
  if (drawing) return;

  flowsDirty(); perFresh(); rdHide();
  const navTab = PARENT[tab] || tab;
  document.querySelectorAll("nav.tabs a").forEach(a => a.getAttribute("href") === "#" + navTab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  IN_SETTINGS.includes(tab) ? $("#gear").setAttribute("aria-current", "page") : $("#gear").removeAttribute("aria-current");
  /* Accueil : les boutons Dépense, Revenu et Virement remplacent le +.
     le bouton + ne sert pas dans les Statistiques ni dans les Réglages : on n'y cache pas les chiffres pour rien.
     Sur « Opérations récurrentes », il créerait une opération ordinaire alors qu'on attend une récurrence : l'ajout se fait par le bouton de la liste. */
  $("#fab").hidden = tab === "accueil" || navTab === "stats" || navTab === "rapports" || IN_SETTINGS.includes(tab) || tab === "recurrentes";
  $("#title").textContent = TITLES[tab];
  /* Accueil : petite marque « Premium » à côté du nom quand Premium est actif ; elle ouvre l'écran « Premium est actif » */
  const pm = $("#pro-mark"); pm.hidden = tab !== "accueil" || loading || !isPro(); if (!pm.hidden) pm.setAttribute("aria-label", L("CozyMoney Premium est actif"));
  document.title = (tab === "accueil" ? "" : TITLES[tab] + " – ") + "CozyMoney";
  const v = $("#view"); upTo = "";
  if (loading) { v.innerHTML = `<p class="empty">${L("Chargement de vos comptes…")}</p>`; headBack(); return; }
  const fb = $("#fs-b"), inFs = !!fsKey && $("#fs").contains(document.activeElement), ftop = fb ? fb.scrollTop : 0;
  const k = v.contains(document.activeElement) || inFs ? focusKey(document.activeElement) : null, top = v.scrollTop;
  drawing = true; try { v.innerHTML = VIEWS[tab](); } finally { drawing = false; }
  headBack(); enhanceSelects(v); animNumbers(v); fsSync(); carRestore(v);
  v.scrollTop = top; if (fsKey) fb.scrollTop = ftop;
  if (tutoI >= 0) { tutoPlace(); tutoWatch(); } /* la page a été redessinée sous le tutoriel */
  if (k) { const el = (fsKey && $("#fs").querySelector(k)) || v.querySelector(k); if (el) el.focus({preventScroll: true}); else (fsKey ? $("#fs-close") : $("#title")).focus({preventScroll: true}); }
}
/* en-tête : sur une sous-page, la flèche de retour remplace le logo ; le titre tient toujours sur une ligne
   (on réduit sa taille jusqu'à ce qu'il tienne, puis points de suspension) */
function fitTitle() { const h = $("#title"); h.style.fontSize = ""; let s = parseFloat(getComputedStyle(h).fontSize); while (h.scrollWidth > h.clientWidth && s > 17) h.style.fontSize = --s + "px"; }
function headBack() {
  const hb = $("#hback"); hb.hidden = !upTo; $("header.top").classList.toggle("sub", !!upTo);
  if (upTo) { hb.setAttribute("href", "#" + upTo); hb.setAttribute("aria-label", L("Retour") + " : " + TITLES[upTo]); }
  fitTitle();
}
addEventListener("resize", fitTitle);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitle);
/* bouton + : s'efface quand on descend dans la page, revient quand on remonte ou qu'on arrive en bas */
let fabY = 0;
function fabShow() { fabY = 0; $("#fab").classList.remove("away"); }
$("#view").addEventListener("scroll", () => {
  const v = $("#view"), y = v.scrollTop, end = y + v.clientHeight >= v.scrollHeight - 24;
  if (Math.abs(y - fabY) < 6 && !end) return;
  $("#fab").classList.toggle("away", y > fabY && y > 40 && !end); fabY = y;
}, {passive: true});
let first = true;
function route() {
  const h = location.hash.slice(1), next = TITLES[h] ? h : "accueil", changed = next !== tab;
  if (changed) repM = repOpen = ""; /* le mois touché dans un rapport ne dure que le temps de la visite */
  if (changed && tab === "operations" && opCat) catOpsEnd(); /* le filtre par catégorie ne dure que le temps de la visite */
  if (changed && next !== "categories" && !(next === "operations" && opCat)) catQ = ""; /* la recherche reste si on revient des opérations d'une catégorie trouvée */
  const back = changed && next === "categories" && tab === "operations" ? catTop : 0;
  if (changed) { tab = next; fsKey = ""; fabShow(); const v = $("#view"); v.scrollTop = 0; v.classList.add("enter"); clearTimeout(route.t); route.t = setTimeout(() => v.classList.remove("enter"), 700); }
  render(); if (back) $("#view").scrollTop = back;
  if (changed && !first) $("#title").focus({preventScroll: true});
  first = false;
}

function applyStatic() {
  const lab = {accueil: L("Accueil"), operations: L("Opérations"), prets: L("Prêts"), budgets: L("Budgets"), stats: L("Stats"), rapports: L("Rapports"), comptes: L("Comptes")};
  document.querySelectorAll("nav.tabs a").forEach(a => { const k = a.getAttribute("href").slice(1), tn = [...a.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); if (tn) tn.textContent = lab[k]; });
  $("nav.tabs").setAttribute("aria-label", L("Sections")); $(".skip").textContent = L("Aller au contenu"); $("#fab .sr").textContent = L("Ajouter une opération");
  $("#gear").setAttribute("aria-label", L("Réglages")); $("#fs-close").setAttribute("aria-label", L("Quitter le plein écran")); $("#fs-back").textContent = L("Retour"); $("#sync").setAttribute("aria-label", L("État de la sauvegarde"));
}

