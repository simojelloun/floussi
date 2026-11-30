// Virement : montant envoyé et montant reçu (égal par défaut, ou converti si les devises diffèrent).
const { test, expect } = require("@playwright/test");
const { ouvrir, sansErreur } = require("./aide");

const deuxComptes = async (page, curB) => page.evaluate(curB => {
  const A = S.meta.accounts.find(a => a.cur === "MAD"), B = S.meta.accounts.find(a => a.cur === curB && a.id !== A.id);
  return {a: A.id, b: B.id};
}, curB);

test("même devise : montant reçu égal par défaut, modifiable (frais)", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => { if (S.meta.accounts.filter(a => a.cur === "MAD").length < 2) S.meta.accounts.push({id: "a-mad2", name: "Épargne", cur: "MAD", initial: 0, color: "#1c8a6a"}); });
  const {a, b} = await deuxComptes(page, "MAD");
  await page.evaluate(() => openTx(null, "vir"));
  await page.evaluate(([a, b]) => { for (const [id, v] of [["f-acc", a], ["f-to", b]]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event("change", {bubbles: true})); } }, [a, b]);
  await expect(page.locator(".amt-cap")).toHaveText("Montant envoyé");
  await expect(page.locator("#f-amt-to")).toBeVisible();
  await page.fill("#f-amt", "500");
  await expect(page.locator("#f-amt-to")).toHaveValue("500,00");
  await expect(page.locator("#rate-hint")).toContainText("frais");
  // sans y toucher : pas de montant reçu stocké en plus
  await page.fill("#f-note", "Vers épargne");
  await page.click('#sheet button[type="submit"]'); await expect(page.locator("#wrap")).toBeHidden();
  expect(await page.evaluate(() => { const t = allTx().find(x => x.note === "Vers épargne"); return [t.amt, t.amtTo]; })).toEqual([50000, undefined]);
  // avec frais : 500 envoyés, 495 reçus
  await page.evaluate(() => openTx(null, "vir"));
  await page.evaluate(([a, b]) => { for (const [id, v] of [["f-acc", a], ["f-to", b]]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event("change", {bubbles: true})); } }, [a, b]);
  await page.fill("#f-amt", "500"); await page.fill("#f-amt-to", "495"); await page.fill("#f-amt", "600");
  await expect(page.locator("#f-amt-to")).toHaveValue("495"); // modifié à la main : n'est plus recalculé
  await page.fill("#f-note", "Avec frais");
  const avant = await page.evaluate(b => balAt(acc(b), "9999-12-31"), b);
  await page.click('#sheet button[type="submit"]'); await expect(page.locator("#wrap")).toBeHidden();
  const r = await page.evaluate(([b, avant]) => { const t = allTx().find(x => x.note === "Avec frais"); return {amt: t.amt, to: t.amtTo, gain: balAt(acc(b), "9999-12-31") - avant}; }, [b, avant]);
  expect(r).toEqual({amt: 60000, to: 49500, gain: 49500});
  await page.evaluate(() => { location.hash = "operations"; });
  await expect(page.locator("#view .row", { hasText: "Avec frais" })).toContainText("→");
  sansErreur(page);
});

test("devises différentes : montant reçu converti au cours", async ({ page }) => {
  await ouvrir(page);
  const {a, b} = await deuxComptes(page, "EUR");
  await page.evaluate(() => openTx(null, "vir"));
  await page.evaluate(([a, b]) => { for (const [id, v] of [["f-acc", a], ["f-to", b]]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event("change", {bubbles: true})); } }, [a, b]);
  await page.fill("#f-amt", "1000");
  const attendu = await page.evaluate(([a, b]) => plain(conv(100000, acc(a).cur, acc(b).cur)), [a, b]);
  await expect(page.locator("#f-amt-to")).toHaveValue(attendu);
  await expect(page.locator("#rate-hint")).toContainText("cours");
  sansErreur(page);
});
