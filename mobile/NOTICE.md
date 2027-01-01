# CozyMoney — version à installer (Google Play et App Store)

Ce dossier `mobile/` transforme l'application web CozyMoney (le dossier parent) en une vraie application Android et iPhone, grâce à l'outil gratuit **Capacitor**. Les écrans sont exactement les mêmes que ceux de la version web : le code est copié automatiquement du dossier parent dans `mobile/www/` à chaque préparation ou mise à jour.

## Ce qui change dans la version installée

| | Version web (GitHub) | Version installée |
|---|---|---|
| Enregistrement des données | mémoire du navigateur | mémoire de l'appli **+ un fichier privé** (`floussi/donnees.json`) que le système n'efface jamais |
| Copies de sécurité | 1 par jour, 10 jours, dans le navigateur | idem, **en fichiers** dans l'appli |
| Sauvegarde automatique visible | non (il faut confirmer chaque jour) | **oui, chaque jour, sans rien faire** : iPhone › Fichiers › Sur mon iPhone › CozyMoney ; Android › Documents › CozyMoney (14 derniers jours) |
| « Enregistrer la sauvegarde » et « Exporter CSV » | téléchargement | feuille de partage du téléphone (Drive, iCloud, e-mail, WhatsApp…) |
| Photos des tickets | mémoire du navigateur | mémoire de l'appli + fichiers privés, et incluses dans les sauvegardes |
| Fonctionnement hors connexion | oui | oui ; Internet ne sert qu'aux cours des devises (vérifiés une fois par jour, désactivable) |
| Widget sur l'écran d'accueil (solde + « + Dépense ») | non | **oui** : Android automatique ; iPhone après une étape unique dans Xcode, voir `WIDGET.md` |

Si la mémoire de l'appli est perdue, CozyMoney relit automatiquement son fichier privé au démarrage. « Tout effacer » (code oublié) supprime aussi ce fichier.

**Important :** la version installée ne voit pas les données de la version web (ce sont deux applications séparées). Pour passer de l'une à l'autre : dans la version web, Réglages › Sauvegarde › Enregistrer une sauvegarde ; dans la version installée, Réglages › Sauvegarde › Restaurer une sauvegarde.

Face ID, Touch ID et l'empreinte digitale fonctionnent dans la version installée grâce au module `@capgo/capacitor-native-biometric` (licence MPL-2.0, utilisé sans modification). Le téléphone fait lui-même la vérification : CozyMoney ne reçoit que « reconnu » ou « non reconnu ». Les autorisations nécessaires (texte Face ID sur iPhone, permission « biométrie » sur Android) sont ajoutées automatiquement par `scripts/configurer-natif.mjs`.


Opération dictée : module `@capgo/capacitor-speech-recognition` (licence MPL-2.0, utilisé sans modification ; version 8 pour Capacitor 8). La reconnaissance sur l'appareil est toujours exigée ; à essayer sur un vrai téléphone, y compris en mode avion.

## Avant tout : deux choix définitifs

Ouvrez `capacitor.config.json` :
- `"appId": "io.github.simojelloun.floussi"` est l'identifiant unique de l'appli sur les stores (App Store : « Bundle ID » ; Google Play : « nom du package »). Il est construit à partir de votre adresse GitHub (simojelloun.github.io), qui vous appartient : aucune autre appli ne peut l'avoir. **Il ne pourra plus changer après la première publication.** Utilisez exactement le même dans App Store Connect et dans la Google Play Console.
- `"appName": "CozyMoney"` est le nom affiché sous l'icône.

## 1. Installer les outils (une seule fois)

1. **Node.js** version 22 ou plus récente : https://nodejs.org (version « LTS »).
2. **Android Studio** (gratuit) : https://developer.android.com/studio. Au premier lancement, acceptez l'installation des composants proposés.
3. Pour l'iPhone uniquement : un **Mac** avec **Xcode** (gratuit sur le Mac App Store).

## 2. Préparer l'appli Android

Ouvrez un terminal dans ce dossier (`mobile`), puis tapez :

```
npm install
npm run preparer-android
npm run ouvrir-android
```

Android Studio s'ouvre sur le projet. La première fois, il télécharge des éléments pendant quelques minutes (barre en bas de la fenêtre).

