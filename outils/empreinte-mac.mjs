// Empreinte de ce qu'une vérification sur Mac essaie vraiment : node outils/empreinte-mac.mjs ios|achats|siri
// Les machines Mac de GitHub sont rares. Même empreinte que main, ou qu'un passage déjà réussi : la vérification n'est pas relancée
// (.github/workflows/verifier-iphone.yml). Dans le doute, un fichier ou un bloc inconnu compte : on vérifie une fois de trop, jamais l'inverse.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const COMMUN = ["mobile/package.json", "outils/empreinte-mac.mjs", ".github/workflows/verifier-iphone.yml"];
const CIBLES = {
  ios: [...COMMUN, "mobile", "tests/tickets", ".github/workflows/compiler-natif.yml",
    ":!mobile/**/*.md", ":!mobile/*.md", ":!mobile/natif/android", ":!mobile/plugins/*/android/**",
    ":!mobile/natif/ios/EssaiAchats", ":!mobile/natif/ios/EssaiSiri", ":!mobile/scripts/essai-*"],
  achats: [...COMMUN, "mobile/natif/ios/EssaiAchats", "mobile/scripts/essai-achats-ios.rb", ".github/workflows/essai-achats-ios.yml"],
  siri: [...COMMUN, "mobile/natif/ios/Siri", "mobile/natif/ios/EssaiSiri", "mobile/scripts/*siri-ios.rb", "mobile/scripts/configurer-natif.mjs",
    ".github/workflows/essai-siri-ios.yml"]
};
// Blocs de js/pro.js qui ne font qu'afficher (listes d'avantages, aperçus, limites de la version gratuite).
const AFFICHAGE = new Set(["FREE", "isBudAll", "SUPPORT_MAIL", "proLock", "proTeaser", "proPeek", "proCrown", "eomCard", "proLimit", "overLimit",
  "startMeta", "needPro", "PRO_ICO", "proIco", "PRO_TOP", "PRO_LIST", "PRO_GO"]);

/* js/pro.js sans les blocs d'affichage, les commentaires, les messages de limite (lim) ni les longues phrases : reste le code d'achat */
export function codeAchat(source) {
  const blocs = source.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*$/gm, "").split(/^(?=(?:async\s+)?(?:function|const|let|var)\s)/m);
  return blocs.filter(b => !AFFICHAGE.has((b.match(/^(?:async\s+)?(?:function|const|let|var)\s+([\w$]+)/) || [])[1]))
    .join("").replace(/^\s*(\/\/|const lim = ).*$/gm, "").replace(/\bL\("(?:[^"\\]|\\.){40,}"\)/g, 'L("…")').replace(/\n\s*\n/g, "\n").trim();
}

export function empreinte(nom) {
  if (!CIBLES[nom]) throw new Error("Vérification inconnue : " + nom);
  const h = createHash("sha256").update(execFileSync("git", ["ls-files", "-s", "--", ...CIBLES[nom]]));
  if (nom === "achats") h.update(codeAchat(readFileSync("js/pro.js", "utf8")));
  return h.digest("hex").slice(0, 20);
}

if (process.argv[1]?.endsWith("empreinte-mac.mjs")) console.log(empreinte(process.argv[2]));
