// Saisie en une phrase, écrite ou dictée : « 45 dirhams de taxi hier » (js/dictee.js).
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, compte, sansErreur } = require("./aide");

/** Lit des phrases et ne garde que les champs attendus ; date : nombre de jours depuis aujourd'hui. */
const lire = (page, cas) => page.evaluate(cas => cas.map(([phrase, att]) => {
  const r = ditParse(phrase, "dep"), out = {}; for (const k of Object.keys(att)) out[k] = k === "jours" ? (r.date ? Math.round((new Date(r.date + "T12:00") - new Date(today() + "T12:00")) / 864e5) : null) : r[k];
  return [phrase, out];
}), cas);
const verifier = async (page, cas) => expect(await lire(page, cas)).toEqual(cas);

test("phrases en français", async ({ page }) => {
  await ouvrir(page);
  await verifier(page, [
    ["45 dirhams de taxi hier", { amt: 4500, cur: "MAD", jours: -1, cat: "c-trans", note: "Taxi" }],
    ["J'ai payé 12,50 € de pharmacie avant-hier", { amt: 1250, cur: "EUR", acc: "a-eur", jours: -2, cat: "c-sante", note: "Pharmacie" }],
    ["quarante-cinq dirhams de taxi", { amt: 4500, jours: null, note: "Taxi" }],
    ["restaurant quatre-vingt-dix-sept dirhams", { amt: 9700, cat: "c-alim-rest" }],
    ["loyer trois mille cinq cents dirhams", { amt: 350000, cat: "c-log", note: "Loyer" }],
    ["loyer 3 mille 500 dirhams", { amt: 350000 }],
    ["loyer 3 500 dh", { amt: 350000 }], ["loyer 3.500 dh", { amt: 350000 }],
    ["vingt et un euros et cinquante centimes de train", { amt: 2150, cur: "EUR" }], ["12 euros 50 de livres", { amt: 1250, cat: "c-educ" }], ["deux euros et demi de pain", { amt: 250 }],
    ["un café à 15 dirhams il y a trois jours", { amt: 1500, jours: -3, note: "Café" }],
    ["deux cafés 30 dirhams", { amt: 3000 }], ["taxi 45", { amt: 4500, cur: "", note: "Taxi" }],
    ["essence 300 dh à 14h30", { amt: 30000, time: "14:30", cat: "c-trans-carb", note: "Essence" }],
    ["reçu salaire 12 000 dirhams", { t: "rev", amt: 1200000, cat: "r-sal" }],
    ["payé le salaire de la femme de ménage 1500 dh", { t: "dep", amt: 150000 }],
    ["500 dirhams de courses en espèces", { amt: 50000, acc: "a-esp", cat: "c-alim", note: "Courses" }],
    ["virement de 1000 dirhams vers épargne", { t: "vir", amt: 100000, to: "a-ep" }],
    ["virement de 700 dirhams du compte courant Maroc vers épargne", { t: "vir", acc: "a-mad", to: "a-ep", amt: 70000 }],
    ["retrait de 400 dirhams", { t: "vir", acc: "a-mad", to: "a-esp", amt: 40000 }],
    ["virement de 500 dh à Ahmed", { t: "", amt: 50000, note: "Virement à Ahmed" }],
    ["30 dirhams de pain et 20 dirhams de lait", { amt: 3000, many: true }],
    ["prêté 200 dh à Karim", { amt: 20000, loan: true }], ["mille rials de pain", { amt: 5000, cur: "MAD" }],
    ["bonjour", { amt: 0, cat: "", jours: null }], ["", { amt: 0, note: "" }]
  ]);
  sansErreur(page);
});

