"use strict";
/* ================= synchronisation entre appareils (CozyMoney Premium, appli installée) =================
   Sans serveur CozyMoney : chaque appareil dépose SON fichier d'état (« etat-<appareil> ») dans l'espace privé de l'utilisateur,
   iCloud sur iPhone (CloudKit, base privée), dossier caché de l'appli dans Google Drive sur Android, et lit ceux des autres.
   Aucun fichier n'est écrit par deux appareils : il n'y a donc jamais d'écrasement, seulement des fusions.
   Le module natif FloussiSync (mobile/plugins/floussi-sync) ne sait que lister, lire, écrire et supprimer ces fichiers.

   Fusion : les données sont découpées en fiches (une opération, un compte, un budget…). ST.recs[clé] = [date, valeur], valeur
   null = supprimée (pierre tombale). Entre deux versions d'une fiche, la plus récente gagne ; à égalité, un choix identique partout.
   Les écrans ne savent rien de tout cela : syDiff() compare S à la dernière photo connue (ST.recs) pour trouver ce qui a changé. */
const SY_FILE = "floussi/synchro.json", SY_V = 1;
const SYP = () => NP("FloussiSync");
const syOn = () => NATIVE && !!P.sync && !!SYP();
/* listes de S.meta découpées en fiches, avec le champ qui les identifie ; tout autre champ de S.meta est une fiche « m/<champ> » */
const SY_ARR = {accounts: "id", categories: "id", currencies: "code", budgets: "id", loans: "id", recurring: "id", templates: "id", darets: "id", goals: "id", reports: "id", merged: "id"};
const SY_LOCAL = new Set(["v", "updatedAt"]);
const SY_KEEP = /^(accounts|categories|loans)\//; /* valeur gardée dans la pierre tombale, pour pouvoir rétablir une fiche encore utilisée */
const OK_YMD = /^\d{4}-\d{2}-\d{2}$/;
let ST = null, syBusy = false, syAgain = false, syErr = "", syDet = "", syT = 0, syFirst = true;

const syNew = () => ({v: SY_V, dev: uid(), joined: false, stamp: 0, recs: {}, files: {}, peers: {}, ph: {}, need: true, up: false, last: 0});
async function syLoad() {
  if (ST) return;
  let o = null; try { o = JSON.parse(await NFS.read(SY_FILE)); } catch (e) {}
  if (!ST) ST = o && o.v === SY_V && o.dev && o.recs ? Object.assign(syNew(), o) : syNew();
}
const sySave = () => ST ? NFS.write(SY_FILE, JSON.stringify(ST)) : null;

/* ---------- découpage en fiches ---------- */
/* avancement d'une récurrence (échéances réglées, ignorées, rouvertes) : à part, car le mode automatique le change tout seul */
const syProg = r => ({k: r.k || 0, open: r.open || [], skip: r.skip || []});
const syBody = r => { const {k, open, skip, ...b} = r; return b; };
const zkIsDef = z => { const f = x => JSON.stringify({...zkDef(), ...x, cur: "", date: ""}); return f(z) === f({}); };
function syExtract() {
  const o = new Map(), m = S.meta;
  for (const mo of Object.values(S.months)) for (const t of mo.items) if (t && t.id) o.set("t/" + t.id, t);
  for (const [a, id] of Object.entries(SY_ARR)) for (const x of m[a] || []) {
    if (x[id] == null) continue;
    if (a === "recurring") { o.set("recurring/" + x.id, syBody(x)); o.set("rk/" + x.id, syProg(x)); }
    else o.set(a + "/" + x[id], a === "currencies" ? {...x, b: m.base} : x); /* b : devise dans laquelle le cours est exprimé */
  }
  for (const k of Object.keys(m)) {
    if (k in SY_ARR || SY_LOCAL.has(k) || m[k] == null) continue;
    /* les réglages de zakat par défaut sont créés à la simple ouverture d'un écran : ce n'est pas un choix de l'utilisateur */
    if (k === "zakat" && !syLive("m/zakat") && zkIsDef(m[k])) continue;
    o.set("m/" + k, m[k]);
  }
  return o;
}
const syLive = k => { const r = ST.recs[k]; return r && r[1] !== null ? r[1] : undefined; };
/* cours d'une devise ramené à la devise de référence `b`, même si celle-ci a changé sur un autre appareil entre-temps */
function syRate(c, b) {
  if (c.b === b || !c.b) return c.rate;
  const from = syLive("currencies/" + c.b), to = syLive("currencies/" + b);
  return c.rate * (from && from.b === b ? from.rate : to && to.b === c.b && to.rate ? 1 / to.rate : 1);
}
function sySame(k, a, b) {
  if (k.startsWith("currencies/")) {
    const r = syRate(a, b.b), {rate: x, b: y, ...ra} = a, {rate: z, b: w, ...rb} = b;
    return JSON.stringify(ra) === JSON.stringify(rb) && Math.abs(r - b.rate) <= 1e-9 * Math.max(1, Math.abs(r), Math.abs(b.rate));
  }
  return JSON.stringify(a) === JSON.stringify(b);
}
/* ordre d'une liste : celui choisi en dernier, puis les éléments ajoutés depuis (leur identifiant commence par la date) */
function syOrder(a) {
  const live = new Set(Object.keys(ST.recs).filter(k => k.startsWith(a + "/") && ST.recs[k][1] !== null).map(k => k.slice(a.length + 1)));
  const o = (syLive("o/" + a) || []).filter(id => live.delete(id));
  return o.concat([...live].sort());
}