## 3. Essayer sur votre téléphone Android

1. Sur le téléphone : Paramètres › À propos › touchez 7 fois « Numéro de build » ; puis Options pour les développeurs › activez « Débogage USB ».
2. Branchez le téléphone en USB et acceptez l'autorisation qui s'affiche.
3. Dans Android Studio, choisissez votre téléphone en haut, puis cliquez sur le bouton ▶ (Run).

## 4. Créer le fichier à envoyer sur Google Play

1. Android Studio › menu **Build › Generate Signed App Bundle or APK…** › **Android App Bundle**.
2. **Create new…** pour créer votre clé de signature (fichier `.jks`). Choisissez un mot de passe solide.
   **Gardez ce fichier et son mot de passe en lieu sûr (et en double)** : sans eux, vous ne pourrez plus publier de mise à jour.
3. Choisissez **release**, puis **Create**. Le fichier `.aab` est créé dans `android/app/release/`.
4. Dans la Play Console : créez l'appli, gardez la « signature d'application Play » proposée par défaut, et déposez le `.aab` dans un **test fermé** (12 testeurs pendant 14 jours avant la publication).
5. Pour la fiche : politique de confidentialité = l'adresse de `confidentialite.html` sur votre site GitHub.

## 5. Publier une mise à jour plus tard

1. Modifiez l'appli dans le dossier parent et vérifiez-la (`npm test` dans le dossier parent).
2. Dans le terminal, dans `mobile` : `npm run mettre-a-jour` (recopie le code et met à jour Android et iPhone).
3. Dans `android/app/build.gradle`, augmentez `versionCode` de 1 (2, 3, 4…) et changez `versionName` (par ex. "1.1").
4. Recréez le fichier `.aab` (étape 4, avec la **même clé**) et déposez-le dans la Play Console.

## 6. iPhone (sur un Mac)

### Essayer sur votre iPhone (gratuit, sans attendre la validation du compte développeur)