test("phrases en anglais, espagnol, arabe et darija", async ({ page }) => {
  await ouvrir(page);
  await verifier(page, [
    ["forty five dirhams for a taxi yesterday", { amt: 4500, jours: -1, cat: "c-trans", note: "Taxi" }],
    ["paid 20 euros at the pharmacy 2 days ago", { amt: 2000, cur: "EUR", jours: -2, cat: "c-sante", note: "Pharmacy" }],
    ["one hundred and twenty dirhams groceries", { amt: 12000, cat: "c-alim" }], ["coffee fifty cents", { amt: 50 }], ["lunch 60 dirhams at 1 pm", { amt: 6000, time: "13:00" }],
    ["received salary 9000 dirhams", { t: "rev", amt: 900000, cat: "r-sal" }],
    ["pagué treinta y cinco euros de gasolina ayer", { amt: 3500, cur: "EUR", jours: -1, cat: "c-trans-carb" }], ["farmacia 12,50 euros hace tres días", { amt: 1250, jours: -3, cat: "c-sante" }],
    ["خمسة وأربعين درهم طاكسي البارح", { amt: 4500, cur: "MAD", jours: -1, cat: "c-trans", note: "طاكسي" }],
    ["٤٥ درهم صيدلية أمس", { amt: 4500, jours: -1, cat: "c-sante" }], ["دفعت 200 درهم في المطعم اليوم", { amt: 20000, jours: 0, cat: "c-alim-rest" }],
    ["مية وعشرين درهم ديال الخضرة قبل يومين", { amt: 12000, jours: -2, cat: "c-alim" }], ["خمسمية درهم كراء", { amt: 50000, cat: "c-log" }], ["توصلت بالراتب 8000 درهم", { t: "rev", amt: 800000 }],
    ["ألفين درهم كراء", { amt: 200000 }]
  ]);
  sansErreur(page);
});

test("dates : jour de la semaine, jour du mois, date complète", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    const d = s => ditParse(s, "dep").date, n = new Date(), J = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"], j = k => J[(n.getDay() + 7 + k) % 7], y = n.getFullYear();
    const an = today() >= y + "-12-12" ? y : y - 1;
    return [[d("taxi 45 dh " + j(-2)), addDays(today(), -2)], [d("taxi 45 dh " + j(0) + " dernier"), addDays(today(), -7)], [d("taxi 45 dh " + j(0)), today()], [d("taxi 45 dh " + j(3) + " prochain"), addDays(today(), 3)],
      [d("taxi 45 dh le 12"), today().slice(0, 8) + "12"], [d("taxi 45 dh le 20"), shiftMonth(today().slice(0, 7), -1) + "-20"], [d("le 12 décembre taxi 45 dh"), an + "-12-12"], [d("45 dh taxi 12/12"), an + "-12-12"], [d("45 dh taxi 03/02/2026"), "2026-02-03"],
      [d("December 12th taxi 45 dh"), an + "-12-12"], [d("12 de diciembre taxi 45 dh"), an + "-12-12"], [d("12 دجنبر طاكسي 45 درهم"), an + "-12-12"], [d("le 45 taxi"), ""], [d("le 12 dirhams"), ""], [d("il y a une semaine 45 dh"), addDays(today(), -7)]];
  });
  for (const [obtenu, attendu] of r) expect(obtenu).toBe(attendu);
  sansErreur(page);
});

test("catégories et comptes de l'utilisateur, habitudes d'abord", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    S.meta.categories = [{id: "x1", name: "Déplacements", kind: "dep", parent: ""}, {id: "x2", name: "Chats et chiens", kind: "dep", parent: ""}, {id: "x3", name: "Restos", kind: "dep", parent: ""}, {id: "x4", name: "Cadeaux", kind: "dep", parent: ""}];
    S.meta.accounts.push({id: "cih", name: "Compte CIH", cur: "MAD", initial: 0});
    const c = s => ditParse(s, "dep");
    const o = {mot: c("taxi 45 dh").cat, nom: c("cadeau 45 dh pour Lina").cat, resto: c("pizza 45 dh").cat, sans: c("pharmacie 45 dh").cat, compte: c("45 dh de taxi avec CIH").acc, note: c("45 dh de taxi avec CIH").note};
    for (let i = 0; i < 3; i++) putTx({id: "h" + i, t: "dep", amt: 100, acc: "a-mad", cat: "x2", note: "Taxi", date: today()});
    const h = c("taxi 45 dh"); return {...o, habitude: [h.cat, h.past]};
  });
  expect(r).toEqual({ mot: "x1", nom: "x4", resto: "x3", sans: "", compte: "cih", note: "Taxi", habitude: ["x2", true] });
  sansErreur(page);
});

