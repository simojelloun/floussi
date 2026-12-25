// Arabe : les flèches ‹ › « » pointent dans le sens de la lecture (à l'inverse du français).
// Dans un texte de droite à gauche, le navigateur retourne déjà ces signes ; l'appli les isole (sens gauche-droite) et les
// retourne elle-même une seule fois. Un signe non isolé serait retourné deux fois, donc à l'envers.
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide.js");

const releve = () => {
  const out = [], w = document.createTreeWalker(document.getElementById("app") || document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const t = n.nodeValue.trim(); if (!/^[‹›«»]$/.test(t)) continue;
    const e = n.parentElement, r = e.getBoundingClientRect(); if (!r.width || e.closest("[hidden]")) continue;
    const s = getComputedStyle(e), m = new DOMMatrixReadOnly(s.transform === "none" ? "" : s.transform);
    out.push({ c: (e.parentElement.className || e.parentElement.tagName) + " > " + (e.className || e.tagName) + " " + t, ltr: s.direction === "ltr", flip: m.a < 0, turned: Math.abs(m.b) > .5 });
  }
  return out;
};

test("arabe : chaque flèche est isolée du sens du texte et retournée une seule fois", async ({ page }) => {
  await ouvrir(page, "ar", { pro: { on: 1, life: 1 } });
  let vues = 0;
  const verifier = async () => {
    await page.waitForTimeout(150);
    for (const f of await page.evaluate(releve)) {
      vues++;
      // dans un montant (toujours écrit de gauche à droite), le signe n'est pas retourné par le navigateur : même règle
      expect(f.ltr, f.c + " : sens gauche-droite").toBe(true);
      expect(f.flip || f.turned, f.c + " : retournée (ou tournée vers le bas, liste dépliée)").toBe(true);
    }
  };
  for (const h of ["accueil", "operations", "prets", "budgets", "stats", "comptes", "reglages", "categories", "donnees", "bilan", "annee"]) {
    await page.evaluate(h => { location.hash = h; }, h); await verifier();
  }
  await page.evaluate(() => { location.hash = "accueil"; }); await page.waitForTimeout(150);
  await page.evaluate(() => openTx(null, "dep")); await verifier();
  await page.locator("#sheet .datebtn").first().click(); await verifier();
  expect(vues).toBeGreaterThan(20);
  sansErreur(page);
});

test("français : aucune flèche retournée", async ({ page }) => {
  await ouvrir(page, "fr", { pro: { on: 1, life: 1 } });
  for (const h of ["accueil", "operations", "reglages"]) {
    await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(150);
    for (const f of await page.evaluate(releve)) expect(f.flip, f.c).toBe(false);
  }
  sansErreur(page);
});
