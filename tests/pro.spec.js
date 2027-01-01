// CozyMoney Premium : abonnement dans l'appli installée (module d'achat simulé). Sur le web, tout reste gratuit.
const { test, expect } = require("@playwright/test");
const { jourFixe, ouvrir, commencer, toast, sansErreur, nouvelle } = require("./aide");

/** Ouvre l'appli comme la version installée (iPhone), avec un magasin simulé. `actif` : abonnement déjà en cours.
    Les réponses ont la forme de celles du module @capgo/native-purchases 8.11 sur iPhone (StoreKit 2) :
    `dejaEssaye` : le compte a déjà utilisé l'essai (l'offre d'essai est toujours renvoyée, avec introEligibility 1) ;
    `attente` : l'achat attend un accord (« Demander l'achat ») ; `__emettre()` joue l'avis « transactionUpdated » du magasin. */
async function natif(page, { actif = false, expire = false, essai = true, dejaEssaye = false, attente = false } = {}) {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message)); page.erreurs = erreurs;
  await page.addInitScript(([actif, expire, essai, dejaEssaye, attente]) => {
    const dans = j => new Date(Date.now() + j * 864e5).toISOString();
    window.__achats = actif ? [{productIdentifier: "floussi_pro_annuel", isActive: true, expirationDate: dans(300), willCancel: false}] : expire ? [{productIdentifier: "floussi_pro_annuel", isActive: false, expirationDate: dans(-10), subscriptionState: "expired"}] : [];
    window.__appels = [];
    window.Capacitor = {isNativePlatform: () => true, getPlatform: () => "ios", Plugins: {NativePurchases: {
      getProducts: async o => { __appels.push(["produits", o]); const tous = {floussi_pro_annuel: {identifier: "floussi_pro_annuel", priceString: "7,99 €", introductoryPrice: essai ? {price: 0, paymentMode: 0, numberOfPeriods: 1, subscriptionPeriod: {numberOfUnits: 2, unit: 1, unitString: "week"}} : null, introEligibility: !essai ? 0 : dejaEssaye ? 1 : 2}, floussi_pro_a_vie: {identifier: "floussi_pro_a_vie", priceString: "19,99 €", introductoryPrice: null}};
        return {products: o.productIdentifiers.map(i => tous[i]).filter(Boolean)}; },
      getPurchases: async () => ({purchases: __achats}),
      purchaseProduct: async o => { __appels.push(["achat", o]); if (attente) throw new Error("Transaction pending"); __achats = [o.productIdentifier === "floussi_pro_a_vie" ? {productIdentifier: o.productIdentifier} : {productIdentifier: o.productIdentifier, isActive: true, expirationDate: dans(365), willCancel: false}]; return __achats[0]; },
      restorePurchases: async () => { __appels.push(["restaurer"]); },
      manageSubscriptions: async () => { __appels.push(["gerer"]); },
      addListener: async (nom, f) => { (__ecoute[nom] = __ecoute[nom] || []).push(f); return {remove: async () => {}}; }
    }}};
    window.__ecoute = {};
    window.__emettre = t => (__ecoute.transactionUpdated || []).forEach(f => f(t || {}));
  }, [actif, expire, essai, dejaEssaye, attente]);
  await jourFixe(page);
  await page.goto("/index.html");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("carnet-prefs", JSON.stringify({ lang: "fr", tuto: 1 })); });
  await page.reload();
  await expect(page.locator("#view")).not.toBeEmpty();
  await page.waitForTimeout(600);
}

test("sur le web sans code : version gratuite, Premium ne s'y achète pas, un mauvais code est refusé", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "" }); await commencer(page);
  expect(await page.evaluate(() => isPro())).toBe(false);
  await nouvelle(page); await page.locator("#f-more summary").click();
  await expect(page.locator("#sheet .pro-lock")).not.toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click("#view .pro-ban");
  await expect(page.locator("#sheet")).toContainText("s'achète dans l'appli CozyMoney pour iPhone ou Android");
  await expect(page.locator("#pro-buy")).toHaveCount(0);
  await expect(page.locator('#sheet [data-act="pro-restore"]')).toHaveCount(0);
  await page.locator("#sheet .pro-codebox summary").click();
  await page.fill("#pro-code", "AAAA-BBBB-CCCC-DDDD");
  await page.click('#sheet [data-act="pro-code"]');
  await expect.poll(() => toast(page)).toContain("pas reconnu");
  expect(await page.evaluate(() => isPro())).toBe(false);
  sansErreur(page);
});

