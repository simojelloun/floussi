# Widgets CozyMoney (écran d'accueil et écran verrouillé)

Depuis la version 1.1 :

| Widget | iPhone | Android | Ce qu'il montre |
|---|---|---|---|
| CozyMoney, petit | oui | oui (taille par défaut) | solde, dépenses du mois, « + Dépense » |
| CozyMoney, moyen | oui | oui (élargi) | solde (2 devises), budget du mois en barre, « + Dépense », « + Revenu » |
| CozyMoney, grand | oui | oui (élargi et agrandi) | en plus : revenus et dépenses du mois, 3 prochaines échéances, premier objectif d'épargne |
| Budget du mois, petit | oui | non | anneau du budget du mois et ce qu'il reste |
| Écran verrouillé | iOS 16+ | non | rectangle : dépenses du mois et prochaine échéance ; en ligne : prochaine échéance ; rond : jauge du budget ; rond « + » : ajouter une dépense |

Le budget du mois est le budget « Toutes les dépenses » de la devise principale s'il existe, sinon la somme des budgets des catégories principales. Les échéances : retards d'abord, puis les 30 prochains jours (paiements prévus, prêts, daret). Toucher le budget ou un objectif ouvre Budgets, les échéances ouvrent l'Accueil.

- Les textes suivent la langue de l'appli (français, anglais, espagnol, arabe de droite à gauche) et le bouton prend la couleur choisie dans Réglages › Apparence.
- **Si un code de verrouillage est activé, aucun montant n'est affiché** (« •••• » et « Solde masqué : code activé ») : le solde ne doit pas être lisible sur un téléphone verrouillé par CozyMoney. « + Dépense » reste disponible et passe par le code.
- Le widget se met à jour chaque fois qu'on quitte l'appli, et au plus tard toutes les 30 minutes.
- Rien ne quitte le téléphone : l'appli écrit un petit fichier `floussi/widget.json` (déjà mis en forme, voir `js/widget.js`) que le widget se contente d'afficher.

Les fichiers natifs sont dans `mobile/natif/` ; `scripts/configurer-natif.mjs` (lancé par `npm run preparer-android`, `preparer-ios` et `mettre-a-jour`) les met en place.

## Android : rien à faire à la main

Le script règle aussi Gradle (9.2.1) et le téléchargement automatique de Java 21, nécessaires avec le Java 25 d'Android Studio récent.

```
cd mobile
npm run mettre-a-jour      (ou « npm run preparer-android » si le dossier android/ n'existe pas encore)
npm run ouvrir-android
```

Lancez l'appli (▶), quittez-la, puis sur l'écran d'accueil : appui long › **Widgets** › **CozyMoney**. Le script a ajouté le widget (`FloussiWidget.java`, mise en page, déclaration dans `AndroidManifest.xml`) et une `MainActivity.java` qui le redessine en quittant l'appli.

## iPhone : automatique (recommandé)

Une seule fois, dans un terminal ouvert dans `mobile/` :

```
gem install --user-install xcodeproj      (une seule fois sur le Mac)
npm run widget-ios
npm run ouvrir-ios
```

`npm run widget-ios` (script `scripts/ajouter-widget-ios.rb`) ajoute au projet Xcode la cible **FloussiWidgetExtension**, le groupe d'applis `group.io.github.simojelloun.floussi` sur l'appli et sur le widget, et intègre le widget dans l'appli. On peut le relancer sans risque, et **il faut le relancer une fois pour la 1.1** : il remplace le point d'entrée des widgets et passe la cible du widget en iOS 16 (l'appli reste compatible iOS 15). Il ajoute aussi `PrivacyInfo.xcprivacy` à l'appli. Avec `FLOUSSI_TEAM=<Team ID> npm run widget-ios`, il règle en plus la Team des deux cibles (sinon, choisissez-la dans Xcode). Un compte développeur payant est nécessaire pour le groupe d'applis.

Il reste à faire dans Xcode : **Signing & Capabilities** › choisir votre **Team** pour la cible **App**, puis pour **FloussiWidgetExtension** ; puis ▶ sur votre iPhone. Quittez l'appli une fois, puis appui long sur l'écran d'accueil › **+** › **CozyMoney**.

### En secours : à la main dans Xcode

1. `npm run mettre-a-jour` puis `npm run ouvrir-ios`.
2. **File › New › Target… › Widget Extension** › Product Name **FloussiWidget** ; décochez « Include Live Activity », « Include Control » et « Include Configuration App Intent ».
3. Cibles **App** et **FloussiWidgetExtension** › **Signing & Capabilities** › **+ Capability** › **App Groups** › `group.io.github.simojelloun.floussi`.
4. Cible **FloussiWidgetExtension** › **General** › **Minimum Deployments** : même version d'iOS que la cible App.
5. `npm run mettre-a-jour` (copie le code du widget), puis ▶.

Petit widget : le toucher ouvre la saisie d'une dépense. Widget moyen : le bouton « + Dépense » ouvre la saisie, le reste ouvre l'appli.

Pour l'App Store, rien de plus : le widget part avec l'appli, et la déclaration de confidentialité ne change pas (aucune donnée collectée).

## Si quelque chose ne marche pas

- **Le widget iPhone affiche « •••• » alors qu'il n'y a pas de code** : le groupe d'applis manque sur une des deux cibles (étape 3), ou l'appli n'a pas encore été quittée une fois depuis l'installation.
- **« + Dépense » ouvre l'appli sans la saisie** : relancez `npm run mettre-a-jour` (il ajoute l'adresse `floussi://` dans `Info.plist`).
- **Message « MainActivity.java a été modifié à la main »** : ajoutez `FloussiWidget.refresh(this);` dans `onPause()` de votre MainActivity (modèle : `natif/android/java/MainActivity.java`).

