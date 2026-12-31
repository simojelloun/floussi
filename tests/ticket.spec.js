// Remplir une dépense depuis la photo d'un ticket : lecture réelle (Tesseract, sur l'appareil), compréhension des lignes, préremplissage.
// Les tickets de tests/tickets/ sont fictifs, déformés comme une photo prise de travers.
const { test, expect } = require("@playwright/test");
const path = require("path");
const { ouvrir, commencer, categorie, sansErreur, PNG } = require("./aide");
const ticket = n => path.join(__dirname, "tickets", n + ".jpg");
/** Le ticket est daté de décembre 2026 : on se place juste après. */
const fin2026 = page => page.clock.setFixedTime(new Date(2026, 11, 31, 10));

test("un ticket photographié remplit le montant, la date et le commerçant ; l'opération garde la photo", async ({ page }) => {
  const dehors = []; page.on("request", r => { if (!/^(http:\/\/localhost:8181|data:|blob:)/.test(r.url())) dehors.push(r.url()); });
  await ouvrir(page); await commencer(page); await fin2026(page);
  await page.click("#fab");
  await page.setInputFiles("#f-ticket", ticket("marjane"));
  await expect(page.locator("#tk-res")).toContainText("Vérifiez", { timeout: 45000 });
  await expect(page.locator("#f-amt")).toHaveValue("237,45");
  await expect(page.locator("#f-date")).toHaveValue("2026-12-28");
  await expect(page.locator("#f-note")).toHaveValue("Marjane");
  await expect(page.locator("#tk-res")).toBeFocused();
  await categorie(page);
  await page.click('#sheet button[type="submit"]');
  await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => allTx().find(t => t.note === "Marjane"))).toMatchObject({ t: "dep", amt: 23745, date: "2026-12-28", ph: 1 });
  expect(dehors.filter(u => !u.includes("frankfurter"))).toEqual([]);
  sansErreur(page);
});

test("ticket en arabe : relu avec le modèle arabe", async ({ page }) => {
  await ouvrir(page, "ar"); await commencer(page); await fin2026(page);
  await page.click("#fab");
  await page.setInputFiles("#f-ticket", ticket("cafe-ar"));
  await expect(page.locator("#tk-res")).toBeVisible({ timeout: 45000 });
  await expect(page.locator("#tk-res button")).not.toHaveCount(0, { timeout: 45000 });
  await expect(page.locator("#f-amt")).toHaveValue("45,00");
  await expect(page.locator("#f-date")).toHaveValue("2026-12-20");
  sansErreur(page);
});

test("ce qui est déjà tapé n'est pas remplacé ; l'autre devise est signalée ; un autre montant se choisit", async ({ page }) => {
  await ouvrir(page); await commencer(page); await fin2026(page);
  await page.click("#fab");
  await page.fill("#f-amt", "12"); await page.fill("#f-note", "Courses");
  await page.evaluate(() => { window.ticketRead = ticketRead = async () => ({amt: 4387, alts: [1850], score: 50, date: "2026-12-05", shop: "Carrefour", cur: "EUR"}); });
  await page.setInputFiles("#f-ticket", { name: "t.png", mimeType: "image/png", buffer: PNG });
  await expect(page.locator("#tk-res")).toContainText("EUR");
  await expect(page.locator("#f-amt")).toHaveValue("12"); await expect(page.locator("#f-note")).toHaveValue("Courses");
  await expect(page.locator("#f-date")).toHaveValue("2026-12-05");
  await page.click('[data-act="tk-amt"]');
  await expect(page.locator("#f-amt")).toHaveValue("18,50");
  // un second ticket remplace ce que le premier avait rempli
  await page.evaluate(() => { ticketRead = async () => ({amt: 900, alts: [], score: 77, date: "", shop: "", cur: ""}); });
  await page.setInputFiles("#f-ticket", { name: "t.png", mimeType: "image/png", buffer: PNG });
  await expect(page.locator("#f-amt")).toHaveValue("9,00");
  await expect(page.locator("#f-date")).toHaveValue("2026-12-31"); await expect(page.locator("#f-note")).toHaveValue("Courses");
  sansErreur(page);
});

