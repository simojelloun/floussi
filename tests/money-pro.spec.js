// Import depuis Money Pro : colonnes de l'export (les mêmes dans toutes les langues), soldes, virements, devises, doublons.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, choisir, toast, sansErreur } = require("./aide");

const EN = "Date,Amount,Account,Amount received,Account (to),Balance,Category,Description,Transaction Type,Agent,Check #,Class,";
const EXPORT = [EN,
  '1 Feb 2020 00:00:37,€0.00,Visa,,,"€1,200.00",, ,Opening Balance,,,,',
  '1 Feb 2020 00:01:00,US$0.00,Dollars,,,US$50.00,, ,Opening Balance,,,,',
  '25 Feb 2020 18:47:32,"€1,170.20",Visa,,,€29.80,Physical Shopping: Hardware , "Clavier, souris",Expense,Cytron,,Bureau,',
  '7 Mar 2020 17:32:03,€300.00,Visa,,,€329.80,Salary , ,Income,,,,',
  '9 Mar 2020 08:00:00,€2.00,Visa,,,€327.80,Food: Coffee , ,Expense,,,,',
  '9 Mar 2020 08:00:00,€2.00,Visa,,,€325.80,Food: Coffee , ,Expense,,,,',
  '18 Mar 2020 21:11:16,€25.80,Visa,,,€300.00,, ,Balance Adjustment,,,,',
  '30 Mar 2020 10:10:25,€100.00,Visa,US$110.00,Dollars,€200.00,, ,Money Transfer,,,,'].join("\n");
const fichier = (texte, name = "export.csv") => ({ name, mimeType: "text/csv", buffer: Buffer.from(texte) });
const donnees = page => page.evaluate(() => { location.hash = "donnees"; });
const soldes = page => page.evaluate(() => Object.fromEntries(S.meta.accounts.map(a => [a.name, [balance(a), a.cur]])));

test("bouton Money Pro : comptes, soldes, virement entre devises, sous-catégories, puis réimport sans doublon et annulation", async ({ page }) => {
  await ouvrir(page); await commencer(page); await donnees(page);
  const avant = await page.evaluate(() => S.meta.accounts.length);
  await page.setInputFiles("#mp-file", fichier(EXPORT));
  await expect(page.locator("#sheet-title")).toContainText("Money Pro");
  await expect(page.locator("#mp-sum")).toContainText("6 opérations prêtes à importer");
  await expect(page.locator("#mp-sum")).toContainText("2 comptes à créer");
  await expect(page.locator("#mp-sum")).not.toContainText("diffère");
  await page.locator('#sheet button[type="submit"]').click();
  await expect.poll(() => toast(page)).toContain("6 opérations importées");
  expect(await soldes(page)).toMatchObject({ Visa: [20000, "EUR"], Dollars: [16000, "USD"] });
  const tx = await page.evaluate(() => allTx().sort((a, b) => txCmp(b, a)).map(t => [t.date, t.time, t.t, t.amt, t.cat ? catLabel(t.cat) : "", t.note, t.amtTo ?? null, (t.tags || []).join()]));
  expect(tx[0]).toEqual(["2020-02-25", "18:47", "dep", 117020, "Physical Shopping : Hardware", "Cytron · Clavier, souris", null, "Bureau"]);
  expect(tx[4]).toEqual(["2020-03-18", "21:11", "dep", 2580, "Divers", "Ajustement de solde", null, ""]);
  expect(tx[5].slice(2, 7)).toEqual(["vir", 10000, "", "", 11000]);
  // enregistré, et un second import ne retrouve rien de neuf
  await page.reload(); await donnees(page);
  await page.setInputFiles("#mp-file", fichier(EXPORT + '\n1 Apr 2020 09:00:00,€10.00,Visa,,,€190.00,Food: Coffee , ,Expense,,,,'));
  await expect(page.locator("#mp-sum")).toContainText("1 opération prête à importer");
  await expect(page.locator("#mp-sum")).toContainText("6 doublons déjà présents ignorés");
  await expect(page.locator("#mp-sum")).toContainText("Visa : le solde reste 200,00 €.");
  await page.locator("#mp-keep").uncheck(); // l'export contient une opération plus récente que le carnet : elle doit compter
  await page.locator('#sheet button[type="submit"]').click();
  expect((await soldes(page)).Visa).toEqual([19000, "EUR"]);
  expect(await page.evaluate(() => S.meta.accounts.length)).toBe(avant + 2);
  await page.click("#toast-undo");
  expect((await soldes(page)).Visa).toEqual([20000, "EUR"]);
  sansErreur(page);
});

