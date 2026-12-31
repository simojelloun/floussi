// Résumé du mois et questions en une phrase (js/questions.js, js/resume.js).
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, sansErreur } = require("./aide");

/** Données fixes, à une date fixe (le jeudi 15 octobre 2026) : le dernier ramadan (Umm al-Qura) va du 18 février au 19 mars 2026. */
async function donnees(page, lang = "fr", prefs = {}, jour = "2026-10-15T10:00:00") {
  await ouvrir(page, lang, prefs); await commencer(page);
  await page.clock.setFixedTime(new Date(jour));
  await page.evaluate(() => {
    S.meta.categories.push({id: "c-alim-rest", name: L("Restaurant"), kind: "dep", parent: "c-alim", icon: "🍽️", color: "#2a78d6"});
    S.meta.budgets = [{id: "b1", cat: "c-alim", cur: "MAD", limit: 100000}];
    S.months = {}; let n = 0;
    const add = (date, t, amt, cat, note, acc = S.meta.accounts[1].id) => putTx({id: "q" + n++, t, amt: amt * 100, acc, cat, note, date});
    for (const m of ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"]) {
      add(`2026-${m}-01`, "rev", 10000, "r-sal", "Virement employeur"); add(`2026-${m}-02`, "dep", 3000, "c-log", "Bail");
      add(`2026-${m}-05`, "dep", 500, "c-alim", "Marjane Rabat"); add(`2026-${m}-10`, "dep", 200, "c-alim-rest", "Dîner"); add(`2026-${m}-11`, "dep", 100, "c-trans", "Taxi");
    }
    add("2026-09-20", "dep", 900, "c-alim-rest", "Anniversaire"); add("2026-02-20", "dep", 50, "c-alim-rest", "Ftour"); add("2025-10-10", "dep", 70, "c-alim-rest", "Ancien");
    add("2026-10-14", "dep", 40, "c-lois", "Cinéma", S.meta.accounts[0].id);
    S.meta.loans = [{id: "l1", kind: "lent", person: "Karim", cur: "MAD", due: "", note: ""}]; putTx({id: "ln1", t: "pret", loan: "l1", mv: "base", dir: "out", amt: 70000, acc: S.meta.accounts[1].id, cat: "", note: "", date: "2026-05-05"});
    touch("meta"); render();
  });
}
const lire = (page, l) => page.evaluate(l => l.map(t => { const q = qParse(t), a = qAnswer(q); return {t, k: q.kind, per: a.p && !a.miss ? a.p.from + ">" + a.p.to : "", ids: q.ids.join(), words: q.words.join(" "), inconnu: q.unknown.join(" "), big: (a.big || "").replace(/[\u2066-\u2069]/g, "").replace(/\s/g, " "), miss: !!a.miss}; }), l);

