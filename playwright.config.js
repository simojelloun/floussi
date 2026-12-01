// Configuration des tests automatiques (npm test). Voir DEVELOPPEMENT.md.
const { defineConfig, devices } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "tests",
  timeout: 60000,
  // sur GitHub : on s'arrête après 5 échecs, pour ne pas faire tourner la vérification pendant des dizaines de minutes
  maxFailures: process.env.CI ? 5 : 0,
  // sur GitHub : un test qui échoue est relancé une fois (une machine lente peut rater un délai) ; un vrai défaut échoue deux fois
  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:8181", ...devices["iPhone 13"], browserName: "chromium", locale: "fr-FR", timezoneId: "Africa/Casablanca" },
  webServer: { command: "node outils/serveur.mjs", env: { PORT: "8181" }, url: "http://localhost:8181/index.html", reuseExistingServer: true }
});