## Commande Siri (iPhone et iPad, iOS 16 et plus)

« Dis Siri, ajoute une dépense dans CozyMoney » : Siri demande « Quelle dépense ? », puis l'appli s'ouvre avec la saisie remplie (Premium), à vérifier et à enregistrer. L'action « Ajouter une dépense » apparaît aussi dans l'app Raccourcis et dans la recherche de l'iPhone.

- Une seule fois sur le Mac, depuis `mobile/` : `npm run siri-ios` (ou `npm run widget-ios`, qui le fait aussi). Ensuite, `npm run mettre-a-jour` recopie le code. Aucune autorisation à activer dans Xcode ni dans le compte Apple.
- Le code et les textes en quatre langues sont dans `natif/ios/Siri/`. Une phrase à dire doit toujours contenir le nom de l'appli (règle d'Apple). Siri écoute dans **sa** langue, celle de Réglages › Siri, pas celle de CozyMoney.
- **Siri répond « CozyMoney ne prend pas cela en charge » ?** Vu sur un vrai iPhone avec la 1.1 (15), dont la commande et les phrases françaises étaient pourtant bien dans le fichier envoyé à Apple. Cause non établie. Le build suivant redonne les phrases à Siri à chaque lancement (`AppDelegate.swift`), en accepte davantage, et reconnaît l'orthographe « Cosy Money ». Piste la plus probable : la nouvelle Siri d'iOS 27, qui n'est pas encore ouverte aux applis de l'App Store. Dans Raccourcis sous iOS 27, l'action est dans « Bibliothèque » › Apps › CozyMoney. Solution de repli, si l'action marche dans Raccourcis : un raccourci personnel nommé, par exemple, « Nouvelle dépense ».
- C'est Siri qui écoute, avec les règles d'Apple ; l'appli ne reçoit que le texte. Le micro de « Dire ou écrire », lui, reste limité à la reconnaissance sur l'appareil.
- Essai automatique dans un simulateur : `.github/workflows/essai-siri-ios.yml` (`scripts/essai-siri-ios.rb`, `natif/ios/EssaiSiri/`).

## Dépense proposée depuis une notification de la banque (iPhone, iOS 27 et plus)

CozyMoney ne peut pas lire les notifications des autres applis, ni créer elle-même une automatisation. L'app Raccourcis transmet le texte de la notification à l'action « Proposer une dépense depuis ma banque » (`natif/ios/Siri/NoterBanque.swift`), qui le range dans `Library/floussi/banque/` sans ouvrir l'appli. `js/banque.js` le lit à l'ouverture suivante, propose la dépense sur l'Accueil et efface le fichier (Premium).

- **Sur le Mac, relancer une fois** `npm run siri-ios` depuis `mobile/` : le fichier `NoterBanque.swift` doit être ajouté au projet, `npm run mettre-a-jour` seul ne suffit pas.
- **Raccourci tout prêt** : un raccourci partagé par lien iCloud peut contenir son automatisation (iOS 27), qui arrive désactivée. Il se crée sur un iPhone où cette version est installée : Raccourcis › Automatisation › + › « Notification » › appli de la banque › « Exécuter immédiatement » › action de CozyMoney avec la variable « Notification ». Puis Partager › « Copier le lien iCloud », et coller le lien dans `BANK_LINK` (`js/banque.js`) : l'écran affiche alors le bouton « Installer le raccourci ». Tant que `BANK_LINK` est vide, il explique la création à la main.
- À vérifier sur un vrai iPhone : le lancement téléphone verrouillé et sans confirmation, et le lien iCloud. L'essai automatique vérifie seulement que l'action est compilée dans l'appli.
