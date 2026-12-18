# Widget Floussi sur l'écran d'accueil

Le widget affiche le **solde par devise** (jusqu'à 3) et les **dépenses du mois**, avec un bouton **« + Dépense »** qui ouvre directement la saisie d'une dépense.

- Les textes suivent la langue de l'appli (français, anglais, espagnol, arabe de droite à gauche) et le bouton prend la couleur choisie dans Réglages › Apparence.
- **Si un code de verrouillage est activé, aucun montant n'est affiché** (« •••• » et « Solde masqué : code activé ») : le solde ne doit pas être lisible sur un téléphone verrouillé par Floussi. « + Dépense » reste disponible et passe par le code.
- Le widget se met à jour chaque fois qu'on quitte l'appli, et au plus tard toutes les 30 minutes.
- Rien ne quitte le téléphone : l'appli écrit un petit fichier `floussi/widget.json` (déjà mis en forme, voir `js/widget.js`) que le widget se contente d'afficher.

Les fichiers natifs sont dans `mobile/natif/` ; `scripts/configurer-natif.mjs` (lancé par `npm run preparer-android`, `preparer-ios` et `mettre-a-jour`) les met en place.

## Android : rien à faire à la main

```
cd mobile
npm run mettre-a-jour      (ou « npm run preparer-android » si le dossier android/ n'existe pas encore)
npm run ouvrir-android
```

Lancez l'appli (▶), quittez-la, puis sur l'écran d'accueil : appui long › **Widgets** › **Floussi**. Le script a ajouté le widget (`FloussiWidget.java`, mise en page, déclaration dans `AndroidManifest.xml`) et une `MainActivity.java` qui le redessine en quittant l'appli.

## iPhone : une seule fois dans Xcode (10 minutes)

Apple n'autorise pas à créer un widget sans Xcode. Une fois ces étapes faites, `npm run mettre-a-jour` s'occupe de tout le reste.

1. `cd mobile`, puis `npm run mettre-a-jour` et `npm run ouvrir-ios`.
2. **Créer le widget** : menu **File › New › Target… › Widget Extension** › Next.
   - Product Name : **FloussiWidget** (exactement).
   - **Décochez** « Include Live Activity », « Include Control » et « Include Configuration App Intent ».
   - Finish, puis **Activate** si Xcode le demande.
3. **Groupe d'applis partagé** (pour que le widget lise le solde) :
   - Cliquez sur le projet **App** (en haut à gauche) › cible **App** › onglet **Signing & Capabilities** › **+ Capability** › **App Groups** › **+** › tapez `group.io.github.simojelloun.floussi` › OK.
   - Même chose pour la cible **FloussiWidgetExtension** : + Capability › App Groups › cochez le même groupe `group.io.github.simojelloun.floussi`.
   - Vérifiez que les deux cibles utilisent la même **Team** (votre compte développeur).
4. Cible **FloussiWidgetExtension** › onglet **General** › **Minimum Deployments** : mettez la même version d'iOS que la cible App.
5. Dans le terminal : `npm run mettre-a-jour` (le code du widget est copié dans `ios/App/FloussiWidget/FloussiWidget.swift`).
6. Choisissez le schéma **App** en haut, votre iPhone, puis ▶. Quittez l'appli, puis appui long sur l'écran d'accueil › **+** › **Floussi**.

Petit widget : le toucher ouvre la saisie d'une dépense. Widget moyen : le bouton « + Dépense » ouvre la saisie, le reste ouvre l'appli.

Pour l'App Store, rien de plus : le widget part avec l'appli, et la déclaration de confidentialité ne change pas (aucune donnée collectée).

## Si quelque chose ne marche pas

- **Le widget iPhone affiche « •••• » alors qu'il n'y a pas de code** : le groupe d'applis manque sur une des deux cibles (étape 3), ou l'appli n'a pas encore été quittée une fois depuis l'installation.
- **« + Dépense » ouvre l'appli sans la saisie** : relancez `npm run mettre-a-jour` (il ajoute l'adresse `floussi://` dans `Info.plist`).
- **Message « MainActivity.java a été modifié à la main »** : ajoutez `FloussiWidget.refresh(this);` dans `onPause()` de votre MainActivity (modèle : `natif/android/java/MainActivity.java`).
