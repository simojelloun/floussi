"use strict";
/* ================= devises ================= */
const DEF_CURS = [
  {code: "MAD", name: L("Dirham"), plural: "dirhams", sym: "DH", rate: 1},
  {code: "EUR", name: L("Euro"), plural: "euros", sym: "€", rate: 10.8},
  {code: "USD", name: L("Dollar américain"), plural: "dollars", sym: "$", rate: 9.3}
];
const curOf = c => (S && S.meta.currencies.find(x => x.code === c)) || {code: c, name: c, plural: c, sym: c, rate: 1};
/* le symbole est écrit tel quel dans les pages (fmt) : on en retire tout ce qui pourrait y être lu comme du code */
const symClean = s => String(s ?? "").replace(/[<>&"'`]/g, "").slice(0, 6);
const sym = c => symClean(curOf(c).sym);
const plural = c => L(curOf(c).plural);
const base = () => S.meta.base;
const conv = (v, from, to) => from === to ? v : Math.round(v * curOf(from).rate / curOf(to).rate);
/* Devises sans décimales (yen, franc CFA, won…) : un montant rond s'affiche sans « ,00 ». Le nombre de décimales vient du téléphone (Intl).
   Les montants restent enregistrés en centièmes pour toutes les devises. */
const CUR_DIG = {};
const curDigits = c => CUR_DIG[c] ?? (CUR_DIG[c] = (() => { try { return new Intl.NumberFormat("en", {style: "currency", currency: c}).resolvedOptions().maximumFractionDigits; } catch (e) { return 2; } })());
const NF0 = new Intl.NumberFormat(LOCALE, {minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: GRP});
const fmtN = (c, cur) => (c % 100 === 0 && curDigits(cur) === 0 ? NF0 : NF).format(c / 100);
const fmt = (c, cur) => fmtN(c, cur) + " " + sym(cur);
/* montant à glisser dans une phrase : isolé, pour que le nombre et sa devise restent ensemble en arabe */
const fmtB = (c, cur) => `<bdi class="num">${fmt(c, cur)}</bdi>`;
const say = (c, cur) => fmtN(c, cur) + " " + plural(cur);

/* ================= catégories : couleurs et icônes ================= */
const COLORS = [["#2a78d6", L("Bleu")], ["#eb6834", L("Orange")], ["#1baf7a", L("Vert d'eau")], ["#eda100", L("Jaune")], ["#e87ba4", L("Rose")],
  ["#008300", L("Vert")], ["#6250d6", L("Violet")], ["#e34948", L("Rouge")], ["#8a6a4a", L("Brun")], ["#6b7a86", L("Gris")]];
/* icônes au trait : Lucide (lucide.dev), licence ISC. L'émoji reste la clé enregistrée dans les données. */
const svgIcon = e => ICON_SVG[e] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_SVG[e]}</svg>` : "";
/* pastille d'icône : fond de la couleur de la catégorie, dessin blanc ; sur une couleur claire (jaune…), le dessin passe en foncé pour rester lisible */
const chipInk = col => { const m = /^#([0-9a-f]{6})$/i.exec(col || ""); if (!m) return "";
  const [r, g, b] = [0, 2, 4].map(i => { const v = parseInt(m[1].slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  return .2126 * r + .7152 * g + .0722 * b > .4 ? ";--ci:#2b2410" : ""; };
/* couleurs des pastilles qui ne sont pas des catégories : virement, daret, prêt, ajout */
const CHIP_COL = {"⇄": "#5b6b7f", "👪": "#6250d6", "🤝": "#1baf7a", "🐷": "#e87ba4"};
/* pastille d'un menu : icône au trait, comme les catégories (émoji seulement s'il n'a pas de dessin) */
const icChip = e => ICON_SVG[e] ? `<span class="chip ic" style="--cc:var(--accent);--ci:var(--accent-ink)" aria-hidden="true">${svgIcon(e)}</span>` : `<span class="chip emo" aria-hidden="true"><span class="e">${e}</span></span>`;
/* petite icône au trait devant le texte d'un bouton */
const btnIc = e => `<span class="bi" aria-hidden="true">${svgIcon(e)}</span>`;
/* explication d'un écran, repliée sous « Comment ça marche » pour laisser la place au contenu */
const how = html => `<details class="how"><summary>${L("Comment ça marche")}</summary><p class="hint">${html}</p></details>`;
const ICON_GROUPS = [["Courses et repas",[["🛒","Chariot"],["🍽️","Repas"],["☕","Café"],["🥖","Boulangerie"],["🍎","Fruits"],["🥦","Légumes"],["🥩","Viande"],["🐟","Poisson"],["🧀","Fromage"],["🥛","Lait"],["🥚","Œufs"],["🍕","Pizza"],["🍔","Burger"],["🥗","Salade"],["🍰","Pâtisserie"],["🍫","Chocolat"],["🍵","Thé"],["🥤","Boisson"],["🍯","Miel"],["🫒","Olives"],["🥐","Viennoiserie"],["🍪","Biscuits"],["🍦","Glace"],["🍬","Bonbons"],["🥜","Fruits secs"],["🍲","Plat cuisiné"],["🥪","Sandwich"],["🍌","Banane"],["🍒","Cerises"],["🍇","Raisin"],["🥕","Carotte"],["🍗","Poulet"],["🍴","Couverts"],["👨‍🍳","Traiteur"]]],["Maison",[["🏠","Maison"],["🔑","Clé"],["🛋️","Meuble"],["🛏️","Lit"],["🚿","Douche"],["🧹","Ménage"],["🧺","Lessive"],["🧴","Produits d'entretien"],["🪴","Plante"],["🔨","Bricolage"],["🔧","Réparations"],["🚪","Porte"],["📺","Télévision"],["❄️","Climatisation"],["🔥","Chauffage"],["🏗️","Travaux"],["🧱","Matériaux"],["🪑","Fauteuil"],["🛁","Salle de bain"],["🍳","Ustensiles de cuisine"],["🧯","Sécurité incendie"],["🔦","Lampe torche"],["🖼️","Décoration"],["🧰","Boîte à outils"],["🪣","Peinture"],["🖌️","Rénovation"],["🗝️","Loyer"],["🧼","Hygiène"]]],["Factures",[["💡","Électricité"],["💧","Eau"],["📱","Téléphone"],["🌐","Internet"],["📡","Satellite"],["🔌","Énergie"],["🗑️","Ordures"],["📮","Courrier"],["🧾","Impôts"],["🛡️","Assurance"],["📄","Documents"],["⚖️","Juridique"],["🔔","Abonnement"],["☁️","Services en ligne"],["📶","Wifi"],["🔋","Batterie"],["🎞️","Vidéo à la demande"],["📰","Journal"],["💬","Messagerie"],["♻️","Recyclage"],["📅","Mensualité"]]],["Transport",[["🚗","Voiture"],["⛽","Carburant"],["🚌","Bus"],["🚆","Train"],["✈️","Avion"],["🚕","Taxi"],["🚇","Métro"],["🚲","Vélo"],["🏍️","Moto"],["🛴","Trottinette"],["🚢","Bateau"],["🅿️","Parking"],["🛣️","Péage"],["🛞","Pneus"],["🚙","Location de voiture"],["🧳","Bagages"],["🚚","Livraison"],["🚦","Amende"],["⚡","Recharge électrique"],["⚙️","Entretien"],["🧭","Navigation"],["🛫","Aéroport"]]],["Santé",[["💊","Médicament"],["🩺","Médecin"],["🦷","Dentiste"],["👓","Lunettes"],["🏥","Hôpital"],["💉","Vaccin"],["🩹","Soins"],["🧠","Bien-être"],["🧘","Yoga"],["💆","Massage"],["🧪","Analyses"],["🌡️","Thermomètre"],["🫀","Cardiologie"],["👁️","Ophtalmologie"],["🦴","Kinésithérapie"],["🚑","Ambulance"],["🧬","Laboratoire"],["🩸","Prise de sang"],["♿","Handicap"],["🦻","Audition"],["🚭","Arrêt du tabac"]]],["Loisirs",[["🎬","Cinéma"],["🎮","Jeux"],["🎵","Musique"],["⚽","Sport"],["🏋️","Salle de sport"],["🏊","Natation"],["🎨","Art"],["📷","Photo"],["🎭","Théâtre"],["🎤","Concert"],["🎲","Jeux de société"],["🎣","Pêche"],["⛰️","Randonnée"],["🏖️","Plage"],["🏕️","Camping"],["🎪","Sorties"],["🎧","Écouteurs"],["📖","Lecture"],["🧩","Puzzle"],["🎟️","Billets d'entrée"],["🎹","Piano"],["🎸","Guitare"],["🏐","Volley"],["🎯","Objectif"],["🕹️","Arcade"],["♟️","Échecs"],["🎿","Ski"],["⛵","Voile"],["🏄","Surf"],["🎡","Parc d'attractions"],["🍿","Pop-corn"],["🎥","Vidéo"],["📻","Radio"],["🎙️","Podcast"],["🥾","Marche"],["✂️","Couture"]]],["Achats",[["🛍️","Shopping"],["👗","Vêtements"],["👟","Chaussures"],["👜","Sac"],["💍","Bijoux"],["⌚","Montre"],["💄","Maquillage"],["💇","Beauté"],["💈","Coiffeur"],["🎁","Cadeau"],["💻","Ordinateur"],["🖨️","Imprimante"],["🧸","Jouets"],["👔","Chemise"],["👑","Luxe"],["💎","Pierre précieuse"],["🖥️","Écran"],["⌨️","Clavier"],["🖱️","Souris"],["🔊","Enceinte"],["📀","Disque"],["🌸","Fleurs"],["🏷️","Promotion"],["☂️","Parapluie"]]],["Famille et études",[["📚","Livres"],["🎓","Études"],["🧒","Enfants"],["👶","Bébé"],["🍼","Biberon"],["🏫","École"],["✏️","Fournitures"],["🎒","Cartable"],["👪","Famille"],["👵","Parents"],["🐾","Animaux"],["🐈","Chat"],["🐕","Chien"],["💒","Mariage"],["🎂","Anniversaire"],["🎉","Fête"],["🖊️","Stylo"],["📐","Géométrie"],["🔬","Sciences"],["🧮","Calculatrice"],["🗣️","Cours de langues"],["🚸","Garderie"],["🍭","Goûter"],["🐦","Oiseau"],["🐇","Lapin"],["🐢","Tortue"],["📝","Inscription"],["🏅","Compétition"]]],["Argent et travail",[["🏦","Banque"],["💼","Travail"],["💰","Argent"],["📈","Placement"],["💳","Carte bancaire"],["🪙","Pièces"],["💵","Billets"],["🏧","Retrait"],["🤝","Prêt"],["📊","Suivi du budget"],["🏢","Entreprise"],["🧑‍💻","Travail indépendant"],["🧑‍🏫","Enseignement"],["🏘️","Loyers perçus"],["💹","Bourse"],["🏆","Récompense"],["💸","Frais"],["📉","Perte"],["🐷","Épargne"],["🔒","Coffre"],["📑","Contrat"],["✉️","E-mail"],["📞","Appels"],["👷","Artisan"],["🚜","Agriculture"],["🏪","Commerce"],["🏭","Usine"],["🛎️","Service"],["📣","Publicité"],["🤲","Aide reçue"],["👛","Portefeuille"],["↩️","Remboursement"]]],["Voyage et autres",[["🌍","Voyage"],["🏨","Hôtel"],["🗺️","Tourisme"],["🛂","Visa"],["🕌","Religion"],["🕋","Pèlerinage"],["🌙","Ramadan"],["🐑","Aïd"],["❤️","Dons"],["🌱","Jardin"],["⭐","Favori"],["❓","Autre"],["📦","Divers"],["🏝️","Île"],["🚩","Projet"],["🔖","Marque-page"],["📌","Épingle"],["🎗️","Association"],["🫶","Aumône"],["☀️","Été"],["🌧️","Hiver"],["🎄","Fêtes de fin d'année"],["✨","Occasion spéciale"],["⚠️","Imprévu"],["🚨","Urgence"],["🔁","Récurrent"],["🗂️","Dossier"],["⏳","En attente"],["✅","Réglé"],["🚫","À éviter"],["🌿","Bio"]]]];
const ICONS = ICON_GROUPS.flatMap(g => g[1]);
const ICON_DEF = {"c-alim":["🛒",0],"c-log":["🏠",6],"c-trans":["🚗",1],"c-fact":["💡",3],"c-sante":["💊",7],"c-lois":["🎬",4],"c-shop":["🛍️",2],
  "c-educ":["📚",5],"c-voy":["✈️",8],"c-div":["📦",9],"r-sal":["💼",5],"r-prime":["🎁",2],"r-autre":["💰",3]};
