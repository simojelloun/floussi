// Active iCloud dans le projet Xcode, pour la synchronisation entre appareils (à lancer une fois, voir NOTICE.md, « Synchronisation »).
// Ajoute l'autorisation CloudKit à App.entitlements et la clé FloussiICloud à Info.plist (sans elle, le module n'appelle jamais iCloud).
// À part de « mettre-a-jour », car Xcode refuse ensuite de signer l'appli tant que l'espace iCloud n'existe pas dans votre compte Apple.
// Peut être relancé sans risque. Pour revenir en arrière : npm run synchro-ios -- --retirer
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ID = "iCloud.io.github.simojelloun.floussi", ENT = "ios/App/App/App.entitlements", PLIST = "ios/App/App/Info.plist";
if (!existsSync(PLIST)) { console.error("ios/ introuvable : lancez d'abord « npm run preparer-ios »."); process.exit(1); }
if (!existsSync(ENT)) { console.error("App.entitlements introuvable : lancez d'abord « npm run widget-ios », qui le crée et le branche dans Xcode."); process.exit(1); }

const BLOCS = [
  [ENT, "com.apple.developer.icloud-container-identifiers", `<array>\n\t\t<string>${ID}</string>\n\t</array>`],
  [ENT, "com.apple.developer.icloud-services", "<array>\n\t\t<string>CloudKit</string>\n\t</array>"],
  [PLIST, "FloussiICloud", `<string>${ID}</string>`]
];
const retirer = process.argv.includes("--retirer");
for (const [f, cle, valeur] of BLOCS) {
  let x = readFileSync(f, "utf8"); const bloc = `\t<key>${cle}</key>\n\t${valeur}\n`;
  if (retirer) x = x.replace(bloc, "");
  else if (!x.includes(`<key>${cle}</key>`)) x = x.replace(/<\/dict>\s*<\/plist>\s*$/, () => bloc + "</dict>\n</plist>\n");
  writeFileSync(f, x);
}
console.log(retirer ? "iOS : iCloud retiré du projet." : `iOS : iCloud ajouté (${ID}). Dans Xcode : cible App › Signing & Capabilities › iCloud, cochez ${ID} (bouton + s'il n'est pas dans la liste).`);
