// CozyMoney : réglages natifs ajoutés après « npx cap add android » ou « npx cap add ios ».
// Le script peut être relancé sans risque : il n'ajoute rien qui soit déjà présent.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

let done = 0;

// ----- Android -----
const manifest = "android/app/src/main/AndroidManifest.xml";
if (existsSync(manifest)) {
  let x = readFileSync(manifest, "utf8");
  // Copie quotidienne dans Documents › CozyMoney : nécessaire seulement jusqu'à Android 10.
  const perms = [
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
    // Déverrouillage par empreinte ou visage.
    '<uses-permission android:name="android.permission.USE_BIOMETRIC" />'
  ];
  for (const p of perms) {
    const name = p.match(/android:name="([^"]+)"/)[1];
    if (!x.includes(`android:name="${name}"`)) x = x.replace(/(\s*)<\/manifest>/, `$1    ${p}$1</manifest>`);
  }
  // Rappels en notification : programmés sans heure exacte, donc sans la permission « Alarmes et rappels »
  // (Google Play la réserve aux réveils et agendas). On retire celle que le module de notifications ajoute.
  if (!x.includes("xmlns:tools=")) x = x.replace("<manifest ", '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  if (!x.includes('android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove"')) x = x.replace(/(\s*)<\/manifest>/, '$1    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />$1</manifest>');
  // Opération dictée (js/dictee.js) : l'appli doit voir le service de reconnaissance vocale du téléphone (Android 11 et plus),
  // et rester installable sur un appareil sans micro.
  if (!x.includes("android.speech.RecognitionService")) x = x.replace(/(\s*)<\/manifest>/, '$1    <queries><intent><action android:name="android.speech.RecognitionService" /></intent></queries>$1</manifest>');
  if (!x.includes("android.hardware.microphone")) x = x.replace(/(\s*)<\/manifest>/, '$1    <uses-feature android:name="android.hardware.microphone" android:required="false" />$1</manifest>');
  // Petite icône blanche de la barre d'état pour les notifications (portefeuille de l'icône CozyMoney).
  const ic = "android/app/src/main/res/drawable/ic_stat_floussi.xml";
  if (!existsSync(ic)) {
    mkdirSync("android/app/src/main/res/drawable", { recursive: true });
    writeFileSync(ic, `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="512" android:viewportHeight="512">
    <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="M112,130h288a40,40 0,0 1,40 40v172a40,40 0,0 1,-40 40h-288a40,40 0,0 1,-40 -40v-172a40,40 0,0 1,40 -40z M300,226h112v100h-112a26,26 0,0 1,-26 -26v-48a26,26 0,0 1,26 -26z M108,178v16h296v-16z" />
    <path android:fillColor="#FFFFFFFF" android:pathData="M330,276m-16,0a16,16 0,1 1,32 0a16,16 0,1 1,-32 0" />
</vector>
`);
    console.log("Android : icône des notifications ajoutée.");
  }
  if (!x.includes("requestLegacyExternalStorage")) x = x.replace("<application", '<application\n        android:requestLegacyExternalStorage="true"');
  // Sauvegarde automatique d'Android : active, avec des règles qui la gardent sous la limite de 25 Mo (natif/android/res/xml/floussi_sauvegarde*.xml).
  x = x.replace(/android:allowBackup="false"/, 'android:allowBackup="true"');
  for (const [a, v] of [["allowBackup", "true"], ["dataExtractionRules", "@xml/floussi_sauvegarde"], ["fullBackupContent", "@xml/floussi_sauvegarde_11"]])
    if (!x.includes(`android:${a}=`)) x = x.replace("<application", `<application\n        android:${a}="${v}"`);
  // Widget de l'écran d'accueil (solde + « + Dépense ») : voir WIDGET.md.
  if (!x.includes('android:name=".FloussiWidget"')) x = x.replace(/(\s*)<\/application>/, `$1    <receiver android:name=".FloussiWidget" android:exported="false" android:label="CozyMoney">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/floussi_widget_info" />
        </receiver>$1</application>`);
  // Projet créé quand l'appli s'appelait Floussi ou MoneyOasis : nouveau nom sous l'icône et dans la liste des widgets.
  x = x.replace(/android:label="(?:Floussi|MoneyOasis)"/g, 'android:label="CozyMoney"');
  const noms = "android/app/src/main/res/values/strings.xml";
  if (existsSync(noms)) { const y = readFileSync(noms, "utf8"), z = y.replace(/(<string name="(?:app_name|title_activity_main)">)(?:Floussi|MoneyOasis)(<\/string>)/g, "$1CozyMoney$2"); if (z !== y) { writeFileSync(noms, z); console.log("Android : l'appli s'appelle maintenant CozyMoney."); } }
  writeFileSync(manifest, x); done++;
  console.log("Android : réglages ajoutés dans", manifest);
  // Fichiers du widget : toujours recopiés (ce sont les nôtres), puis MainActivity, qui redessine le widget en quittant l'appli.
  const java = "android/app/src/main/java/io/github/simojelloun/floussi";
  if (existsSync(java)) {
    cpSync("natif/android/res", "android/app/src/main/res", { recursive: true });
    copyFileSync("natif/android/java/FloussiWidget.java", java + "/FloussiWidget.java");
    const ma = java + "/MainActivity.java", cur = existsSync(ma) ? readFileSync(ma, "utf8") : "";
    if (!cur || /extends BridgeActivity\s*\{\s*\}/.test(cur) || cur.includes("FloussiWidget.refresh")) copyFileSync("natif/android/java/MainActivity.java", ma);
    else console.log("Android : MainActivity.java a été modifié à la main ; ajoutez-y vous-même FloussiWidget.refresh(this) dans onPause() (modèle : natif/android/java/MainActivity.java).");
    console.log("Android : widget CozyMoney ajouté.");
  } else console.log("Android : dossier " + java + " introuvable, widget non ajouté.");
  // Google Play refuse les nouvelles applis qui ne ciblent pas Android 16 (niveau d'API 36) ou plus.
  const vg = "android/variables.gradle", MIN = 36;
  if (existsSync(vg)) {
    let v = readFileSync(vg, "utf8"), ch = false;
    for (const k of ["compileSdkVersion", "targetSdkVersion"]) v = v.replace(new RegExp("(" + k + "\\s*=\\s*)(\\d+)"), (m, a, n) => { if (+n >= MIN) return m; ch = true; return a + MIN; });
    if (ch) { writeFileSync(vg, v); console.log("Android : niveau d'API cible porté à " + MIN + " (exigé par Google Play)."); }
  }
  // Android Studio récent fournit Java 25, que Gradle 8 ne sait pas lire : on passe à Gradle 9.2.1.
  const gw = "android/gradle/wrapper/gradle-wrapper.properties";
  if (existsSync(gw)) {
    const g = readFileSync(gw, "utf8"), m = g.match(/gradle-(\d+)\.(\d+)(?:\.(\d+))?-(?:all|bin)\.zip/);
    if (m && (+m[1] < 9 || (+m[1] === 9 && +m[2] < 2))) { writeFileSync(gw, g.replace(m[0], "gradle-9.2.1-bin.zip")); console.log("Android : Gradle passé en 9.2.1 (compatible avec le Java d'Android Studio)."); }
  }
  // Certains modules Capacitor exigent Java 21 : Gradle le télécharge tout seul s'il n'est pas installé.
  const sg = "android/settings.gradle";
  if (existsSync(sg)) {
    const s = readFileSync(sg, "utf8");
    if (!s.includes("foojay-resolver-convention")) { writeFileSync(sg, "plugins {\n    // Télécharge automatiquement le Java 21 exigé par certains modules Capacitor\n    id 'org.gradle.toolchains.foojay-resolver-convention' version '1.0.0'\n}\n\n" + s); console.log("Android : téléchargement automatique de Java 21 activé."); }
  }
}