test("export en français, inconnu à l'avance : dates, montants et types relus ; reconnu aussi par l'import CSV ordinaire", async ({ page }) => {
  await ouvrir(page); await commencer(page); await donnees(page);
  const t = ["Date;Somme;Compte;Somme reçue;Vers;Solde;Catégorie;Description;Genre;Agent;Chèque;Classe",
    "03/02/2026 à 09:15;0,00 MAD;Chèques;;;1 000,00 MAD;;;Solde d'ouverture;;;",
    "04/02/2026 à 09:15;250,50 MAD;Chèques;;;749,50 MAD;Alimentation;Marché;Dépense;;;",
    "05/02/2026 à 10:00;1 500,00 MAD;Chèques;;;2 249,50 MAD;Salaire;;Recette;;;",
    "06/02/2026 à 10:00;49,50 MAD;Chèques;;;2 200,00 MAD;Divers;;Zorglub;;;",
    "07/02/2026 à 10:00;200,00 MAD;Chèques;200,00 MAD;Livret;2 000,00 MAD;;;Transfert d'argent;;;"].join("\r\n").replace(/ (?=\d{3},)/g, "\u202f");
  await page.setInputFiles("#csv-file", fichier(t));
  await expect(page.locator("#mp-sum")).toContainText("4 opérations prêtes à importer");
  await page.locator('#sheet button[type="submit"]').click();
  expect(await soldes(page)).toMatchObject({ Chèques: [200000, "MAD"], Livret: [20000, "MAD"] });
  expect(await page.evaluate(() => allTx().map(x => x.date + x.t).sort())).toEqual(["2026-02-04dep", "2026-02-05rev", "2026-02-06dep", "2026-02-07vir"]);
  expect(await page.evaluate(() => S.meta.categories.filter(c => c.name === "Alimentation").length)).toBe(1);
  sansErreur(page);
});

