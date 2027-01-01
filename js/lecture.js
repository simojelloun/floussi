"use strict";
/* ================= lire un graphique au doigt =================
   En glissant le doigt (ou en passant la souris) sur une courbe ou des barres, une bulle donne la date ou le mois et les montants du point visé.
   Chaque graphique se déclare en écrivant ${rdOn("clé", {…})} dans sa balise :
     at(i)  → {t: titre (date ou mois), r: [{n: nom, v: montant écrit, c: couleur, y: hauteur du point, facultatif}]}
     n, x(i) → nombre de points et abscisse dans le dessin (SVG de 340 de large) ; absents pour des barres en HTML : un enfant = un point
     band   → largeur d'une colonne, éclairée à la place du trait vertical ; own: 1 → le graphique dessine lui-même son repère
     show(i, élément) → appelé à chaque point lu.
   Dans le carrousel des Stats, glisser change de graphique : il faut y garder le doigt appuyé un instant avant de glisser. Un simple appui marche partout. */
const RD = {};
const rdOn = (k, o) => { RD[k] = o; return ` data-rd="${k}"`; };
/* lignes de la bulle communes à plusieurs graphiques */
const rdFlows = (d, dc, cr = "var(--s1)", cd = "var(--s2)") => [{n: L("Revenus"), v: fmt(d.rev, dc), c: cr}, {n: L("Dépenses"), v: fmt(d.dep, dc), c: cd}];
const rdCumul = (cur, prv, i, py, dc) => [...(i < cur.length ? [{n: L("Cette période"), v: fmt(cur[i], dc), c: "var(--s2)", y: py(cur[i])}] : []), {n: L("Période précédente"), v: fmt(prv[i], dc), c: "var(--muted)", y: py(prv[i])}];
let rd = null, rdEl = null, rdI = -1, rdStop = 0; /* geste en cours ; graphique et point affichés ; fin du dernier glissement */
const rdAt = e => { const el = e.target.closest && e.target.closest("[data-rd]"); return el && RD[el.dataset.rd] && !el.closest(".pro-peek") ? el : null; };
function rdHide() {
  if (rd) { clearTimeout(rd.timer); rd = null; }
  if (!rdEl) return;
  rdEl.querySelectorAll(".rd-g").forEach(x => x.remove()); rdEl.querySelectorAll(".rd-on").forEach(x => x.classList.remove("rd-on"));
  rdEl = null; rdI = -1; $("#rd-tip").hidden = true;
}
function rdShow(el, cx) {
  const o = RD[el.dataset.rd], box = el.getBoundingClientRect(), svg = o.x, kids = [...el.children]; if (!box.width) return;
  let i, px;
  if (svg) {
    const a = o.x(0), b = o.x(o.n - 1), vx = (cx - box.left) / box.width * 340;
    i = o.n < 2 ? 0 : Math.max(0, Math.min(o.n - 1, Math.round((vx - a) / (b - a) * (o.n - 1)))); px = box.left + o.x(i) / 340 * box.width;
  } else {
    const mid = kids.map(k => { const r = k.getBoundingClientRect(); return r.left + r.width / 2; });
    i = mid.reduce((m, x, j) => Math.abs(x - cx) < Math.abs(mid[m] - cx) ? j : m, 0); px = mid[i];
  }
  const tip = $("#rd-tip");
  if (el !== rdEl || i !== rdI) {
    const g = rd; rd = null; rdHide(); rd = g; rdEl = el; rdI = i; /* le geste en cours continue */
    const p = o.at(i);
    tip.innerHTML = `<b class="rd-t">${esc(p.t)}</b>${p.r.map(r => `<span><i style="background:${r.c}"></i>${r.n ? `<span class="rd-n">${esc(r.n)}</span>` : ""}<b class="num"><bdi>${esc(r.v)}</bdi></b></span>`).join("")}`;
    if (!svg) kids[i].classList.add("rd-on");
    else if (!o.own) {
      const h = el.viewBox.baseVal.height, x = o.x(i);
      const mark = (o.band ? `<rect class="rd-b" x="${(x - o.band / 2).toFixed(1)}" y="0" width="${o.band.toFixed(1)}" height="${h}" rx="4"/>` : `<line class="rd-l" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="2" y2="${h - 20}"/>`)
        + p.r.filter(r => r.y != null).map(r => `<circle cx="${x.toFixed(1)}" cy="${r.y.toFixed(1)}" r="4" fill="${r.c}" stroke="var(--surface)" stroke-width="2"/>`).join("");
      el.insertAdjacentHTML("beforeend", `<g class="rd-g">${mark}</g>`);
    }
    if (o.show) o.show(i, el);
  }
  /* au-dessus du graphique, pour que le doigt ne la cache pas ; agrandi, c'est le cadre visible qui compte */
  tip.hidden = false; const z = el.closest(".zoomable"), top = (z || el).getBoundingClientRect().top;
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, px - tip.offsetWidth / 2)) + "px"; tip.style.top = Math.max(8, top - tip.offsetHeight - 2) + "px";
}
function rdStart(cx) { clearTimeout(rd.timer); rd.on = true; if (rd.car) carD = null; /* le carrousel ne suit plus ce doigt */ rdShow(rd.el, cx); }
document.addEventListener("pointerdown", e => {
  const el = rdAt(e); if (!el || rd) { rdHide(); return; } /* ailleurs, ou deuxième doigt (zoom) : la bulle s'en va */
  if (e.pointerType === "mouse") return;
  rd = {el, pid: e.pointerId, x: e.clientX, y: e.clientY, on: false, car: !isBig() && !!el.closest(".car-t"), timer: setTimeout(() => { if (rd && !rd.on) rdStart(rd.x); }, 220)};
});
document.addEventListener("pointermove", e => {
  if (e.pointerType === "mouse") { const el = rdAt(e); if (el && !(carD && carD.on)) rdShow(el, e.clientX); else if (rdEl) rdHide(); return; }
  if (!rd || e.pointerId !== rd.pid) return;
  if (!rd.on) {
    const dx = Math.abs(e.clientX - rd.x), dy = Math.abs(e.clientY - rd.y); if (Math.max(dx, dy) < 7) return;
    if (rd.car || (dy > dx && !rd.el.closest(".zoomable"))) { rdHide(); return; } /* on change de graphique, ou on fait défiler la page */
    rdStart(e.clientX);
  } else rdShow(rd.el, e.clientX);
});
document.addEventListener("pointerup", e => {
  if (!rd || e.pointerId !== rd.pid) return;
  const g = rd; clearTimeout(g.timer); rd = null;
  if (g.on) rdStop = performance.now(); else rdShow(g.el, e.clientX); /* la bulle reste, le temps de lire */
});
document.addEventListener("pointercancel", e => { if (rd && e.pointerId === rd.pid) rdHide(); });
/* la fin d'un glissement n'est pas un appui : elle ne doit pas choisir le mois sous le doigt */
document.addEventListener("click", e => { if (rdStop && performance.now() - rdStop < 350 && rdAt(e)) { e.stopPropagation(); e.preventDefault(); } rdStop = 0; }, true);
document.addEventListener("scroll", () => { if (rdEl && !(rd && rd.on)) rdHide(); }, {capture: true, passive: true});
document.addEventListener("keydown", () => rdHide()); document.addEventListener("visibilitychange", () => rdHide()); addEventListener("resize", () => rdHide());
document.addEventListener("pointerout", e => { if (e.pointerType === "mouse" && !e.relatedTarget) rdHide(); });
