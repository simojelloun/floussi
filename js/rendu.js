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
function render() {
  flowsDirty();
  const navTab = PARENT[tab] || tab;
  document.querySelectorAll("nav.tabs a").forEach(a => a.getAttribute("href") === "#" + navTab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  IN_SETTINGS.includes(tab) ? $("#gear").setAttribute("aria-current", "page") : $("#gear").removeAttribute("aria-current");
  /* le bouton + ne sert pas dans les Statistiques ni dans les Réglages : on n'y cache pas les chiffres pour rien */
  $("#fab").hidden = navTab === "stats" || IN_SETTINGS.includes(tab);
  $("#title").textContent = TITLES[tab];
  document.title = (tab === "accueil" ? "" : TITLES[tab] + " – ") + "Floussi";
  const v = $("#view");
  if (loading) { v.innerHTML = `<p class="empty">${L("Chargement de vos comptes…")}</p>`; return; }
  const fb = $("#fs-b"), inFs = !!fsKey && $("#fs").contains(document.activeElement), ftop = fb ? fb.scrollTop : 0;
  const k = v.contains(document.activeElement) || inFs ? focusKey(document.activeElement) : null, top = v.scrollTop;
  v.innerHTML = VIEWS[tab](); enhanceSelects(v); animNumbers(v); fsSync(); carRestore(v);
  v.scrollTop = top; if (fsKey) fb.scrollTop = ftop;
  if (k) { const el = (fsKey && $("#fs").querySelector(k)) || v.querySelector(k); if (el) el.focus({preventScroll: true}); else (fsKey ? $("#fs-close") : $("#title")).focus({preventScroll: true}); }
}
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
  if (changed) { tab = next; fsKey = ""; fabShow(); const v = $("#view"); v.scrollTop = 0; v.classList.add("enter"); clearTimeout(route.t); route.t = setTimeout(() => v.classList.remove("enter"), 700); }
  render();
  if (changed && !first) $("#title").focus();
  first = false;
}

function applyStatic() {
  const lab = {accueil: L("Accueil"), operations: L("Opérations"), prets: L("Prêts"), budgets: L("Budgets"), stats: L("Stats"), comptes: L("Comptes")};
  document.querySelectorAll("nav.tabs a").forEach(a => { const k = a.getAttribute("href").slice(1), tn = [...a.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); if (tn) tn.textContent = lab[k]; });
  $("nav.tabs").setAttribute("aria-label", L("Sections")); $(".skip").textContent = L("Aller au contenu"); $("#fab .sr").textContent = L("Ajouter une opération");
  $("#gear").setAttribute("aria-label", L("Réglages")); $("#fs-close").setAttribute("aria-label", L("Quitter le plein écran")); $("#sync").setAttribute("aria-label", L("État de la sauvegarde"));
}