/* [question, réponse, période] ; "?" : l'appli doit dire qu'elle ne sait pas */
const REST = "2026-02-18>2026-10-15", OCT = "2026-10-01>2026-10-31", SEP = "2026-09-01>2026-09-30";
const CAS = {
  fr: [
    ["Combien en restaurants depuis le Ramadan ?", 2550, REST], ["combien j'ai dépensé en restaurant pendant le ramadan", 250, "2026-02-18>2026-03-19"], ["restaurants depuis la fin du ramadan", 2300, "2026-03-20>2026-10-15"],
    ["Combien ai-je dépensé ce mois-ci ?", 3840, OCT], ["dépenses du mois dernier", 4700, SEP], ["Combien en alimentation en septembre ?", 1600, SEP], ["alimentation entre juillet et septembre", 3000, "2026-07-01>2026-09-30"],
    ["combien chez marjane cette année", 5000, "2026-01-01>2026-12-31"], ["Combien de taxi en 2026 ?", 1000, "2026-01-01>2026-12-31"], ["restaurants l'année dernière", 70, "2025-01-01>2025-12-31"], ["restaurants depuis 3 mois", 1500, "2026-07-15>2026-10-15"],
    ["dépenses des 7 derniers jours", 340, "2026-10-09>2026-10-15"], ["dépenses du 5 au 10 octobre", 700, "2026-10-05>2026-10-10"], ["dépenses depuis le 10/10", 340, "2026-10-10>2026-10-15"], ["combien hier", 40, "2026-10-14>2026-10-14"], ["dépenses depuis lundi", 40, "2026-10-12>2026-10-15"],
    ["Combien ai-je gagné en septembre ?", 10000, SEP], ["mon salaire cette année", 100000, "2026-01-01>2026-12-31"], ["Combien ai-je épargné ce mois ?", 6160, OCT], ["combien je dépense par mois en moyenne", 3950, "2026-04-01>2026-09-30"],
    ["combien par mois en restaurants depuis janvier", 0, "2026-01-01>2026-10-15"], ["Combien de fois au restaurant en septembre ?", "2 fois", SEP], ["Où part mon argent ?", "Logement", OCT], ["Ma plus grosse dépense du mois dernier ?", 3000, SEP],
    ["quand ai-je pris un taxi la dernière fois ?", "11 octobre 2026", ""], ["combien me doit Karim ?", 700, ""], ["qui me doit de l'argent", 700, ""], ["combien il me reste en alimentation", 300, ""], ["combien ai-je dépensé au cinéma", 40, OCT],
    ["est-ce que je dépense plus que le mois dernier ?", "1 % de plus", ""], ["combien en piscine ce mois", "?", ""], ["quel temps fait-il", "?", ""], ["combien vais-je dépenser le mois prochain", "?", ""], ["resturant en septembre", 1100, SEP],
    ["combien j'ai sur mon compte courant", 60280, ""], ["combien j'ai en espèces", -40, ""], ["dépenses entre le 1er et le 15 septembre", 3800, "2026-09-01>2026-09-15"], ["mes 3 plus grosses dépenses de l'année", 3000, "2026-01-01>2026-12-31"], ["combien cet été", 11400, "2026-06-01>2026-08-31"],
    ["combien ai-je dépensé pendant l'aïd", 0, "2026-05-27>2026-05-30"], ["combien en restaurants pendant le Ramadan de l'an dernier", 0, "2025-03-01>2025-03-29"], ["compare octobre et septembre", "1 % de plus", ""], ["dépenses de plus de 100 dirhams", "?", ""]
  ],
  en: [
    ["How much on restaurants since Ramadan?", 2550, REST], ["how much did I spend this month", 3840, OCT], ["How much did I spend last month?", 4700, SEP], ["food in September", 1600, SEP], ["how much did I spend on taxi this year", 1000, "2026-01-01>2026-12-31"],
    ["How much did I save this month?", 6160, OCT], ["how much did I earn in September", 10000, SEP], ["Where does my money go?", "Housing", OCT], ["My biggest expense last month?", 3000, SEP], ["how much do I spend per month on average", 3950, "2026-04-01>2026-09-30"],
    ["last time I paid for taxi", "11 October 2026", ""], ["who owes me money", 700, ""], ["how many times restaurant in September", "2 times", SEP], ["spending over the last 7 days", 340, "2026-10-09>2026-10-15"], ["from March 1 to March 31 restaurants", 200, "2026-03-01>2026-03-31"], ["am I spending more than last month?", "1 % more", ""], ["compare September and August", "24 % more", ""], ["how much did I make this year", 100000, "2026-01-01>2026-12-31"], ["what's my balance", 60240, ""], ["how much on skiing", "?", ""], ["how much next month", "?", ""]
  ],
  es: [
    ["¿Cuánto en restaurantes desde el Ramadán?", 2550, REST], ["cuánto he gastado este mes", 3840, OCT], ["¿Cuánto gasté el mes pasado?", 4700, SEP], ["alimentación en septiembre", 1600, SEP], ["cuánto en taxi este año", 1000, "2026-01-01>2026-12-31"],
    ["¿Cuánto he ahorrado este mes?", 6160, OCT], ["cuánto he ganado en septiembre", 10000, SEP], ["¿En qué se va mi dinero?", "Vivienda", OCT], ["¿Mi mayor gasto del mes pasado?", 3000, SEP], ["cuánto gasto al mes de media", 3950, "2026-04-01>2026-09-30"],
    ["quién me debe dinero", 700, ""], ["cuántas veces restaurante en septiembre", "2 veces", SEP], ["restaurantes en los últimos 3 meses", 1500, "2026-08-01>2026-10-31"], ["cuánto me queda en alimentación", 300, ""], ["cuándo fue la última vez que pagué taxi", "11 de octubre", ""], ["cuánto en esquí", "?", ""]
  ],
  ar: [
    ["كم صرفت في المطاعم منذ رمضان؟", 2550, REST], ["كم صرفت هذا الشهر؟", 3840, OCT], ["شحال صرفت الشهر الماضي", 4700, SEP], ["كم صرفت في التغذية في شتنبر", 1600, SEP], ["كم صرفت في taxi هذه السنة", 1000, "2026-01-01>2026-12-31"],
    ["كم وفرت هذا الشهر؟", 6160, OCT], ["كم ربحت في شتنبر", 10000, SEP], ["أين يذهب مالي؟", "سكن", OCT], ["ما أكبر مصروف في الشهر الماضي؟", 3000, SEP], ["متوسط المصاريف في الشهر", 3950, "2026-04-01>2026-09-30"], ["المصاريف بين يوليوز وشتنبر", 12300, "2026-07-01>2026-09-30"], ["كم صرفت من مارس إلى يونيو", 15200, "2026-03-01>2026-06-30"], ["هل صرفت أكثر من الشهر الماضي؟", "1 %", ""], ["كم دفعت للكراء هذه السنة", 30000, "2026-01-01>2026-12-31"], ["شحال كنصرف فالشهر", 3950, "2026-04-01>2026-09-30"], ["كم رصيدي", 60240, ""], ["كم صرفت في التزلج", "?", ""]
  ]
};
for (const lang of Object.keys(CAS)) test(`questions comprises et calculées juste (${lang})`, async ({ page }) => {
  await donnees(page, lang);
  const r = await lire(page, CAS[lang].map(c => c[0]));
  CAS[lang].forEach(([t, big, per], i) => {
    if (big === "?") return expect.soft(r[i].miss, t + " " + JSON.stringify(r[i])).toBe(true);
    expect.soft(r[i].miss, t + " " + JSON.stringify(r[i])).toBe(false); expect.soft(r[i].per, t + " " + JSON.stringify(r[i])).toBe(per);
    if (typeof big === "string") expect.soft(r[i].big.toLowerCase(), t).toContain(big.toLowerCase());
    else if (big) { const n = r[i].big.replace(/[^\d.,]/g, "").replace(/[.,](?=\d{3})/g, "").replace(",", "."); expect.soft((/^[−-]/.test(r[i].big) ? -1 : 1) * n, t + " " + JSON.stringify(r[i])).toBeCloseTo(big, 1); }
  });
  sansErreur(page);
});

