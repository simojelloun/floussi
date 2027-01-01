// Outils communs aux tests.
const { expect } = require("@playwright/test");

/** Les tests se déroulent toujours le 15 du mois en cours, à 10 h (l'heure avance ensuite normalement) :
    le 1er ou le 31 du mois, le mois en cours serait presque vide et les tests changeraient de résultat selon la date. */
async function jourFixe(page) {
  await page.route("https://api.frankfurter.dev/**", r => r.abort()); // jamais de vrais cours pendant les tests : les montants changeraient chaque jour
  const n = new Date(); await page.clock.install({time: new Date(n.getFullYear(), n.getMonth(), 15, 10, 0, 0)});
}

/** Ouvre l'appli à neuf (données d'exemple) dans la langue voulue et surveille les erreurs JavaScript. */
/** Empreinte du code d'accès web (lue dans js/pro.js) : les tests tournent avec Premium actif, comme avant, sauf demande contraire (prefs {wp: ""}). */
const WP = /WEB_KEY = "([0-9a-f]{64})"/.exec(require("fs").readFileSync(require("path").join(__dirname, "../js/pro.js"), "utf8"))[1];
async function ouvrir(page, lang = "fr", prefs = {}) {
  const erreurs = [];
  page.on("pageerror", e => erreurs.push(e.message));
  await jourFixe(page);
  await page.goto("/index.html");
  await page.evaluate(([lang, prefs, wp]) => { localStorage.clear(); localStorage.setItem("carnet-prefs", JSON.stringify({lang, wp, tuto: 1, ...prefs})); indexedDB.deleteDatabase("flousi"); }, [lang, prefs, WP]);
  await page.reload();
  await expect(page.locator("#view")).not.toBeEmpty();
  page.erreurs = erreurs;
  return erreurs;
}

/** Quitte le mode « exemple » pour enregistrer réellement les données. Une vraie première utilisation commence avec une devise et deux comptes
    (voir debutant.spec.js) ; la plupart des tests ont besoin de plus : on remet les comptes et devises de l'exemple, à zéro. */
async function commencer(page) {
  await page.click('[data-act="start"]');
  await page.locator('#sheet button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => demo)).toBe(false);
  await page.evaluate(() => { const m = freshMeta(), n = isPro() ? 9 : 3; S.meta.accounts = m.accounts.slice(0, n); S.meta.currencies = m.currencies.slice(0, isPro() ? 9 : 2); touch("meta"); render(); });
}

/** Choisit une option dans une liste déroulante de l'appli (bouton + panneau). */
async function choisir(page, selectId, texte) {
  await page.click(`#${selectId}-pk`);
  await page.locator("#pick [role=option]", { hasText: texte }).first().click();
}

/** Choisit un compte dans la saisie (obligatoire pour une dépense), ou pour une ligne répartie (liste « p-acc-0 »…). */
async function compte(page, id = "a-mad", liste = "f-acc") {
  await page.evaluate(([id, liste]) => { const s = document.getElementById(liste); s.value = id; s.dispatchEvent(new Event("change", {bubbles: true})); }, [id, liste]);
}
/** Choisit la catégorie de la dépense en cours de saisie (obligatoire), ou d'une ligne répartie (liste « p-cat-0 »…).
    Si le compte, obligatoire lui aussi, est encore vide, prend le premier de la liste (le cas « vide » est vérifié dans saisie.spec.js). */
async function categorie(page, id = "c-alim", liste = "f-cat") {
  await compte(page, id, liste);
  const l = liste.replace("cat", "acc"), a = await page.evaluate(l => { const s = document.getElementById(l); return s && !s.value ? accSorted()[0].id : ""; }, l);
  if (a) await compte(page, a, l);
}

/** Ouvre une nouvelle dépense : bouton + des écrans, ou bouton « Dépense » de l'Accueil (qui n'a pas de +). */
async function nouvelle(page) { await page.locator('#fab:not([hidden]), #view [data-act="new-tx"][data-k="dep"]').first().click(); }

/** Ouvre « Plus d'options » dans la saisie d'une opération (répétition, prévisionnelle, étiquettes, photo…). */
async function plusOptions(page) { if (await page.locator("#f-more:not([open])").count()) await page.click("#f-more > summary"); }
/** Statistiques : choisit une commande dans le menu ⋯ du graphique par catégorie. */
async function menuStats(page, commande) { await page.click("#stat-more"); await page.click(`#stat-mm ${commande}`); }

const toast = page => page.evaluate(() => { const t = document.getElementById("toast"); return t.hidden ? "" : t.textContent; });
const sansErreur = page => expect(page.erreurs, "erreurs JavaScript").toEqual([]);

/** Petite image PNG (pour la photo de ticket). */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHklEQVR4nGP4z8DwnwFMMDAwMDCMGpAMRg0YDAYAAHWnD/G6NkmXAAAAAElFTkSuQmCC", "base64");

module.exports = { jourFixe, ouvrir, commencer, choisir, compte, categorie, nouvelle, plusOptions, menuStats, toast, sansErreur, PNG };
