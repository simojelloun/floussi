"use strict";
/* ================= tutoriel =================
   Quelques étapes posées sur la vraie page : l'élément dont on parle reste éclairé, le reste est assombri.
   Il s'ouvre seul au tout premier lancement (données d'exemple), puis se revoit depuis Réglages.
   Il ne se ferme qu'avec « Passer » ou « Terminer » (ou Échap au clavier) : toucher ailleurs ne fait rien.
   P.tuto = 1 : vu ou passé, ne s'ouvre plus tout seul. */
let tutoI = -1;
const tutoSteps = () => [
  {t: L("Bienvenue dans CozyMoney"), d: L("Voici l'essentiel en quelques étapes. Vous pouvez passer ce tutoriel et le revoir plus tard dans Réglages.")},
  {on: "#view .ledger", t: L("Votre solde"), d: L("Ici, ce que vous avez, avec les revenus et les dépenses du mois. L'œil cache les montants.")},
  {on: isFissa() ? "#view .fis-act" : "#view .qa", t: L("Ajouter une opération"), d: L("Touchez Dépense, tapez le montant, touchez une catégorie et un compte, puis enregistrez. Revenu et Virement marchent pareil, et le bouton + est là sur les autres écrans. Avec Premium, « Dire ou écrire » remplit tout depuis une phrase.")},
  {on: 'nav.tabs [href="#operations"]', t: L("Opérations"), d: L("Tout ce que vous avez saisi, en liste ou en calendrier. Touchez une opération pour la modifier.")},
  {on: 'nav.tabs [href="#prets"]', t: L("Prêts"), d: L("Notez ce qu'on vous doit et ce que vous devez, et suivez vos tours de daret.")},
  {on: 'nav.tabs [href="#budgets"]', t: L("Budgets"), d: L("Fixez une limite pour tout le mois ou par catégorie, et voyez ce qu'il vous reste à dépenser. Vos objectifs d'épargne sont au même endroit.")},
  {on: 'nav.tabs [href="#stats"]', t: L("Stats"), d: L("Voyez où part votre argent, par catégorie et par période. Glissez le doigt sur une courbe ou des barres pour lire les montants.")},
  {on: 'nav.tabs [href="#rapports"]', t: L("Rapports"), d: L("Composez votre propre rapport : une période, des catégories, des comptes. Il se rouvre en un appui, toujours à jour.")},
  {on: "#gear", t: L("Réglages"), d: L("Devises, catégories, code de verrouillage, sauvegarde. Vous y retrouverez aussi ce tutoriel.")},
  demo ? {on: '#view [data-act="start"]', t: L("À vous de jouer"), d: L("Les chiffres affichés sont un exemple. Quand vous êtes prêt, touchez « Commencer avec mes comptes ».")}
    : {t: L("À vous de jouer"), d: L("Commencez par ajouter votre prochaine dépense avec le bouton Dépense.")}
];
function tutoOpen() {
  if (tutoI >= 0 || locked || !$("#wrap").hidden) return;
  if (tab !== "accueil") { location.hash = "accueil"; route(); }
  fabShow(); $("#tuto").hidden = false; $("#app").inert = true; tutoGo(0);
}
/* premier lancement : on attend que les copies de secours soient relues, pour ne pas l'ouvrir à quelqu'un dont les données reviennent */
const tutoAuto = () => { if (demo && !P.tuto && !loading && tab === "accueil") tutoOpen(); };
function tutoClose() {
  if (tutoI < 0) return;
  tutoI = -1; tutoRO.disconnect(); P.tuto = 1; savePrefs();
  $("#tuto").hidden = true; $("#tuto").innerHTML = ""; $("#app").inert = false; $("#view").scrollTop = 0; $("#title").focus({preventScroll: true});
}
function tutoGo(i) {
  const all = tutoSteps(), s = all[i], last = i === all.length - 1; if (!s) return;
  tutoI = i; $("#view").scrollTop = 0;
  $("#tuto").innerHTML = `<div class="tuto-hole" aria-hidden="true"></div>
    <section class="tuto-c" role="dialog" aria-modal="true" aria-labelledby="tuto-t" aria-describedby="tuto-d">
      <div class="tuto-h"><small><span class="sr">${L("Tutoriel, étape")} </span><span class="num">${i + 1} / ${all.length}</span></small>${last ? "" : `<button type="button" class="link" data-act="tuto-end">${L("Passer")}</button>`}</div>
      <h2 id="tuto-t" tabindex="-1">${s.t}</h2><p id="tuto-d">${s.d}</p>
      <div class="actions">${i ? `<button type="button" class="btn ghost" data-act="tuto-go" data-n="${i - 1}">${L("Retour")}</button>` : ""}${last ? `<button type="button" class="btn" data-act="tuto-end">${L("Terminer")}</button>` : `<button type="button" class="btn" data-act="tuto-go" data-n="${i + 1}">${L("Suivant")}</button>`}</div>
    </section>`;
  const v = $("#view"), el = s.on && v.querySelector(s.on.replace("#view ", ""));
  if (el && innerHeight < 700) v.scrollTop = el.getBoundingClientRect().top - v.getBoundingClientRect().top - 6; /* petit écran : l'élément remonte en haut */
  tutoPlace(); tutoWatch(); $("#tuto-t").focus({preventScroll: true});
}
/* place la lumière sur l'élément, et la carte au-dessus ou au-dessous, là où il y a le plus de place */
function tutoPlace() {
  if (tutoI < 0) return;
  const s = tutoSteps()[tutoI], hole = $("#tuto .tuto-hole"), card = $("#tuto .tuto-c"), el = s && s.on && document.querySelector(s.on), r = el && el.getBoundingClientRect();
  const W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight, m = 12, g = 6;
  const clamp = (v, max) => Math.max(m, Math.min(v, max - m));
  if (!r || !r.width) { hole.className = "tuto-hole none"; card.style.left = (W - cw) / 2 + "px"; card.style.top = clamp((H - ch) / 2, H - ch) + "px"; return; }
  const x = Math.max(4, r.left - g), y = Math.max(4, r.top - g), x2 = Math.min(W - 4, r.right + g), below = H - r.bottom >= r.top;
  /* petit écran : un élément trop haut est éclairé jusqu'à la carte seulement, pour que rien ne se chevauche */
  const y2 = Math.min(H - 4, r.bottom + g, below ? H - ch - 2 * m : H);
  hole.className = "tuto-hole"; hole.style.cssText = `left:${x}px;top:${y}px;width:${x2 - x}px;height:${y2 - y}px`;
  card.style.left = clamp((x + x2 - cw) / 2, W - cw) + "px";
  card.style.top = clamp(below ? y2 + m : y - m - ch, H - ch) + "px";
}
addEventListener("resize", tutoPlace);
/* la carte ou la page change de taille après coup (police qui arrive, montant qui défile, bandeau qui apparaît) : on replace */
const tutoRO = new ResizeObserver(() => tutoPlace());
function tutoWatch() { const s = tutoSteps()[tutoI], el = s && s.on && document.querySelector(s.on); tutoRO.disconnect(); [$("#tuto .tuto-c"), el, ...$("#view").children].forEach(x => x && tutoRO.observe(x)); }
$("#app").addEventListener("transitionend", tutoPlace); $("#app").addEventListener("animationend", tutoPlace);
document.addEventListener("keydown", e => {
  if (tutoI < 0 || locked) return;
  if (e.key === "Escape") { e.preventDefault(); return tutoClose(); }
  if (e.key !== "Tab") return;
  /* le focus reste dans la carte */
  const b = [...$("#tuto").querySelectorAll("button")], a = document.activeElement, out = !b.includes(a);
  if (e.shiftKey ? out || a === b[0] : a === b[b.length - 1]) { e.preventDefault(); b[e.shiftKey ? b.length - 1 : 0].focus(); }
});