/* ---------- changements faits sur cet appareil ---------- */
/* join : premier rattachement. Les fiches locales reçoivent la date la plus basse : en cas de différence, la version déjà synchronisée est gardée. */
function syDiff(join) {
  const R = ST.recs, cur = syExtract(), all = stampOf(S); let n = 0;
  const upd = (k, v) => k.startsWith("t/") ? (S.months[String(v && v.date).slice(0, 7)] || {}).updatedAt || all : S.meta.updatedAt || all;
  const put = (k, ts, v, old) => { const p = R[k]; R[k] = [Math.max(join ? 1 : ts, p ? p[0] + 1 : 1), v]; if (old) R[k].push(old); n++; };
  for (const [k, v] of cur) {
    const p = R[k]; if (p && p[1] !== null && sySame(k, p[1], v)) continue;
    let ts = upd(k, v);
    /* Ce que le mode automatique fait tout seul porte la date de l'échéance, pas celle d'aujourd'hui : un appareil resté
       longtemps fermé ne doit pas l'emporter, en rattrapant ses échéances, sur une vraie modification faite ailleurs. */
    if (!p && v.rec && k === "t/r-" + v.rec + "-" + v.date && (recOf(v.rec) || {}).mode === "auto") ts = Date.parse(v.date) || ts;
    if (p && k.startsWith("rk/")) { const r = recOf(k.slice(3)); if (r && r.mode === "auto") ts = Date.parse(occ(r, Math.max(0, r.k - 1))) || ts; }
    put(k, ts, clone(v));
  }
  for (const k of Object.keys(R)) if (R[k][1] !== null && !k.startsWith("o/") && !cur.has(k)) put(k, upd(k, R[k][1]), null, SY_KEEP.test(k) ? R[k][1] : null);
  for (const [a, id] of Object.entries(SY_ARR)) { const ids = (S.meta[a] || []).map(x => x[id]).filter(x => x != null); if (JSON.stringify(ids) !== JSON.stringify(syOrder(a))) put("o/" + a, S.meta.updatedAt || all, ids); }
  if (n) ST.need = true;
  return n;
}

