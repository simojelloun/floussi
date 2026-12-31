// Fait de l'appli une vraie appli iPad (plein écran, toutes les orientations), au lieu de l'appli iPhone agrandie.
// À lancer une fois : « npm run avec-ipad ». Retour en arrière sur le Mac : « npm run sans-ipad ».
// ATTENTION : une fois publiée pour iPad, l'appli ne peut plus redevenir « iPhone seulement » par une mise à jour (Apple refuse l'envoi).
// Le choix est noté dans Info.plist (clé FloussiIPad) ; configurer-natif.mjs l'applique, aussi au widget, à chaque « mettre-a-jour ».
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const PLIST = "ios/App/App/Info.plist", BLOC = "\t<key>FloussiIPad</key>\n\t<true/>\n", retirer = process.argv.includes("--retirer");
if (!existsSync(PLIST)) { console.error("ios/ introuvable : lancez d'abord « npm run preparer-ios »."); process.exit(1); }
let x = readFileSync(PLIST, "utf8");
if (retirer) x = x.replace(BLOC, "");
else if (!x.includes("<key>FloussiIPad</key>")) x = x.replace(/<\/dict>\s*<\/plist>\s*$/, () => BLOC + "</dict>\n</plist>\n");
writeFileSync(PLIST, x);