for (const lang of ["fr", "en", "es", "ar"]) test(`les exemples proposés ont tous une réponse (${lang})`, async ({ page }) => {
  await ouvrir(page, lang); // données d'exemple
  const ex = await page.evaluate(() => askEx()); expect(ex).toHaveLength(5);
  const r = await lire(page, [...ex, await page.evaluate(() => L("Combien en restaurants ce mois ?"))]);
  for (const x of r) { expect.soft(x.miss, JSON.stringify(x)).toBe(false); expect.soft(x.inconnu, x.t).toBe(""); }
  expect(r.map(x => x.k)).toEqual(["dep", "net", "top", "big", "dep", "dep"]); expect(r[0].ids).not.toBe(""); expect(r[4].ids).toBe(r[0].ids); expect(r[5].ids).toBe("c-alim-rest");
});

test("poser une question à l'écran : réponse, opérations, autre période, mot inconnu", async ({ page }) => {
  await donnees(page); await page.click('nav.tabs [href="#stats"]'); await page.click('#view .ask-e a');
  await expect(page.locator("#title")).toHaveText("Résumé et questions");
  await page.fill("#q-in", "Combien en restaurants ce mois à Casablanca ?"); await page.keyboard.press("Enter");
  const a = page.locator("#view .ask-a"); await expect(a.locator(".ask-big")).toHaveText(/^200,00/); await expect(a).toContainText("Je n'ai pas tenu compte de : « casablanca »"); await expect(a.locator('[data-act="edit-tx"]')).toHaveCount(1);
  await a.locator('[data-v="year"]').click(); await expect(a.locator(".ask-big")).toHaveText(/^2.950,00/); await expect(a.locator('[data-v="year"]')).toHaveAttribute("aria-pressed", "true");
  await a.locator('[data-act="ask-more"]').click(); await expect(a.locator('[data-act="edit-tx"]')).toHaveCount(12);
  await page.fill("#q-in", "<img src=x onerror=alert(1)>"); await page.click('#q-form [type="submit"]'); await expect(a.locator("img")).toHaveCount(0); await expect(a.locator(".ask-m")).toBeVisible();
  // la question n'est enregistrée nulle part
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("onerror");
  sansErreur(page);
});

