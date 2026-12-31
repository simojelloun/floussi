"use strict";
/* ================= questions sur ses comptes, en une phrase =================
   « Combien en restaurants depuis le Ramadan ? » : la phrase est comprise sur l'appareil, par des règles (français, anglais, espagnol, arabe),
   puis la réponse est calculée avec les opérations enregistrées. Rien n'est envoyé, la question n'est pas gardée.
   Deux principes : la réponse dit toujours ce qui a été compris (quoi, quelle période), et un mot resté incompris est signalé.
   qParse(phrase) → ce qui est demandé ; qAnswer(demande) → les chiffres ; l'écran est dans resume.js. */

/* ---------- mots ---------- */
/* minuscules, sans accents ni voyelles arabes, chiffres arabes en chiffres latins, lettres arabes proches confondues */
const qNorm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\p{M}ـ]/gu, "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/œ/g, "oe").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ٱ/g, "ا");
const qAr = w => /[\u0600-\u06ff]/.test(w);
/* arabe : « بالمطاعم », « للسكن », « والنقل » → sans les petits mots collés devant */
const qBare = w => { if (!qAr(w)) return w; const m = w.match(/^[وف]?(?:بال|كال|لل|ال)(.{3,})$/); return m ? m[1] : w; };
/* une seule lettre collée (« بمراكش », « وتاكسي ») peut aussi faire partie du mot : on essaie les deux */
const qCut = w => qAr(w) && w.length > 4 && /^[بلكوف]/.test(w) ? w.slice(1) : "";
const qStem = w => { w = qBare(w); return qAr(w) ? w.replace(/(ات|ون|ين|ه)$/, m => w.length - m.length >= 3 ? "" : m) : w.length > 3 ? w.replace(/(es|s|x)$/, "").replace(/e$/, "") : w; };
/* une lettre d'écart au plus (faute de frappe) */
function qNear(a, b) {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
const qSame = (a, b) => { const x = qStem(a), y = qStem(b), xc = qCut(a), yc = qCut(b); if ((xc && qStem(xc) === y) || (yc && qStem(yc) === x)) return true; const n = Math.min(x.length, y.length); return x === y || (n >= 5 && Math.abs(x.length - y.length) <= 2 && (x.startsWith(y) || y.startsWith(x))) || (n >= 6 && x[0] === y[0] && qNear(x, y)); };
const qSet = s => new Set(qNorm(s).split(/\s+/).filter(Boolean));
/* mots de la question qui ne désignent rien à chercher */
const Q_STOP = qSet(`a ai as avons avez ont je j tu il elle on nous vous ils me m te mon ma mes ton ta tes son sa ses notre nos votre vos le la les l un une des du de d en au aux et ou dans sur pour par avec chez sans ce cet cette ces c ca cela est sont etait suis que qu qui quoi quel quelle quels quelles combien comment donne donner donnez montre montrer montrez dis dire moi affiche afficher svp stp merci bonjour
  depense depenses depenser depensent depensait consacre mis paye payes payee payees payer paie paient coute coutent coutes couter cout achete achetes acheter achat achats argent somme montant montants total totale totaux tout tous toute toutes facon ete fait faire ya y compte comptes operation operations t vraiment environ sorti sorties parti ci la meme encore seulement juste pendant durant lors pris prend beaucoup passe passee deja bien
  how much many did do does i my we our you your the an in on at of for to by with from is are was were have has had been it its that this what whats which where show tell give me please spend spent spending expense expenses pay paid pays cost costs buy bought purchase purchases money amount sum total all altogether account accounts transaction transactions much total overall over am so far during go goes going went and time lot taken took
  cuanto cuanta cuantos cuantas he ha hemos han yo mi mis tu tus su sus el los las lo una unos unas del al y o para con sin es son era que cual cuales donde como dime muestra muestrame dame gasto gastos gastado gaste gastar gastamos pagado pague pagar pagos pago costado cuesta comprado compre dinero importe suma todo todos toda todas cuenta cuentas operacion operaciones se por me va fue vez durante mucho
  كم شحال بكم ما ماذا اين فين هل في من على عن الي مع انا لي لدي عندي هو هي هذا هذه ذلك التي الذي و يا صرفت انفقت انفق اصرف صرف انفاق المصروف مصروف مصاريف المصاريف مصروفات نفقات النفقات دفعت ادفع دفع خلصت كلفني كلفتني تكلفه اشتريت شراء مالي المال مال فلوس فلوسي الفلوس مبلغ المبلغ مجموع المجموع اجمالي الاجمالي كل جميع حساب حسابي حسابات الحساب عمليه عمليات العمليات ديالي ديال قمت كان كانت تم خلال اثناء كنصرف صرفنا ذهبت مره لقد قد اريد اعرض اعطني`);
const Q_ACC_STOP = qSet("compte comptes account accounts cuenta cuentas حساب الحساب de du la le el the");

/* ---------- périodes ---------- */
const Q_MONTHS = ["janvier january enero يناير", "fevrier february febrero فبراير", "mars march marzo مارس", "avril april abril ابريل", "mai may mayo ماي مايو", "juin june junio يونيو", "juillet july julio يوليوز يوليو", "aout august agosto غشت اغسطس",
  "septembre september septiembre شتنبر سبتمبر", "octobre october octubre اكتوبر", "novembre november noviembre نونبر نوفمبر", "decembre december diciembre دجنبر ديسمبر"].reduce((o, l, i) => { l.split(" ").forEach(w => o[qNorm(w)] = i + 1); return o; }, {});
const Q_DAYS = ["dimanche sunday domingo الاحد", "lundi monday lunes الاثنين", "mardi tuesday martes الثلاثاء", "mercredi wednesday miercoles الاربعاء", "jeudi thursday jueves الخميس", "vendredi friday viernes الجمعه", "samedi saturday sabado السبت"].reduce((o, l, i) => { l.split(" ").forEach(w => o[qNorm(w)] = i); return o; }, {});
const Q_NUM = [["un une one uno una واحد"], ["deux two dos"], ["trois three tres ثلاثه ثلاث"], ["quatre four cuatro اربعه اربع"], ["cinq five cinco خمسه خمس"], ["six seis سته ست"], ["sept seven siete سبعه سبع"], ["huit eight ocho ثمانيه ثماني"], ["neuf nine nueve تسعه تسع"], ["dix ten diez عشره عشر"]]
  .reduce((o, [l], i) => { l.split(" ").forEach(w => o[w] = i + 1); return o; }, {douze: 12, twelve: 12, doce: 12});
const Q_UNIT = {d: "jours?|journees?|days?|dias?|(?:ال)?يوما?|(?:ال)?ايام", w: "semaines?|weeks?|semanas?|(?:ال)?اسبوع|(?:ال)?اسابيع|(?:ال)?سيمانه", m: "mois|months?|mes|meses|(?:ال)?شهر|(?:ال)?شهور|(?:ال)?اشهر", y: "ans?|annees?|years?|anos?|(?:ال)?سنه|(?:ال)?سنوات|(?:ال)?عام|(?:ال)?اعوام"};
const Q_UNITS = Object.values(Q_UNIT).join("|"), qUnit = w => Object.keys(Q_UNIT).find(k => new RegExp("^(?:" + Q_UNIT[k] + ")$").test(w));
const Q_SINCE = "(?:depuis|since|desde|منذ|من)", Q_ART = "(?:(?:le|la|les|l|the|el|los|las|du|de|d|of|del|mois|month|mes|شهر|debut|beginning|start|principio|principios|inicio|comienzo|بدايه|اول) )*";
const Q_LASTW = "derniers?|dernieres?|passes?|passees?|precedente?|pasad[oa]s?|anterior|الماضي|الماضيه|الفايت|الفايته|المنصرم", Q_THIS = "ce|cet|cette|this|current|est[ea]|هذا|هذه|هاد";
const qRe = s => new RegExp(" (?:" + s.replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[أإآ]/g, "ا") + ")(?= )");
const qClip = (y, m, d) => { const l = lastDay(y + "-" + pad(m)); return d > +l.slice(8) ? l : y + "-" + pad(m) + "-" + pad(d); };
const qYear = y => ({from: y + "-01-01", to: y + "-12-31", label: String(y), cmp: 1});
const qMon = ym => ({from: ym + "-01", to: lastDay(ym), label: cap1(monthName(ym)), cmp: 1});
const qAll = () => ({...presetRange("all"), label: L("Tout l'historique"), all: 1});
/* début et fin du dernier ramadan (ou Aïd) commencé avant t0, ou de celui d'une année donnée ; calendrier Umm al-Qura, à un jour près */
function qHijri(kind, t0, yr) {
  const [a, b] = {ramadan: [901, 930], fitr: [1001, 1003], adha: [1210, 1213]}[kind], n0 = hbN(yr ? yr + "-12-31" : t0);
  for (let n = n0, i = 0; i < 390; i++, n--) if (hbHijri(n) === a) {
    if (yr && hbD(n).slice(0, 4) !== String(yr)) return null;
    let e = n; while (e - n < 32 && hbHijri(e + 1) > a && hbHijri(e + 1) <= b) e++;
    return {from: hbD(n), to: hbD(e), label: {ramadan: L("Ramadan"), fitr: L("Aïd al-Fitr"), adha: L("Aïd al-Adha")}[kind], hij: 1};
  }
  return null;
}
/* saisons, par mois entiers : l'été va de juin à août */
const Q_SEAS = {}; ["ete summer verano الصيف", "automne autumn fall otono الخريف", "hiver winter invierno الشتاء", "printemps spring primavera الربيع"].forEach((l, i) => l.split(" ").forEach(w => Q_SEAS[w] = i));
function qSeas(i, t0, yr) {
  let y = yr || +t0.slice(0, 4), a = y + "-" + ["06", "09", "12", "03"][i]; if (!yr && a > t0.slice(0, 7)) { y--; a = y + a.slice(4); }
  return {from: a + "-01", to: lastDay(shiftMonth(a, 2)), label: cap1(monthName(a)) + " – " + monthName(shiftMonth(a, 2))};
}
/* dates et mois écrits en toutes lettres → jetons « d20260312 » (jour) et « m202603 » (mois) ; sans année : la dernière fois que c'est arrivé */
function qDates(raw, t0) {
  const ty = +t0.slice(0, 4), day = (d, m, y) => { d = +d; m = +m; if (!(d > 0 && d < 32 && m > 0 && m < 13)) return null; let yy = y ? +y + (+y < 100 ? 2000 : 0) : ty; if (!y && qClip(yy, m, d) > t0) yy--; return " d" + qClip(yy, m, d).replace(/-/g, "") + " "; };
  let s = raw.replace(/(\d{4})-(\d{1,2})-(\d{1,2})/g, (a, y, m, d) => day(d, m, y) || a).replace(/(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{4}|\d{2}))?(?!\d)/g, (a, d, m, y) => day(d, m, y) || a);
  s = " " + s.replace(/[^\p{L}\p{N}#]+/gu, " ").trim() + " ";
  s = s.replace(/ فال(?=[\u0600-\u06ff]{3})/g, " في ال"); /* darija : « فالشهر » */
  /* « ومارس », « بمارس » : le petit mot arabe est décollé du mois */
  s = s.replace(/ ([وبلف])([\u0600-\u06ff]{3,})(?= )/g, (a, p, w) => Q_MONTHS[w] ? " " + p + " " + w : a);
  const M = Object.keys(Q_MONTHS).join("|"), last = `(?: (?:de |del |of )?(?:l |la |el )?(?:an|annee|year|ano) (?:dernier|derniere|passee|pasado)| last year)`, Y = `(?: (?:de |del |of )?(20\\d\\d))?`;
  s = s.replace(new RegExp(` (\\d{1,2})(?:er|st|nd|rd|th)? (?:de |of )?(${M})${Y}(?= )`, "g"), (a, d, m, y) => day(d, Q_MONTHS[m], y) || a);
  s = s.replace(new RegExp(` (${M}) (\\d{1,2})(?:st|nd|rd|th)?${Y}(?= )`, "g"), (a, m, d, y) => day(d, Q_MONTHS[m], y) || a);
  s = s.replace(new RegExp(` (${M})(?:${Y}(?= )|(${last})(?= ))(?:(${last})(?= ))?`, "g"), (a, m, y, l1, l2) => { const mm = pad(Q_MONTHS[m]); let yy = y ? +y : ty; if (!y && (l1 || l2)) yy--; else if (!y && yy + "-" + mm > t0.slice(0, 7)) yy--; return " m" + yy + mm; });
  /* « du 3 au d20260310 » : le premier jour est dans le même mois */
  s = s.replace(/ (du|entre|from|between|del|de|من|بين) (?:le |the |el )?(\d{1,2})(?:er|st|nd|rd|th)? (au|to|al|a|et|and|y|و|الي) (?:le |the |el )?d(\d{6})(\d\d)(?= )/g, (a, x, d, z, ym, e) => +d <= +e ? ` ${x} d${ym}${pad(d)} ${z} d${ym}${e}` : a);
  return s;
}
const qTok = w => w[0] === "d" ? (x => ({from: x, to: x, label: cap1(longDate(x))}))(w.slice(1, 5) + "-" + w.slice(5, 7) + "-" + w.slice(7)) : qMon(w.slice(1, 5) + "-" + w.slice(5));
/* une période simple quelque part dans la phrase : {p, i, n} (position et longueur du morceau reconnu) */
function qSpan(s, t0) {
  const ym = t0.slice(0, 7), y = +t0.slice(0, 4), wd = (new Date(t0 + "T12:00:00").getDay() + 6) % 7, mon = addDays(t0, -wd);
  const num = w => +w || Q_NUM[w] || 0, back = {d: n => addDays(t0, 1 - n), w: n => addDays(t0, 1 - 7 * n), m: n => shiftMonth(ym, 1 - n) + "-01", y: n => shiftMonth(ym, 1 - 12 * n) + "-01"};
  /* « depuis 3 mois » compte de date à date ; « les 3 derniers mois » prend le mois en cours et les deux d'avant, comme dans les Stats */
  const ago = {d: n => addDays(t0, -n), w: n => addDays(t0, -7 * n), m: n => { const m = shiftMonth(ym, -n); return qClip(m.slice(0, 4), +m.slice(5), +t0.slice(8)); }, y: n => qClip(y - n, +t0.slice(5, 7), +t0.slice(8))};
  const lastN = (n, u) => n > 0 && n < 1000 ? {from: back[u](n), to: u === "m" || u === "y" ? lastDay(ym) : t0, label: "", cmp: u === "d" || u === "w" ? 1 : 0} : null;
  const cur = {d: () => ({from: t0, to: t0, label: L("Aujourd'hui")}), w: () => ({from: mon, to: addDays(mon, 6), label: L("Cette semaine"), cmp: 1}), m: () => qMon(ym), y: () => qYear(y)};
  const prev = {d: () => ({from: addDays(t0, -1), to: addDays(t0, -1), label: L("Hier")}), w: () => ({from: addDays(mon, -7), to: addDays(mon, -1), label: L("Semaine dernière"), cmp: 1}), m: () => qMon(shiftMonth(ym, -1)), y: () => qYear(y - 1)};
  const U = `(${Q_UNITS})`, N = `(\\d{1,3}|${Object.keys(Q_NUM).join("|")})`, lastY = "(?: (?:(?:de |del |of )?(?:l |la |el )?(?:an|annee|year|ano) (?:dernier|derniere|passee|pasado)|last year|العام الماضي|السنه الماضيه|(?:de |of )?(20\\d\\d)))?";
  const hij = (k, w) => [`(?:(?:mois|month|mes) (?:de |du |of )?|(?:شهر ))?(${Q_LASTW}|last )? ?(?:${w})(?: (?:${Q_LASTW}))?${lastY}`, (m, all) => { const old = m[2] || (/(an|annee|year|ano|العام|السنه) /.test(all) && / (an|annee|ano) (dernier|derniere|passee|pasado)|last year|العام الماضي|السنه الماضيه/.test(all) ? y - 1 : 0); return qHijri(k, t0, +old); }];
  const T = [
    ["([dm]\\d{8}|m\\d{6})", m => qTok(m[1])],
    hij("ramadan", "ramadhan|ramadan|رمضان"), hij("adha", "(?:l )?a[iy]d (?:al |el )?(?:adha|kebir|kbir)|eid (?:al |ul )?adha|fete du mouton|fete du sacrifice|fiesta del cordero|عيد الاضحي|العيد الكبير"), hij("fitr", "(?:l )?a[iy]d (?:al |el )?(?:fitr|seghir|sghir)|eid (?:al |ul )?fitr|petit aid|عيد الفطر|العيد الصغير"),
    ["(?:l )?aid|eid|العيد", () => { const l = ["fitr", "adha"].map(k => qHijri(k, t0)).filter(Boolean); return l.sort((a, b) => b.from.localeCompare(a.from))[0]; }],
    [`(?:cet |l |en |this |last |the |este |el |en el )(${Object.keys(Q_SEAS).join("|")})(?: dernier| pasado)?(?: (20\\d\\d))?|(?:في )?(الصيف|الشتاء|الربيع|الخريف)`, m => qSeas(Q_SEAS[m[1] || m[3]], t0, +m[2])],
    ["avant hier|day before yesterday|anteayer|antes de ayer|اول امس", () => ({from: addDays(t0, -2), to: addDays(t0, -2), label: L("Avant-hier")})],
    ["aujourd hui|today|hoy|اليوم", cur.d], ["hier|yesterday|ayer|امس|البارح|البارحه", prev.d],
    [`${Q_SINCE} hace ${N} ${U}|${Q_SINCE} ${N} ${U}`, m => { const n = num(m[1] || m[3]), u = qUnit(m[2] || m[4]); return n ? {from: ago[u](n), to: t0, label: ""} : null; }],
    [`(?:les |the |los |las )?(?:${N} (?:derniers|dernieres|last|past|ultim[oa]s) ${U}|(?:derniers|dernieres|last|past|ultim[oa]s|اخر) ${N} ${U}|${N} ${U} (?:${Q_LASTW}))`, m => { const n = num(m[1] || m[3] || m[5]), w = m[2] || m[4] || m[6]; return n ? lastN(n, qUnit(w)) : null; }],
    [`(?:l |la |le |el )?${U} (?:${Q_LASTW}|d avant)|(?:last|previous) ${U}|(?:l )?an dernier|اللي فات`, m => { const u = m[1] || m[2]; return prev[u ? qUnit(u) : "y"](); }],
    [`(?:${Q_THIS}) ${U}|(?:du|de la|de l|le|el|the|in the|of the) ${U}(?: en cours| actual)?|(?:ال)(?:شهر|سنه|اسبوع|عام)(?: الحالي| الحاليه| هذا)?`, (m, all) => { const w = m[1] || m[2] || all.trim().split(" ")[0]; return cur[qUnit(w)](); }],
    [`(${Object.keys(Q_DAYS).join("|")})(?: dernier| pasado| الماضي)?`, m => { let n = (new Date(t0 + "T12:00:00").getDay() - Q_DAYS[m[1]] + 7) % 7 || 7; const d = addDays(t0, -n); return {from: d, to: d, label: cap1(dayName(d))}; }],
    ["(?:annee |ano |year |عام |سنه )?(20\\d\\d)", m => qYear(+m[1])],
    ["depuis toujours|depuis le debut|toujours|all time|ever|since the beginning|from the start|desde siempre|desde el principio|siempre|tout l historique|todo el historial|منذ البدايه|دائما", qAll]
  ];
  for (const [re, f] of T) { const m = s.match(qRe(re)); if (!m) continue; const p = f(m, m[0].slice(1) + " "); if (p) return {p, i: m.index, n: m[0].length}; }
  return null;
}
/* la période demandée ; renvoie {p, s} : la période (ou null) et la phrase sans ce morceau */
function qPeriod(s, t0) {
  if (qRe("(?:mois|annee|semaine|an) prochaine?|next (?:week|month|year)|(?:mes|ano|semana) (?:proxim[oa]|que viene)|proxim[oa] (?:mes|ano|semana)|demain|tomorrow|manana|القادم|المقبل|القادمه|المقبله|غدا").test(s)) return {p: null, s, future: true};
  const a = qSpan(s, t0); if (!a) return {p: null, s};
  let {p, i, n} = a, cut = s.slice(0, i) + " " + s.slice(i + n), before = s.slice(0, i) + " ";
  /* « de X à Y », « entre X et Y » */
  const rest = cut.slice(i), join = rest.match(/^ +(?:au|a|et|to|and|until|y|al|hasta|jusqu a|jusqu au|الي|و|حتي) (?=\S)/), open = before.match(/ (?:du|de|entre|from|between|del|desde|depuis|من|بين)(?: le| la| l| the| el)? $/);
  if (join && open) {
    const b = qSpan(" " + rest.slice(join[0].length), t0);
    if (b && b.i <= 4) {
      let from = p.from, to = b.p.to; if (from > to) { from = (+from.slice(0, 4) - 1) + from.slice(4); }
      if (from <= to) return {p: {from, to, label: ""}, s: before.slice(0, open.index) + " " + rest.slice(join[0].length + b.i + b.n - 1) + " "};
    }
  }
  /* « depuis X », « depuis la fin de X », « avant X » */
  const end = before.match(new RegExp(` ${Q_SINCE}(?: la| el| the)? (?:fin|end|final|نهايه|اخر)(?: du| de| d| of| del)*(?: l| la| le| el| the)* $`)), since = !end && (before.match(new RegExp(` ${Q_SINCE} ${Q_ART}$`)) || /^ (?:depuis|since|desde|منذ)/.test(s.slice(i, i + n)) && ["", 0]);
  const bef = before.match(/ (?:avant|before|antes de|antes del|قبل)(?: le| la| l| the| el)* $/), after = before.match(/ (?:apres|after|despues de|despues del|بعد)(?: le| la| l| the| el)* $/);
  const strip = m => m && m.index != null ? before.slice(0, m.index) + " " + cut.slice(i) : cut, lab = p.label;
  if (end || after) return {p: {from: addDays(p.to, 1), to: t0, label: lab ? Lf("Après : {p}", {p: lab}) : "", hij: p.hij}, s: strip(end || after)};
  if (bef) return {p: {from: qAll().from, to: addDays(p.from, -1), label: lab ? Lf("Avant : {p}", {p: lab}) : ""}, s: strip(bef)};
  if (since && !p.all) return {p: {from: p.from, to: p.to > t0 || p.from <= t0 ? t0 : p.to, label: lab ? Lf("Depuis : {p}", {p: lab}) : "", hij: p.hij}, s: strip(since)};
  return {p, s: cut};
}

/* ---------- ce qui est demandé ---------- */
const Q_KIND = [
  ["last", "(?:la |le |ma |mon )?(?:derniere fois|dernier achat|dernier paiement|derniere depense|derniere operation)|quand|(?:the |my )?last (?:time|payment|purchase|expense|transaction)|when|(?:la |mi )?ultim[oa] (?:vez|pago|compra|gasto)|cuando|(?:ل)?اخر (?:مره|عمليه|مصروف|دفعه)|متي"],
  ["times", "combien de (?:fois|depenses|operations|paiements|achats)|nombre (?:de |d )(?:fois|depenses|operations|achats)|how many(?: times| expenses| purchases| transactions| payments)?|how often|cuant[oa]s (?:veces|gastos|compras|pagos|operaciones)|(?:كم|شحال)(?: من)? (?:مره|مرات|عمليه)|عدد (?:المرات|العمليات)"],
  ["top", "ou (?:part|passe|va|vont|partent) (?:mon |l )?(?:argent|sous|depenses)|(?:dans |en |sur )?(?:quoi|quelle categorie|quelles categories|quel poste|quels postes)(?=.* (?:plus|depense))|ou (?:est ce que )?(?:je |j ai )?(?:depense)[a-z]* (?:je )?le plus|(?:plus (?:gros|grosse|grande)s? )(?:categories?|postes?)|principales? categories?|top categor(?:y|ies)|(?:biggest|largest|highest|main) categor(?:y|ies)|where (?:does|did|is|has) (?:all )?my money(?: go| going| gone)?|where (?:do|did) i spend(?: the)? most|what (?:do|did) i spend(?: the)? most(?: on)?|en que (?:se va|gast[a-z]+|he gastado)(?: mi dinero)?(?: mas)?|a donde va mi dinero|donde (?:gast[a-z]+|he gastado) mas|(?:mayor|mayores|principal|principales) categorias?|(?:اين|فين) (?:يذهب|تذهب|ذهب|مشا|مشات|كيمشي|كتمشي|يمشي) (?:مالي|المال|فلوسي|اموالي|الفلوس)|(?:اكبر|اكثر|اهم) (?:فئه|الفئات|فئات)|(?:في )?(?:ماذا|اين) (?:اصرف|انفق|صرفت|انفقت) اكثر"],
  ["big", "(?:la |ma |mes |les )?(?:\\S+ )?plus (?:gross?e?s?|grande?s?|cheres?|chers?|importante?s?) (?:depenses?|achats?|paiements?|operations?)|(?:la |ma )?depense la plus (?:grosse|chere|elevee|importante)|(?:the |my )?(?:biggest|largest|highest|top) (?:expenses?|purchases?|payments?|spending)|most expensive(?: purchase| expense)?|(?:el |mi |mis )?(?:mayor|mayores) (?:gastos?|compras?|pagos?)|gastos? mas (?:grandes?|altos?|caros?)|(?:اكبر|اعلي|اغلي) (?:مصروف|مصاريف|المصاريف|نفقه|عمليه|مبلغ|شراء)"],
  ["owed", "(?:qui |que |on |combien )?(?:me|m) (?:doit|doivent)|(?:who )?owes? me|(?:quien )?me deben?|(?:من |كم |شحال )?(?:يدين|يدينون|كيسالني|كنسال|يسالني) (?:لي)?|لي عند"],
  ["owe", "(?:je |j )?(?:dois|doit) (?:je |encore )?(?:a |rembourser)|a qui (?:je )?dois(?: je)?|combien (?:je )?dois(?: je)?|(?:do )?i owe|debo|ادين|علي ل|كيسالوني"],
  ["left", "(?:il |qu il |que )?(?:me |m )?(?:reste|restait)(?: t il)?(?: il)?(?: a depenser)?|(?:je )?(?:peux|puis)(?: je)?(?: encore)? depenser|(?:can i|i can)(?: still)? spend|puedo gastar|(?:do i |have i |i )?(?:have |got |is )?(?:left|remaining)(?: to spend)?|(?:me )?quedan?|(?:كم |شحال )?(?:بقي|تبقي|يتبقي|باقي|بقا)(?: لي)?|ميزانيه"],
  ["bal", "solde|(?:combien )?(?:j ai|ai je)(?: je)? (?:sur|dans) (?:mon|mes|le|les) comptes?|balance|(?:how much )?(?:do i have|have i got|i have)(?: in| on)?|saldo|(?:cuanto )?tengo(?: en)?|رصيد|رصيدي|الرصيد"],
  ["net", "epargnee?s?|epargner|economise[srz]?|economies|mis(?:e)? de cote|garde|saved?|savings?|put aside|ahorrado|ahorre|ahorro|ahorros|ahorrar|وفرت|ادخرت|ادخار|التوفير|توفير|وفر|ادخر"],
  ["rev", "gagnee?s?|gagner|revenus?|recus?|recettes?|touchee?s?|encaisse|rentrees? d argent|earn(?:ed|ings)?|income|received?|made|make|ganado|gane|gano|ganar|ingresos?|ingresado|cobrado|recibido|ربحت|كسبت|دخل|دخلي|مداخيل|مداخيلي|المداخيل|الدخل|استلمت|قبضت"]
];
const Q_AVG = "(?:en )?moyenne|moyen|(?:on )?average|(?:en |de )?promedio|(?:de )?media|(?:ال)?متوسط|(?:ال)?معدل|في المتوسط", Q_PER = {d: "(?:par|chaque|per|each|every|a|por|cada|al) (?:jour|day|dia)|يوميا|(?:في|كل) يوم|في اليوم|daily", w: "(?:par|chaque|per|each|every|a|por|cada|a la) (?:semaine|week|semana)|اسبوعيا|كل اسبوع|في الاسبوع|weekly", m: "(?:par|chaque|per|each|every|a|por|cada|al) (?:mois|month|mes)|شهريا|كل شهر|في الشهر|monthly|mensuelle?s?|mensual(?:es)?"};
const Q_CMP = "(?:plus|moins|davantage|autant|more|less|fewer|mas|menos|اكثر|اقل)(?=.* (?:que|qu|than|as|de|del|من) )|par rapport|compare[rz]?|comparee?s?|compared|versus|vs|comparado|comparacion|en comparacion|مقارنه|قارن";
/* mots courants d'un même sujet, dans les quatre langues : « courses » mène à la catégorie Alimentation */
const Q_TOPICS = [
  ["c-alim", "alimentation alimentaire nourriture course epicerie supermarche food grocery groceries supermarket comida alimentacion supermercado تغذيه بقاله طعام اكل ماكله مواد غذائيه"], ["c-alim-rest", "restaurant resto restau restaurante eating مطعم مطاعم"],
  ["c-trans", "transport deplacement transporte نقل مواصلات تنقل تنقلات"], ["c-trans-carb", "carburant essence gasoil diesel fuel petrol gas gasolina combustible وقود بنزين مازوط"], ["c-log", "logement loyer housing rent vivienda alquiler سكن كراء ايجار"],
  ["c-fact", "facture bill utility utilities factura فاتوره فواتير"], ["c-sante", "sante medecin pharmacie health doctor medical pharmacy salud medico farmacia صحه طبيب صيدليه دواء ادويه"], ["c-lois", "loisir divertissement leisure entertainment ocio ترفيه"],
  ["c-shop", "shopping vetement habit clothes clothing ropa compra ملابس حوايج تسوق مشتريات"], ["c-educ", "education ecole scolarite school educacion escuela colegio تعليم مدرسه دراسه"], ["c-voy", "voyage vacance travel trip holiday viaje vacacion vacaciones سفر رحله عطله"],
  ["c-lois-sport", "sport gym deporte gimnasio رياضه"], ["r-sal", "salaire paie paye salary wage wages salario nomina sueldo راتب اجره صالير"]
].map(([id, w]) => [id, qNorm(w).split(" ")]);
function qTopicCats(w) {
  const out = new Set();
  for (const [id, ws] of Q_TOPICS) { if (!ws.some(x => qSame(x, w))) continue;
    const c = cat(id); if (c) out.add(id);
    S.meta.categories.forEach(c2 => { if (qNorm(c2.name).split(/[^\p{L}\p{N}]+/u).some(x => x.length > 2 && ws.some(y => qSame(x, y)))) out.add(c2.id); }); }
  return qKeepTops([...out]);
}
/* une sous-catégorie déjà comprise dans sa catégorie ne compte pas deux fois */
const qKeepTops = ids => ids.filter(id => { const c = cat(id); return c && !(c.parent && ids.includes(c.parent)); });
const qNameWords = n => qNorm(n).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !Q_STOP.has(w));
/* catégories nommées dans la phrase ; used reçoit les mots qui ont servi */
function qCats(words, used) {
  const best = words.map(() => ({s: 0, ids: []}));
  for (const c of S.meta.categories) {
    /* un nom fait seulement de mots courants (« Achats ») se cherche tel quel */
    let cw = qNameWords(c.name); if (!cw.length) continue;
    const hit = words.map((w, i) => cw.some(x => qSame(x, w)) ? i : -1).filter(i => i >= 0); if (!hit.length) continue;
    const s = new Set(hit.map(i => cw.findIndex(x => qSame(x, words[i])))).size / cw.length + (hit.some(i => cw.includes(words[i])) ? .01 : 0);
    for (const i of hit) { if (s > best[i].s + 1e-9) best[i] = {s, ids: [c.id]}; else if (Math.abs(s - best[i].s) < 1e-9) best[i].ids.push(c.id); }
  }
  const ids = new Set(); best.forEach((b, i) => { if (b.ids.length) { used.add(words[i]); b.ids.forEach(x => ids.add(x)); } });
  return qKeepTops([...ids]);
}
function qParse(text) {
  const t0 = today(), q = {text, kind: "dep", ids: [], accs: [], tag: "", words: [], unknown: [], cur: "", person: ""};
  let s = qDates(qNorm(text), t0);
  if (!s.trim()) return null;
  const eat = re => { const m = s.match(qRe(re)); if (!m) return null; s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); return m; };
  /* « plus que le mois dernier ? » : la période citée après est celle à laquelle on compare */
  const c = !["top", "big"].some(k => qRe(Q_KIND.find(x => x[0] === k)[1]).test(s)) && s.match(qRe(Q_CMP));
  if (c) { const left = s.slice(0, c.index) + " ", right = s.slice(c.index + c[0].length).replace(/ (?:que|qu|than|as|de|del|من) /, " "), b = qPeriod(right, t0);
    if (b.p) { const a = qPeriod(left, t0); let a2 = a.p ? a : qPeriod(b.s, t0); q.kind = "cmp"; q.vs = b.p; q.per = a2.p; if (!a.p && a2.p && a2.p.from < b.p.from) { q.vs = a2.p; q.per = b.p; } s = (a.p ? a.s + b.s : left + a2.s).replace(/ (?:rapport|que|qu|than|as) /g, " "); } }
  if (q.kind !== "cmp") {
    /* « par mois » est une moyenne, pas « ce mois » : à lire avant la période */
    const avg = eat(Q_AVG), per = Object.keys(Q_PER).find(k => eat(`(?:${Q_PER[k]})(?! (?:${Q_LASTW}|ago)(?= ))`));
    if (avg || per) { q.avg = per || "m"; eat(Q_AVG); }
    const early = Q_KIND.slice(0, 4).find(([, re]) => eat(re)); if (early) { q.kind = early[0]; if (q.kind === "last") while (eat(early[1])); if (q.kind === "top" || q.kind === "big") eat("(?:le |la |the |lo )?(?:plus|most|mas|اكثر)(?: cher| chere| caro)?"); }
    const p = qPeriod(s, t0); q.per = p.p; q.future = p.future; s = p.s;
    if (!early) { const k = Q_KIND.slice(4).find(([, re]) => eat(re)); if (k) { q.kind = k[0]; if (k[0] === "bal" || k[0] === "left") Q_KIND.slice(5, 7).forEach(([, re]) => eat(re)); } }
  } else if (eat(Q_KIND.find(x => x[0] === "rev")[1])) q.of = "rev";
  s = s.replace(/ [dm]\d{6,8}(?= )/g, " ");
  let words = s.trim().split(/ +/).filter(Boolean);
  /* devise d'affichage : « en euros » */
  words = words.filter(w => { const b = qBare(w), k = S.meta.currencies.find(x => [x.code, x.sym, x.plural, x.name, L(x.plural)].some(n => n && qNorm(n) === b) || (({MAD: "dirham dirhams dh dhs درهم دراهم", EUR: "euro euros اورو يورو", USD: "dollar dollars dolar dolares دولار"})[x.code] || "").split(" ").includes(b)); if (k) q.cur = k.code; return !k; });
  /* étiquette : « #voyage », ou son nom exact s'il ne désigne pas une catégorie */
  const tags = allTags(), hash = words.find(w => w[0] === "#" && w.length > 1);
  if (hash) { const g = tags.find(x => qNorm(x) === hash.slice(1)); if (g) q.tag = g; else q.unknown.push(hash); }
  words = words.filter(w => w[0] !== "#");
  if (q.kind === "owed" || q.kind === "owe") { const p = loanPeople().find(x => qNameWords(x.name).some(n => words.some(w => n === w || qBare(w) === n))); if (p) { q.person = p.key; words = words.filter(w => !qNameWords(p.name).some(n => n === w || qBare(w) === n)); } }
  /* un nom de catégorie passe avant les mots courants (« Achats », « Compte pro ») */
  const used = new Set(), sub = words.filter(w => !Q_STOP.has(w) && (w.length > 1 || /\d/.test(w)));
  /* compte : tous les mots de son nom sont dans la phrase */
  for (const a of S.meta.accounts) { const nw = qNorm(a.name).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !Q_ACC_STOP.has(w)); if (nw.length && nw.every(n => sub.some(w => qSame(n, w)))) { q.accs.push(a.id); nw.forEach(n => sub.forEach(w => { if (qSame(n, w)) used.add(w); })); } }
  /* « mon compte courant » : à défaut du nom entier, les comptes dont le nom contient ce mot */
  if (!q.accs.length && / (comptes?|accounts?|cuentas?|(ال)?حساب(ي|ات)?)(?= )/.test(qDates(qNorm(text), t0))) for (const a of S.meta.accounts) { const nw = qNorm(a.name).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !Q_ACC_STOP.has(w)), hit = sub.filter(w => nw.some(n => qSame(n, w))); if (hit.length) { q.accs.push(a.id); hit.forEach(w => used.add(w)); } }
  let left = sub.filter(w => !used.has(w)); q.ids = qCats(left, used); left = left.filter(w => !used.has(w));
  if (!q.ids.length && !q.accs.length && !left.length) { const full = cats("dep").concat(cats("rev")).find(x => { const n = qNorm(x.name); return n.length > 2 && !qNameWords(x.name).length && words.some((w, i) => i > 1 && qStem(w) === qStem(n) && /^(en|in|on|في|los?|las?|les?|mes|my|mis)$/.test(words[i - 1])); }); if (full) q.ids = [full.id]; }
  if (!q.tag && left.length) { const g = tags.find(x => left.includes(qNorm(x))); if (g) { q.tag = g; left = left.filter(w => w !== qNorm(g)); } }
  /* le reste se cherche dans les libellés des opérations, puis dans les mots courants d'une catégorie */
  if (left.length && !["owed", "owe", "bal", "left"].includes(q.kind)) {
    const notes = [], idx = allTx().filter(t => t.note && (t.t === "dep" || t.t === "rev") && qHas(t, {...q, words: [], per: null}, true)).map(t => qNorm(t.note).split(/[^\p{L}\p{N}]+/u));
    const inNotes = l => idx.some(n => l.every(w => n.some(x => x.length > 1 && qSame(x, w))));
    if (inNotes(left)) notes.push(...left); else { const one = left.find(w => !/^\d+$/.test(w) && inNotes([w])); if (one) notes.push(one); }
    q.words = notes; left = left.filter(w => !notes.includes(w));
  }
  if (!q.ids.length) { const hit = (q.words.length ? q.words : left).map(w => [w, qTopicCats(w)]).filter(x => x[1].length);
    if (hit.length) { const ids = qKeepTops([...new Set(hit.flatMap(x => x[1]))]); if (q.words.length) q.alt = ids; else { q.ids = ids; left = left.filter(w => !hit.some(x => x[0] === w)); } } }
  q.unknown.push(...left);
  /* « combien de salaire » : la catégorie dit qu'il s'agit d'un revenu */
  const kinds = new Set(q.ids.map(i => cat(i).kind));
  if (kinds.size === 1 && kinds.has("rev") && (q.kind === "dep" || q.kind === "cmp")) { if (q.kind === "dep") q.kind = "rev"; else q.of = "rev"; }
  else if (q.ids.length) { const k = q.kind === "rev" || q.of === "rev" ? "rev" : "dep"; if (kinds.size > 1) q.ids = q.ids.filter(i => cat(i).kind === k); else if (q.kind === "rev" && !kinds.has("rev")) q.kind = "dep"; }
  /* « combien j'ai en espèces » : le solde, pas les dépenses */
  if (q.kind === "dep" && q.accs.length && !q.ids.length && !q.words.length && !q.tag && !q.per && !q.avg && !words.some(w => Q_SPEND.has(w))) q.kind = "bal";
  /* la question a-t-elle un sens ? sinon on le dit, plutôt que de répondre à côté */
  q.ok = q.kind !== "dep" || !!(q.per || q.vs || q.avg || q.ids.length || q.accs.length || q.tag || q.words.length || q.cur) || words.some(w => Q_VERB.has(w));
  return q;
}
const Q_SPEND = qSet("depense depenses depenser paye payer coute spend spent spending expenses pay paid cost gastado gasto gastos gaste pagado صرفت انفقت المصاريف مصاريف مصروف دفعت المدفوع كنصرف صرفنا دفع achats achat sorti"), Q_VERB = new Set([...Q_SPEND, ...qSet("combien شحال كم cuanto much")]);