test("lecture : dates, montants et solde de départ déduit ; un relevé bancaire n'est pas pris pour Money Pro", async ({ page }) => {
  await ouvrir(page);
  const r = await page.evaluate(() => {
    const d = (s, m) => { const x = mpDate(s, m); return x && x.date + " " + x.time; }, m = (s, dec) => mpCents(mpMoney(s), dec);
    const ligne = (date, amt, bal) => [date, amt, "Cash", "", "", bal, "", "", "Expense", "", "", ""], H = "Date,Amount,Account,Amount received,Account (to),Balance,Category,Description,Transaction Type,Agent,Check #,Class".split(",");
    return {
      dates: [d("27/10/2025, 15:04"), d("9/27/25, 3:04 PM", true), d("25 févr. 2020 à 18:47"), d("Feb 1, 2020 at 12:05 AM"), d("15 ago 2024 7:30:00"), d("١٥/١٠/٢٠٢٥"), d("Total")],
      montants: [m("HK$2,131.64", "."), m("-1.234,56 €", ","), m("د.م.\u200f 1,234.50", "."), mpMoney("(US$5.00)").neg, mpMoney("1 234,56 DH").sym],
      decimale: [mpDecimal(["¥1,234", "¥500"].map(mpMoney)), mpDecimal(["12.500 KWD"].map(mpMoney)), mpDecimal(["1.234,50", "10"].map(mpMoney))],
      ordreMois: mpRead([[H, ligne("1/5/2026, 10:00", "$1.00", "$9.00"), ligne("1/6/2026, 10:00", "$1.00", "$8.00"), ligne("2/1/2026, 10:00", "$1.00", "$7.00")]]).ops.map(o => o.date),
      depart: mpRead([[H, ligne("20/5/2026, 10:00", "$1.00", "$9.00")]]).accs[0].init,
      ecart: mpRead([[H, ligne("20/5/2026, 10:00", "$1.00", "$9.00"), ligne("21/5/2026, 10:00", "$1.00", "$5.00")]]).accs[0].off,
      deuxFichiers: mpRead([[H, ligne("20/5/2026, 10:00", "$1.00", "$9.00")], [H, ligne("20/5/2026, 10:00", "$1.00", "$9.00"), ligne("21/5/2026, 10:00", "$1.00", "$8.00")]]).ops.length,
      releves: [isMoneyPro(parseCSV("Date;Libellé;Montant\n02/01/2026;CB MARJANE;-120,00")), isMoneyPro(parseCSV(csv()))]
    };
  });
  expect(r).toEqual({
    dates: ["2025-10-27 15:04", "2025-09-27 15:04", "2020-02-25 18:47", "2020-02-01 00:05", "2024-08-15 07:30", "2025-10-15 ", null],
    montants: [213164, 123456, 123450, true, "DH"], decimale: ["", ".", ","], ordreMois: ["2026-01-05", "2026-01-06", "2026-02-01"], depart: 1000, ecart: -300, deuxFichiers: 2, releves: [false, false]
  });
  sansErreur(page);
});

test("depuis l'exemple : un carnet neuf est créé, le symbole $ est demandé, un compte écarté garde les soldes justes", async ({ page }) => {
  await ouvrir(page, "en"); await donnees(page);
  await page.setInputFiles("#mp-file", fichier([EN, '27/10/2025 15:04,$10.00,(Cash),,,$90.00,Food,,Expense,,,', '28/10/2025 15:04,$20.00,(Cash),$20.00,Bank,$70.00,,,Money Transfer,,,'].join("\n")));
  await choisir(page, "mp-cur-0", "CAD");
  await choisir(page, "mp-acc-1", "Do not import");
  await expect(page.locator("#mp-sum")).toContainText("2 transactions");
  await page.locator('#sheet button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => demo)).toBe(false);
  expect(await soldes(page)).toEqual({ Cash: [7000, "CAD"] });
  expect(await page.evaluate(() => [base(), S.meta.currencies.length, allTx().length])).toEqual(["CAD", 1, 2]);
  await expect(page.locator("#view")).toContainText("Cash");
  await page.reload(); expect(await soldes(page)).toEqual({ Cash: [7000, "CAD"] });
  sansErreur(page);
});

test("version gratuite : la limite de comptes est annoncée et rien n'est importé à moitié", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "" }); await commencer(page); await page.evaluate(() => { S.meta.accounts.length = 2; touch("meta"); }); await donnees(page);
  const etat = () => page.evaluate(() => [S.meta.accounts.length, allTx().length]), avant = await etat();
  await page.setInputFiles("#mp-file", fichier(EXPORT));
  await expect(page.locator("#mp-sum")).toContainText("3 comptes au maximum");
  await page.locator('#sheet button[type="submit"]').click();
  await expect(page.locator("#f-err")).toContainText("Trop de comptes");
  expect(await etat()).toEqual(avant);
  await page.click('#mp-sum [data-act="pro"]'); await expect(page.locator("#sheet")).toContainText("Premium");
  await page.keyboard.press("Escape"); await expect(page.locator("#mp-sum")).toBeVisible();
  await choisir(page, "mp-acc-1", "Ne pas importer");
  await expect(page.locator("#mp-sum")).not.toContainText("au maximum");
  await page.locator('#sheet button[type="submit"]').click();
  await expect.poll(async () => (await etat())[0]).toBe(3);
  sansErreur(page);
});