test("résumé du mois : ce qui a changé et où économiser", async ({ page }) => {
  await donnees(page);
  const R = await page.evaluate(() => { for (let i = 1; i < 9; i++) putTx({id: "k" + i, t: "dep", amt: 1500, acc: S.meta.accounts[1].id, cat: "c-lois", note: "Café du coin", date: "2026-09-1" + i}); touch("meta"); const n = r => r && [r.facts, r.tips].map(l => l.map(x => x.text.replace(/[\u2066-\u2069]/g, "").replace(/\s/g, " "))); return {sep: n(monthSummary("2026-09")), oct: n(monthSummary("2026-10")), vide: monthSummary("2025-10")}; });
  expect(R.sep[0]).toContain("Vous avez dépensé 4 820,00 DH, 27 % de plus qu'en août.");
  expect(R.sep[0]).toContain("Il vous reste 52 % de vos revenus, soit 5 180,00 DH.");
  expect(R.sep[0]).toContain("La plus forte hausse : Alimentation, 1 600,00 DH au lieu de 700,00 DH.");
  expect(R.sep[1]).toContain("Budget Alimentation dépassé de 600,00 DH.");
  expect(R.sep[1]).toContain("« Café du coin » revient 8 fois, pour 120,00 DH en tout. Une fois sur deux, ce serait 60,00 DH de moins.");
  expect(R.sep[1].join()).not.toContain("Logement"); // jamais de conseil sur le loyer
  expect(R.oct[0][0]).toBe("Vous avez dépensé 3 840,00 DH, à peu près comme en septembre à la même date.");
  expect(R.vide).toBeNull();
  await page.evaluate(() => { location.hash = "questions"; }); await page.click('[data-act="sm-month"][data-n="-1"]');
  await expect(page.locator("#view h2.period")).toContainText("Septembre 2026"); await page.locator('[data-act="sm-cat"]').first().click(); await expect(page.locator("#sheet")).toContainText("Alimentation");
  sansErreur(page);
});

test("Accueil : le mois bouclé en deux phrases, les 5 premiers jours, montants cachés si on le veut", async ({ page }) => {
  await donnees(page, "fr", {instSkip: 1}, "2026-10-03T10:00:00");
  await page.evaluate(() => { P.stepsOff = 1; P.instSkip = "2099-01-01"; window.installBlock = () => ""; installBlock = () => ""; firstSteps = () => ""; location.hash = "accueil"; render(); });
  const c = page.locator("#view .eom"); await expect(c).toContainText("Septembre 2026 est bouclé"); await expect(c.locator("li")).toHaveCount(2); await expect(c).toContainText("4 700,00");
  await page.evaluate(() => { P.hideAmt = true; render(); }); await expect(c).not.toContainText("4 700,00");
  await c.locator('[data-act="sm-open"]').click(); await expect(page.locator("#view h2.period")).toContainText("Septembre 2026");
  await page.evaluate(() => { location.hash = "accueil"; }); await expect(page.locator("#view .eom")).toHaveCount(0);
  sansErreur(page);
});

test("il me reste combien : le budget de toutes les dépenses, sinon le solde", async ({ page }) => {
  await donnees(page); expect((await lire(page, ["il me reste combien ?"]))[0].big).toBe("60 240,00 DH");
  await page.evaluate(() => { S.meta.budgets.push({id: "b0", cat: "", cur: "MAD", limit: 500000}); });
  expect((await lire(page, ["il me reste combien ?"]))[0].big).toBe("1 160,00 DH");
});

test("sans Premium : un aperçu, pas de réponses", async ({ page }) => {
  await ouvrir(page, "fr", {wp: ""}); await page.evaluate(() => { location.hash = "questions"; });
  await expect(page.locator("#view .pro-teaser")).toBeVisible(); await expect(page.locator("#q-in")).toHaveCount(0);
  await page.click('#view [data-act="pro"]'); await expect(page.locator("#sheet .pro-sheet")).toBeVisible();
  sansErreur(page);
});
