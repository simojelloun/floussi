# CozyMoney — passer la validation de l'App Store et de Google Play

Cette fiche complète `NOTICE.md` (qui explique comment fabriquer l'appli). Ici : tout ce que les deux magasins vérifient, ce qui est déjà réglé dans le code, et les textes à copier-coller dans les formulaires.

Avant tout envoi, lancez depuis le dossier principal :

```
node outils/verifier-stores.mjs
```

Tant qu'il affiche « ✗ À corriger », n'envoyez rien.

---

## 1. Ce qui est déjà réglé dans l'appli

| Motif de refus fréquent | Ce que fait CozyMoney |
|---|---|
| Appli qui n'est qu'un site web emballé (Apple 4.2) | Fonctionne sans Internet, Face ID natif, copie quotidienne dans Fichiers, achats natifs |
| Achat intégré incomplet (Apple 3.1.2) | Prix et durée affichés, renouvellement expliqué, « Restaurer mes achats », liens Conditions et Confidentialité |
| Nom d'une plateforme concurrente dans l'appli (Apple 2.3.10) | Aucun « Android » ni « Google Play » affiché sur iPhone ; aucun lien Apple sur Android |
| Renvoi vers un moyen de payer ou d'avoir Premium ailleurs (Apple 3.1.1) | L'appli ne dit nulle part que le site web est gratuit |
| Autorisations sans explication | Appareil photo, photos, Face ID, micro et reconnaissance vocale : texte d'explication en anglais et en français |
| Plantage ou mauvais affichage sur iPad | Par défaut, appli limitée à l'iPhone, en portrait (donc pas de captures iPad à fournir). Avec `npm run avec-ipad` : affichage prévu pour l'iPad, dans tous les sens |
| Niveau d'API Android trop ancien | Le script porte la cible à Android 16 (API 36) |
| Déclaration de confidentialité Apple | `PrivacyInfo.xcprivacy` fourni : aucune donnée collectée, aucun suivi |
| Compte obligatoire sans suppression possible | Pas de compte ; Réglages › Sauvegarde › « Tout effacer » |
| Relecteur bloqué par un écran vide | Mode « Exemple » avec des données de démonstration dès l'ouverture |

## 2. Ce qu'il vous reste à faire (dans l'ordre)

1. **Remplir votre nom et votre e-mail** dans `confidentialite.html`, `support.html`, `conditions.html` (les textes entre crochets) et `SUPPORT_MAIL` dans `js/pro.js`. Utilisez une adresse que vous lisez : Apple et Google y écrivent.
2. **Mettre le site à jour sur GitHub** et vérifier que ces trois adresses s'ouvrent :
   - https://simojelloun.github.io/floussi/confidentialite.html
   - https://simojelloun.github.io/floussi/support.html
   - https://simojelloun.github.io/floussi/conditions.html
3. **Fabriquer l'appli** (`NOTICE.md`), puis **la tester sur un vrai téléphone** : saisir une opération, fermer et rouvrir, Face ID, photo d'un ticket, sauvegarde, achat de test, « Restaurer mes achats ». Un plantage au premier lancement est le premier motif de refus.
4. **iPhone, une seule fois dans Xcode** : glisser `ios/App/App/PrivacyInfo.xcprivacy` sur le dossier « App » (cocher la cible App) ; ajouter la capacité **In-App Purchase** ; vérifier que « iPad » est décoché dans General › Supported Destinations (coché si la version est faite avec `npm run avec-ipad`, `NOTICE.md`, section 6).
5. **Synchronisation** (version 1.1) : l'essai entre deux appareils (`NOTICE.md`, section 7 ter, C) doit être réussi avant l'envoi. Chez Apple, l'espace iCloud et son schéma sont en production. Chez Google, l'étape E reste à faire avant toute publication sur Google Play.
6. Créer les produits CozyMoney Premium (`NOTICE.md`, section 7) et **les joindre à la première version** : chez Apple, un achat intégré n'est examiné que s'il est envoyé avec une version de l'appli.
7. Remplir les fiches (sections 3 à 6 ci-dessous), puis envoyer.

## 3. Google Play : les étapes propres à Google

**Test fermé obligatoire.** Si votre compte développeur est un compte personnel créé après le 13 novembre 2023, Google exige un test fermé avec **au moins 12 testeurs inscrits pendant 14 jours d'affilée** avant d'autoriser la publication.
- Trouvez 14 ou 15 personnes (famille, collègues, étudiants) : si un testeur se désinscrit et que vous passez sous 12, le compteur repart.
- Demandez-leur d'ouvrir l'appli plusieurs fois pendant les 14 jours.
- Ne changez pas de version pendant le test, sauf bogue grave.
- Au moment de demander la production, Google pose des questions sur le test : notez les retours reçus et ce que vous avez corrigé.

**Formulaires de Play Console (Contenu de l'application)**

| Formulaire | Réponse |
|---|---|
| Règles de confidentialité | https://simojelloun.github.io/floussi/confidentialite.html |
| Accès à l'application | « Toutes les fonctionnalités sont disponibles sans accès spécial » |
| Annonces | Non, l'appli ne contient pas d'annonces |
| Classification du contenu | Questionnaire : catégorie « Utilitaire, productivité… » ; « Non » à toutes les questions (violence, jeux d'argent, etc.) |
| Public cible | **18 ans et plus** uniquement (évite les règles « Familles ») |
| Sécurité des données | « Non » à « Votre appli collecte-t-elle ou partage-t-elle des données utilisateur ? ». Les achats sont traités par Google Play, pas par vous. La synchronisation écrit dans le Google Drive de l'utilisateur, à sa demande, et vous n'y avez pas accès : relisez quand même la définition de « collecte » du formulaire au moment de répondre. |
| Fonctionnalités financières | « Mon appli ne propose aucune fonctionnalité financière » : CozyMoney ne prête pas, ne détient pas d'argent, ne fait pas de paiement, ne conseille pas de placement. C'est un carnet de suivi. |
| Applications gouvernementales, santé, actualités | Non |
| Catégorie | Finance |
| Captures d'écran | Téléphone, 1080 × 1920 pixels : `node outils/captures-stores.mjs` les crée (dossier `captures-stores/google-play`) |
| Image de présentation | 1024 × 500 pixels, obligatoire : à créer, elle n'existe pas encore |

## 4. App Store : les étapes propres à Apple

| Champ d'App Store Connect | Réponse |
|---|---|
| Catégorie | Finance (secondaire : Productivité) |
| URL de la politique de confidentialité | https://simojelloun.github.io/floussi/confidentialite.html |
| URL d'assistance | https://simojelloun.github.io/floussi/support.html |
| Confidentialité de l'app | « Aucune donnée collectée » : la synchronisation utilise la base iCloud privée de l'utilisateur, à laquelle vous n'avez pas accès, et la demande de cours des devises ne contient aucune donnée de l'utilisateur |
| Classification par âge | « Non » ou « Aucun » partout → 4+ |
| Droits sur le contenu | Ne contient pas de contenu tiers |
| Chiffrement (conformité à l'exportation) | Aucun chiffrement propre (déjà déclaré dans l'appli) |
| Connexion requise pour la vérification | Décocher : aucun compte |
| Contrat de licence | Laisser le contrat standard d'Apple |
| Captures d'écran | iPhone 6,3 pouces, **obligatoire** : 1206 × 2622 pixels (dossier `captures-stores/app-store-6-3`) ; iPhone 6,9 pouces, facultatif : 1320 × 2868 pixels (dossier `captures-stores/app-store`). 7 images par langue : `node outils/captures-stores.mjs` les crée. Version iPad : **obligatoires aussi**, iPad 13 pouces, 2752 × 2064 pixels (dossier `captures-stores/app-store-ipad-13`) |
| Capture pour chaque achat intégré | Une capture de l'écran CozyMoney Premium |

**Notes pour l'équipe de vérification (à coller en anglais dans « App Review Information › Notes »)**

```
CozyMoney is a personal expense tracker. Data stays on the device: there is no account, no server of ours, no ads, no analytics. No login is needed. Two exceptions: Premium users can turn on sync, off by default, through their own private iCloud database (CloudKit), to which we have no access; and the app downloads exchange rates once a day from frankfurter.dev, limited to two official sources that allow reuse with attribution, both credited in Settings › Currencies and rates: ECB statistics and nbp.pl, shown with the date of the data and a note that they are converted by the app (the request contains no user data).

HOW TO TEST
- On first launch the app opens in "Exemple" (demo) mode with sample data, so every screen has content, and a short tutorial starts: tap "Passer" (Skip) to close it (it can be replayed from Settings). Tap "Commencer avec mes comptes" on the Home banner, then enter a currency and two balances (they can be left empty) to start with your own data.
- Language: gear icon (top right) > Apparence > Langue: French, English, Spanish, Arabic.

WHAT THE APP DOES NOT DO
- It does not connect to any bank and does not move, hold or lend money.
- "Prêts" (Loans) and "Daret" (a savings circle among family and friends) are only notebooks where the user records amounts lent, borrowed or contributed. No money is transferred by the app and no credit is offered.
- "Zakat" is a simple calculator based on amounts the user types in.

IN-APP PURCHASES
- "CozyMoney Premium" unlocks advanced tools: floussi_pro_annuel (auto-renewable, 1 year, with a 1-month free trial) and floussi_pro_a_vie (non-consumable, lifetime).
- Paywall: Settings > CozyMoney Premium. It shows price, period, auto-renewal terms, "Restaurer mes achats" (Restore purchases), Terms of Use (Apple standard EULA) and Privacy Policy links.
- The free version stays fully usable (unlimited transactions, 3 accounts, 2 currencies, 3 budgets plus the all-spending budget, 1 daret, 1 custom report).

SYNC (NEW IN 1.1, PREMIUM, OPTIONAL)
- Settings > Synchronisation > "Activer la synchronisation", on each device signed in to the same iCloud account. Off by default. The online copy can be deleted from the same screen.

FORECASTS (NEW IN 1.1, PREMIUM)
- The "AI" forecast is a statistical model built into the app. It runs entirely on the device: no third-party AI service, no network request, no data sent. It needs about 45 days and 20 expenses of history. It is an estimate, not financial advice.

PERMISSIONS
- Notifications: optional reminders before due dates. The app works the same if refused.
- Camera / Photos: only to read a receipt (new expense > "Ticket" button; text recognition runs on the device with Apple Vision, nothing is sent) and to attach its photo to the transaction.
- Face ID: optional app lock (Settings > Verrouillage).
- Microphone / Speech recognition: Premium feature, only while the user dictates a transaction (new transaction > "Dire ou écrire" > microphone button). On-device recognition is required (requiresOnDeviceRecognition or SpeechAnalyzer): no audio is recorded or sent.
- Siri / Shortcuts (App Intents, iOS 16+): "Add an expense in CozyMoney". Siri asks "Which expense?", then the app opens with the new transaction form filled in from the answer (Premium; the free version shows the Premium screen). Nothing is saved until the user taps Save. The app receives only the text from Siri.
- Bank notifications (Premium, iOS 27+): the app does not and cannot read other apps' notifications. The user may create a "Notification" automation in Apple's Shortcuts app, choose one app, and pass its text to our App Intent "Suggest an expense from my bank". The text is stored and parsed on the device, never sent, and erased once the suggestion is saved or ignored. Nothing is recorded until the user taps Save. Set up in Settings > "Paiements de ma banque".
```

## 5. Textes de la fiche — français

**Nom** (30 caractères max) : `CozyMoney : budget, dépenses`

**Sous-titre (Apple, 30 caractères max)** : `Dépenses, budgets, épargne`

**Description courte (Google, 80 caractères max)** : `Suivez dépenses, budgets et prêts entre proches. Vos données restent chez vous.`

**Mots-clés (Apple, 100 caractères max)** : `budget,dépenses,comptes,épargne,dirham,euro,daret,zakat,prêt,finances,carnet,argent,revenus`

**Description**

```
CozyMoney est un carnet de comptes simple et complet pour suivre votre argent au quotidien, en dirhams, en euros ou dans la devise de votre choix.

VOS DONNÉES RESTENT SUR VOTRE TÉLÉPHONE
Pas de compte à créer, pas de publicité, pas de connexion à votre banque. CozyMoney fonctionne sans Internet : seuls les cours des devises se mettent à jour en ligne, sans envoyer vos données. Vous pouvez le verrouiller par code ou par reconnaissance du visage, et cacher les montants d'un geste.

SUIVEZ TOUT, SIMPLEMENT
• Prêt en un instant : votre devise, ce que vous avez aujourd'hui, et c'est parti
• Un court tutoriel pour découvrir l'appli, à passer si vous préférez
• Dépenses, revenus et virements en quelques secondes, avec calculette
• Vos catégories les plus utilisées en un toucher, et une catégorie proposée d'après vos opérations passées
• Plusieurs comptes et plusieurs devises, cours mis à jour automatiquement
• Catégories et sous-catégories à votre façon, vos favorites en haut de la liste
• Opérations récurrentes : loyer, salaire, abonnements
• Dépenses prévisionnelles : notez-les à l'avance, marquez-les payées le moment venu
• Rappels en notification avant les échéances
• Widgets : solde, budget du mois et prochaines échéances sur l'écran d'accueil et l'écran verrouillé
• Siri : « Ajoute une dépense dans CozyMoney », dictez-la, vérifiez, enregistrez (Premium)
• Votre banque vous prévient d'un paiement ? La dépense vous est proposée, à vérifier (iOS 27, Premium)
• Import et export CSV, avec reprise de vos comptes depuis une autre appli

COMPRENEZ OÙ PART VOTRE ARGENT
• Statistiques par catégorie avec pourcentages, pour une, plusieurs ou toutes vos catégories, et toutes les opérations d'une catégorie en un geste
• Votre rapport personnalisé : période, catégories et comptes de votre choix, rouvert en un appui
• Graphiques à lire au doigt : glissez pour voir la date et le montant
• Budgets par catégorie ou pour toutes vos dépenses, avec ce qu'il vous reste ce mois dès l'Accueil et une alerte avant dépassement
• Objectifs d'épargne
• Votre année en résumé, avec ou sans vos prêts, en une image à partager
• Sauvegarde et restauration en un fichier

PENSÉ POUR LA VIE DE TOUS LES JOURS
• Prêts et emprunts entre proches : notez qui doit quoi
• Daret : suivez les tours et les cotisations de votre groupe
• Zakat : une aide au calcul à partir de vos montants
• Français, anglais, espagnol et arabe

COZYMONEY PREMIUM (FACULTATIF)
CozyMoney est gratuit. CozyMoney Premium ajoute la synchronisation entre vos appareils, les statistiques avancées (dont la courbe de vos économies et pertes mois par mois), l'analyse détaillée, les bilans imprimables, les prévisions de solde par IA (calculées sur votre appareil, sans envoyer vos données), le résumé du mois en quelques phrases, les réponses à vos questions sur vos dépenses, la saisie en une phrase (« 45 dirhams de taxi hier », dite ou écrite), les comptes, devises, budgets, darets et rapports illimités, la répartition d'une dépense, les étiquettes, la lecture des tickets (montant, date et commerçant remplis depuis la photo, sur votre appareil) et la personnalisation (couleurs, styles Verre liquide, Majorelle et Ramadan). Abonnement annuel renouvelé automatiquement, ou achat unique à vie. Le paiement est débité sur votre compte à la confirmation de l'achat. L'abonnement se renouvelle automatiquement sauf résiliation au moins 24 heures avant la fin de la période. Vous le gérez et le résiliez dans les réglages de votre compte.

CozyMoney est un outil de suivi personnel. Ce n'est ni une banque, ni un service de prêt, ni un conseil financier : l'appli ne détient pas d'argent et ne fait aucun paiement.

Conditions d'utilisation : https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Confidentialité : https://simojelloun.github.io/floussi/confidentialite.html
```

Sur Google Play, remplacez la ligne « Conditions d'utilisation » par : `https://simojelloun.github.io/floussi/conditions.html`, et retirez les lignes « Siri » et « Votre banque » ainsi que « et l'écran verrouillé » / « and Lock Screen » de la ligne des widgets (iPhone seulement).

## 6. Textes de la fiche — anglais

**Name** : `CozyMoney: Budget & Expenses`

**Subtitle (30)** : `Expenses, budgets, savings`

**Short description (80)** : `Track expenses, budgets and loans among friends. Your data stays on your phone.`

**Keywords (100)** : `budget,expense,tracker,money,savings,dirham,euro,daret,zakat,loan,finance,income,ledger`

**Description**

```
CozyMoney is a simple yet complete account book to follow your money day to day, in dirhams, euros or any currency you choose.

YOUR DATA STAYS ON YOUR PHONE
No account to create, no ads, no bank connection. CozyMoney works offline: only exchange rates are updated online, without sending your data. You can lock it with a passcode or face recognition, and hide the amounts with one tap.

TRACK EVERYTHING, SIMPLY
• Ready in moments: your currency, what you have today, and off you go
• A short tutorial to discover the app, which you can skip
• Expenses, income and transfers in seconds, with a calculator
• Your most used categories one tap away, and a category suggested from your past transactions
• Several accounts and currencies, with rates updated automatically
• Categories and subcategories your way, with your favorites at the top
• Recurring items: rent, salary, subscriptions
• Planned expenses: note them ahead, mark them paid when the time comes
• Reminder notifications before due dates
• Widgets: balance, monthly budget and upcoming due dates on your Home Screen and Lock Screen
• Siri: “Add an expense in CozyMoney”, dictate it, check, save (Premium)
• Your bank notifies you of a payment? The expense is suggested, ready to check (iOS 27, Premium)
• CSV import and export, including moving your accounts from another app

UNDERSTAND WHERE YOUR MONEY GOES
• Statistics by category with percentages, for one, several or all of your categories, and every transaction of a category in one tap
• Your own custom report: the period, categories and accounts you choose, reopened in one tap
• Charts you read with a finger: slide to see the date and the amount
• Budgets by category or for all your spending, with what is left this month right on Home and a warning before you go over
• Savings goals
• Your year in review, with or without your loans, in one image to share
• Backup and restore in a single file

MADE FOR EVERYDAY LIFE
• Loans among family and friends: note who owes what
• Daret: follow the turns and contributions of your savings circle
• Zakat: a calculation aid based on your own amounts
• French, English, Spanish and Arabic

COZYMONEY PREMIUM (OPTIONAL)
CozyMoney is free. CozyMoney Premium adds sync across your devices, advanced statistics (including your month-by-month savings and losses curve), detailed analysis, printable reports, AI balance forecasts (computed on your device, without sending your data), your month summed up in a few sentences, answers to questions about your spending, one-sentence entry (“45 dirhams taxi yesterday”, spoken or typed), unlimited accounts, currencies, budgets, darets and reports, split expenses, tags, receipt reading (amount, date and shop filled in from the photo, on your device) and personalization (colors, Liquid glass, Majorelle and Ramadan styles). Auto-renewing annual subscription, or one-time lifetime purchase. Payment is charged to your account at confirmation of purchase. The subscription renews automatically unless cancelled at least 24 hours before the end of the period. You manage and cancel it in your account settings.

CozyMoney is a personal tracking tool. It is not a bank, a lending service or financial advice: the app holds no money and makes no payments.

Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy: https://simojelloun.github.io/floussi/confidentialite.html
```

## 6 bis. Version 1.1

**Nouveautés de cette version (français)**

```
• Synchronisation entre vos appareils (CozyMoney Premium) : retrouvez les mêmes comptes sur vos appareils Apple connectés au même compte iCloud. Désactivée par défaut : Réglages › Synchronisation.
• Saisie en une phrase, écrite ou dictée, et lecture des tickets : le montant, la date et le commerçant se remplissent depuis la photo (CozyMoney Premium).
• Siri : dites « Ajoute une dépense dans CozyMoney », dictez-la, vérifiez, enregistrez (CozyMoney Premium, iOS 16 et plus).
• Paiements de ma banque : une notification de votre banque peut devenir une dépense proposée, à vérifier (CozyMoney Premium, iOS 27, à régler une fois).
• Rapports : composez votre rapport personnalisé et rouvrez-le en un appui.
• Accueil et saisie simplifiés, graphiques à lire au doigt, Stats pour une ou plusieurs catégories.
• Résumé du mois et réponses à vos questions sur vos dépenses (CozyMoney Premium).
• Un budget pour toutes les dépenses du mois.
• Stats : la courbe de vos économies et de vos pertes, mois par mois (CozyMoney Premium), et la dernière période choisie reste affichée.
• Prévisions plus justes (CozyMoney Premium) : une IA intégrée à l'appli apprend vos habitudes de dépenses et estime votre solde à venir. Tout se passe sur votre appareil, rien n'est envoyé.
• Sur iPad : une vraie version plein écran, avec les onglets sur le côté et deux colonnes en paysage.
• Nouveaux widgets : budget du mois, prochaines échéances et objectif d'épargne sur l'écran d'accueil, et widgets pour l'écran verrouillé (iOS 16 et plus).
• Un guide au premier lancement, à revoir quand vous voulez depuis les Réglages.
• Rappels : au premier lancement, l'appli propose de vous prévenir avant vos échéances.
• Import : reprenez vos comptes, soldes et catégories depuis une autre appli (fichier CSV).
• Corrections et améliorations, grâce à vos retours.
```

**What's New (anglais)**

```
• Sync across your devices (CozyMoney Premium): find the same accounts on your Apple devices signed in to the same iCloud account. Off by default: Settings › Sync.
• One-sentence entry, typed or dictated, and receipt reading: amount, date and shop are filled in from the photo (CozyMoney Premium).
• Siri: say “Add an expense in CozyMoney”, dictate it, check, save (CozyMoney Premium, iOS 16 and later).
• Payments from my bank: a notification from your bank can become a suggested expense, ready to check (CozyMoney Premium, iOS 27, one-time setup).
• Reports: build your own custom report and reopen it in one tap.
• Simpler Home and entry, charts you read with a finger, Stats for one or several categories.
• Monthly summary and answers to your questions about your spending (CozyMoney Premium).
• One budget for all of the month's spending.
• Stats: your savings and losses curve, month by month (CozyMoney Premium), and the last period you chose stays.
• Smarter forecasts (CozyMoney Premium): AI built into the app learns your spending habits and estimates your upcoming balance. Everything happens on your device, nothing is sent.
• On iPad: a true full-screen version, with tabs on the side and two columns in landscape.
• New widgets: monthly budget, upcoming due dates and savings goal on the Home Screen, plus Lock Screen widgets (iOS 16 and later).
• A guided tour on first launch, which you can replay from Settings.
• Reminders: on first launch, the app offers to notify you before due dates.
• Import: bring your accounts, balances and categories from another app (CSV file).
• Fixes and improvements, thanks to your feedback.
```

Complétez la dernière ligne avec les corrections réellement incluses.

**Ordre à suivre**

0. Sur le Mac, avant de construire : `npm run widget-ios` une fois (la cible du widget passe en iOS 16, et la commande Siri est ajoutée), puis `npm run avec-ipad` et `npm run avec-synchro`.
1. Essai réussi entre deux appareils avec une version TestFlight (`NOTICE.md`, section 7 ter, C), corrections retenues intégrées, version 1.0 validée par Apple.
2. Envoi de la build 1.1, puis de la fiche (descriptions, nouveautés, notes de vérification). Choisir la **publication manuelle**.
3. Quand Apple a accepté la 1.1, et juste avant de la publier : mettre en ligne la politique de confidentialité, les conditions, la page d'aide et les textes de cette branche, avec leur date du jour, et changer `VERSION` dans `sw.js`. Ces pages ne doivent pas annoncer la synchronisation plus tôt.

App Store only, from the version that includes “Payments from my bank”, add below “Siri”: `• Your bank notifies you of a payment? The expense is suggested, ready to check (iOS 27, Premium)`

## 7. Pièges à éviter dans les fiches

- À chaque changement visible de l'appli : relire les descriptions ci-dessus et refaire les captures (`node outils/captures-stores.mjs`).
- Ne citez jamais l'autre magasin ni l'autre système (« aussi sur Android », « disponible sur iPhone ») dans une fiche, une capture ou une vidéo.
- N'écrivez nulle part que la version web est gratuite ou que Premium peut s'obtenir ailleurs.
- Pas de prix dans les captures d'écran ni dans le nom : les prix changent selon les pays.
- Pas de « n° 1 », « la meilleure appli », « gratuit » dans le nom ou le sous-titre.
- Chaque capture porte un titre court (objet `TITRES` de `outils/captures-stores.mjs`) : sans prix, sans « gratuit » et sans promesse que l'écran ne montre pas.
- Les captures doivent montrer la vraie appli. Utilisez le mode Exemple, sans données personnelles.
- Sur Google Play, n'utilisez pas de cadre d'iPhone autour des captures ; sur l'App Store, pas de cadre de téléphone Android.
- Les vidéos promotionnelles existantes montrent toutes les fonctions comme disponibles : c'est la version Premium. Si vous les utilisez sur une fiche, ajoutez la mention « Certaines fonctions nécessitent CozyMoney Premium ».
- Répondez vite si Apple ou Google pose une question (messagerie de la console) : un refus n'est pas définitif, on corrige et on renvoie.

## 8. Si l'appli est refusée

Envoyez-moi le message exact du magasin (numéro de règle compris). Les refus les plus probables pour CozyMoney et leur réponse :

| Message | Réponse |
|---|---|
| Apple 2.1 : achat intégré introuvable | Les produits n'étaient pas joints à la version, ou l'accord « Applications payantes » n'est pas signé |
| Apple 3.1.2 : informations d'abonnement manquantes | Ajouter les liens Conditions et Confidentialité dans la description de la fiche (section 5) |
| Apple 4.2 : fonctionnalité minimale | Répondre en listant : hors connexion, Face ID, Fichiers, achats natifs, sauvegarde |
| Apple 5.1.1 : explication d'autorisation insuffisante | Préciser le texte dans `mobile/scripts/configurer-natif.mjs` |
| Google : prêts personnels | Expliquer que l'écran « Prêts » est un carnet entre proches, sans offre de crédit (déjà dit dans la description) |
| Google : test fermé insuffisant | Relancer 14 jours avec des testeurs réellement actifs |
