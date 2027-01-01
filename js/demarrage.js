"use strict";
/* ================= démarrage ================= */
const local = localLoad();
if (local) { if (local.meta && local.meta.v !== 3) IDB.set("avant-mise-a-jour-" + today(), JSON.parse(JSON.stringify(local))); S = local; fixStore(S); } else { S = demoStore(); demo = true; loading = !!(window.claude && window.claude.use); }
if (!NATIVE && "serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
applyStatic(); cur = base(); perLoad(); setSync("local"); runAuto(true);
if (LOCK()) showLock();
route(); initRemote();
setTimeout(remindLate, 1200);
const ACT = (() => { try { return new URLSearchParams(location.search).get("action"); } catch (e) { return null; } })();
if (ACT === "dep" || ACT === "rev") {
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {}
  const go = () => openTx(null, ACT); if (locked) afterUnlock.push(go); else setTimeout(go, 60);
}
IDB.get("snaps").then(x => { snaps = x || []; if (tab === "donnees") render(); });
/* dataReady : toutes les copies ont été relues et la plus récente est en place ; la synchronisation attend ce moment */
const readyA = !NATIVE ? null : prefsRestore().then(again => again ? new Promise(() => {}) : nativeLoad()).then(o => {
  if (!o) { if (!demo) nativeSave(true); return; }
  if (demo || o.stamp > stampOf(S)) {
    const was = demo; S = o.data; fixStore(S); demo = false; try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} idbSave(); protectStorage(); runAuto(true); setSync("local"); render();
    if (was) toast(L("Vos données ont été retrouvées et restaurées."));
  }
});
setTimeout(() => { if (S) loadPhotos(); }, 800);
/* localStorage peut être en retard sur IndexedDB (écriture refusée car stockage plein) : on garde la copie la plus récente */
if (local) protectStorage();
const readyB = IDB.get("data").then(local ? d => {
  if (d && d.meta && Array.isArray(d.meta.accounts) && d.months && !demo && stampOf(d) > stampOf(S)) { S = d; fixStore(S); try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { lsFail = true; } runAuto(true); render(); }
  idbSave();
} : d => { if (d && d.meta && Array.isArray(d.meta.accounts) && demo) { S = d; fixStore(S); demo = false; localSave(); protectStorage(); runAuto(true); setSync(col ? "cloud" : "local"); render(); toast(L("Vos données ont été retrouvées et restaurées.")); } });
const dataReady = Promise.allSettled([readyA, readyB]);
dataReady.then(fxSoon); dataReady.then(bankDrain);
if (!ACT) dataReady.then(tutoAuto);