test("sur le web avec le code d'accès : aucun cadenas Premium", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  expect(await page.evaluate(() => isPro())).toBe(true);
  await nouvelle(page); await page.locator("#f-more summary").click();
  await expect(page.locator("#sheet .pro-lock")).toHaveCount(0);
  await expect(page.locator("#f-split")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator("#view .pro-ban")).toContainText("Actif");
  sansErreur(page);
});

test("appli installée sans abonnement : outils avancés verrouillés, la saisie est gardée", async ({ page }) => {
  await natif(page);
  expect(await page.evaluate(() => isPro())).toBe(false);
  await nouvelle(page);
  await page.fill("#f-amt", "42"); await page.fill("#f-note", "Restaurant");
  await page.locator("#f-more summary").click();
  await expect(page.locator("#sheet .pro-lock")).toHaveCount(3); // répartition, étiquettes, photo
  await expect(page.locator('#tk-box [data-act="pro"]')).toBeVisible(); // ticket à lire
  await expect(page.locator("#f-split")).toHaveCount(0);
  await page.click('#sheet [data-why="split"]');
  await expect(page.locator("#sheet-title")).toHaveText(/CozyMoney Premium/);
  await expect(page.locator("#pro-price")).toContainText("7,99 €");
  await expect(page.locator("#sheet")).toContainText("Restaurer mes achats");
  await expect(page.locator("#sheet a", { hasText: "Conditions d'utilisation" })).toHaveCount(1);
  // retour : la saisie est intacte
  await page.keyboard.press("Escape");
  await expect(page.locator("#f-amt")).toHaveValue("42");
  await expect(page.locator("#f-note")).toHaveValue("Restaurant");
  sansErreur(page);
});

test("s'abonner débloque tout de suite, sans perdre la saisie", async ({ page }) => {
  await natif(page);
  await nouvelle(page); await page.fill("#f-amt", "42");
  await page.locator("#f-more summary").click();
  await page.click('#sheet [data-why="photo"]');
  await page.click("#pro-buy");
  await expect.poll(() => toast(page)).toContain("CozyMoney Premium est activé");
  expect(await page.evaluate(() => isPro())).toBe(true);
  expect(await page.evaluate(() => __appels.find(a => a[0] === "achat")[1])).toMatchObject({productIdentifier: "floussi_pro_annuel", productType: "subs"});
  await expect(page.locator("#f-amt")).toHaveValue("42");
  await expect(page.locator("#sheet .pro-lock")).toHaveCount(0);
  await expect(page.locator("#f-split")).toHaveCount(1);
  sansErreur(page);
});

test("abonnement déjà actif : tout est disponible, et l'abonnement se gère depuis les réglages", async ({ page }) => {
  await natif(page, { actif: true });
  expect(await page.evaluate(() => isPro())).toBe(true);
  await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator('[data-act="pro"]')).toContainText("Actif");
  await page.click('[data-act="pro"]');
  // l'écran ne vend plus rien : il confirme l'abonnement et mène aux outils débloqués
  await expect(page.locator("#sheet .pro-act")).toContainText("Premium est actif");
  await expect(page.locator("#sheet .pro-act")).toContainText("Abonnement annuel, renouvelé le");
  await expect(page.locator("#sheet")).not.toContainText("Voyez venir la fin du mois");
  await expect(page.locator("#sheet")).not.toContainText("reste gratuit");
  await expect(page.locator("#pro-buy")).toHaveCount(0);
  await expect(page.locator('#sheet [data-act="pro-restore"]')).toHaveCount(0);
  await expect(page.locator("#sheet .pro-legal")).toContainText("Résiliable à tout moment");
  await page.click('[data-act="pro-manage"]');
  expect(await page.evaluate(() => __appels.some(a => a[0] === "gerer"))).toBe(true);
  sansErreur(page);
});

