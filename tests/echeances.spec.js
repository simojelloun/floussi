// Accueil : la liste « Échéances » réunit les retards, les échéances du jour et celles de demain.
const { test, expect } = require("@playwright/test");
const { ouvrir, commencer, toast, sansErreur } = require("./aide");

/** Ajoute une opération récurrente mensuelle dont la première échéance est à `jours` d'aujourd'hui (négatif = passée). */
const recurrente = (page, id, jours, note) => page.evaluate(([id, jours, note]) => {
  S.meta.recurring.push({id, t: "dep", amt: 50000, acc: S.meta.accounts[0].id, cat: cats("dep")[0].id, note, unit: "m", every: 1, start: addDays(today(), jours), end: "", k: 0, mode: "manual", paused: false});
  touch("meta"); location.hash = "accueil"; render();
}, [id, jours, note]);

test("l'échéance de demain est annoncée, pas celle d'après", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await recurrente(page, "rc-dem", 1, "Assurance");
  await recurrente(page, "rc-3j", 3, "Abonnement");
  const liste = page.locator("#view .dues");
  await expect(liste).toContainText("Assurance");
  await expect(liste).not.toContainText("Abonnement");
  await expect(page.locator("#view .due small", { hasText: "Demain" })).toHaveCount(1);
  await expect(page.locator("#view .due-n")).toHaveCount(0);
  sansErreur(page);
});

test("une échéance dépassée est rappelée en haut de l'Accueil, et disparaît une fois payée", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await recurrente(page, "rc-late", -5, "Loyer");
  const bloc = page.locator("#view .dues");
  await expect(bloc).toBeVisible();
  await expect(bloc.locator(".due-n")).toHaveText("1 en retard");
  await expect(bloc).toContainText("Loyer");
  await expect(bloc).toContainText("En retard ·");
  await expect(bloc).toContainText("5 jours");
  // une seule ligne pour cette échéance
  await expect(bloc.locator(".due")).toHaveCount(1);
  // le bloc est juste après les soldes et les boutons de saisie, avant les comptes
  expect(await page.evaluate(() => { const b = document.querySelector(".dues"); return b.previousElementSibling && b.previousElementSibling.classList.contains("qa"); })).toBe(true);
  // toucher la ligne montre « Ignorer » et « Marquer payée » ; la coche règle l'échéance directement
  await bloc.locator('[data-act="due-x"]').click();
  await expect(bloc.locator('[data-act="rec-skip"]')).toBeVisible();
  await bloc.locator('[data-act="due-x"]').click();
  await bloc.locator('.due-ok[data-act="rec-ok"]').click();
  await expect(page.locator("#view .dues")).toHaveCount(0);
  expect(await page.evaluate(() => allTx().some(t => t.rec === "rc-late"))).toBe(true);
  sansErreur(page);
});

test("une échéance d'aujourd'hui est dans la liste, sans être comptée en retard", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await recurrente(page, "rc-auj", 0, "Électricité");
  await expect(page.locator("#view .due", { hasText: "Électricité" })).toContainText("Aujourd'hui");
  await expect(page.locator("#view .due-n")).toHaveCount(0);
  sansErreur(page);
});

test("un remboursement de prêt en retard est aussi rappelé", async ({ page }) => {
  await ouvrir(page);
  const nom = await page.evaluate(() => { const l = S.meta.loans.find(l => !loanState(l).done); l.due = addDays(today(), -2); render(); return l.person; });
  await expect(page.locator("#view .dues")).toContainText(nom);
  // au-delà de 4 échéances, les autres sont repliées sous « Voir les … autres »
  const n = await page.locator("#view .due").count();
  if (n > 4) { await expect(page.locator("#view .late-more summary")).toHaveText(`Voir les ${n - 4} autres`); await page.click("#view .late-more summary"); }
  await page.locator('#view .dues [data-act="loan"]').first().click();
  await expect(page.locator("#wrap")).toBeVisible();
  sansErreur(page);
});

test("rappel à l'ouverture, une seule fois par jour", async ({ page }) => {
  await ouvrir(page); await commencer(page);
  await recurrente(page, "rc-late", -3, "Loyer");
  await page.evaluate(() => { delete P.lateSeen; savePrefs(); });
  await page.reload();
  await expect.poll(() => toast(page)).toContain("Rappel : 1 échéance dépassée");
  await page.reload(); await page.waitForTimeout(1800);
  expect(await toast(page)).not.toContain("Rappel");
  sansErreur(page);
});
