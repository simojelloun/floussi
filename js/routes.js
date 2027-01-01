"use strict";
/* Table des écrans : nom dans l'adresse (#accueil, #operations…) -> fonction qui dessine l'écran.
   Ce fichier est chargé après tous les fichiers qui définissent des écrans. Pour ajouter un écran :
   écrire sa fonction vXxx(), puis l'ajouter ici et dans TITLES (js/vues.js). */
const VIEWS = {daret: vDaret, objectif: vObjectif, zakat: vZakat, verrouillage: vVerrouillage, rappels: vRappels, banque: vBanque, accueil: vAccueil, operations: vOperations, recurrentes: vRecurrentes, prets: vPrets, budgets: vBudgets, stats: vStats, rapports: vRapports, comptes: vComptes, reglages: vReglages, devises: vDevises, categories: vCategories, apparence: vApparence, donnees: vDonnees, transfert: vTransfert, synchro: vSynchro, bilan: vBilan, annee: vAnnee, questions: vQuestions, modeles: vModeles};