test("abonnement expiré : retour à la version gratuite, style et couleurs par défaut", async ({ page }) => {
  await natif(page, { expire: true });
  await page.evaluate(() => { P.style = "glass"; P.accent = Object.keys(THEMES).find(k => k !== "ocean"); savePrefs(); applyPrefs(); render(); });
  expect(await page.evaluate(() => isPro())).toBe(false);
  expect(await page.evaluate(() => document.documentElement.getAttribute("data-style"))).toBe(null);
  await page.evaluate(() => { location.hash = "apparence"; });
  await expect(page.locator('#view [data-why="theme"]')).toBeVisible();
  await expect(page.locator("#pstyle-glass")).toBeDisabled();
  sansErreur(page);
});

test("vues réservées : prévisions, analyse, bilan ; l'import CSV est gratuit", async ({ page }) => {
  await natif(page);
  await expect(page.locator("#view .pro-teaser")).toContainText("Prévisions de solde");
  await page.evaluate(() => { location.hash = "stats"; });
  await page.click('[data-act="statview"][data-v="more"]');
  // le sommaire des thèmes reste visible, chaque thème ouvre l'offre Premium
  await expect(page.locator('#view .ana-menu [data-act="pro"][data-why="ana"]')).toHaveCount(7);
  await expect(page.locator('#view [data-act="ana"]')).toHaveCount(0);
  await page.locator('#view .ana-menu [data-act="pro"]').first().click();
  await expect(page.locator("#sheet")).toContainText("CozyMoney Premium");
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "bilan"; });
  await expect(page.locator("#view .pro-teaser")).toContainText("Bilan du mois");
  await page.evaluate(() => { location.hash = "donnees"; });
  await expect(page.locator('#view [data-why="csv"]')).toHaveCount(0);
  await expect(page.locator("#csv-file")).toHaveCount(1);
  sansErreur(page);
});

test("restaurer ses achats retrouve un abonnement pris sur un autre appareil", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { __achats = [{productIdentifier: "floussi_pro_annuel", isActive: true, expirationDate: new Date(Date.now() + 2e10).toISOString()}]; location.hash = "reglages"; });
  await page.click('[data-act="pro"]');
  await page.click('[data-act="pro-restore"]');
  await expect.poll(() => toast(page)).toContain("retrouvé");
  expect(await page.evaluate(() => isPro())).toBe(true);
  sansErreur(page);
});

test("données saisies avant : des étiquettes existantes restent modifiables sans Premium", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { const t = allTx().find(t => t.t === "dep"); t.tags = ["Vacances"]; openTx(t); });
  await page.locator("#f-more summary").click();
  await expect(page.locator("#f-tags")).toHaveValue(/Vacances/);
  sansErreur(page);
});

test("version gratuite : on démarre avec 3 comptes et 2 devises, et on ne peut pas en ajouter", async ({ page }) => {
  await natif(page);
  await commencer(page);
  expect(await page.evaluate(() => [S.meta.accounts.length, S.meta.currencies.length])).toEqual([3, 2]);
  await page.evaluate(() => { location.hash = "comptes"; });
  const verrou = page.locator('#view [data-why="acc"]');
  await expect(verrou).toContainText("Version gratuite : 3 comptes");
  await verrou.click();
  await expect(page.locator("#sheet .pro-why")).toContainText("limitée à 3 comptes");
  await page.keyboard.press("Escape");
  // même par un autre chemin, l'ajout est bloqué
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<button id="x" data-act="new-cur">x</button>'));
  await page.click("#x");
  await expect(page.locator("#sheet .pro-why")).toContainText("limitée à 2 devises");
  sansErreur(page);
});