test("compte existant : le solde actuel est gardé (virement, opération future, annulation) ; décoché, l'historique s'ajoute", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => { const a = S.meta.accounts.find(x => x.cur === "MAD"); a.name = "Courant"; a.initial = 500000; S.meta.accounts.push({id: "a-liv", name: "Livret", cur: "MAD", initial: 100000, color: "#2a78d6"}); touch("meta"); });
  await donnees(page);
  const an = new Date().getFullYear(), t = ["Date;Somme;Compte;Somme reçue;Vers;Solde;Catégorie;Description;Genre;Agent;Chèque;Classe",
    "03/02/2020 09:15;0,00 MAD;Courant;;;1000,00 MAD;;;Solde d'ouverture;;;",
    "04/02/2020 09:15;250,00 MAD;Courant;;;750,00 MAD;Alimentation;Marché;Dépense;;;",
    "07/02/2020 10:00;200,00 MAD;Courant;200,00 MAD;Livret;550,00 MAD;;;Transfert d'argent;;;",
    `01/01/${an + 1} 10:00;50,00 MAD;Courant;;;500,00 MAD;Alimentation;Plus tard;Dépense;;;`].join("\n");
  const etat = () => page.evaluate(() => ["Courant", "Livret"].map(n => { const a = S.meta.accounts.find(x => x.name === n); return [balance(a), a.initial]; }).concat([[S.meta.accounts.length, allTx().length]]));
  await page.setInputFiles("#mp-file", fichier(t));
  await expect(page.locator("#mp-keep")).toBeChecked();
  await expect(page.locator("#mp-sum")).toContainText("Courant : le solde reste 5 000,00 DH.");
  await expect(page.locator("#mp-sum")).toContainText("Livret : le solde reste 1 000,00 DH.");
  await page.locator("#mp-keep").uncheck();
  await expect(page.locator("#mp-sum")).toContainText("Courant : le solde passera de 5 000,00 DH à 4 550,00 DH.");
  await page.locator("#mp-keep").check();
  await choisir(page, "mp-acc-1", "Créer ce compte"); await expect(page.locator("#mp-sum")).not.toContainText("Livret :");
  await choisir(page, "mp-acc-0", "Créer ce compte"); await expect(page.locator("#mp-keep")).toBeHidden();
  await choisir(page, "mp-acc-0", "Courant"); await choisir(page, "mp-acc-1", "Livret"); await expect(page.locator("#mp-keep")).toBeVisible();
  const avant = await etat();
  await page.locator('#sheet button[type="submit"]').click();
  expect(await etat()).toEqual([[500000, 545000], [100000, 80000], [avant[2][0], 3]]);
  await page.reload(); expect((await etat())[0]).toEqual([500000, 545000]);
  // annuler remet aussi les soldes de départ ; sans la case, l'historique modifie le solde
  await donnees(page); await page.evaluate(() => { removeTx(allTx().find(x => x.note === "Marché").id); touch(...docIds()); });
  const sans = await etat(); expect(sans[0]).toEqual([525000, 545000]);
  await page.setInputFiles("#mp-file", fichier(t)); await page.locator('#sheet button[type="submit"]').click();
  expect((await etat())[0]).toEqual([525000, 570000]);
  await page.click("#toast-undo"); expect(await etat()).toEqual(sans);
  await page.setInputFiles("#mp-file", fichier(t)); await page.locator("#mp-keep").uncheck(); await page.locator('#sheet button[type="submit"]').click();
  expect((await etat())[0]).toEqual([500000, 545000]);
  sansErreur(page);
});

