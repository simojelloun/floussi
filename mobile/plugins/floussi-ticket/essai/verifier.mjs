// Passe dans js/ticket.js ce que Vision a lu (sortie de main.swift sur l'entrée standard) et vérifie le résultat des tickets fictifs de tests/tickets/.
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const js = join(dirname(fileURLToPath(import.meta.url)), "../../../../js");
const src = f => readFileSync(join(js, f), "utf8").replace(/^"use strict";/, "");
const ctx = vm.createContext({ LANG: "fr", LOCALE: "fr-FR", DEC: ",", Intl, console, window: {}, document: {}, S: null });
const def = /const norm = .*/.exec(src("import-csv.js"))[0];
const jours = /^(?:const|function) addDays\b.*$/m.exec(["utilitaires.js", "calculs.js", "vues.js", "recurrentes.js", "donnees.js", "calendrier.js"].map(src).join("\n"));
vm.runInContext([src("utilitaires.js"), def, src("utilitaires.js").includes("addDays =") ? "" : jours ? jours[0] : "", "const guessWords = n => norm(n).split(/\\s+/);", src("ticket.js")].join("\n"), ctx);

const ATTENDU = { marjane: [23745, "28/12/2026"], carrefour: [4387, "05/12/2026"], "cafe-ar": [4500, "20/12/2026"] };
let faux = 0;
for (const l of readFileSync(0, "utf8").split("\n").filter(Boolean)) {
  const { f, items } = JSON.parse(l), k = basename(f, ".jpg"); ctx.items = items;
  const { rows, r } = JSON.parse(vm.runInContext("(() => { const rows = ticketRows(items); return JSON.stringify({rows, r: ticketParse(rows)}); })()", ctx));
  const ok = r.amt === ATTENDU[k][0]; if (!ok) faux++;
  console.log((ok ? "✓ " : "✗ ") + k, JSON.stringify(r)); if (!ok || process.env.DETAIL) console.log(rows.map(x => "    " + x.s + "  #" + Math.round(x.c)).join("\n"));
}
if (faux) { console.error(faux + " ticket(s) mal lu(s)."); process.exitCode = 1; }