test("version gratuite : trois budgets", async ({ page }) => {
  await natif(page);
  await commencer(page);
  await page.evaluate(() => { location.hash = "budgets"; });
  for (let i = 1; i <= 3; i++) {
    await page.click('#view [data-act="new-budget"]');
    await page.evaluate(n => { const c = cats("dep").filter(c => !c.parent)[n], el = document.querySelector("#f-cat"); el.value = c.id; el.dispatchEvent(new Event("change", {bubbles: true})); }, i);
    await page.fill("#f-lim", "500");
    await page.click('#sheet button[type="submit"]');
    await expect.poll(() => page.evaluate(() => S.meta.budgets.length)).toBe(i);
  }
  await expect(page.locator('#view [data-why="bud"]')).toContainText("Version gratuite : 3 budgets");
  await expect(page.locator('#view [data-act="new-budget"]')).toHaveCount(0);
  sansErreur(page);
});

test("version gratuite : statistiques avancées réservées à Premium, une daret et la zakat gratuites", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { location.hash = "stats"; });
  await expect(page.locator("#view .pro-teaser")).toHaveCount(0); // catégories : gratuit
  for (const v of ["bal", "months"]) {
    await page.click(`[data-act="statview"][data-v="${v}"]`);
    // le vrai graphique de l'utilisateur est là, en partie flouté et inactif
    await expect(page.locator("#view .pro-teaser")).toContainText("calculé avec vos opérations");
    await expect(page.locator("#view .pro-teaser .pp-real svg").first()).toBeVisible();
    expect(await page.locator("#view .pro-teaser .pp-real").evaluate(e => e.inert && e.getAttribute("aria-hidden") === "true")).toBe(true);
    await expect(page.locator('#view .pro-teaser [data-act="pro"][data-why="stats"]')).toContainText("Voir mon graphique avec Premium");
  }
  // fiche d'une catégorie : la répartition reste gratuite, l'évolution sur 12 mois est Premium
  await page.click('[data-act="statview"][data-v="cat"]');
  await page.locator('.rank[data-act="cat-detail"]').first().click();
  await expect(page.locator('#sheet .pro-lock')).toContainText("Évolution sur 12 mois");
  await expect(page.locator("#sheet svg.ce")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "prets"; });
  // une daret est gratuite : l'exemple en a déjà une, la suivante demande Premium
  await expect(page.locator('#view [data-why="dar"]')).toContainText("Version gratuite : 1 daret");
  await expect(page.locator('#view [data-act="dar-new"]')).toHaveCount(0);
  await page.click('#view [data-why="dar"]');
  await expect(page.locator("#sheet .pro-why")).toContainText("limitée à 1 daret");
  // la feuille s'ouvre en haut : le titre et le bouton d'achat sont visibles sans défiler
  await expect(page.locator("#sheet-title")).toBeInViewport();
  await expect(page.locator("#pro-buy")).toBeInViewport();
  await page.keyboard.press("Escape");
  // une daret existante reste consultable
  await page.evaluate(() => { darSel = DARETS()[0].id; location.hash = "daret"; });
  await expect(page.locator("#view")).toContainText("Daret de la famille");
  await page.evaluate(() => { location.hash = "zakat"; });
  await expect(page.locator("#view .pro-teaser")).toHaveCount(0);
  await expect(page.locator("#z-gold, #view input").first()).toBeVisible();
  sansErreur(page);
});

test("version gratuite : la première daret se crée sans Premium", async ({ page }) => {
  await natif(page);
  await commencer(page);
  await page.evaluate(() => { location.hash = "prets"; });
  await expect(page.locator('#view [data-act="dar-new"]')).toBeVisible();
  await page.click('#view [data-act="dar-new"]');
  await expect(page.locator("#sheet-title")).not.toHaveText(/CozyMoney Premium/);
  sansErreur(page);
});

test("avec Premium : pas de limite", async ({ page }) => {
  await natif(page, { actif: true });
  await commencer(page);
  expect(await page.evaluate(() => S.meta.accounts.length)).toBe(4);
  await page.evaluate(() => { location.hash = "comptes"; });
  await expect(page.locator('#view [data-act="new-acc"]')).toBeVisible();
  await page.evaluate(() => { location.hash = "zakat"; });
  await expect(page.locator("#view .pro-teaser")).toHaveCount(0);
  sansErreur(page);
});

