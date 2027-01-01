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
5. **Synchronisation : pas dans la version 1.0.** Son module n'est pas installé, donc l'appli n'en parle nulle part. Pour l'ajouter dans une mise à jour, voir `NOTICE.md`, section 7 ter.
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
| Sécurité des données | « Non » à « Votre appli collecte-t-elle ou partage-t-elle des données utilisateur ? ». Les achats sont traités par Google Play, pas par vous. La demande de cours des devises ne contient aucune donnée de l'utilisateur. |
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
| Confidentialité de l'app | « Aucune donnée collectée » : tout reste sur l'appareil, et la demande de cours des devises ne contient aucune donnée de l'utilisateur |
| Classification par âge | « Non » ou « Aucun » partout → 4+ |
| Droits sur le contenu | Ne contient pas de contenu tiers |
| Chiffrement (conformité à l'exportation) | Aucun chiffrement propre (déjà déclaré dans l'appli) |
| Connexion requise pour la vérification | Décocher : aucun compte |
| Contrat de licence | Laisser le contrat standard d'Apple |
| Captures d'écran | iPhone 6,3 pouces, **obligatoire** : 1206 × 2622 pixels (dossier `captures-stores/app-store-6-3`) ; iPhone 6,9 pouces, facultatif : 1320 × 2868 pixels (dossier `captures-stores/app-store`). 7 images par langue : `node outils/captures-stores.mjs` les crée. Version iPad : **obligatoires aussi**, iPad 13 pouces, 2752 × 2064 pixels (dossier `captures-stores/app-store-ipad-13`) |
| Capture pour chaque achat intégré | Une capture de l'écran CozyMoney Premium |

**Notes pour l'équipe de vérification (à coller en anglais dans « App Review Information › Notes »)**

```
CozyMoney is a personal expense tracker. Data stays on the device: there is no account, no server of ours, no ads, no analytics. No login is needed. One exception: the app downloads exchange rates once a day from frankfurter.dev, limited to two official sources that allow reuse with attribution, both credited in Settings › Currencies and rates: ECB statistics and nbp.pl, shown with the date of the data and a note that they are converted by the app (the request contains no user data).

HOW TO TEST
- On first launch the app opens in "Exemple" (demo) mode with sample data, so every screen has content, and a short tutorial starts: tap "Passer" (Skip) to close it (it can be replayed from Settings). Tap "Commencer avec mes comptes" on the Home banner, then enter a currency and two balances (they can be left empty) to start with your own data.
- Language: gear icon (top right) > Apparence > Langue: French, English, Spanish, Arabic.

WHAT THE APP DOES NOT DO
- It does not connect to any bank and does not move, hold or lend money.
- "Prêts" (Loans) and "Daret" (a savings circle among family and friends) are only notebooks where the user records amounts lent, borrowed or contributed. No money is transferred by the app and no credit is offered.
- "Zakat" is a simple calculator based on amounts the user types in.
- The Premium forecast uses a small machine-learning model written in the app and running entirely on the device. No third-party AI service is used and no data is sent. It is an estimate of the user's own balance, not financial advice.

IN-APP PURCHASES
- "CozyMoney Premium" unlocks advanced tools: floussi_pro_annuel (auto-renewable, 1 year, with a 1-month free trial) and floussi_pro_a_vie (non-consumable, lifetime).
- Paywall: Settings > CozyMoney Premium. It shows price, period, auto-renewal terms, "Restaurer mes achats" (Restore purchases), Terms of Use (Apple standard EULA) and Privacy Policy links.
- The free version stays fully usable (unlimited transactions, 3 accounts, 2 currencies, 3 budgets plus the all-spending budget, 1 daret, 1 custom report).

PERMISSIONS
- Camera / Photos: only to read a receipt (new expense > "Ticket" button; text recognition runs on the device with Apple Vision, nothing is sent) and to attach its photo to the transaction.
- Face ID: optional app lock (Settings > Verrouillage).
- Microphone / Speech recognition: Premium feature, only while the user dictates a transaction (new transaction > "Dire ou écrire" > microphone button). On-device recognition is required (requiresOnDeviceRecognition or SpeechAnalyzer): no audio is recorded or sent. If the device does not support it for the language, the button is not shown.
- Siri / Shortcuts (App Intents, iOS 16+): "Add an expense in CozyMoney". Siri asks "Which expense?", then the app opens with the new transaction form filled in from the answer (Premium; the free version shows the Premium screen). Nothing is saved until the user taps Save. The app receives only the text from Siri, and no SiriKit entitlement is used.
- Bank notifications (Premium, iOS 27+): the app does not and cannot read other apps' notifications. The user may create a "Notification" automation in Apple's Shortcuts app, choose one app, and pass its text to our App Intent "Suggest an expense from my bank". The text is stored on the device, parsed on the device, never sent, and erased once the suggestion is saved or ignored. Nothing is recorded until the user taps Save. Set up in Settings > "Paiements de ma banque".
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
• Widget : votre solde sur l'écran d'accueil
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
CozyMoney est gratuit. CozyMoney Premium ajoute les statistiques avancées (dont la courbe de vos économies et pertes mois par mois), l'analyse détaillée, les bilans imprimables, les prévisions de solde par IA (calculées sur votre appareil, sans envoyer vos données), le résumé du mois en quelques phrases, les réponses à vos questions sur vos dépenses, la saisie en une phrase (« 45 dirhams de taxi hier », dite ou écrite), les comptes, devises, budgets, darets et rapports illimités, la répartition d'une dépense, les étiquettes, la lecture des tickets (montant, date et commerçant remplis depuis la photo, sur votre appareil) et la personnalisation (couleurs, styles Verre liquide, Majorelle et Ramadan). Abonnement annuel renouvelé automatiquement, ou achat unique à vie. Le paiement est débité sur votre compte à la confirmation de l'achat. L'abonnement se renouvelle automatiquement sauf résiliation au moins 24 heures avant la fin de la période. Vous le gérez et le résiliez dans les réglages de votre compte.

CozyMoney est un outil de suivi personnel. Ce n'est ni une banque, ni un service de prêt, ni un conseil financier : l'appli ne détient pas d'argent et ne fait aucun paiement.

Conditions d'utilisation : https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Confidentialité : https://simojelloun.github.io/floussi/confidentialite.html
```