test("saisie : la phrase remplit le formulaire, puis on enregistre", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.click("#fab"); await expect(page.locator("#f-dit")).toHaveCount(0);
  await page.click("#f-dit-b"); await expect(page.locator("#f-dit")).toBeFocused(); await expect(page.locator("#f-dit-m")).toHaveCount(0);
  await page.fill("#f-dit", "45 dirhams de taxi hier"); await page.keyboard.press("Enter");
  // Entrée remplit sans enregistrer
  await expect(page.locator("#f-amt")).toHaveValue("45,00"); await expect(page.locator("#f-cat-btn")).toContainText("Transport"); await expect(page.locator("#f-note")).toHaveValue("Taxi");
  await expect(page.locator("#f-dit-h")).toHaveText("Rempli. Il manque le compte."); await expect(page.locator("#f-acc-pk")).toBeFocused();
  await compte(page); await page.click('[data-act="dit-go"]'); await expect(page.locator("#f-dit-h")).toHaveText("Rempli. Vérifiez, puis enregistrez.");
  await page.click('#sheet button[type="submit"]');
  expect(await page.evaluate(() => allTx().map(t => [t.t, t.amt, t.cat, t.note, t.date === addDays(today(), -1)]))).toEqual([["dep", 4500, "c-trans", "Taxi", true]]);
  // le champ reste ouvert la fois suivante ; « Enregistrer » avec une phrase pas encore lue la remplit d'abord
  await page.click("#fab"); await page.fill("#f-dit", "truc bizarre 30 dh"); await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#f-dit-h")).toHaveText("Rempli. Il manque la catégorie et le compte."); await expect(page.locator("#f-cat-btn")).toBeFocused();
  expect(await page.evaluate(() => allTx().length)).toBe(1);
  await page.fill("#f-dit", "retrait de 400 dirhams"); await page.click('[data-act="dit-go"]');
  await expect(page.locator("#f-t-vir")).toBeChecked(); await expect(page.locator("#f-amt")).toHaveValue("400,00");
  await page.fill("#f-dit", "reçu salaire 9000 dirhams"); await page.click('[data-act="dit-go"]');
  await expect(page.locator("#f-t-rev")).toBeChecked(); await expect(page.locator("#f-cat-btn")).toContainText("Salaire");
  sansErreur(page);
});

test("version gratuite : le bouton présente Premium, rien ne se remplit", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "", dit: true });
  await page.click("#fab"); await expect(page.locator("#f-dit-b")).toContainText("Premium"); await expect(page.locator("#f-dit")).toHaveCount(0);
  await page.fill("#f-amt", "12"); await page.click("#f-dit-b");
  await expect(page.locator("#sheet")).toContainText("Saisie en une phrase");
  await page.click('#sheet [data-act="close"]'); await expect(page.locator("#f-amt")).toHaveValue("12"); // la saisie en cours est retrouvée
  sansErreur(page);
});

/** Appli installée simulée, avec le module de reconnaissance vocale. */
const natif = (page, o) => page.addInitScript(o => {
  window.voix = { appels: [], on: {} };
  const SR = {
    isOnDeviceRecognitionAvailable: async x => ({ available: o.local && !!x.preferLegacyRecognizer }), checkPermissions: async () => ({ speechRecognition: "prompt" }), requestPermissions: async () => ({ speechRecognition: o.permis ? "granted" : "denied" }),
    addListener: async (n, f) => { window.voix.on[n] = f; }, start: async x => { window.voix.appels.push(["start", x]); }, stop: async () => { window.voix.appels.push(["stop"]); window.voix.on.listeningState({ state: "stopped" }); }
  };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { SpeechRecognition: SR } };
}, o);

test("micro : reconnaissance sur l'appareil exigée, arrêt après un silence, puis remplissage", async ({ page }) => {
  await natif(page, { local: true, permis: true }); await ouvrir(page, "fr", { pro: { on: 1, life: 1 } });
  await page.click("#fab"); await page.click("#f-dit-b"); await page.click("#f-dit-m");
  await expect.poll(() => page.evaluate(() => voix.appels.length)).toBe(1);
  expect(await page.evaluate(() => voix.appels[0][1])).toMatchObject({ language: "fr-FR", useOnDeviceRecognition: true, partialResults: true, popup: false });
  await expect(page.locator("#f-dit-m")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => { voix.on.partialResults({ matches: ["45 dirhams"] }); voix.on.partialResults({ matches: ["45 dirhams de taxi hier"] }); });
  await expect(page.locator("#f-amt")).toHaveValue("45,00"); await expect(page.locator("#f-note")).toHaveValue("Taxi");
  expect(await page.evaluate(() => voix.appels.map(a => a[0]))).toEqual(["start", "stop"]);
  // fermer la saisie coupe le micro
  await page.click("#f-dit-m"); await expect.poll(() => page.evaluate(() => voix.appels.length)).toBe(3);
  await page.click('#sheet [data-act="close"]'); expect(await page.evaluate(() => voix.appels.at(-1)[0])).toBe("stop"); expect(await page.evaluate(() => ditOn)).toBe(null);
  sansErreur(page);
});