test("essai gratuit : affiché quand le magasin en propose un, sinon simple abonnement", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="pro"]');
  await expect(page.locator("#pro-buy")).toContainText("Essayer gratuitement pendant 14 jours");
  await expect(page.locator("#pro-buy")).toContainText("puis 7,99 € par an");
  await expect(page.locator("#sheet .pro-legal")).toContainText("essai gratuit");
  sansErreur(page);
});

test("sans essai : bouton « S'abonner »", async ({ page }) => {
  await natif(page, { essai: false });
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="pro"]');
  await expect(page.locator("#pro-buy")).toContainText("S'abonner à CozyMoney Premium");
  await expect(page.locator("#pro-buy")).toContainText("7,99 € par an");
  sansErreur(page);
});

test("achat à vie : un seul paiement, Premium sans date de fin ni abonnement à gérer", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="pro"]');
  // deux formules au choix, l'annuel par défaut ; un seul bouton d'achat
  await expect(page.locator('.pro-plan[data-plan="an"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('.pro-plan[data-plan="vie"]')).toContainText("19,99 €");
  await page.click('.pro-plan[data-plan="vie"]');
  await expect(page.locator('.pro-plan[data-plan="vie"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#pro-buy")).toContainText("Acheter à vie");
  await page.click("#pro-buy");
  await expect.poll(() => toast(page)).toContain("CozyMoney Premium est activé");
  expect(await page.evaluate(() => __appels.find(a => a[0] === "achat")[1])).toMatchObject({productIdentifier: "floussi_pro_a_vie", productType: "inapp"});
  expect(await page.evaluate(() => [isPro(), P.pro.life, P.pro.until])).toEqual([true, 1, ""]);
  await page.click('[data-act="pro"]');
  await expect(page.locator("#sheet .pro-act")).toContainText("Premium est actif");
  await expect(page.locator("#sheet .pro-act")).toContainText("Achat à vie : rien à renouveler.");
  await expect(page.locator("#sheet .pro-legal")).not.toContainText("renouvelé automatiquement");
  await expect(page.locator('[data-act="pro-manage"]')).toHaveCount(0);
  sansErreur(page);
});

test("changer de téléphone : lien depuis CozyMoney Premium, restaurer, cas iPhone vers Android", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="pro"][data-why="menu"]');
  await page.click('#sheet [data-act="go-transfer"]');
  await expect(page.locator("#wrap")).toBeHidden();
  await expect(page.locator("#view .tr-step")).toHaveCount(4);
  await expect(page.locator("#view .tr-step").nth(3)).toContainText("même identifiant Apple");
  await expect(page.locator("#view")).toContainText("Passer à un téléphone d'une autre marque");
  await expect(page.locator('#view a[href^="mailto:simojelloun@gmail.com"]')).toBeVisible();
  // l'achat est retrouvé sur le nouveau téléphone
  await page.evaluate(() => { __achats = [{productIdentifier: "floussi_pro_annuel", isActive: true, expirationDate: new Date(Date.now() + 2e10).toISOString(), willCancel: false}]; });
  await page.click('#view [data-act="pro-restore"]');
  await expect.poll(() => page.evaluate(() => isPro())).toBe(true);
  await expect(page.locator("#view .pro-on")).toBeVisible();
  expect(await page.evaluate(() => __appels.some(a => a[0] === "restaurer"))).toBe(true);
  expect(page.erreurs).toEqual([]);
});

test("version gratuite : un compte dans une 3e devise ouvre l'offre Premium", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { demo = false; S = {meta: startMeta(), months: {}}; S.meta.accounts = S.meta.accounts.slice(0, 1); S.meta.currencies = freshMeta().currencies.slice(0, 2); render(); });
  expect(await page.evaluate(() => S.meta.currencies.length)).toBe(2);
  await page.evaluate(() => openAcc());
  await page.fill("#f-name", "Voyage");
  await page.evaluate(() => { const s = document.getElementById("f-cur"); s.value = "GBP"; s.dispatchEvent(new Event("change", {bubbles: true})); });
  await page.fill("#f-newrate", "12,8");
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#sheet")).toContainText("CozyMoney Premium");
  expect(await page.evaluate(() => S.meta.currencies.length)).toBe(2);
  expect(await page.evaluate(() => S.meta.accounts.length)).toBe(1);
  expect(page.erreurs).toEqual([]);
});

