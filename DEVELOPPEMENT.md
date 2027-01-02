# CozyMoney — guide de développement

Ce guide explique comment le code est organisé et comment ajouter une fonctionnalité sans rien casser.
L'appli reste **sans serveur et sans compilation** : les fichiers sont servis tels quels (GitHub Pages).

## 1. Organisation des fichiers

```
index.html            squelette de la page + liste des fichiers chargés (dans l'ordre)
css/app.css           tous les styles
css/polices.css       polices intégrées (dossier fonts/)
js/                   le code, découpé par thème (voir tableau)
sw.js                 fonctionnement hors connexion
confidentialite.html  politique de confidentialité
manifest.webmanifest  installation sur l'écran d'accueil
tests/                tests automatiques (navigateur)
outils/               vérifications et petit serveur local
mobile/               version installable Android / iPhone (Capacitor), voir mobile/NOTICE.md
.github/workflows/    tests et mise en ligne automatiques sur GitHub
```

Les fichiers `js/` sont chargés **dans l'ordre de `index.html`** et partagent les mêmes noms (pas de modules) :

| Fichier | Contenu |
|---|---|
| `traductions.js` | textes anglais, espagnol et arabe, indexés par le texte français (données) |
| `langues.js` | langue choisie, fonction `L("texte")` |
| `utilitaires.js` | dates, montants, petites fonctions communes |
| `preferences.js` | réglages de l'appareil (`P`, clé `carnet-prefs`) : thème, langue, couleurs |
| `icones.js` | icônes au trait des catégories (données) |
| `devises-categories.js` | couleurs et groupes d'icônes |
| `pro.js` | abonnement CozyMoney Premium (achat dans l'appli installée ; sur le web, version gratuite, Premium seulement avec le code d'accès personnel dont l'empreinte est `WEB_KEY`) |
| `donnees.js` | **structure des données `S`, migration, enregistrement** (localStorage, IndexedDB, fichier natif) |
| `calculs.js` | soldes, flux, budgets, prêts |
| `recurrentes.js` | échéances, payée / impayée |
| `vues.js` | écrans : Accueil, Opérations, Calendrier, Comptes, Budgets, Prêts, Statistiques, Bilan, Réglages… |
| `rendu.js` | affichage de l'écran courant, titres, focus |
| `calendrier.js` | calendrier de choix de date |
| `verrouillage.js` | code et Face ID |
| `habitudes.js` | l'IA des prévisions, sur l'appareil : opérations régulières reconnues, dépenses du quotidien (cinq modèles mis en concurrence sur le passé), fourchette |
| `previsions.js` | solde prévisionnel : ce qui est déjà prévu (`forecast`), plus les habitudes (`smartForecast`) |
| `listes.js` | listes déroulantes de l'appli et annonces vocales |
| `saisie.js` | fenêtres de saisie (opération, compte, catégorie, prêt, budget…) |
| `import-csv.js` | import de relevés |
| `money-pro.js` | import de l'export CSV de Money Pro, reconnu à la forme de ses colonnes (les titres changent avec la langue) ; sens et solde de départ déduits du type et du solde |
| `propositions.js` | catégorie proposée d'après les libellés déjà saisis (saisie et import) |
| `ticket.js` | remplir une dépense depuis la photo d'un ticket : lecture sur l'appareil (Vision sur iPhone par `mobile/plugins/floussi-ticket`, sinon Tesseract dans `js/lecteur/`, chargé au premier ticket), recherche du total, de la date et du commerçant (`ticketParse`), préremplissage |
| `dictee.js` | opération saisie en une phrase, écrite ou dictée (« 45 dirhams de taxi hier ») : montant, devise, date, compte, catégorie et note, en 4 langues mélangées ; micro seulement si le téléphone reconnaît la voix lui-même (`useOnDeviceRecognition` obligatoire, ne jamais l'enlever). Une phrase mal comprise : l'ajouter à `tests/dictee.spec.js`, puis corriger les listes de mots |
| `banque.js` | dépense proposée depuis une notification de la banque (iPhone, iOS 27, Premium) : une automatisation de Raccourcis range le texte (`mobile/natif/ios/Siri/NoterBanque.swift`), `bankParse` y cherche montant, commerçant et date, l'Accueil la propose. Une notification mal comprise : l'ajouter à `tests/banque.spec.js`, puis corriger les listes de mots |
| `sauvegarde.js` | sauvegarde, restauration, export |
| `zoom.js` | zoom des graphiques |
| `plein-ecran.js` | graphiques en plein écran |
| `lecture.js` | lire un graphique au doigt : glisser sur une courbe ou des barres affiche la date ou le mois et les montants. Un nouveau graphique se déclare avec `rdOn("clé", {…})` dans sa balise (voir l'en-tête du fichier) |
| `questions.js` | questions en une phrase (« combien en restaurants depuis le Ramadan ? ») : mots, périodes, catégories, comptes et libellés reconnus par des règles en 4 langues (`qParse`), puis calcul (`qAnswer`). Un mot incompris est toujours signalé. Ajouter une tournure = compléter les listes, puis un cas dans `tests/questions.spec.js` |
| `rapports.js` | onglet Rapports : rapports personnalisés (`S.meta.reports`), qui gardent des réglages et se recalculent à chaque ouverture ; 1 gratuit (`FREE.rep`), illimités avec Premium |
| `resume.js` | écran « Résumé et questions » : le mois en phrases et où économiser (`monthSummary`), carte de l'Accueil en début de mois (`eomRead`) ; Premium, réglé par `ASK_PRO` |
| `routes.js` | table des écrans (`#accueil` → `vAccueil`) |
| `evenements.js` | clics, saisies, clavier (`data-act="…"`) |
| `gestes.js` | balayer pour supprimer, glisser pour trier |
| `widget.js` | widget de l'écran d'accueil (appli installée) : résumé du solde, ouverture par floussi://depense ; reçoit aussi la phrase donnée à Siri (`floussi://depense?n=…&dit=…`, code natif dans `mobile/natif/ios/Siri`, voir `mobile/WIDGET.md`) |
| `synchro.js` | synchronisation entre appareils (Premium, appli installée) : découpage en fiches, fusion, pierres tombales ; le transport est dans `mobile/plugins/floussi-sync` |
| `cours.js` | cours des devises vérifiés une fois par jour (Frankfurter, limité à deux sources réutilisables : BCE et NBP, à citer), réglage, cours fixés à la main (`c.fix`) |
| `tutoriel.js` | tutoriel du premier lancement (étapes posées sur la vraie page), à revoir depuis Réglages ; une étape = un élément de `tutoSteps()` ; seuls « Passer » et « Terminer » le ferment. Les tests démarrent avec `tuto: 1` (déjà vu) |
| `demarrage.js` | lancement de l'appli |

## 2. Les règles d'or

1. **Ne jamais changer l'emplacement des données** : `localStorage` `carnet-comptes-v1` et `carnet-prefs`, base IndexedDB `flousi`, fichier natif `floussi/donnees.json`, réglages natifs `floussi/prefs.json` (dossier privé « LIBRARY », jamais dans Fichiers). Sinon les données des utilisateurs ne sont plus retrouvées. (Vérifié par `npm test`.)
   L'appli s'appelle **CozyMoney** depuis décembre 2026 (avant : Floussi, puis MoneyOasis). Seuls les textes visibles ont changé : dossiers privés, identifiants des achats (`floussi_pro…`), identifiant de l'appli, adresse `floussi://`, module `FloussiSync` et adresse du site gardent l'ancien nom. Ne pas les renommer.
2. **Ajouter des champs aux données, ne jamais en retirer ni en renommer.** Toute nouvelle donnée doit avoir une valeur par défaut dans `migrate()` (`js/donnees.js`), pour que les anciennes sauvegardes s'ouvrent.
3. **Tout texte visible s'écrit `L("texte en français")`** et reçoit sa traduction anglaise, espagnole et arabe dans `js/traductions.js`. (Vérifié par `npm test`.) Une phrase qui contient un nom ou un nombre s'écrit d'un seul bloc avec `Lf("Supprimer la catégorie « {n} » ?", {n: nom})` : ne pas coller des morceaux de phrase, l'ordre des mots change d'une langue à l'autre.
4. **Un nouveau fichier `js/` s'ajoute dans `index.html` ET dans `FILES` de `sw.js`.** Le code exécuté au chargement d'un fichier ne doit utiliser que ce qui est défini avant lui. (Vérifié par `npm test`.)
5. **Toute action passe par `data-act="…"`** et se traite dans `js/evenements.js` : pas de `onclick` dans le HTML.
6. **Accessibilité** : chaque bouton a un texte ou un `aria-label`, chaque geste a un équivalent par bouton, les messages importants passent par `announce()`.
7. **Lancer `npm test` avant chaque mise en ligne.** Sur GitHub, c'est automatique, et le site n'est pas mis en ligne si un test échoue.

## 3. Ajouter une fonctionnalité, pas à pas

1. Repérer le fichier concerné dans le tableau ci-dessus (un nouvel écran : une fonction `vMonEcran()` dans `vues.js`, puis une ligne dans `routes.js` et dans `TITLES`).
2. Écrire le code et les styles (`css/app.css`).
3. Ajouter les textes dans `js/traductions.js`.
4. Si de nouvelles données sont enregistrées : valeur par défaut dans `migrate()`.
   Grand écran (iPad) : `cols(gauche, droite)` partage l'écran en deux colonnes dès 980 px de large et s'efface sur téléphone ; les règles sont à la fin de `css/app.css`, les mêmes seuils servent à `isBig()`. `tests/ipad.spec.js` vérifie que rien ne déborde.
5. Ajouter un test dans `tests/` (copier un test existant).
   Une nouvelle liste dans `S.meta` s'ajoute aussi à `SY_ARR` (`js/synchro.js`), avec un identifiant par élément : sinon elle est synchronisée d'un bloc et deux ajouts simultanés s'écrasent.
6. `npm test`, puis envoyer sur GitHub.
7. Relire, et mettre à jour dans les 4 langues si besoin : `confidentialite.html` (nouvelle donnée, connexion ou permission), le tutoriel (`js/tutoriel.js`), le guide de `support.html`, les descriptions des magasins dans `mobile/PUBLICATION.md` ; refaire les captures avec `node outils/captures-stores.mjs`.
8. Facultatif : augmenter `VERSION` dans `sw.js` pour nettoyer les anciens caches.

## 4. Tester sur son ordinateur

Une seule fois : installer [Node.js](https://nodejs.org) (version 22 ou plus), puis dans ce dossier :

```
npm install
npx playwright install chromium
```

Ensuite :

- `npm test` : toutes les vérifications (une trentaine de secondes).
- `npm run test:rapide` : seulement les vérifications sans navigateur (traductions, ordre des fichiers, emplacements des données).
- `npm run serveur` : ouvre l'appli sur http://localhost:8080 pour l'essayer.

Ce que les tests vérifient : chaque écran s'affiche sans erreur en français, anglais, espagnol et arabe ; saisie d'opérations (sous-catégories, virement entre devises, répartition, modèles, étiquettes, photo, alerte de budget) ; récurrentes payées / impayées et calendrier ; enregistrement, reprise depuis la copie de secours, sauvegarde / restauration, ouverture d'anciennes données ; version installée simulée ; recherche, statistiques, bilan.

## 5. Mise en ligne

- **GitHub** : envoyer les fichiers sur la branche `main`. Le fichier `.github/workflows/verifier-et-publier.yml` lance les tests puis met le site en ligne s'ils réussissent. À régler une fois : *Settings › Pages › Source : GitHub Actions*. L'onglet **Actions** du dépôt montre le résultat (✓ vert ou ✗ rouge, avec le détail).
- **Vérifications iPhone** (`compiler-natif.yml`, `essai-achats-ios.yml`, `essai-siri-ios.yml`) : les Mac de GitHub sont rares, une pull request n'en demande un que si elle change le code iPhone concerné (`verifier-iphone.yml`, `outils/empreinte-mac.mjs`). Le reste est essayé une fois par jour sur `main` si l'appli a changé, et un échec ouvre un ticket (onglet **Issues**). Une tâche annulée faute de Mac est relancée toute seule (`suivre-iphone.yml`). **Avant d'envoyer une version à Apple** : onglet **Actions**, lancer les trois à la main (*Run workflow*) sur `main` et attendre le vert.
- **Téléphones** : voir `mobile/NOTICE.md` (`npm run mettre-a-jour` dans `mobile/`).

## 6. Format des données (résumé)

`S = {meta, months}`. `meta` : devises, comptes, catégories, budgets, prêts, récurrences, modèles, catégories fusionnées (`merged` : `{id: ancienne, to: nouvelle}`, lu par la synchronisation). `months["AAAA-MM"].items` : opérations du mois.
Une opération : `{id, t: "dep"|"rev"|"vir"|"pret", amt (centimes), acc, cat, date, note, …}`. Une dépense prévisionnelle porte `plan: 1` : elle ne compte nulle part (`allTx()` l'exclut, `keptTx()` la garde) jusqu'à ce qu'elle soit marquée payée, ce qui retire `plan`. Une échéance récurrente payée est l'opération d'identifiant `r-<récurrence>-<date>`. Sur un compte, `pin: false` retire sa carte de l'Accueil et `ban: false` l'exclut du bandeau (`banAccs()`) ; absents, le compte est affiché et compté.