test("micro : absent si le téléphone ne reconnaît pas la voix lui-même, message si refusé", async ({ page, context }) => {
  await natif(page, { local: false }); await ouvrir(page, "fr", { pro: { on: 1, life: 1 } });
  await page.click("#fab"); await page.click("#f-dit-b"); await expect(page.locator("#f-dit")).toBeVisible(); await expect(page.locator("#f-dit-m")).toHaveCount(0);
  const p2 = await context.newPage(); await natif(p2, { local: true, permis: false }); await ouvrir(p2, "fr", { pro: { on: 1, life: 1 } });
  await p2.click("#fab"); await p2.click("#f-dit-b"); await p2.click("#f-dit-m");
  await expect(p2.locator("#f-dit-h")).toContainText("Le micro n'est pas autorisé"); expect(await p2.evaluate(() => voix.appels.length)).toBe(0);
  sansErreur(page); sansErreur(p2);
});

/** Phrase donnée à Siri : l'appli installée reçoit floussi://depense?n=…&dit=… */
const siri = (page, phrase, n = 1) => page.evaluate(([s, n]) => widgetOpen("floussi://depense?n=" + n + "&dit=" + encodeURIComponent(s)), [phrase, n]);

test("Siri : la phrase remplit la saisie, une seule fois, et rien n'est enregistré sans validation", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await siri(page, "45 dirhams de taxi hier");
  await expect(page.locator("#f-amt")).toHaveValue("45,00"); await expect(page.locator("#f-note")).toHaveValue("Taxi"); await expect(page.locator("#f-dit")).toHaveValue("45 dirhams de taxi hier");
  await expect(page.locator("#f-dit-h")).toHaveText("Rempli. Il manque le compte.");
  expect(await page.evaluate(() => [allTx().length, !!P.dit])).toEqual([0, false]);
  // la page se recharge et iOS redonne la même adresse : rien ne revient
  await page.reload(); await expect(page.locator("#view")).not.toBeEmpty(); await siri(page, "45 dirhams de taxi hier"); await page.waitForTimeout(200); await expect(page.locator("#wrap")).toBeHidden();
  // une nouvelle demande identique, elle, est reprise ; en arabe, et avec des signes à protéger dans une adresse
  await siri(page, "45 dirhams de taxi hier", 2); await expect(page.locator("#f-amt")).toHaveValue("45,00");
  await siri(page, "20 درهم قهوة & 100 % <b>", 3); await expect(page.locator("#f-amt")).toHaveValue("20,00"); await expect(page.locator("#f-dit")).toHaveValue("20 درهم قهوة & 100 % <b>");
  await siri(page, "bonjour", 4); await expect(page.locator("#f-dit")).toHaveValue("bonjour"); await expect(page.locator("#f-amt")).toHaveValue("");
  await page.evaluate(() => widgetOpen("floussi://depense?dit=%E0%A4%A")); await expect(page.locator("#f-dit")).toHaveCount(0); await expect(page.locator("#f-amt")).toBeVisible();
  sansErreur(page);
});

test("Siri : avec un code, la phrase attend le déverrouillage", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => { locked = true; }); await siri(page, "taxi 45 dirhams"); await page.waitForTimeout(200); await expect(page.locator("#wrap")).toBeHidden();
  await page.evaluate(() => { locked = false; afterUnlock.splice(0).forEach(f => f()); }); await expect(page.locator("#f-amt")).toHaveValue("45,00");
  sansErreur(page);
});

test("Siri, version gratuite : Premium est présenté, puis la saisie est retrouvée vide", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "" });
  await siri(page, "45 dirhams de taxi hier"); await expect(page.locator("#sheet")).toContainText("Saisie en une phrase");
  await page.click('#sheet [data-act="close"]'); await expect(page.locator("#f-t-dep")).toBeChecked(); await expect(page.locator("#f-amt")).toHaveValue("");
  sansErreur(page);
});
