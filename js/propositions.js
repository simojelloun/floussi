"use strict";
/* ================= catégorie proposée d'après les libellés déjà saisis =================
   Tout se passe sur l'appareil, à partir des opérations enregistrées. On préfère ne rien proposer plutôt que se tromper :
   1. même libellé : la catégorie choisie la dernière fois ;
   2. sinon les deux premiers mots utiles, puis le premier (« CARTE 23/12 MARJANE RABAT 0452 » → marjane rabat, puis marjane),
      à condition que ce mot ait presque toujours mené à la même catégorie et qu'aucun autre mot du libellé ne dise le contraire. */
const GUESS_MIN = .75, GUESS_LAST = 10;
/* mots qui ne disent rien du commerce (sans accents, comme les rend norm()) */
const GUESS_SKIP = new Set(("carte card tarjeta tpe achat achats paiement paiements payment pago compra purchase prelevement prlv sepa virement transfer transferencia operation ref num www com " +
  "facture factures bill factura abonnement subscription suscripcion billet billets ticket tickets frais fees cadeau cadeaux " +
  "les des aux chez pour par avec sur une the and for from with los las del para por con " +
  "janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre jan fev mar avr juil sep sept oct nov dec " +
  "بطاقة شراء دفع فاتورة اشتراك تذكرة").split(" "));
const guessWords = note => [...new Set(norm(note).split(/[^\p{L}\p{M}]+/u).filter(w => w.length > 2 && !GUESS_SKIP.has(w)))];
/* catégorie « fourre-tout » : on n'apprend rien d'une opération rangée là faute de mieux ; reconnue par son identifiant, car son nom dépend de la langue */
const otherCat = kind => cats(kind).find(c => c.id === (kind === "dep" ? "c-div" : "r-autre")) || cats(kind).find(c => /divers|autres/i.test(c.name));
/* index des libellés d'un type d'opération (dep ou rev), des plus récents aux plus anciens */
function guessIndex(kind) {
  const same = new Map(), pair = new Map(), word = new Map(), ok = new Set(cats(kind).map(c => c.id)), other = (otherCat(kind) || {}).id;
  const add = (m, k, c) => { const l = m.get(k); if (!l) m.set(k, [c]); else if (l.length < GUESS_LAST) l.push(c); };
  for (const t of allTx().sort(txCmp)) {
    if (t.t !== kind || !t.note || t.grp || !ok.has(t.cat)) continue;
    const n = norm(t.note); if (!same.has(n)) same.set(n, t.cat);
    if (t.cat === other) continue;
    const w = guessWords(t.note); if (w.length > 1) add(pair, w[0] + " " + w[1], t.cat);
    w.forEach(x => add(word, x, t.cat));
  }
  return {same, pair, word};
}
/* catégorie qui revient dans presque toutes les dernières opérations de la liste, sinon "" */
function guessTop(list) {
  if (!list) return ""; const n = {}; let top = list[0];
  for (const c of list) { n[c] = (n[c] || 0) + 1; if (n[c] > n[top]) top = c; }
  return n[top] / list.length >= GUESS_MIN ? top : "";
}
function guessCat(note, ix) {
  const n = norm(note); if (n.length < 2) return "";
  if (ix.same.has(n)) return ix.same.get(n);
  const w = guessWords(note); if (!w.length) return "";
  const two = w.length > 1 && guessTop(ix.pair.get(w[0] + " " + w[1])); if (two) return two;
  const one = guessTop(ix.word.get(w[0])); if (!one) return "";
  return w.slice(1).some(x => { const c = guessTop(ix.word.get(x)); return c && c !== one; }) ? "" : one;
}
/* saisie : la catégorie suit la note tant que l'utilisateur n'en a pas choisi une lui-même ; l'index est gardé pendant la saisie */
const guessMemo = new WeakMap();
function guessForDraft(d) {
  const sel = $("#f-cat"); if (!sel || d.catTouched || (d.t !== "dep" && d.t !== "rev")) return;
  let m = guessMemo.get(d); if (!m || m.kind !== d.t) guessMemo.set(d, m = {kind: d.t, ix: guessIndex(d.t), cat0: d.cat});
  const g = guessCat($("#f-note").value, m.ix), c = g || (d.catAuto ? m.cat0 : d.cat), was = !!d.catAuto;
  d.catAuto = !!g; if (c === d.cat && was === d.catAuto) return;
  const chg = c !== d.cat; d.cat = c; sel.value = c; syncPk(sel); markTiles();
  if (chg) announce((g ? L("Catégorie proposée : ") : L("Catégorie : ")) + catLabel(c));
}