// ----- iOS -----
const plist = "ios/App/App/Info.plist";
if (existsSync(plist)) {
  let x = readFileSync(plist, "utf8");
  const keys = [
    // Rend le dossier CozyMoney visible dans l'app Fichiers (Sur mon iPhone › CozyMoney).
    ["UIFileSharingEnabled", "<true/>"],
    ["LSSupportsOpeningDocumentsInPlace", "<true/>"],
    // Photos des tickets.
    ["NSCameraUsageDescription", "<string>CozyMoney uses the camera only to photograph a receipt you attach to a transaction. / CozyMoney utilise l'appareil photo uniquement pour photographier un ticket de caisse que vous joignez à une opération.</string>"],
    ["NSPhotoLibraryUsageDescription", "<string>CozyMoney accesses your photos only to attach a receipt image to a transaction. / CozyMoney accède à vos photos uniquement pour joindre l'image d'un ticket à une opération.</string>"],
    // Déverrouillage par Face ID (sans ce texte, l'appli se fermerait à la première demande).
    ["NSFaceIDUsageDescription", "<string>CozyMoney uses Face ID only to unlock the app instead of your passcode. / CozyMoney utilise Face ID uniquement pour déverrouiller l'appli à la place de votre code.</string>"],
    // Opération dictée (js/dictee.js) : la voix est reconnue par le téléphone, jamais envoyée.
    ["NSMicrophoneUsageDescription", "<string>CozyMoney uses the microphone only while you dictate a transaction. The sound is neither recorded nor sent. / CozyMoney utilise le micro uniquement pendant que vous dictez une opération. Le son n'est ni enregistré ni envoyé.</string>"],
    ["NSSpeechRecognitionUsageDescription", "<string>Your speech is turned into text on this device only: CozyMoney requires on-device recognition and sends nothing. / Votre voix est transformée en texte sur cet appareil uniquement : CozyMoney exige la reconnaissance sur l'appareil et n'envoie rien.</string>"],
    ["ITSAppUsesNonExemptEncryption", "<false/>"],
    // Adresse floussi://… ouverte par le widget (« + Dépense »).
    ["CFBundleURLTypes", "<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>io.github.simojelloun.floussi</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>floussi</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>"],
    // Autres façons de dire ou d'écrire le nom de l'appli à Siri.
    ["INAlternativeAppNames", "<array>\n\t\t<dict>\n\t\t\t<key>INAlternativeAppName</key>\n\t\t\t<string>Cozy Money</string>\n\t\t</dict>\n\t\t<dict>\n\t\t\t<key>INAlternativeAppName</key>\n\t\t\t<string>Cosy Money</string>\n\t\t</dict>\n\t\t<dict>\n\t\t\t<key>INAlternativeAppName</key>\n\t\t\t<string>كوزي موني</string>\n\t\t</dict>\n\t</array>"],
    // Langues de l'appli (affichées sur la fiche App Store).
    ["CFBundleLocalizations", "<array>\n\t\t<string>fr</string>\n\t\t<string>en</string>\n\t\t<string>es</string>\n\t\t<string>ar</string>\n\t</array>"]
  ];
  for (const [k, v] of keys) if (!x.includes(`<key>${k}</key>`)) x = x.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>${k}</key>\n\t${v}\n</dict>\n</plist>\n`);
  // « Cosy Money » : l'orthographe que la dictée en français donne au nom (projets créés avant son ajout).
  if (!x.includes("<string>Cosy Money</string>")) x = x.replace(/(<key>INAlternativeAppNames<\/key>\s*<array>)/, "$1\n\t\t<dict>\n\t\t\t<key>INAlternativeAppName</key>\n\t\t\t<string>Cosy Money</string>\n\t\t</dict>");
  // Projet créé quand l'appli s'appelait Floussi ou MoneyOasis : nouveau nom sous l'icône et dans les demandes d'autorisation.
  x = x.replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)(?:Floussi|MoneyOasis)(<\/string>)/, "$1CozyMoney$2").replace(/(<key>NS\w+UsageDescription<\/key>\s*<string>)([^<]*)/g, (m, a, t) => a + t.replace(/\b(?:Floussi|MoneyOasis)\b/g, "CozyMoney"));
  // iPhone tenu droit uniquement : l'appli est pensée pour le portrait (un écran couché mal rendu est un motif de refus).
  // L'iPad a sa propre liste (UISupportedInterfaceOrientations~ipad), avec les quatre sens : Apple les demande tous.
  x = x.replace(/(<key>UISupportedInterfaceOrientations<\/key>\s*<array>)[\s\S]*?(<\/array>)/, "$1\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t$2");
  writeFileSync(plist, x); done++;
  console.log("iOS : réglages ajoutés dans", plist);
  // iPhone seulement, sauf après « npm run avec-ipad » (scripts/ipad-ios.mjs) : pour l'iPad, Apple teste aussi l'appli dessus et exige des captures d'écran iPad.
  const ipad = x.includes("<key>FloussiIPad</key>"), famille = ipad ? "1,2" : "1";
  const pbx = "ios/App/App.xcodeproj/project.pbxproj";
  if (existsSync(pbx)) {
    const y = readFileSync(pbx, "utf8"), nom = y.replace(/(INFOPLIST_KEY_CFBundleDisplayName = )(?:Floussi|MoneyOasis);/g, "$1CozyMoney;"), z = nom.replace(/TARGETED_DEVICE_FAMILY = (?:"1,2"|"1"|1);/g, `TARGETED_DEVICE_FAMILY = "${famille}";`);
    if (nom !== y) console.log("iOS : le widget s'appelle maintenant CozyMoney.");
    if (z !== nom) console.log(ipad ? "iOS : appli pour iPhone et iPad." : "iOS : appli limitée à l'iPhone (pas d'iPad).");
    if (z !== y) writeFileSync(pbx, z);
  }
  // Widget : l'appli recopie son résumé dans le groupe d'applis partagé en passant en arrière-plan.
  const ad = "ios/App/App/AppDelegate.swift";
  if (existsSync(ad)) {
    let a = readFileSync(ad, "utf8");
    if (!a.includes("floussiPublierWidget")) {
      const re = /(didFinishLaunchingWithOptions[^{]*\{)/;
      if (re.test(a)) {
        a = a.replace(/import UIKit\n/, "import UIKit\nimport WidgetKit\n").replace(re, "$1\n        AppDelegate.floussiSuivreWidget()");
        a = a.trimEnd() + "\n\n" + readFileSync("natif/ios/AppDelegate-widget.swift", "utf8");
        writeFileSync(ad, a); console.log("iOS : AppDelegate.swift met maintenant le widget à jour.");
      } else console.log("iOS : didFinishLaunchingWithOptions introuvable dans AppDelegate.swift ; widget non branché (voir WIDGET.md).");
    }
  }
  // Le code du widget est copié dès que la cible « FloussiWidget » existe dans Xcode (étape à faire une fois, voir WIDGET.md).
  if (existsSync("ios/App/FloussiWidget")) { for (const f of ["FloussiWidget.swift", "FloussiWidgetBundle.swift"]) copyFileSync("natif/ios/FloussiWidget/" + f, "ios/App/FloussiWidget/" + f); console.log("iOS : code des widgets copié dans ios/App/FloussiWidget/."); }
  else console.log("iOS : pour le widget, lancez une fois « npm run widget-ios » (voir WIDGET.md).");
  // Commande Siri : même principe, une fois ajoutée au projet par « npm run siri-ios » (voir WIDGET.md).
  if (existsSync("ios/App/App/Siri")) {
    cpSync("natif/ios/Siri", "ios/App/App/Siri", { recursive: true }); console.log("iOS : commande Siri copiée dans ios/App/App/Siri/.");
    // À chaque lancement, l'appli redonne ses phrases à Siri : il arrive qu'iOS ne les prenne pas à l'installation.
    const a = existsSync(ad) ? readFileSync(ad, "utf8") : "", re = /(didFinishLaunchingWithOptions[^{]*\{)/;
    if (a && !a.includes("CozyMoneyShortcuts") && re.test(a)) { writeFileSync(ad, a.replace(re, "$1\n        if #available(iOS 16.0, *) { CozyMoneyShortcuts.updateAppShortcutParameters() }")); console.log("iOS : AppDelegate.swift présente la commande à Siri au lancement."); }
  }
  else console.log("iOS : pour la commande Siri, lancez une fois « npm run siri-ios » (voir WIDGET.md).");
  // Déclaration de confidentialité d'Apple (aucune donnée collectée, aucun suivi).
  const pm = "ios/App/App/PrivacyInfo.xcprivacy";
  if (!existsSync(pm) && existsSync("ios-extras/PrivacyInfo.xcprivacy")) { copyFileSync("ios-extras/PrivacyInfo.xcprivacy", pm); console.log("iOS : PrivacyInfo.xcprivacy copié. À FAIRE UNE FOIS dans Xcode : glissez ce fichier depuis le Finder sur le dossier « App » (cochez la cible App)."); }
}

if (!done) console.log("Rien à configurer : lancez d'abord « npx cap add android » ou « npx cap add ios ».");