/* ---------- réponse ---------- */
/* l'opération est-elle concernée ? (loose : sans regarder le sens, pour chercher dans les libellés) */
function qHas(t, q, loose) {
  if (!loose && t.t !== (q.kind === "rev" || q.of === "rev" ? "rev" : "dep")) return false;
  if (q.per && (t.date < q.per.from || t.date > q.per.to)) return false;
  if (q.accs.length && !q.accs.includes(t.acc)) return false;
  if (q.ids.length && !q.ids.some(id => inCat(t, id))) return false;
  if (q.tag && !tagsOf(t).includes(q.tag)) return false;
  if (q.words.length) { const n = qNorm(t.note).split(/[^\p{L}\p{N}]+/u); if (!q.words.every(w => n.some(x => x.length > 1 && qSame(x, w)))) return false; }
  return true;
}
const qDaysN = (a, b) => hbN(b) - hbN(a) + 1;
/* montants et pourcentages isolés, pour rester lisibles dans une phrase en arabe */
const qIso = s => "\u2068" + s + "\u2069", qM = (v, c) => qIso(fmt(v, c)), qPc = p => qIso(Math.abs(p) + " %");
const qCurs = () => usedCurs().includes(base()) ? base() : usedCurs()[0];
const qList = (l, one, many) => plur(l, one, many);
/* période d'avant, comparable : pour une période en cours, le même nombre de jours */
function qBefore(p) {
  const t0 = today(); if (!p.cmp || p.from > t0) return null;
  const first = allTx().reduce((a, t) => t.date < a ? t.date : a, t0), known = x => x.from >= first || qDaysN(x.from, first) <= 6 ? x : null; /* pas de comparaison avec un temps où l'appli n'était pas encore utilisée */
  const now = p.to >= t0, f = p.from.slice(8) === "01" && p.to === lastDay(p.to.slice(0, 7));
  const pr = prevRange(p); if (!now) return known(pr);
  if (f && p.from.slice(0, 7) !== p.to.slice(0, 7)) return known({from: pr.from, to: qClip(+t0.slice(0, 4) - 1, +t0.slice(5, 7), +t0.slice(8))});
  if (f) { const m = shiftMonth(p.from.slice(0, 7), -1); return known({from: m + "-01", to: qClip(m.slice(0, 4), +m.slice(5), +t0.slice(8))}); }
  return known({from: pr.from, to: addDays(pr.from, qDaysN(p.from, t0) - 1)});
}
/* « 12 % de plus » ; null si l'écart ne veut rien dire */
function qDiff(now, was) { if (!(was > 0) || now < 0) return null; const p = Math.round((now - was) / was * 100); return p; }
const qMore = p => Math.abs(p) < 1 ? L("comme avant") : p > 0 ? (p > 300 ? L("beaucoup plus") : Lf("{p} de plus", {p: qPc(p)})) : Lf("{p} de moins", {p: qPc(p)});
function qAnswer(q0) {
  const t0 = today(), ym = t0.slice(0, 7), q = {...q0}, out = {kind: q.kind, what: "", when: "", big: null, lines: [], ops: [], rows: [], warn: [], per: false};
  if (q.unknown.length) out.warn.push(Lf("Je n'ai pas tenu compte de : {w}", {w: q.unknown.map(w => "« " + w + " »").join(", ")}));
  if (q.future) return {...out, miss: L("Je réponds sur les opérations déjà enregistrées, pas sur l'avenir. Pour la suite, regardez les Prévisions, en bas de l'Accueil.")};
  if (!q.ok || (q.unknown.length && !q.ids.length && !q.words.length && !q.accs.length && !q.tag && ["dep", "last", "times", "big", "cmp"].includes(q.kind)))
    return {...out, warn: [], miss: q.unknown.length ? Lf("Je n'ai rien trouvé pour {w} dans vos catégories, vos comptes ni vos libellés.", {w: q.unknown.map(w => "« " + w + " »").join(", ")}) : L("Je n'ai pas compris la question. Essayez avec une catégorie, un commerçant ou une période.")};
  const F = mkF(q.accs.length ? q.accs : S.meta.accounts.map(a => a.id), q.cur || (q.accs.length && new Set(q.accs.map(i => acc(i).cur)).size === 1 ? acc(q.accs[0]).cur : qCurs())), dc = F.out;
  const v = t => conv(t.amt, acc(t.acc).cur, dc), ok = x => t => F.has(acc(t.acc)) && qHas(t, x), sum = l => l.reduce((a, t) => a + v(t), 0), sign = x => (x < 0 ? "−" : "") + fmt(Math.abs(x), dc);
  const topic = [q.ids.map(catLabel).join(", "), q.words.length ? "« " + q.words.join(" ") + " »" : "", q.tag ? "#" + q.tag : "", q.accs.map(i => acc(i).name).join(", ")].filter(Boolean).join(" · ");
  const dates = p => rangeShort(p.from, p.to), when = p => [p.label, dates(p)].filter((x, i) => x && (i === 0 || p.from !== p.to || !p.label)).join(" · ");
  if (S.meta.accounts.filter(F.has).some(a => a.cur !== dc)) out.conv = Lf("Montants convertis en {c}.", {c: plural(dc)});
  /* prêts : qui me doit, à qui je dois */
  if (q.kind === "owed" || q.kind === "owe") {
    const side = q.kind === "owed" ? 1 : -1; out.what = side > 0 ? L("On vous doit") : L("Vous devez"); out.conv = "";
    const l = loanPeople().filter(p => !q.person || p.key === q.person).map(p => ({n: p.name, m: Object.fromEntries(Object.entries(p.net).filter(x => x[1] * side > 0).map(([c, x]) => [c, x * side]))})).filter(x => Object.keys(x.m).length);
    const tot = {}; l.forEach(x => Object.entries(x.m).forEach(([c, y]) => tot[c] = (tot[c] || 0) + y)); if (q.person) out.what += " · " + loanPeople().find(p => p.key === q.person).name;
    out.big = Object.keys(tot).length ? listAmounts(tot) : fmt(0, base()); out.rows = l.length > 1 ? l.map(x => ({n: x.n, v: listAmounts(x.m)})) : [];
    if (l.length === 1 && !q.person) out.lines.push(l[0].n); out.link = ["prets", L("Voir les prêts")]; return out;
  }
  /* « il me reste combien ? » : le budget de toutes les dépenses s'il y en a un, sinon le solde */
  const whole = q.kind === "left" && !q.ids.length && !q.accs.length && S.meta.budgets.find(x => !x.per && !x.cat);
  if (q.kind === "left" && (q.ids.length || whole)) {
    const b = whole || S.meta.budgets.find(x => !x.per && q.ids.includes(x.cat)) || S.meta.budgets.find(x => budLive(x) && q.ids.includes(x.cat)); out.what = topic; out.conv = "";
    if (!b) return {...out, miss: Lf("Vous n'avez pas de budget pour {c}. Ajoutez-en un pour suivre ce qu'il vous reste.", {c: topic}), link: ["budgets", L("Voir les budgets")]};
    const st = budgetState(b, ym), r = st.lim - st.spent; out.what = budName(b); out.when = b.per ? dates(b.per) : cap1(monthName(ym));
    out.big = (r < 0 ? "−" : "") + fmt(Math.abs(r), b.cur); out.lines.push(r < 0 ? Lf("Budget dépassé : {a} dépensés sur {b}.", {a: qM(st.spent, b.cur), b: qM(st.lim, b.cur)}) : Lf("Il vous reste cette somme : {a} dépensés sur {b}.", {a: qM(st.spent, b.cur), b: qM(st.lim, b.cur)}));
    out.link = ["budgets", L("Voir les budgets")]; return out;
  }
  if (q.kind === "left" || q.kind === "bal") {
    const l = S.meta.accounts.filter(F.has), d = q.per && q.per.to < t0 ? q.per.to : t0, tot = l.reduce((a, x) => a + conv(balAt(x, d), x.cur, dc), 0);
    out.what = L("Solde") + (q.accs.length ? " · " + topic : l.length > 1 ? " · " + L("Tous les comptes") : ""); out.when = cap1(longDate(d)); out.big = sign(tot);
    out.rows = l.length > 1 ? l.map(a => { const x = balAt(a, d); return {n: a.name, v: (x < 0 ? "−" : "") + fmt(Math.abs(x), a.cur)}; }) : []; return out;
  }
  if (q.kind === "last") {
    const l = allTx().filter(t => (t.t === "dep" || t.t === "rev") && F.has(acc(t.acc)) && qHas(t, q, true) && (q.ids.length || q.words.length || t.t === "dep")).sort(txCmp); out.what = [L("Dernière fois"), topic].filter(Boolean).join(" · ");
    if (!l.length) return {...out, miss: L("Aucune opération ne correspond.")};
    const n = hbN(t0) - hbN(l[0].date); out.big = cap1(longDate(l[0].date)); out.lines.push([n > 0 ? Lf("Il y a {n}", {n: plur(n, L("jour"), L("jours"))}) : n === 0 ? L("Aujourd'hui") : "", qM(l[0].amt, acc(l[0].acc).cur)].filter(Boolean).join(" · ")); out.ops = l.slice(0, 3); out.conv = ""; return out;
  }
  if (q.kind === "cmp") {
    const A = q.per || (q.vs.from.slice(0, 7) === q.vs.to.slice(0, 7) && fullMonth(q.vs) ? qMon(ym) : q.vs.to.slice(5) === "12-31" && q.vs.from.slice(5) === "01-01" ? qYear(+ym.slice(0, 4)) : null) || {from: t0, to: t0, label: L("Aujourd'hui")};
    let B = q.vs, a = A, part = false;
    if (!q.per && qDaysN(B.from, B.to) === 7) a = {from: addDays(t0, -((new Date(t0 + "T12:00:00").getDay() + 6) % 7)), to: t0, label: L("Cette semaine")};
    /* période en cours : on compare le même nombre de jours */
    if (a.to >= t0 && a.from < t0 && B.to < a.from) { const n = qDaysN(a.from, t0); const e = addDays(B.from, n - 1); if (e < B.to) { B = {...B, to: e}; part = true; } a = {...a, to: t0}; }
    const x = sum(allTx().filter(ok({...q, per: a}))), y = sum(allTx().filter(ok({...q, per: B}))), p = qDiff(x, y);
    out.what = [q.of === "rev" ? L("Revenus") : L("Dépenses"), topic].filter(Boolean).join(" · "); out.big = p == null ? sign(x - y) : cap1(qMore(p));
    out.rows = [{n: when(a), v: sign(x)}, {n: when(B), v: sign(y)}]; if (part) out.lines.push(L("Même nombre de jours des deux côtés, pour une comparaison juste.")); return out;
  }
  if (q.avg && q.kind !== "net" && q.kind !== "rev") q.kind = "dep";
  /* moyenne : sans période, les 6 derniers mois complets */
  let asked = !!q.per;
  if (!q.per) {
    const first = allTx().reduce((a, t) => (t.t === "dep" || t.t === "rev") && t.date < a ? t.date : a, t0), f0 = first.slice(8) === "01" ? first.slice(0, 7) : shiftMonth(first.slice(0, 7), 1);
    if (q.avg && f0 < ym) { const m = shiftMonth(ym, -6), f = f0 > m ? f0 : m; q.per = {from: f + "-01", to: lastDay(shiftMonth(ym, -1)), label: ""}; }
    else q.per = qMon(ym);
  }
  const p = out.p = q.per; out.per = true; out.when = when(p); if (p.hij) out.conv = [L("Les dates du calendrier musulman sont données à un jour près."), out.conv].filter(Boolean).join(" ");
  if (!asked) out.lines.push(q.avg && p.to < t0 ? L("Moyenne sur vos derniers mois complets.") : L("Vous n'avez pas donné de période : voici ce mois-ci."));
  const per = (x, u) => { const end = p.to < t0 ? p.to : t0, n = Math.max(1, qDaysN(p.from, end)), whole = p.from.slice(8) === "01" && end === lastDay(end.slice(0, 7)); let k = u === "d" ? n : u === "w" ? n / 7 : 0;
    if (u === "m") { k = 0; if (whole) for (let m = p.from.slice(0, 7); m <= end.slice(0, 7); m = shiftMonth(m, 1)) k++; else k = n / 30.44; } return Math.round(x / Math.max(1, k)); };
  const perL = {d: L("par jour"), w: L("par semaine"), m: L("par mois")}[q.avg];
  if (q.kind === "net") {
    const f = flowsBetween(p.from, p.to, F), n = f.rev - f.dep; out.what = [n < 0 ? L("Dépensé de plus que gagné") : L("Épargné"), topic, perL].filter(Boolean).join(" · "); out.big = sign(q.avg ? per(n, q.avg) : n);
    out.rows = [{n: L("Revenus"), v: fmt(f.rev, dc)}, {n: L("Dépenses"), v: fmt(f.dep, dc)}]; if (f.rev > 0 && n > 0) out.lines.push(Lf("Soit {p} de vos revenus.", {p: qPc(Math.round(n / f.rev * 100))}));
    if (q.ids.length) out.warn.push(L("L'épargne se calcule sur toutes les catégories.")); return out;
  }
  const l = allTx().filter(ok(q)), tot = sum(l), n = l.length; out.kind2 = q.kind === "rev" ? "rev" : "dep";
  if (q.kind === "top") {
    const by = {}; l.forEach(t => { const k = topOf(t.cat); by[k] = (by[k] || 0) + v(t); }); const r = Object.entries(by).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    out.what = [L("Où part l'argent"), topic].filter(Boolean).join(" · "); if (!r.length) return {...out, miss: L("Aucune dépense sur cette période.")};
    out.big = catName(r[0][0]); out.lines.push(Lf("{v}, soit {p} de vos dépenses.", {v: qM(r[0][1], dc), p: qPc(Math.round(r[0][1] / Math.max(1, tot) * 100))}));
    out.rows = r.slice(0, 5).map(([c, x]) => ({n: catName(c), v: fmt(x, dc), c, w: x / r[0][1]})); return out;
  }
  if (q.kind === "big") {
    const b = bigDeps(l, dc, 5); out.what = [L("Plus grosse dépense"), topic].filter(Boolean).join(" · "); if (!b.length) return {...out, miss: L("Aucune dépense sur cette période.")};
    out.big = fmt(b[0].v, dc); out.lines.push((b[0].t.note || (b[0].g.length > 1 ? L("Opération répartie") : catName(b[0].t.cat))) + " · " + longDate(b[0].t.date)); out.bigs = b; return out;
  }
  const word = q.kind === "rev" ? L("Revenus") : L("Dépenses"), cnt = new Set(l.map(t => t.grp || t.id)).size;
  if (q.kind === "times") { out.what = topic || word; out.big = cnt === 1 ? cap1(L("une fois")) : cnt + " " + L("fois"); if (n) out.lines.push(Lf("{v} en tout, {a} à chaque fois en moyenne.", {v: qM(tot, dc), a: qM(Math.round(tot / cnt), dc)})); out.ops = l.sort(txCmp); return out; }
  out.what = [topic || word, perL].filter(Boolean).join(" · "); out.big = sign(q.avg ? per(tot, q.avg) : tot);
  if (!n) out.lines.push(q.kind === "rev" ? L("Aucun revenu enregistré sur cette période.") : L("Aucune dépense enregistrée sur cette période."));
  else if (q.avg) out.lines.push(Lf("{v} en tout sur la période.", {v: qM(tot, dc)}));
  else {
    const all = q.ids.length || q.words.length || q.tag ? flowsBetween(p.from, p.to, F)[q.kind === "rev" ? "rev" : "dep"] : 0, sh = all > 0 ? Math.round(tot / all * 100) : 0;
    out.lines.push(plur(cnt, L("opération"), L("opérations")) + (sh >= 1 && sh <= 100 ? " · " + (q.kind === "rev" ? Lf("{p} de vos revenus", {p: qPc(sh)}) : Lf("{p} de vos dépenses", {p: qPc(sh)})) : ""));
    const b = qBefore(p), w = b ? sum(allTx().filter(ok({...q, per: b}))) : 0, d = b ? qDiff(tot, w) : null;
    if (d != null) out.lines.push(Lf("{x} : {v} du {a} au {b}.", {x: cap1(qMore(d)), v: qM(w, dc), a: qIso(dm(b.from)), b: qIso(dm(b.to))}));
  }
  if (q.ids.length > 1) out.rows = q.ids.map(id => ({n: catLabel(id), v: fmt(sum(l.filter(t => inCat(t, id))), dc)}));
  if (q.alt && q.alt.length) out.alt = {ids: q.alt, label: q.alt.map(catLabel).join(", ")};
  out.ops = l.sort(txCmp); return out;
}