test("lecture impossible ou fenêtre fermée pendant la lecture : la saisie n'est pas perturbée", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await page.click("#fab"); await page.fill("#f-amt", "30");
  await page.evaluate(() => { ticketRead = async () => { throw new Error("mémoire"); }; });
  await page.setInputFiles("#f-ticket", { name: "t.png", mimeType: "image/png", buffer: PNG });
  await expect(page.locator("#f-err")).toContainText("n'a pas pu être lu");
  await expect(page.locator("#f-amt")).toHaveValue("30");
  await page.evaluate(() => { ticketRead = () => new Promise(r => { window.finir = () => r({amt: 900, alts: [], score: 77, date: "", shop: "X", cur: ""}); }); });
  await page.setInputFiles("#f-ticket", { name: "t.png", mimeType: "image/png", buffer: PNG });
  await expect(page.locator("#tk-res")).toContainText("Lecture");
  await page.click('#sheet [data-act="close"]'); await page.click("#fab");
  await page.evaluate(() => finir()); await page.waitForTimeout(200);
  await expect(page.locator("#f-amt")).toHaveValue("");
  sansErreur(page);
});

test("comprendre les lignes : total, rendu de monnaie, carburant, dates, commerçant déjà connu", async ({ page }) => {
  await ouvrir(page); await fin2026(page);
  const lire = (l, connus = []) => page.evaluate(([l, c]) => { const { amt, date, shop, cur, alts } = ticketParse(l.map(s => ({ s })), c); return { amt, date, shop, cur, alts }; }, [l, connus]);
  expect(await lire(["PHARMACIE AL AMAL", "DOLIPRANE 14,00", "TOTAL HT 170,00", "TVA 16,20", "TOTAL TTC", "186,20", "14/11/26 10:15"])).toMatchObject({ amt: 18620, date: "2026-11-14", shop: "Pharmacie Al Amal" });
  expect(await lire(["AFRIQUIA", "VOLUME 33,87 L", "PRIX 11,81 DH/L", "MONTANT 400,00 DH", "30-12-2026 08:21"])).toMatchObject({ amt: 40000, cur: "MAD", date: "2026-12-30" });
  expect(await lire(["MARJANE", "LAIT 7,00", "T0TAI 1 250,00", "ESPECES 1 300,00", "RENDU 50,00"], ["Taxi", "Courses marjane"])).toMatchObject({ amt: 125000, shop: "Marjane" });
  expect(await lire(["BIENVENUE", "MARJANE HAY RIAD", "LAIT 7,00"], ["Taxi", "marjane"])).toMatchObject({ shop: "marjane" });
  expect(await lire(["THE BLUE DOOR", "Burger $31.00", "Subtotal $51.50", "TOTAL $1,058.62", "12/05/2026"])).toMatchObject({ amt: 105862, cur: "USD", date: "2026-12-05" });
  expect(await lire(["أسواق السلام", "المبلغ الإجمالي ١٣٤٫٧٥ درهم", "١٠/١٢/٢٠٢٦"])).toMatchObject({ amt: 13475, cur: "MAD", date: "2026-12-10", shop: "أسواق السلام" });
  // aucun total désigné : rien n'est choisi, les montants sont proposés ; date future ou de péremption : ignorée
  expect(await lire(["EPICERIE", "PAIN 4,50", "LAIT 7,00", "EXP 01/12/2026", "28/12/2030"])).toMatchObject({ amt: 0, date: "", alts: [700, 450] });
  // morceaux lus séparément (Vision), ticket penché : le libellé et son montant se retrouvent sur la même ligne
  expect(await page.evaluate(() => ticketParse(ticketRows([
    { s: "TOTAL", x: .1, y: .50, w: .3, h: .02, a: .1 }, { s: "45,00", x: .7, y: .558, w: .2, h: .02, a: .1 }, { s: "ESPECES", x: .1, y: .54, w: .3, h: .02, a: .1 }, { s: "50,00", x: .7, y: .598, w: .2, h: .02, a: .1 }])).amt)).toBe(4500);
  sansErreur(page);
});

test("version gratuite : le bouton présente Premium", async ({ page }) => {
  await ouvrir(page, "fr", { wp: "" });
  await page.click("#fab");
  await expect(page.locator("#f-ticket")).toHaveCount(0);
  await page.click('#sheet [data-why="ticket"]');
  await expect(page.locator("#sheet-title")).toContainText("Premium");
  sansErreur(page);
});