**Une seule fois**
1. Installez **Xcode** (Mac App Store, gratuit, long à télécharger), ouvrez-le une fois et acceptez l'installation des composants iOS.
2. Installez **Node.js** version 22 ou plus (https://nodejs.org, version « LTS »).
3. Téléchargez le dossier du projet (sur GitHub : **Code › Download ZIP**) et dézippez-le.

**Fabriquer l'appli** : ouvrez l'application **Terminal**, tapez `cd ` (avec l'espace), glissez le dossier `mobile` dans la fenêtre, appuyez sur Entrée, puis :

```
npm install
npm run preparer-ios
npm run ouvrir-ios
```

Xcode s'ouvre avec le projet.

**Dans Xcode**
1. À gauche, cliquez sur **App** (icône bleue) › cible **App** › onglet **Signing & Capabilities**.
2. Cochez **Automatically manage signing**. Dans **Team**, choisissez votre identifiant Apple (« Add an Account… » la première fois). Un identifiant Apple gratuit suffit pour essayer.
3. Branchez l'iPhone au Mac par câble, déverrouillez-le, touchez **Se fier** à cet ordinateur.
4. Sur l'iPhone : Réglages › Confidentialité et sécurité › **Mode développeur** › activer (l'iPhone redémarre). Cette ligne n'apparaît qu'après avoir branché l'iPhone à Xcode.
5. En haut de Xcode, choisissez votre iPhone dans la liste des appareils, puis cliquez **▶**.
6. Au premier lancement avec un identifiant gratuit, l'iPhone refuse d'ouvrir l'appli : Réglages › Général › **VPN et gestion de l'appareil** › votre identifiant › **Faire confiance**. Relancez ▶.

**À savoir**
- Cette appli de test est **séparée** de la version web installée sur l'écran d'accueil : elle démarre vide (mode Exemple). Pour y retrouver vos vraies données : dans la version web, Réglages › Changer de téléphone › Préparer le transfert, puis restaurez le fichier dans l'appli de test. Vos données de la version web ne sont pas touchées.
- Avec un identifiant Apple gratuit, l'appli de test cesse de s'ouvrir au bout de **7 jours** : relancez ▶ depuis Xcode pour la réinstaller (les données restent). Avec le compte développeur payant, elle dure un an.
- **Les achats CozyMoney Premium ne peuvent pas être essayés avec un identifiant gratuit** : il faut le compte développeur validé, la capacité In-App Purchase et les produits créés (section 7). En attendant, l'écran Premium affiche « Prix affiché par App Store » sans prix : c'est normal.
- Après une modification de l'appli : `npm run mettre-a-jour`, puis ▶ dans Xcode.

**Quoi vérifier** : saisir une opération, fermer puis rouvrir l'appli (les données sont là) ; Réglages › Verrouillage › Face ID ; photo d'un ticket ; date avec heure ; Réglages › Sauvegarde (le dossier CozyMoney apparaît dans l'app Fichiers › Sur mon iPhone) ; passage en arabe ; mode sombre.

### Envoyer à l'App Store

Avec le compte Apple Developer (99 USD/an) validé : choisissez cette équipe dans **Signing & Capabilities**, puis **Product › Archive** et **Distribute App**. Lisez d'abord `PUBLICATION.md`.

Les réglages nécessaires (dossier visible dans Fichiers, autorisations, iPhone seulement) sont ajoutés automatiquement par `scripts/configurer-natif.mjs`.

### En faire une vraie appli iPad

Par défaut, l'appli est déclarée pour iPhone : un iPad l'ouvre au format iPhone agrandi. **`npm run avec-ipad`** (dans `mobile`, une seule fois) la déclare aussi pour iPad, widgets compris : plein écran, onglets sur le côté, deux colonnes en paysage. **`npm run sans-ipad`** revient en arrière sur votre Mac.

- **Choix sans retour sur l'App Store** : une fois une version iPad publiée, Apple refuse les mises à jour qui retirent l'iPad. Ne construisez pas l'archive d'une version iPhone après `avec-ipad` sans avoir relancé `sans-ipad`.
- Apple exige alors des captures iPad 13 pouces et vérifie aussi l'appli sur iPad (`PUBLICATION.md`, section 4).
- À essayer sur un vrai iPad avant l'envoi : tourner l'écran pendant une saisie, clavier ouvert ; fenêtre réduite à côté d'une autre appli ; photo d'un ticket ; partage d'une sauvegarde ; Face ID ou Touch ID ; achat de test ; widgets.

## 7. CozyMoney Premium (abonnement)

La version web est limitée comme la version gratuite (Premium ne s'y achète pas ; seul votre code d'accès personnel l'y active). Dans les applis App Store et Google Play, le téléchargement est gratuit et **CozyMoney Premium** (abonnement annuel) débloque :
comptes, devises, budgets, darets et rapports illimités (version gratuite : 3 comptes, 2 devises, 3 budgets en plus du budget pour toutes les dépenses, 1 daret, 1 rapport personnalisé), statistiques avancées (évolution du solde, par mois, analyse), lecture et photo du ticket, répartition d'une dépense, étiquettes, prévisions de solde, bilan PDF, styles « verre liquide », « Majorelle » et « Ramadan », couleurs et images de catégories.
Restent gratuits : opérations illimitées, catégories, statistiques par catégorie, récurrentes, prêts et dettes, une daret, zakat, import CSV, code et Face ID, sauvegardes. Une nouvelle installation gratuite démarre avec 3 comptes et 2 devises. Les données déjà saisies (par exemple après la fin d'un abonnement ou la restauration d'une sauvegarde) restent toujours visibles et utilisables ; seuls les ajouts au-delà des limites sont bloqués.

L'achat passe par le module `@capgo/native-purchases` (licence MPL-2.0, utilisé sans modification) : StoreKit 2 sur iPhone, Google Play Billing sur Android. Pas de serveur : l'abonnement est vérifié sur le téléphone, et l'état est gardé pour fonctionner hors connexion (3 jours de tolérance après l'échéance).

**Identifiants à créer exactement ainsi (ils sont dans `js/pro.js`) :**

| Magasin | Où | Identifiant |
|---|---|---|
| App Store Connect | Votre appli › **Abonnements** › créer un groupe « CozyMoney Premium », puis un abonnement d'**1 an** | ID produit : `floussi_pro_annuel` |
| Google Play Console | Votre appli › **Monétiser › Abonnements** › créer un abonnement, puis une **offre de base** renouvelée chaque année | ID produit : `floussi_pro` · ID de l'offre de base : `annuel` |

| App Store Connect | Votre appli › **Achats intégrés** › type **Non consommable** | ID produit : `floussi_pro_a_vie` |
| Google Play Console | Votre appli › **Monétiser › Produits intégrés à l'application** (produit ponctuel) | ID produit : `floussi_pro_a_vie` |

**Essai gratuit d'un mois** : sur l'abonnement, ajoutez une offre de lancement gratuite. Apple : fiche de l'abonnement › **Prix de l'abonnement › Offre de lancement › Gratuit, 1 mois**. Google : dans l'offre de base `annuel`, **Ajouter une offre › Essai gratuit, 30 jours**. L'appli lit cette offre dans le magasin et affiche alors « Essayer gratuitement pendant 1 mois, puis 7,99 € par an » ; sans offre, elle affiche simplement « S'abonner ». L'achat à vie n'apparaît que si le produit `floussi_pro_a_vie` existe.

Prix conseillés : **7,99 € par an**, et **19,99 € à vie** au lancement (au Maroc, où le magasin d'Apple affiche des dollars : 4,99 $ et 14,99 $) ; Apple et Google proposent ensuite le prix équivalent dans chaque pays (vous pouvez l'ajuster pays par pays). Le prix affiché dans l'appli vient toujours du magasin.

**À faire une seule fois :**
1. **Apple** : App Store Connect › **Accords, taxes et banques** › signer l'accord « Applications payantes » et renseigner votre compte bancaire et vos informations fiscales. Sans cela, les achats ne fonctionnent pas.
2. **Apple** : s'inscrire au **Small Business Program** (developer.apple.com/app-store/small-business-program) : la commission d'Apple passe à 15 %.
3. **Apple** : dans Xcode, **Signing & Capabilities › + Capability › In-App Purchase**.
4. **Google** : Play Console › **Configuration › Profil de paiement** (compte marchand), avant de créer l'abonnement.
5. Pour la fiche de l'abonnement, Apple demande une capture de l'écran Premium (Réglages › CozyMoney Premium) et une courte description.

**Tester sans payer :**
- iPhone : d'abord sans compte Apple avec le magasin d'essai de Xcode, puis en bac à sable avec un compte de test créé dans App Store Connect › **Utilisateurs et accès › Sandbox**. La marche à suivre complète est en **section 7 quater**. Les achats de test ne sont pas débités, et un abonnement annuel s'y renouvelle toutes les heures environ.
- Android : Play Console › **Configuration › Test de licence**, ajoutez votre adresse Gmail ; l'appli doit être publiée au moins en **test interne**.

Points vérifiés par Apple à la relecture, déjà présents dans l'écran Premium : bouton **Restaurer mes achats**, prix et durée affichés, renouvellement automatique expliqué, liens vers les **Conditions d'utilisation** (contrat standard d'Apple) et la **politique de confidentialité**.

## 7 bis. Rappels en notification

Réglages › **Rappels** : l'utilisateur active des notifications pour ses échéances (récurrentes, daret, prêts), le jour même et/ou la veille, à l'heure choisie. Elles sont programmées sur le téléphone (module `@capacitor/local-notifications`) : aucun serveur, aucun compte Firebase ou Apple Push à créer.

**Après la mise à jour du code, une seule fois sur le Mac** (dans `mobile`) :
```
npm install
npm run mettre-a-jour
```
`mettre-a-jour` ajoute aussi, sur Android, la petite icône blanche des notifications et retire la permission « Alarmes et rappels » (inutile ici, et que Google Play réserve aux réveils et agendas). Ensuite ▶ dans Xcode et Android Studio. Rien à cocher dans Xcode : les notifications locales n'ont pas besoin de la capacité « Push Notifications ».

Pour essayer : activez les rappels, choisissez l'heure qui suit, et créez une échéance pour aujourd'hui. La première fois, le téléphone demande l'autorisation d'afficher des notifications.

## 7 ter. Synchronisation entre appareils (CozyMoney Premium) : à partir de la version 1.1

Réglages › **Synchronisation**. Chaque appareil dépose un fichier dans l'espace privé de l'utilisateur et lit ceux des autres : iCloud entre appareils Apple, dossier caché de Google Drive entre appareils Android. Aucun serveur à payer. Un iPhone et un Android ne se synchronisent pas entre eux.
La fusion se fait opération par opération (`js/synchro.js`) ; le module natif est dans `plugins/floussi-sync`.

**État** : le code est écrit, testé avec un espace en ligne simulé (`tests/synchro.spec.js`) et compilé à chaque pull request sur iPhone et Android. Avec le vrai iCloud, l'essai sur un seul iPhone (TestFlight 1.0, build 7) a réussi le 24 décembre 2026, puis l'essai entre un iPhone et un Mac le 25 décembre. Les modifications hors connexion et la suppression (C, points 4 et 5) restent à confirmer. Il n'a **jamais tourné avec le vrai Google Drive** : l'étape E est nécessaire avant toute publication sur Google Play. La version 1.0 n'a pas ce module : sans lui, l'appli cache le menu Synchronisation et n'en parle pas dans l'écran Premium.

### A. L'essayer sur un Mac, sans rien publier

Dans `mobile` : depuis la 1.1, `npm install` installe déjà le module ; `avec-synchro` reste à lancer une fois par projet iPhone, car lui seul y ajoute iCloud. **`npm run avec-synchro`** installe le module, met les projets à jour et ajoute iCloud au projet iPhone (il faut que `npm run widget-ios` ait déjà été lancé une fois). **`npm run sans-synchro`** défait tout et revient au projet de la version 1.0.
Ne construisez jamais l'archive de la 1.0 après `avec-synchro` sans avoir relancé `sans-synchro`.

### B. iPhone : réglages à faire une seule fois, avec le compte Apple qui signe l'appli

Sur le Mac où Xcode est connecté à ce compte (équipe `X3G5YG5N7V`) :
1. Ouvrez `ios/App/App.xcodeproj` › cible **App** › **Signing & Capabilities**. La ligne **iCloud** doit apparaître (ajoutée par `avec-synchro`) ; sinon **+ Capability › iCloud**.
2. Cochez **CloudKit**. Dans **Containers**, cochez `iCloud.io.github.simojelloun.floussi` ; s'il n'est pas dans la liste, bouton **+** et saisissez ce nom exact. Xcode crée l'espace iCloud et met à jour le profil de signature. Une erreur rouge ici veut dire que le compte n'a pas le droit de créer l'espace (rôle Admin ou App Manager nécessaire).
3. Rien à faire pour la cible du widget.

### C. Premier essai sur de vrais appareils

Il faut **deux appareils Apple connectés au même compte iCloud**, iCloud Drive activé (Réglages › votre nom › iCloud), et **Premium actif** sur les deux (achat de test, voir section 7).
Le deuxième appareil doit aussi être autorisé par le compte développeur : branchez-le une fois au même Mac et lancez l'appli depuis Xcode, qui l'enregistre. Un iPad convient (l'appli s'y ouvre au format iPhone, sauf après `npm run avec-ipad`). Le simulateur peut servir de deuxième appareil si l'on s'y connecte à iCloud dans ses Réglages, mais ce n'est pas vérifié.

1. Lancez l'appli depuis Xcode sur le premier iPhone. Réglages › Synchronisation › **Activer la synchronisation**. Attendu : « Synchronisation activée », puis « Tout est à jour ». Ce premier envoi crée le type « Fichier » dans l'environnement de **développement** de CloudKit.
2. Même chose sur le deuxième appareil. S'il contient déjà des opérations, l'appli propose « Réunir les deux » ou « Remplacer ». Attendu : chaque appareil apparaît dans « Appareils reliés » de l'autre.
3. Saisissez une opération sur l'un. Attendu : elle apparaît sur l'autre à sa prochaine ouverture, ou en moins d'une minute s'il est ouvert (sinon bouton « Synchroniser maintenant »).
4. Mettez les deux en mode avion, saisissez une opération différente sur chacun, modifiez la même opération des deux côtés, puis reconnectez. Attendu : les deux nouvelles opérations sont partout, et l'opération modifiée a partout la valeur saisie en dernier.
5. Supprimez une opération sur l'un. Attendu : elle disparaît de l'autre et ne revient pas.
6. Joignez la photo d'un ticket à une opération. Attendu : la photo s'ouvre sur l'autre appareil.
7. Fermez l'appli juste après une saisie, puis ouvrez l'autre. Attendu : la saisie y est.

**Si un essai échoue**, l'écran Synchronisation affiche une ligne « Détail technique : … » avec le message d'iCloud : notez-la telle quelle. « iCloud n'est pas encore prêt dans cette version » veut dire que l'étape B n'est pas faite ou que le profil de signature n'a pas été régénéré.

### D. Avant TestFlight ou l'App Store

1. [CloudKit Console](https://icloud.developer.apple.com) › conteneur `iCloud.io.github.simojelloun.floussi` › **Deploy Schema Changes…** vers Production. TestFlight et l'App Store utilisent l'environnement de production : sans cette étape, la synchronisation échoue chez tous les utilisateurs. Les données des essais faits depuis Xcode (développement) ne passent pas en production.
2. Refaites les essais 1 à 3 avec une version TestFlight.
3. Le module est dans les dépendances de `mobile/package.json` et les textes en 4 langues l'annoncent. `node outils/verifier-stores.mjs` signale tout écart entre les deux. Ordre de mise en ligne : `PUBLICATION.md`, section 6 bis.
4. App Store Connect › Confidentialité de l'app : a priori rien à ajouter, car les données restent dans l'iCloud privé de l'utilisateur et le développeur n'y a pas accès. À revérifier avec les questions d'Apple au moment de la mise à jour.

**Règle Apple 4.10** : écrire « synchronisation entre vos appareils », jamais « stockage iCloud » comme argument de vente.

### E. Android, une seule fois ([Google Cloud Console](https://console.cloud.google.com))

1. Créez un projet, puis activez **Google Drive API**.
2. Google Auth Platform › Branding : nom, e-mail, adresses de `confidentialite.html` et `conditions.html`. Data Access : ajoutez `.../auth/drive.appdata` (non sensible). Audience : passez l'appli **en production**.
3. Clients › Create client › **Android** : `io.github.simojelloun.floussi` et l'empreinte SHA-1. Il en faut un par clé : celle de votre Mac pour les essais, et celle de Play Console › Intégrité de l'appli › Signature pour la version publiée. Rien à copier dans le code.
4. Essais : les mêmes qu'en C, avec deux appareils Android au même compte Google.

**Sauvegarde automatique d'Android** (gratuite, pour tous, déjà dans la 1.0) : active dans le projet. `mettre-a-jour` en exclut les photos et les copies quotidiennes, car Google refuse les sauvegardes de plus de 25 Mo.

## 7 quater. Essayer les achats Premium avant la publication

Trois essais, du plus simple au plus proche du réel. Les deux premiers n'ont besoin d'aucun compte Apple : ils utilisent le **magasin d'essai de Xcode** (`natif/ios/EssaiAchats/CozyMoney.storekit` : abonnement annuel à 7,99 € avec 1 mois d'essai, achat à vie à 19,99 €). Rien de réel n'est acheté.

**A. Essai automatique sur GitHub.** À chaque changement du code d'achat (`js/pro.js`, hors textes et listes d'avantages), et chaque nuit si l'appli a changé, GitHub lance la vraie appli dans un simulateur iPhone et y joue ces scènes (`natif/ios/EssaiAchats/EssaiAchatsUITests.swift`) :
1. l'offre affiche les prix du magasin, l'essai d'un mois et « Restaurer mes achats » ;
2. abonnement annuel avec essai : Premium actif tout de suite et après relance de l'appli ; résiliation (« Abonnement arrêté : Premium reste actif jusqu'au… ») ; à l'expiration, retour à la version gratuite, et l'essai gratuit n'est plus proposé ;
3. achat à vie : « rien à renouveler », pas de bouton d'abonnement ; un remboursement retire Premium sans relancer l'appli ;
4. « Restaurer mes achats » sans achat, puis achat fait hors de l'appli (autre appareil, code) : Premium arrive tout seul ;
5. « Demander l'achat » (accord d'un parent) : l'appli dit que l'achat attend, puis s'active quand il est accepté ;
6. achat refusé : message clair, l'appli reste gratuite.