À partir de la version qui contient la commande Siri, sur l'App Store seulement (jamais sur Google Play), ajoutez sous « Widget » : `• Siri : « Ajoute une dépense dans CozyMoney », dictez-la, vérifiez, enregistrez (Premium)`

À partir de la version qui contient « Paiements de ma banque », sur l'App Store seulement, ajoutez sous « Siri » : `• Votre banque vous prévient d'un paiement ? La dépense vous est proposée, à vérifier (iOS 27, Premium)`

Sur Google Play, remplacez la ligne « Conditions d'utilisation » par : `https://simojelloun.github.io/floussi/conditions.html`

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
• Widget: your balance on the home screen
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
CozyMoney is free. CozyMoney Premium adds advanced statistics (including your month-by-month savings and losses curve), detailed analysis, printable reports, AI balance forecasts (computed on your device, without sending your data), your month summed up in a few sentences, answers to questions about your spending, one-sentence entry (“45 dirhams taxi yesterday”, spoken or typed), unlimited accounts, currencies, budgets, darets and reports, split expenses, tags, receipt reading (amount, date and shop filled in from the photo, on your device) and personalization (colors, Liquid glass, Majorelle and Ramadan styles). Auto-renewing annual subscription, or one-time lifetime purchase. Payment is charged to your account at confirmation of purchase. The subscription renews automatically unless cancelled at least 24 hours before the end of the period. You manage and cancel it in your account settings.

CozyMoney is a personal tracking tool. It is not a bank, a lending service or financial advice: the app holds no money and makes no payments.

Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy: https://simojelloun.github.io/floussi/confidentialite.html
```

App Store only, from the version that includes the Siri command, add below “Widget”: `• Siri: “Add an expense in CozyMoney”, dictate it, check, save (Premium)`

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