/* ---------- fusion ---------- */
const syNewer = (r, p) => r[0] !== p[0] ? r[0] > p[0] : JSON.stringify(r[1]) > JSON.stringify(p[1]);
function syMerge(recs, ch) {
  for (const k of Object.keys(recs)) {
    const r = recs[k]; if (!Array.isArray(r) || !Number.isFinite(r[0]) || r[1] === undefined || !/^\w+\/./.test(k)) continue;
    if (k.startsWith("t/") && r[1] && !OK_YMD.test(r[1].date)) continue;
    const p = Object.hasOwn(ST.recs, k) ? ST.recs[k] : null;
    if (!p || syNewer(r, p)) { ST.recs[k] = r; ch.add(k); }
  }
}
/* un compte, une catégorie ou un prêt supprimé ici pendant qu'on l'utilisait là-bas : on le rétablit, sinon l'opération n'aurait plus de compte */
/* une catégorie fusionnée ailleurs ne revient pas : ce qui y était encore rangé ici suit la fusion (S.meta.merged) */
function syRepair(ch) {
  const live = id => syLive("categories/" + id), put = (k, v, old) => { const r = ST.recs[k]; ST.recs[k] = old ? [r[0] + 1, v, old] : [r[0] + 1, v]; ch.add(k); ST.need = true; };
  const back = k => { const r = ST.recs[k]; if (r && r[1] === null && r[2]) { put(k, r[2]); if (r[2].parent) back("categories/" + r[2].parent); } };
  /* où mène une catégorie disparue ; fusions croisées (A dans B ici, B dans A là-bas) : le même choix sur tous les appareils */
  const into = id => {
    const path = []; let x = id;
    while (!live(x)) {
      if (path.includes(x)) return path.slice(path.indexOf(x)).sort()[0];
      const m = syLive("merged/" + x); if (!m || !m.to || !ST.recs["categories/" + m.to]) break;
      path.push(x); x = m.to;
    }
    return x;
  };
  const keys = Object.keys(ST.recs).sort();
  /* fiche de la catégorie plus ancienne que sa fusion : celle d'un appareil rattaché après coup */
  for (const k of keys) {
    const v = ST.recs[k][1]; if (!v || !k.startsWith("merged/")) continue;
    const c = "categories/" + v.id, r = ST.recs[c]; if (r && r[1] && r[0] <= ST.recs[k][0] && ST.recs["categories/" + v.to]) put(c, null, r[1]);
  }
  for (const k of keys) {
    let v = ST.recs[k][1]; if (!v || !/^(t|recurring|budgets|templates|categories)\//.test(k) || v.off) continue;
    const f = k.startsWith("categories/") ? "parent" : "cat";
    if (v[f] && !live(v[f])) {
      let to = into(v[f]);
      if (f === "parent") { const c = live(to); if (c && c.parent) to = c.parent; if (k === "categories/" + to) to = ""; }
      if (to !== v[f]) {
        put(k, v = {...v, [f]: to});
        /* un seul budget mensuel par catégorie et par devise : celui de la catégorie gardée */
        if (k.startsWith("budgets/") && !v.per && keys.some(x => { const b = x !== k && x.startsWith("budgets/") && ST.recs[x][1]; return b && !b.per && b.cat === to && b.cur === v.cur; })) { put(k, null); continue; }
      }
    }
    if (f === "parent") { if (v.parent) back("categories/" + v.parent); continue; }
    if (k.startsWith("templates/")) continue;
    if (v.acc) back("accounts/" + v.acc); if (v.to) back("accounts/" + v.to); if (v.cat) back("categories/" + v.cat); if (v.loan) back("loans/" + v.loan);
  }
}
/* reporte dans S les fiches `keys` de ST.recs */
function syApply(keys) {
  const m = S.meta, docs = new Set(), lists = new Set(), at = new Map();
  for (const [ym, mo] of Object.entries(S.months)) for (const t of mo.items) at.set(t.id, ym);
  for (const k of keys) {
    const i = k.indexOf("/"), a = k.slice(0, i), id = k.slice(i + 1), v = ST.recs[k][1];
    if (a === "t") {
      const old = at.get(id), ym = v ? v.date.slice(0, 7) : "";
      if (old) { const l = S.months[old].items, j = l.findIndex(t => t.id === id); if (old === ym) l[j] = clone(v); else l.splice(j, 1); docs.add(old); }
      if (v && old !== ym) { (S.months[ym] = S.months[ym] || {items: [], updatedAt: 0}).items.push(clone(v)); docs.add(ym); at.set(id, ym); }
      continue;
    }
    docs.add("meta");
    if (a === "m") { if (v !== null && !(id in SY_ARR) && !SY_LOCAL.has(id) && id !== "__proto__") m[id] = clone(v); if (id === "base") lists.add("currencies"); }
    else if (a === "o") { if (id in SY_ARR) lists.add(id); }
    else {
      const arr = a === "rk" ? "recurring" : a; if (!(arr in SY_ARR)) continue;
      const l = m[arr] = m[arr] || [], f = SY_ARR[arr], j = l.findIndex(x => x[f] === id), b = syLive(arr + "/" + id);
      const x = !b ? null : arr === "recurring" ? {...clone(b), ...clone(syLive("rk/" + id) || {k: 0})} : clone(b);
      if (!x) { if (j >= 0) l.splice(j, 1); } else if (j >= 0) l[j] = x; else l.push(x);
      lists.add(arr);
    }
  }
  for (const a of lists) {
    m[a] = m[a] || []; const pos = new Map(syOrder(a).map((id, i) => [id, i])), f = SY_ARR[a];
    m[a].sort((x, y) => (pos.get(x[f]) ?? 1e9) - (pos.get(y[f]) ?? 1e9));
    if (a === "currencies") m[a] = m[a].map(c => { const v = syLive("currencies/" + c.code); if (!v) return c; const {b, ...x} = clone(v); x.rate = c.code === m.base ? 1 : syRate(v, m.base); return x; });
  }
  migrate(m); const now = Date.now();
  for (const d of docs) if (d === "meta") m.updatedAt = now; else S.months[d].updatedAt = now;
  if (typeof flowsDirty === "function") flowsDirty();
}

/* ---------- un passage complet : lire les autres appareils, fusionner, envoyer ---------- */
/* On ne change pas les données sous les doigts de l'utilisateur : ni feuille ouverte, ni saisie en cours, ni bouton « Annuler »
   affiché (annuler remet une copie complète d'avant la fusion, ce qui effacerait ce qui vient d'arriver). */
const syFree = () => { const e = document.activeElement; return $("#wrap").hidden && !undoFn && !(e && $("#view").contains(e) && e.matches("input:not([type=checkbox]):not([type=radio]),textarea")); };
async function syIdle() { while (!syFree()) await new Promise(r => setTimeout(r, 700)); }
const syCode = e => String((e && (e.code || e.message)) || e || "");
/* échec d'un appel au module natif : son code, et le message d'origine (iCloud, Google Drive) gardé pour l'afficher en détail */
const syFail = e => { const c = syCode(e) || "error", m = e && e.message ? String(e.message) : ""; syDet = m && m !== c ? m.slice(0, 300) : ""; return c; };
const syBlank = () => { const m = freshMeta(); for (const a of Object.keys(SY_ARR)) m[a] = []; return {meta: m, months: {}}; };

function syncSoon(ms) { if (!syOn()) return; if (syBusy) { syAgain = true; return; } clearTimeout(syT); syT = setTimeout(() => syCycle(), ms ?? 2500); }
/* replace : au premier rattachement, remplacer les données de cet appareil par celles déjà synchronisées */
async function syCycle(replace) {
  if (!syOn() || !isPro() || loading) return false;
  if (syBusy) { syAgain = true; return false; }
  syBusy = true; syAgain = false; clearTimeout(syT); let ok = false; const draw = () => { if (tab === "synchro" && syFree()) render(); };
  try {
    await dataReady; await syLoad(); draw();
    /* même hors connexion, on note tout de suite ce qui a changé ici : la date des modifications et les suppressions sont ainsi connues */
    if (ST.joined && !demo) {
      if (syFirst && ST.stamp > stampOf(S)) { await syIdle(); syApply(Object.keys(ST.recs)); localSave(); render(); } /* données relues plus anciennes que l'état : on repart de l'état */
      else syDiff(false);
      syFirst = false; ST.stamp = stampOf(S); await sySave();
    }
    const pl = SYP(), me = "etat-" + ST.dev, files = ((await pl.list()) || {}).files || [], got = [];
    /* notre fichier a disparu : l'utilisateur a supprimé les données en ligne, ou changé de compte. On s'arrête sans rien renvoyer. */
    if (ST.up && !files.some(f => f.name === me)) { syStop("gone"); return false; }
    let old = false;
    for (const f of files) {
      if (!f.name.startsWith("etat-") || ST.files[f.name] === f.rev) continue;
      let o = null; try { o = JSON.parse((await pl.read({name: f.name})).data); } catch (e) { if (syCode(e) && !(e instanceof SyntaxError)) throw e; }
      if (!o || !o.recs) continue;
      if (o.v > SY_V) { old = true; continue; }
      got.push([f, o]);
    }
    if (got.length || syFirst || !ST.joined) await syIdle();
    if (!syOn()) return false; /* arrêtée pendant l'attente */
    /* --- d'ici à localSave(), tout se fait d'un trait : aucune saisie ne peut s'intercaler --- */
    const ch = new Set(), wasDemo = demo, take = demo || (replace && got.length > 0); let changed = false;
    if (demo && !Object.keys(ST.recs).length && !got.some(([, o]) => Object.keys(o.recs).length)) { syErr = old ? "version" : ""; ST.last = Date.now(); ok = true; return true; } /* rien à envoyer ni à recevoir */
    if (take) { if (!demo) await IDB.set("avant-synchro", clone(S)); S = syBlank(); demo = false; if (!ST.joined) ST.recs = {}; }
    else syDiff(!ST.joined);
    for (const [f, o] of got) {
      syMerge(o.recs, ch); ST.files[f.name] = f.rev;
      if (f.name !== me) ST.peers[f.name] = {n: String(o.name || "").slice(0, 60), at: +o.at || 0};
      /* même identifiant sur deux appareils (téléphone restauré depuis une sauvegarde) : renvoyer si l'autre n'a pas tout */
      else if (Object.keys(ST.recs).some(k => !o.recs[k] || syNewer(ST.recs[k], o.recs[k]))) ST.need = true;
    }
    if (ch.size) syRepair(ch);
    if (ch.size || take) { if (take) Object.keys(ST.recs).forEach(k => ch.add(k)); syApply(ch); changed = true; }
    ST.joined = true; syFirst = false; ST.stamp = stampOf(S);
    if (changed) { localSave(); setSync("local"); runAuto(true); if (P.notif) notifSync(); render(); if (wasDemo) { protectStorage(); toast(L("Vos données synchronisées sont arrivées.")); } }
    await sySave();
    await syPhotos(files);
    if (ST.need) {
      ST.need = false; ST.at = Date.now();
      try { const r = await pl.write({name: me, data: JSON.stringify({app: "floussi", v: SY_V, name: P.syncName || "", at: ST.at, recs: ST.recs})}); ST.files[me] = r.rev; ST.up = true; }
      catch (e) { ST.need = true; throw e; }
    }
    ST.last = Date.now(); await sySave(); syErr = old ? "version" : ""; ok = true;
  } catch (e) { syErr = syFail(e); }
  finally { syBusy = false; draw(); if (syAgain) syncSoon(); }
  return ok;
}
/* photos des tickets : un fichier par photo ; P.syPh garde la liste de celles remplacées ici et pas encore envoyées */
function syPhotoChanged(key) { if (!syOn()) return; P.syPh = [...new Set([...(P.syPh || []), key])]; savePrefs(); }
async function syPhotos(files) {
  const pl = SYP(), far = new Map(files.filter(f => f.name.startsWith("ph-")).map(f => [f.name.slice(3), f.rev]));
  const live = new Set(rawTx().filter(t => t.ph).map(phKeyOf).filter(k => /^[\w.-]{1,180}$/.test(k)));
  for (const k of live) {
    const mine = (P.syPh || []).includes(k);
    if (far.has(k) && !mine) {
      if (ST.ph[k] === far.get(k)) continue;
      const v = (await pl.read({name: "ph-" + k})).data;
      if (typeof v === "string" && v.startsWith("data:image/")) { PHOTOS[k] = v; await IDB.set("ph-" + k, v); await NFS.write("floussi/photos/" + k + ".txt", v); }
      ST.ph[k] = far.get(k);
    } else {
      const v = PHOTOS[k] || await IDB.get("ph-" + k) || await NFS.read("floussi/photos/" + k + ".txt"); if (!v) continue;
      ST.ph[k] = (await pl.write({name: "ph-" + k, data: v})).rev;
      if (mine) { P.syPh = P.syPh.filter(x => x !== k); savePrefs(); }
    }
  }
  for (const k of Object.keys(ST.ph)) if (!live.has(k)) { if (far.has(k)) await pl.remove({name: "ph-" + k}); delete ST.ph[k]; }
}

/* ---------- activer, arrêter ---------- */
async function syEnable() {
  if (needPro("sync")) return;
  const pl = SYP(); if (!pl) return;
  let files;
  try { const r = await pl.connect(); P.syncName = (r && r.device) || ""; files = (await pl.list()).files || []; }
  catch (e) { syErr = syFail(e); if (syErr !== "cancel") toast(syErrText()); render(); return; }
  await syLoad();
  const go = async replace => {
    P.sync = true; P.syncMsg = ""; savePrefs(); syErr = ""; render();
    if (await syCycle(replace)) toast(L("Synchronisation activée"));
  };
  /* un fichier d'une ancienne activation qui n'est plus en ligne : on repart comme un nouvel appareil, sans perdre les données locales */
  if (ST.up && !files.some(f => f.name === "etat-" + ST.dev)) ST = syNew();
  const others = files.some(f => f.name.startsWith("etat-") && f.name !== "etat-" + ST.dev);
  if (!others || demo || ST.joined || !keptTx().length) return go(false);
  openSheet(head(L("Des données sont déjà synchronisées")) + `<p class="hint" style="font-size:14px">${L("Cet appareil contient aussi des opérations. Que voulez-vous en faire ?")}</p>
    <div style="display:flex;flex-direction:column;gap:10px"><button type="button" class="btn" data-act="sync-join" data-v="merge">${L("Réunir les deux")}</button>
    <p class="hint">${L("Toutes les opérations sont gardées. Si la même fiche diffère, la version déjà synchronisée est gardée.")}</p>
    <button type="button" class="btn ghost" data-act="sync-join" data-v="replace">${L("Remplacer celles de cet appareil")}</button>
    <p class="hint">${L("Seules les données déjà synchronisées restent. Enregistrez une sauvegarde avant si vous avez un doute.")}</p></div>`, null, "#sheet-title");
  syGo = go;
}
let syGo = null;
function syStop(why) { P.sync = false; P.syncMsg = why || ""; savePrefs(); clearTimeout(syT); sySave(); if (why === "gone") toast(syErrText("gone")); if (tab === "synchro") render(); }
/* « Tout effacer » et code oublié : cet appareil quitte la synchronisation, sans toucher aux autres ni à la copie en ligne */
async function syForget() { if (!NATIVE) return; P.sync = false; P.syncMsg = ""; delete P.syPh; savePrefs(); clearTimeout(syT); ST = null; syFirst = true; await NFS.del(SY_FILE); }
async function syWipe() {
  const pl = SYP(); if (!pl) return;
  syStop();
  try { while (syBusy) await new Promise(r => setTimeout(r, 200)); for (const f of (await pl.list()).files || []) await pl.remove({name: f.name}); ST = syNew(); syFirst = true; await sySave(); toast(L("Données en ligne supprimées")); }
  catch (e) { syErr = syFail(e); toast(syErrText()); }
  render();
}
function syAction(a, el) {
  if (a === "sync-on") syEnable();
  else if (a === "sync-join") { const g = syGo, v = el.dataset.v; syGo = null; closeSheet(); if (g) g(v === "replace"); }
  else if (a === "sync-now") syCycle().then(ok => ok ? toast(L("Tout est à jour")) : syErr && toast(syErrText()));
  else if (a === "sync-off") { syStop(); toast(L("Synchronisation arrêtée sur cet appareil")); }
  else if (a === "sync-wipe") confirmSheet(L("Supprimer les données en ligne et arrêter la synchronisation sur tous vos appareils ? Chaque appareil garde ses propres données."), L("Supprimer"), () => { undoSnap = null; syWipe(); });
}

/* ---------- écran ---------- */
function syErrText(c) {
  switch (c || syErr) {
    case "gone": return L("Les données en ligne ont été supprimées ou le compte a changé : la synchronisation est arrêtée sur cet appareil. Vos données y sont toujours.");
    case "offline": return L("Pas de connexion. La synchronisation reprendra toute seule.");
    case "quota": return PLATFORM === "android" ? L("Votre espace Google Drive est plein. Libérez de la place pour reprendre la synchronisation.") : L("Votre espace iCloud est plein. Libérez de la place pour reprendre la synchronisation.");
    case "version": return L("Un autre appareil utilise une version plus récente de CozyMoney. Mettez l'appli à jour ici.");
    case "auth": case "noaccount": return PLATFORM === "android" ? L("Reconnectez votre compte Google pour reprendre la synchronisation.") : L("Connectez-vous à iCloud dans les réglages de l'iPhone, puis réessayez.");
    case "setup": return PLATFORM === "android" ? L("La synchronisation n'est pas encore prête dans cette version de l'appli.") : L("iCloud n'est pas encore prêt dans cette version de l'appli.");
    default: return L("La synchronisation n'a pas abouti. Elle sera retentée automatiquement.");
  }
}
/* message d'origine d'un échec que l'appli ne sait pas expliquer : utile pour régler iCloud ou Google Drive, et pour l'assistance */
const SY_KNOWN = new Set(["", "gone", "offline", "quota", "version", "auth", "noaccount", "cancel"]);
const syDetail = () => syDet && !SY_KNOWN.has(syErr) ? `<p class="hint" id="sync-det" dir="auto">${L("Détail technique : ")}${esc(syDet)}</p>` : "";
const sySummary = () => !isPro() ? L("Vos comptes à jour sur tous vos appareils") : !P.sync ? L("Désactivée") : syErr ? L("À vérifier") : L("Activée");
function syWhen(t) { const d = new Date(t), hm = new Intl.DateTimeFormat(LOCALE, {hour: "numeric", minute: "2-digit"}).format(d); return (ymd(d) === today() ? L("Aujourd'hui") : cap1(longDate(ymd(d)))) + ", " + hm; }
function vSynchro() {
  const back = backLink("reglages");
  const same = PLATFORM === "android" ? L("Vos appareils Android connectés au même compte Google affichent les mêmes comptes.") : L("Vos appareils Apple connectés au même compte iCloud affichent les mêmes comptes.");
  if (!NATIVE || !SYP()) return back + `<div class="card"><p style="margin:0">${NATIVE ? L("Mettez CozyMoney à jour pour synchroniser vos appareils.") : L("La synchronisation est disponible dans l'appli installée.")}</p></div>`;
  if (!isPro()) return back + proTeaser(L("Synchronisation entre vos appareils"), same, "sync");
  const priv = `<p class="hint">${PLATFORM === "android" ? L("Les données passent par un dossier caché de votre propre Google Drive, réservé à CozyMoney. CozyMoney n'a pas de serveur et ne voit ni vos fichiers ni vos comptes.") : L("Les données passent par votre propre espace iCloud privé. CozyMoney n'a pas de serveur et ne voit pas vos comptes.")}</p>`;
  if (!P.sync) return back + `<div class="card" style="display:flex;flex-direction:column;gap:12px"><p style="margin:0"><b>${same}</b></p>
    <p class="hint">${L("Une opération saisie sur l'un apparaît sur l'autre, même si les deux ont été modifiés hors connexion.")}</p>${priv}
    ${P.syncMsg || syErr ? `<p class="hint" role="status">${syErrText(P.syncMsg)}</p>${P.syncMsg ? "" : syDetail()}` : ""}
    <button type="button" class="btn" data-act="sync-on">${L("Activer la synchronisation")}</button></div>`;
  const last = ST && ST.last, peers = ST ? Object.values(ST.peers).sort((a, b) => b.at - a.at) : [];
  const row = (n, d) => `<li class="row">${icChip("📱")}<span class="t"><b>${esc(n || L("Appareil"))}</b><small>${d}</small></span><span></span></li>`;
  return back + `<div class="card" style="display:flex;flex-direction:column;gap:10px"><p style="margin:0" role="status" id="sync-st"><b>${syErr ? syErrText() : syBusy ? L("Synchronisation en cours…") : last ? L("Tout est à jour") : L("En attente de la première synchronisation")}</b></p>
    ${syDetail()}${last ? `<p class="hint">${L("Dernière vérification : ")}${esc(syWhen(last))}</p>` : ""}
    ${syErr === "auth" || syErr === "noaccount" ? `<button type="button" class="btn" data-act="sync-on">${L("Se reconnecter")}</button>` : `<button type="button" class="btn ghost" data-act="sync-now" ${syBusy ? "disabled" : ""}>${L("Synchroniser maintenant")}</button>`}</div>
    <h2 class="sec-h">${L("Appareils reliés")}</h2><ul class="card rows">${row(P.syncName, L("Cet appareil"))}${peers.map(p => row(p.n, L("Dernière modification reçue : ") + esc(p.at ? syWhen(p.at) : "–"))).join("")}</ul>
    ${peers.length ? "" : `<p class="hint">${L("Sur votre autre appareil, installez CozyMoney, puis activez la synchronisation au même endroit.")}</p>`}
    ${priv}<p class="hint">${L("Les couleurs, la langue, le code et les rappels restent propres à chaque appareil.")} <a class="link" href="#donnees">${L("Revenir à une copie précédente")}</a></p>
    <button type="button" class="btn ghost" data-act="sync-off">${L("Arrêter sur cet appareil")}</button>
    <button type="button" class="btn danger" data-act="sync-wipe">${L("Supprimer les données en ligne")}</button>`;
}

if (NATIVE) {
  setTimeout(() => syncSoon(0), 1800);
  setInterval(() => { if (!document.hidden) syncSoon(0); }, 60000);
  document.addEventListener("visibilitychange", () => syncSoon(0)); /* retour dans l'appli : recevoir ; sortie : envoyer tout de suite */
}