Résultat sur GitHub › **Actions › Essayer les achats iPhone** (bouton **Run workflow** pour le relancer à la main). Les captures d'écran de l'essai sont dans l'archive « essai-achats-iphone » de chaque passage.

**B. Essai à la main dans Xcode (simulateur ou iPhone branché).** Une seule fois, dans `mobile` :
```
gem install --user-install xcodeproj
npm run essai-achats-ios
```
Dans Xcode, choisissez le schéma **EssaiAchats** en haut de la fenêtre (à la place de « App »), puis ▶. L'appli démarre avec le magasin d'essai : achetez, restaurez, puis jouez le rôle d'Apple avec **Debug › StoreKit › Manage Transactions** (rembourser, faire expirer, accepter un achat en attente). **Product › Test** rejoue l'essai automatique. Le schéma « App », celui des vraies versions, n'est pas touché : une archive faite avec lui ne contient ni le test ni le magasin d'essai.

**C. Essai avec le vrai magasin d'Apple, en bac à sable (à faire avant d'envoyer l'appli à Apple).** C'est le seul qui vérifie ce que A et B ne voient pas : que les produits existent dans App Store Connect avec les bons identifiants et les bons prix, et que le compte a le droit de vendre. Tout se fait avec le compte Apple qui publie l'appli : un compte de test ne marche que pour les applis du compte développeur qui l'a créé.
1. Section 7, « À faire une seule fois » : accord « Applications payantes » signé, banque et fiscalité renseignées ; les deux produits créés avec nom, identifiant, nom affiché et prix (`floussi_pro_annuel` avec son offre de lancement gratuite d'un mois, `floussi_pro_a_vie`) ; capacité **In-App Purchase** dans Xcode. Un produit créé ou modifié peut mettre jusqu'à une heure à apparaître.
2. App Store Connect › **Utilisateurs et accès › Sandbox** : créez un compte de test (une adresse qui n'est pas déjà un identifiant Apple).
3. Installez l'appli sur l'iPhone avec le schéma **App** depuis Xcode (▶ ; le mode développeur de l'iPhone doit être activé). À la première tentative d'achat, connectez-vous avec le compte de test ; il se gère ensuite dans Réglages › **Développeur**, tout en bas (compte Apple Sandbox). Inutile de déconnecter votre vrai compte Apple.
4. Dans l'appli, Réglages › **Passer à CozyMoney Premium**, et vérifiez dans l'ordre :
   - les deux formules affichent leur prix, et le bouton dit « Essayer gratuitement pendant 1 mois » ;
   - l'abonnement : la feuille d'Apple indique « [Environment: Sandbox] », rien n'est débité ; l'appli affiche « Merci ! », puis Réglages › CozyMoney Premium › « Premium est actif » avec la date de renouvellement ;
   - **Gérer mon abonnement** ouvre la page d'Apple ; résiliez-y : en bac à sable un an dure environ 1 heure, l'abonnement s'arrête donc dans l'heure et l'appli revient à la version gratuite ;
   - supprimez l'appli, réinstallez-la, puis **Restaurer mes achats** : Premium revient tant que l'abonnement court ;
   - achat à vie : dans Réglages › Développeur › compte Sandbox › **Gérer**, « Effacer l'historique des achats » (le compte redevient neuf, essai gratuit compris), puis dans l'appli **À vie** › « Acheter à vie » : « Premium est actif », « rien à renouveler ».
5. Faites une capture de l'écran d'achat : Apple la demande sur la fiche de chaque produit.

Si les prix n'apparaissent pas (bouton « S'abonner » sans prix) : les produits ne sont pas encore visibles (attendre une heure), l'accord « Applications payantes » n'est pas actif, ou l'identifiant de l'appli dans Xcode n'est pas `io.github.simojelloun.floussi`.

Avec une appli installée par TestFlight, les achats sont aussi en bac à sable, mais avec votre vrai compte Apple et sans débit ; pour y utiliser le compte de test, il faut d'abord se déconnecter de Réglages › votre nom › **Contenu multimédia et achats**.

## 8. Quand un utilisateur change de téléphone

**Ce que l'utilisateur fait (expliqué dans l'appli : Réglages › Changer de téléphone, en 4 langues)**
1. Ancien téléphone : bouton « Préparer le transfert » → un fichier de sauvegarde à envoyer (e-mail, WhatsApp, AirDrop, Drive).
2. Nouveau téléphone : même page → « Restaurer une sauvegarde ». ⚠️ Cela remplace tout ce qui est déjà dans CozyMoney sur ce téléphone : à faire avant de saisir de nouvelles opérations (l'appli le rappelle).
3. CozyMoney Premium : avec le même compte Apple ou Google, il revient tout seul à l'ouverture ; sinon bouton « Restaurer mes achats » (aussi dans la fiche CozyMoney Premium, avec le lien « Vous changez de téléphone ? »).

**iPhone → Android (ou l'inverse) : l'achat ne suit pas.** Apple et Google ne partagent rien. L'appli invite la personne à vous écrire. Mettez votre adresse dans `js/pro.js` :
```js
const SUPPORT_MAIL = "votre.adresse@exemple.com";
```
(tant qu'elle est vide, l'appli renvoie vers l'adresse de la politique de confidentialité : pensez à remplir `[ADRESSE E-MAIL DE CONTACT]` dans `confidentialite.html`).

Demandez une capture du reçu (e-mail d'Apple ou de Google) puis offrez l'accès avec un code :

| Nouveau téléphone | Où | Quoi offrir | Limites |
|---|---|---|---|
| iPhone | App Store Connect › votre app › Achats intégrés (ou Abonnements) › le produit › **Codes d'offre** › Créer | Abonnement annuel gratuit pour la durée restante, ou l'achat à vie gratuit | codes à usage unique ; un code expire au plus tard après 6 mois ; la personne le saisit dans l'App Store (photo de profil › Utiliser une carte cadeau ou un code) |
| Android | Play Console › Monétiser › **Promotions** › Créer | Pour un abonnement, Google n'offre qu'un **essai gratuit de 3 à 90 jours** : si la personne avait plus de 3 mois devant elle, offrez plutôt **l'achat à vie** (`floussi_pro_a_vie`) | 500 codes par trimestre pour les achats uniques ; la personne le saisit dans Play Store › Profil › Paiements et abonnements › Utiliser un code |

Avant de distribuer votre premier code, testez-en un vous-même (codes « sandbox » chez Apple, compte testeur chez Google) : CozyMoney Premium doit s'activer à la réouverture de l'appli. Sur Android, vérifiez aussi dans Play Console que l'achat apparaît comme « confirmé » (Google rembourse au bout de 3 jours un achat non confirmé).

**Partage familial (iPhone, facultatif)** : App Store Connect › le produit › cochez « Partage familial ». La famille de l'acheteur profite alors de Premium sur ses propres appareils. Une fois activé, ce choix ne peut plus être retiré.

## 9. Avant d'envoyer aux magasins

Lisez `PUBLICATION.md` (même dossier) : liste de contrôle, réponses aux formulaires d'Apple et de Google, textes des fiches et notes pour les vérificateurs. Lancez aussi `node outils/verifier-stores.mjs` depuis le dossier principal.

## Contenu du dossier

- `www/` : copie de l'application web, créée par `npm run copier-web` (ne pas modifier à la main).
- `assets/` : icône et écran de démarrage, déclinés automatiquement dans toutes les tailles.
- `scripts/configurer-natif.mjs` : réglages Android et iPhone ajoutés après la création des projets.
- `scripts/copier-web.mjs` : copie de l'appli web dans `www/`.
- `plugins/floussi-ticket/` : lecture du texte des tickets avec Vision, le moteur d'Apple (iPhone seulement ; ailleurs, `js/lecteur/`). `essai/` le vérifie sur un Mac avec les tickets fictifs de `tests/tickets/`.
- `plugins/floussi-sync/` : module de synchronisation (Swift et Java). `scripts/synchro-ios.mjs` : autorisation iCloud. `scripts/ipad-ios.mjs` : version iPad.
- `natif/` et `WIDGET.md` : widget de l'écran d'accueil (code Android et iPhone, mis en place par `configurer-natif.mjs`).
- `capacitor.config.json`, `package.json` : configuration.
- Les dossiers `android/`, `ios/` et `node_modules/` sont créés sur votre ordinateur par les commandes ci-dessus.