test("accueil : la carte de fin de mois s'affiche les premiers jours du mois et se referme", async ({ page }) => {
  await natif(page);
  await expect(page.locator("#view .eom")).toHaveCount(0); // le 15 du mois : rien
  const n = new Date();
  await page.clock.setFixedTime(new Date(n.getFullYear(), n.getMonth(), 3, 10, 0, 0));
  await page.evaluate(() => { demo = false; render(); });
  const carte = page.locator("#view .eom");
  await expect(carte).toContainText("est bouclé");
  await expect(carte.locator(".eom-r li")).not.toHaveCount(0);
  await expect(carte).toContainText("Bilan complet en PDF");
  await carte.locator('[data-act="pro"]').click();
  await expect(page.locator("#sheet")).toContainText("CozyMoney Premium");
  await page.keyboard.press("Escape");
  await carte.locator('[data-act="eom-later"]').click();
  await expect(page.locator("#view .eom")).toHaveCount(0);
  expect(await page.evaluate(() => P.eomSeen)).toBe(await page.evaluate(() => shiftMonth(today().slice(0, 7), -1)));
  sansErreur(page);
});

test("accueil : un abonné lit le résumé du mois, sans rien à acheter", async ({ page }) => {
  await natif(page, { actif: true });
  const n = new Date();
  await page.clock.setFixedTime(new Date(n.getFullYear(), n.getMonth(), 3, 10, 0, 0));
  await page.evaluate(() => { demo = false; render(); });
  await expect(page.locator('#view .eom [data-act="sm-open"]')).toBeVisible();
  await expect(page.locator('#view .eom [data-act="pro"], #view .eom .pro-badge')).toHaveCount(0);
  sansErreur(page);
});

test("réglages : bandeau Premium en tête et trois groupes", async ({ page }) => {
  await natif(page);
  await page.evaluate(() => { location.hash = "reglages"; });
  await expect(page.locator("#view .pro-ban")).toContainText("Passer à CozyMoney Premium");
  await expect(page.locator("#view h2.sec-h")).toHaveText(["Mon argent", "Mes données", "L'appli"]);
  await expect(page.locator("#view .menu a")).toHaveCount(11); // dont « Paiements de ma banque », sur iPhone seulement
  await page.click("#view .pro-ban");
  await expect(page.locator("#sheet")).toContainText("CozyMoney Premium");
  sansErreur(page);
});

test("Premium actif : chaque ligne de l'écran mène à l'outil débloqué", async ({ page }) => {
  await natif(page, { actif: true });
  const ouvrirPremium = async () => { await page.evaluate(() => { location.hash = "reglages"; }); await page.click("#view .pro-ban"); await expect(page.locator("#sheet .pro-act")).toBeVisible(); };
  await ouvrirPremium();
  await expect(page.locator('#sheet [data-act="pro-go"]')).toHaveCount(5); // sans module de synchronisation dans ce test
  await page.click('#sheet [data-act="pro-go"][data-h="stats"]');
  await expect(page.locator("#wrap")).toBeHidden();
  await expect(page.locator("#title")).toHaveText("Statistiques");
  await expect(page.locator('[data-act="statview"][data-v="bal"]')).toHaveAttribute("aria-pressed", "true");
  await ouvrirPremium();
  await page.click('#sheet [data-act="pro-go"][data-h="accueil"]');
  await expect(page.locator("#title")).toHaveText("CozyMoney");
  await expect(page.locator("#view .fc")).toBeInViewport();
  await ouvrirPremium();
  await page.click('#sheet [data-act="pro-go"][data-h="bilan"]');
  await expect(page.locator("#title")).toHaveText("Bilan imprimable");
  await ouvrirPremium();
  await page.click('#sheet [data-act="pro-go"][data-h="apparence"]');
  await expect(page.locator("#title")).toHaveText("Apparence");
  sansErreur(page);
});

