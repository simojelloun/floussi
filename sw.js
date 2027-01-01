/* CozyMoney : fonctionnement hors connexion.
   Les données ne passent jamais par ce fichier : elles restent sur l'appareil (localStorage, IndexedDB).

   Règles :
   - Code (html, js, css) : réseau d'abord, cache si hors connexion. Ainsi, après une mise en ligne,
     tout le monde reçoit en même temps la nouvelle version de TOUS les fichiers (pas de mélange ancien/nouveau).
   - Polices et images : cache d'abord (elles ne changent presque jamais).
   - Tout fichier chargé par index.html doit figurer dans FILES (vérifié par « npm test »).
   - Changer VERSION à chaque mise en ligne nettoie les anciens caches (conseillé, pas obligatoire). */
const VERSION = "175";
const CACHE = "floussi-" + VERSION;
const FILES = ["./", "index.html", "manifest.webmanifest", "confidentialite.html",
  "css/polices.css", "css/app.css", "css/ramadan.svg",
  "js/traductions.js", "js/langues.js", "js/utilitaires.js", "js/preferences.js", "js/icones.js", "js/devises-categories.js", "js/donnees.js", "js/pro.js",
  "js/calculs.js", "js/recurrentes.js", "js/vues.js", "js/rendu.js", "js/calendrier.js", "js/verrouillage.js", "js/habitudes.js", "js/previsions.js", "js/listes.js",
  "js/saisie.js", "js/import-csv.js", "js/money-pro.js", "js/propositions.js", "js/ticket.js", "js/dictee.js", "js/banque.js", "js/sauvegarde.js", "js/zoom.js", "js/plein-ecran.js", "js/lecture.js", "js/zakat.js", "js/daret.js", "js/rappels.js", "js/objectifs.js", "js/rapports.js", "js/annee.js", "js/questions.js", "js/resume.js", "js/synchro.js", "js/cours.js", "js/routes.js", "js/evenements.js", "js/gestes.js", "js/widget.js", "js/tutoriel.js", "js/demarrage.js",
  "icon.svg", "icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png", "apple-touch-icon.png?v=2", "icon-192.png?v=2", "icon-512.png?v=2", "maskable-512.png?v=2",
  "raccourci-depense.png", "raccourci-revenu.png", "raccourci-stats.png", "zellige.jpg",
  "fonts/bricolage-grotesque.woff2", "fonts/figtree-400.woff2", "fonts/figtree-500.woff2", "fonts/figtree-600.woff2",
  "fonts/plex-arabic-400.woff2", "fonts/plex-arabic-500.woff2", "fonts/plex-arabic-600.woff2", "fonts/plex-arabic-700.woff2"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const isCode = url => url.pathname.endsWith("/") || /\.(html|js|css|webmanifest)$/.test(url.pathname);
/* Connexion très lente : on n'attend pas le réseau indéfiniment. Si la page ne répond pas en 3 s, la copie gardée sur l'appareil
   est servie, et pendant 20 s tout le code vient aussi de cette copie (pas de mélange entre ancienne page et nouveaux fichiers).
   Le réseau continue en arrière-plan : la version à jour sera là à l'ouverture suivante. */
let slowUntil = 0;
const timeout = ms => new Promise(res => setTimeout(() => res(null), ms));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // les cours des devises (js/cours.js) vont droit au réseau
  if (req.mode === "navigate" || isCode(url)) {
    const nav = req.mode === "navigate", key = nav ? "index.html" : req;
    const cached = () => caches.match(key).then(hit => hit || caches.match(req, {ignoreSearch: true}));
    const net = fetch(req.url, {cache: "no-cache"}).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return r;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      if (!nav && Date.now() < slowUntil) { const hit = await cached(); if (hit) return hit; }
      const first = await Promise.race([net.catch(() => null), timeout(nav ? 3000 : 8000)]);
      if (first) return first;
      const hit = await cached();
      if (hit) { if (nav) slowUntil = Date.now() + 20000; return hit; }
      return net;
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })));
});