test("compte renommé et catégories absentes : rapprochement proposé et annoncé, choix d'une catégorie existante", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.evaluate(() => { const a = S.meta.accounts.find(x => x.cur === "MAD"); a.name = "Carte Visa CIH"; a.initial = 0; touch("meta"); });
  await donnees(page);
  await page.setInputFiles("#mp-file", fichier(["Date;Somme;Compte;Somme reçue;Vers;Solde;Catégorie;Description;Genre;Agent;Chèque;Classe",
    "04/02/2020 09:15;250,00 MAD;Visa;;;750,00 MAD;Food: Groceries;Marché;Dépense;;;", "05/02/2020 09:15;20,00 MAD;Visa;;;730,00 MAD;Santé;;Dépense;;;",
    "06/02/2020 09:15;30,00 MAD;Visa;;;700,00 MAD;Fuel;;Dépense;;;", "07/02/2020 09:15;10,00 MAD;Poche;;;90,00 MAD;Fuel;;Dépense;;;"].join("\n")));
  await expect(page.locator(".mp-cats")).toBeVisible();
  expect(await page.evaluate(() => [acc(impCtx.to[0]).name, impCtx.to[1], impCtx.cats])).toEqual(["Carte Visa CIH", "new", ["dep|Food: Groceries", "dep|Fuel"]]);
  await expect(page.locator("#mp-sum")).toContainText("« Visa » de Money Pro ira dans votre compte « Carte Visa CIH ».");
  await expect(page.locator("#mp-sum")).toContainText("Créé en plus de vos comptes : Poche.");
  await expect(page.locator("#mp-sum")).toContainText("3 catégories à créer");
  await expect(page.locator(".mp-cats")).toContainText("2 catégories absentes de CozyMoney");
  await choisir(page, "mp-cat-1", "Transport");
  await expect(page.locator("#mp-sum")).toContainText("2 catégories à créer"); // Food et Groceries
  await page.locator('#sheet button[type="submit"]').click();
  expect(await page.evaluate(() => allTx().sort((a, b) => txCmp(b, a)).map(t => acc(t.acc).name + "|" + catLabel(t.cat)))).toEqual(
    ["Carte Visa CIH|Food : Groceries", "Carte Visa CIH|Santé", "Carte Visa CIH|Transport", "Poche|Transport"]);
  expect(await page.evaluate(() => S.meta.categories.filter(c => c.name === "Fuel").length)).toBe(0);
  sansErreur(page);
});

test("fichier d'un autre genre : UTF-16, titre avant les colonnes ; sinon une fenêtre explique et propose l'import ordinaire", async ({ page }) => {
  await ouvrir(page); await commencer(page); await donnees(page);
  await expect(page.locator("#mp-file")).not.toHaveAttribute("accept", /./); // aucun fichier grisé dans le sélecteur
  const t = "Transactions\n01/01/2020 - 31/12/2020\n\n" + EXPORT.replace(/,/g, "\t").replace(/"€1\t/g, '"€1,');
  await page.setInputFiles("#mp-file", { name: "export.csv", mimeType: "text/csv", buffer: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(t, "utf16le")]) });
  await expect(page.locator("#mp-sum")).toContainText("6 opérations prêtes à importer");
  await page.keyboard.press("Escape");
  await page.setInputFiles("#mp-file", { name: "rapport.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 ...") });
  await expect(page.locator("#sheet")).toContainText("C'est un PDF"); await expect(page.locator("#sheet")).toContainText("rapport.pdf");
  await expect(page.locator('#sheet [data-act="mp-csv"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.setInputFiles("#mp-file", fichier("Date;Libellé;Montant\n02/01/2026;CB MARJANE;-120,00", "releve.csv"));
  await expect(page.locator("#sheet")).toContainText("Fichier non reconnu"); await expect(page.locator("#sheet .mp-pre")).toContainText("CB MARJANE");
  await page.click('#sheet [data-act="mp-csv"]');
  await expect(page.locator("#sheet-title")).toContainText("Importer un fichier CSV"); await expect(page.locator("#imp-sum")).toContainText("1 opération prête");
  sansErreur(page);
});