test("accueil : la couronne Premium ne s'affiche que si Premium est actif, et ouvre l'écran Premium", async ({ page }) => {
  await natif(page);
  await expect(page.locator("#pro-mark")).toBeHidden();
  await natif(page, { actif: true });
  await expect(page.locator("#pro-mark")).toBeVisible();
  await expect(page.locator("#pro-mark")).toHaveAttribute("aria-label", "CozyMoney Premium est actif");
  await page.click("#pro-mark");
  await expect(page.locator("#sheet .pro-act")).toContainText("Premium est actif");
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "operations"; });
  await expect(page.locator("#pro-mark")).toBeHidden(); // seulement sur l'Accueil
  sansErreur(page);
});

test("sur le web avec le code d'accès : l'écran Premium confirme, sans abonnement à gérer", async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator("#pro-mark")).toBeVisible();
  await page.click("#pro-mark");
  await expect(page.locator("#sheet .pro-act")).toContainText("Activé avec votre code d'accès.");
  await expect(page.locator('#sheet [data-act="pro-manage"]')).toHaveCount(0);
  await expect(page.locator("#sheet .pro-legal")).toHaveCount(0);
  sansErreur(page);
});

test("essai déjà utilisé : pas d'essai promis, simple abonnement", async ({ page }) => {
  await natif(page, { dejaEssaye: true });
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="pro"]');
  await expect(page.locator("#pro-buy")).toContainText("S'abonner à CozyMoney Premium");
  await expect(page.locator("#pro-buy")).toContainText("7,99 € par an");
  await expect(page.locator("#pro-buy")).not.toContainText("Essayer gratuitement");
  await expect(page.locator('.pro-plan[data-plan="an"]')).toContainText("Renouvelé chaque année");
  sansErreur(page);
});

test("achat en attente d'accord : message clair, puis Premium dès que le magasin prévient", async ({ page }) => {
  await natif(page, { attente: true });
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click('[data-act="pro"]');
  await page.click("#pro-buy");
  await expect.poll(() => toast(page)).toContain("Achat en attente de validation");
  expect(await page.evaluate(() => isPro())).toBe(false);
  await expect(page.locator("#pro-buy")).toBeEnabled();
  // l'accord arrive : le magasin prévient l'appli, qui active Premium et referme l'offre
  await page.evaluate(() => { __achats = [{productIdentifier: "floussi_pro_annuel", isActive: true, expirationDate: new Date(Date.now() + 2e10).toISOString(), subscriptionState: "subscribed", willCancel: false}]; __emettre(__achats[0]); });
  await expect.poll(() => page.evaluate(() => isPro())).toBe(true);
  await expect.poll(() => toast(page)).toContain("CozyMoney Premium est activé");
  await expect(page.locator("#wrap")).toBeHidden();
  await expect(page.locator("#view .pro-ban")).toContainText("Actif");
  sansErreur(page);
});

test("le magasin prévient d'un remboursement : Premium est retiré sans relancer l'appli", async ({ page }) => {
  await natif(page, { actif: true });
  expect(await page.evaluate(() => isPro())).toBe(true);
  await page.evaluate(() => { __achats = []; __emettre({productIdentifier: "floussi_pro_annuel", revocationDate: new Date().toISOString()}); });
  await expect.poll(() => page.evaluate(() => isPro())).toBe(false);
  await expect(page.locator("#pro-mark")).toBeHidden();
  sansErreur(page);
});

test("délai de grâce d'Apple : l'abonné garde Premium bien que la date de fin soit passée", async ({ page }) => {
  await natif(page);
  await page.evaluate(async () => { __achats = [{productIdentifier: "floussi_pro_annuel", isActive: false, expirationDate: new Date(Date.now() - 6 * 864e5).toISOString(), subscriptionState: "inGracePeriod", willCancel: null}]; await proRefresh(); });
  expect(await page.evaluate(() => isPro())).toBe(true);
  await page.evaluate(() => { location.hash = "reglages"; });
  await page.click("#view .pro-ban");
  await expect(page.locator("#sheet .pro-act")).toContainText("Abonnement annuel en cours.");
  sansErreur(page);
});
