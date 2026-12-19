/* V6.1: Sprachsteuerung mit Korrektur.
   Ablauf: Sprechen (Browser-Spracherkennung oder Diktat der iPhone-Tastatur)
   → Text korrigierbar → Interpretation korrigierbar → erst nach Bestätigung speichern.
   Gelernte Korrekturen ("gehört" → "gemeint") liegen lokal in der Datenbank. */
"use strict";
const VoiceControl = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const MONTHS = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
  const MONTH_RE = "(januar|jänner|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|mär|mrz|apr|jun|jul|aug|sep|sept|okt|nov|dez)";
  const DAYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
  const NUM = { null: 0, eins: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, hundert: 100 };
  const ONES = { ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
  const KINDS = {
    task: "Aufgabe / Termin",
    fault: "Störung",
    shift: "Schichtbuch",
    action: "Maßnahme",
    handover: "Schichtübergabe",
    kvp: "KVP",
    note: "Notiz",
    complete: "Erledigen",
    nav: "Öffnen",
    print: "Drucken",
    search: "Suchen",
  };
  const CATEGORY_HINTS = [
    [/sensor|lichtschranke|initiator|näherungsschalter|kamera/i, "Sensorik"],
    [/elektr|sicherung|motorschutz|kabel|stecker|spannung/i, "Elektrik"],
    [/pneumat|hydraul|druckluft|ventil|zylinder|druckabfall|leck/i, "Pneumatik / Hydraulik"],
    [/sps|steuerung|software|programm|hmi|roboter.*programm/i, "Steuerung / Software"],
    [/greifer|lager|kette|riemen|getriebe|mechan|verschleiß|klemmt|förderband|band steht/i, "Mechanik"],
    [/material|charge|rohteil|zulieferteil/i, "Material / Zulieferteil"],
    [/werkzeug|rüst/i, "Werkzeug / Rüsten"],
    [/messung|messmittel|ausschuss|n\.?i\.?o|qualität/i, "Qualität / Messung"],
  ];
  const NAV = [
    [/kalender/, () => setView("calendar"), "Kalender"],
    [/aufgaben(liste)?/, () => setView("tasks"), "Aufgaben"],
    [/(start|übersicht|startseite)/, () => setView("home"), "Start"],
    [/(cockpit|arbeit)/, () => { workTab = "home"; workHomeMode = "overview"; setView("work"); }, "Cockpit"],
    [/(werkzeuge?|rechner)/, () => { workTab = "home"; workHomeMode = "tools"; setView("work"); }, "Werkzeuge"],
    [/druck ?center/, () => PrintCenter.show("menu"), "Druckcenter"],
    [/checklisten?/, () => { setView("work"); openWorkTab("tool:checklist"); }, "Checklisten"],
    [/schichtplan/, () => setView("shift"), "Schichtplan"],
    [/(wochenplan|woche)/, () => setView("weekly"), "Wochenplan"],
    [/kanban/, () => setView("board"), "Kanban"],
    [/statistik/, () => setView("stats"), "Statistik"],
    [/erinnerungen/, () => { hubTab = "reminders"; setView("hub"); }, "Erinnerungen"],
    [/(einstellungen|sicherung|backup)/, () => { hubTab = "update"; setView("hub"); }, "App & Sicherung"],
    [/störungen/, () => { setView("work"); openWorkTab("fault"); }, "Störungen"],
    [/maßnahmen/, () => { setView("work"); openWorkTab("action"); }, "Maßnahmen"],
    [/schichtbuch/, () => { setView("work"); openWorkTab("shift"); }, "Schichtbuch"],
    [/(oee|leistung)/, () => { setView("work"); openWorkTab("oee"); }, "OEE"],
    [/(pareto|störungsanalyse)/, () => { setView("work"); openWorkTab("pareto"); }, "Störungsanalyse"],
    [/(parameter|grenzwerte)/, () => { setView("work"); openWorkTab("parameter"); }, "Prozessparameter"],
    [/wartung/, () => { setView("work"); openWorkTab("maintenance"); }, "Wartung"],
    [/(notizen|notizbuch)/, () => { hubTab = "notes"; setView("hub"); }, "Notizbuch"],
    [/projekte/, () => { hubTab = "projects"; setView("hub"); }, "Projekte"],
  ];
  const PRINTS = [
    [/übergabe/, "handover", "Schichtübergabe"],
    [/aufgaben/, "tasks", "Aufgabenliste"],
    [/woche/, "week", "Wochenplan"],
    [/(monat|kalender)/, "month", "Monatskalender"],
    [/wartung/, "maintenance", "Wartungsplan"],
    [/oee/, "oee", "OEE-Bericht"],
    [/(pareto|störungsanalyse)/, "pareto", "Störungsanalyse"],
    [/(technisch|bericht)/, "techreport", "Technischer Bericht"],
    [/störungen/, "worklist", "Störungsliste"],
    [/parameter|einstellblatt/, "parameters", "Parameterübersicht"],
  ];

  /* ---------- helpers ---------- */
  const lc = (s) => String(s || "").toLocaleLowerCase("de");
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const squash = (s) => lc(s).replace(/[^a-z0-9äöüß]/g, "");
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m || !n) return m + n;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function wordNum(w) {
    w = lc(w).replace(/ss/g, "ß").replace(/ue/g, "ü").replace(/oe/g, "ö").replace(/ae/g, "ä");
    if (Object.hasOwn(NUM, w)) return NUM[w];
    const c = /^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und(zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig)$/.exec(w);
    if (c) return ONES[c[1]] + NUM[c[2]];
    const h = /^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)?hundert(.*)$/.exec(w);
    if (h) {
      const rest = h[2] ? wordNum(h[2].replace(/^und/, "")) : 0;
      return rest == null ? null : (h[1] ? ONES[h[1]] : 1) * 100 + rest;
    }
    return null;
  }
  const keyOf = (d) => dayKey(d);
  function nextWeekday(base, wd, nextWeek) {
    if (nextWeek) {
      const mon = parseDay(monday(base));
      mon.setDate(mon.getDate() + 7 + ((wd + 6) % 7));
      return keyOf(mon);
    }
    const d = parseDay(base);
    d.setDate(d.getDate() + (((wd - d.getDay() + 7) % 7) || 7));
    return keyOf(d);
  }
  function monthIndex(name) {
    const n = lc(name).replace("maerz", "märz").replace("jänner", "januar");
    const i = MONTHS.findIndex((m) => m.startsWith(n.slice(0, 3)));
    return i;
  }

  /* ---------- correction ---------- */
  function applyCorrections(text, rules = voice.corrections) {
    const applied = [];
    let out = String(text || "");
    for (const r of [...rules].sort((a, b) => b.from.length - a.from.length)) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${esc(r.from)})(?=$|[^\\p{L}\\p{N}])`, "giu");
      if (re.test(out)) {
        out = out.replace(re, (_, pre) => pre + r.to);
        applied.push(r);
      }
    }
    return { text: out, applied };
  }
  // Built-in normalisation of typical dictation results.
  function normalize(text) {
    let s = " " + String(text || "").replace(/\s+/g, " ").trim() + " ";
    // spelled letters "M B G L" → "MBGL" (only sequences of 2+ single letters)
    {
      const out = [];
      let buf = [];
      for (const w of s.trim().split(" ")) {
        if (/^[A-Za-zÄÖÜ]$/.test(w)) buf.push(w);
        else {
          if (buf.length >= 2) out.push(buf.join("").toUpperCase());
          else out.push(...buf);
          buf = [];
          out.push(w);
        }
      }
      if (buf.length >= 2) out.push(buf.join("").toUpperCase());
      else out.push(...buf);
      s = " " + out.join(" ") + " ";
    }
    s = s.replace(/\s+doppelpunkt\s+/gi, ":");
    s = s.replace(/\b(eine|ein|einen)\s+(halbe)\s+stunde\b/gi, "30 Minuten");
    s = s.replace(/\banderthalb\s+stunden\b/gi, "90 Minuten");
    s = s.replace(/\b(eine\s+)?viertelstunde\b/gi, "15 Minuten");
    s = s.replace(/\b(eine|ein|einen)\s+(minute|stunde|tag|woche|uhr)\b/gi, "1 $2");
    s = s.replace(/[\p{L}]+/gu, (w) => {
      if (/^(ein|eine|einen|einem|einer|eines|acht)$/i.test(w)) return w; // Artikel / "acht geben"
      const n = wordNum(w);
      return n == null ? w : String(n);
    });
    // "acht" only as number when used with Uhr/Minuten/Station
    s = s.replace(/\bacht(?=\s+(uhr|minuten?|stunden?|tage?n?|wochen?))/gi, "8").replace(/\b(station|um|halb|vor|nach|gegen|ab)\s+acht\b/gi, "$1 8");
    return s.trim();
  }

  /* ---------- parser ---------- */
  function take(state, re, fn) {
    const m = re.exec(state.rest);
    if (!m) return null;
    const v = fn ? fn(m) : m;
    if (v === null || v === undefined || v === false) return null;
    state.rest = (state.rest.slice(0, m.index) + " " + state.rest.slice(m.index + m[0].length)).replace(/\s+/g, " ");
    return v;
  }
  function parseTime(state) {
    const day = /\b(nachmittags?|abends?|am nachmittag|am abend)\b/i.test(state.rest),
      early = /\b(morgens|früh|frühmorgens|nachts|in der nacht)\b/i.test(state.rest);
    if (day) state.rest = state.rest.replace(/\b(nachmittags?|abends?|am nachmittag|am abend)\b/i, " ");
    const t = parseTimeRaw(state);
    if (!t) return "";
    let hh = +t.slice(0, 2);
    // "um drei" im Alltag meist 15 Uhr; "nachmittags/abends" immer +12
    if ((day && hh < 12) || (state.task && !early && hh >= 1 && hh <= 6)) hh += 12;
    return `${pad(hh % 24)}:${t.slice(3)}`;
  }
  function parseTimeRaw(state) {
    const h = (n) => (n >= 0 && n <= 23 ? n : null);
    return (
      take(state, /\b(?:um\s+)?halb\s+(\d{1,2})(?:\s*uhr)?\b/i, (m) => (h(+m[1] - 1) === null ? null : `${pad((+m[1] + 23) % 24)}:30`)) ||
      take(state, /\b(?:um\s+)?viertel\s+nach\s+(\d{1,2})(?:\s*uhr)?\b/i, (m) => (h(+m[1]) === null ? null : `${pad(+m[1])}:15`)) ||
      take(state, /\b(?:um\s+)?viertel\s+vor\s+(\d{1,2})(?:\s*uhr)?\b/i, (m) => (h(+m[1]) === null ? null : `${pad((+m[1] + 23) % 24)}:45`)) ||
      take(state, /\b(?:um\s+|ab\s+|gegen\s+)?(\d{1,2})\s*(?::|uhr\s+)(\d{2})(?:\s*uhr)?\b/i, (m) => (h(+m[1]) === null || +m[2] > 59 ? null : `${pad(+m[1])}:${m[2]}`)) ||
      take(state, /\b(?:um\s+|ab\s+|gegen\s+)?(\d{1,2})\s*uhr\b/i, (m) => (h(+m[1]) === null ? null : `${pad(+m[1])}:00`)) ||
      take(state, /\bum\s+(\d{1,2})\b(?!\s*(?:minuten?|stunden?|tage?|stück))/i, (m) => (h(+m[1]) === null ? null : `${pad(+m[1])}:00`)) ||
      ""
    );
  }
  function inferYear(d, m, past, today) {
    let y = +today.slice(0, 4);
    const k = `${y}-${pad(m + 1)}-${pad(d)}`;
    if (past) return k > today ? `${y - 1}-${pad(m + 1)}-${pad(d)}` : k;
    return dayDiff(k, today) < -30 ? `${y + 1}-${pad(m + 1)}-${pad(d)}` : k;
  }
  function parseDate(state, today, past) {
    const valid = (k) => (validDay(k) ? k : null);
    let due = false;
    const pre = "(?:(am|bis(?:\\s+zum)?|zum|ab|vom|seit)\\s+)?";
    const mark = (m) => {
      if (m && /^bis/i.test(m)) due = true;
    };
    const r =
      take(state, new RegExp(`\\b${pre}(\\d{1,2})\\.?\\s*${MONTH_RE}\\.?(?:\\s+(\\d{4}))?\\b`, "i"), (m) => {
        const mi = monthIndex(m[3]);
        if (mi < 0) return null;
        mark(m[1]);
        return valid(m[4] ? `${m[4]}-${pad(mi + 1)}-${pad(+m[2])}` : inferYear(+m[2], mi, past, today));
      }) ||
      take(state, new RegExp(`\\b${pre}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})?`, "i"), (m) => {
        mark(m[1]);
        const y = m[4] ? (m[4].length === 2 ? "20" + m[4] : m[4]) : null;
        return valid(y ? `${y}-${pad(+m[3])}-${pad(+m[2])}` : inferYear(+m[2], +m[3] - 1, past, today));
      }) ||
      take(state, /\b(?:(bis)\s+)?(?:für\s+)?(heute|übermorgen|morgen|vorgestern|gestern)\b/i, (m) => {
        mark(m[1]);
        return plusDays(today, { heute: 0, morgen: 1, übermorgen: 2, gestern: -1, vorgestern: -2 }[lc(m[2])]);
      }) ||
      take(state, /\b(?:(bis)\s+)?(?:in\s+)?(\d+)\s+(tag|tagen|woche|wochen|monat|monaten)\b/i, (m) => {
        if (!/\bin\s/i.test(m[0]) && !m[1]) return null;
        mark(m[1]);
        const n = +m[2], u = lc(m[3]);
        if (u.startsWith("tag")) return plusDays(today, n);
        if (u.startsWith("woche")) return plusDays(today, 7 * n);
        const d = parseDay(today);
        d.setMonth(d.getMonth() + n);
        return keyOf(d);
      }) ||
      take(state, new RegExp(`\\b(?:(am|bis(?:\\s+zum)?)\\s+)?(?:(nächsten|kommenden|nächster|nächste)\\s+)?(${DAYS.join("|")})\\b`, "i"), (m) => {
        mark(m[1]);
        return nextWeekday(today, DAYS.indexOf(lc(m[3])), !!m[2]);
      }) ||
      take(state, /\b(?:(bis)\s+)?(?:nächste|kommende)\s+woche\b/i, (m) => {
        mark(m[1]);
        return plusDays(monday(today), 7);
      }) ||
      "";
    return { date: r, due };
  }
  function matchLine(state) {
    const lines = prodLines();
    if (!lines.length) return "";
    const explicit = /\b(?:an\s+(?:der\s+)?(?:anlage|linie)\s+|an\s+|anlage\s+|linie\s+)([A-Za-zÄÖÜäöü0-9\-]{2,20})\b/i;
    const tryName = (w) => {
      const q = squash(w);
      if (!q) return "";
      const exact = lines.find((l) => squash(l) === q);
      if (exact) return exact;
      const near = lines.filter((l) => squash(l).length >= 3 && lev(squash(l), q) <= (q.length >= 5 ? 2 : 1));
      return near.length === 1 ? near[0] : "";
    };
    let found = take(state, explicit, (m) => tryName(m[1]) || null);
    if (found) return found;
    for (const w of state.rest.split(/\s+/)) {
      const hit = lines.find((l) => squash(l) === squash(w) && squash(w).length >= 2);
      if (hit) {
        take(state, new RegExp(`\\b(?:an\\s+(?:der\\s+)?)?${esc(w)}\\b`, "i"));
        return hit;
      }
    }
    return "";
  }
  function matchStation(state) {
    const stPrefix = [...workRecords, ...productionRecords].some((r) => /^ST\s?\d+/i.test(r.station || ""));
    return (
      take(state, /\b(?:an\s+)?station\s+([A-Za-z]{0,3}\s?\d{1,4}[a-z]?)\b/i, (m) => {
        const v = m[1].replace(/\s/g, "");
        return /^\d/.test(v) ? (stPrefix ? "ST" + v : "Station " + v) : v.toUpperCase();
      }) ||
      take(state, /\b(ST)\s?(\d{1,4})\b/i, (m) => "ST" + m[2]) ||
      ""
    );
  }
  function matchTopic(state) {
    return (
      take(state, /\b(?:im\s+|unter\s+)?thema\s+([\p{L}&\- ]{2,40}?)(?=$|[,.;]|\s(?:am|um|bis|heute|morgen|übermorgen|wichtig|dringend|priorität|mit)\b)/iu, (m) => {
        const q = lc(m[1].trim());
        const list = allTopics();
        return list.find((t) => lc(t) === q) || list.find((t) => lc(t).startsWith(q)) || list.find((t) => lc(t).split(/[\s&]+/).some((w) => w && (w === q || (q.length >= 4 && w.startsWith(q))))) || m[1].trim().replace(/^./, (c) => c.toUpperCase());
      }) || ""
    );
  }
  function matchPriority(state) {
    return (
      take(state, /\b(?:mit\s+)?(?:(?:sehr\s+)?(?:wichtig|dringend|eilig)|hohe[rn]?\s+priorität|priorität\s+hoch)\b/i, () => "high") ||
      take(state, /\b(?:mit\s+)?(?:niedrige[rn]?\s+priorität|priorität\s+niedrig|unwichtig|nicht\s+dringend)\b/i, () => "low") ||
      ""
    );
  }
  function matchMinutes(state) {
    return (
      take(state, /\b(\d+(?:[.,]\d+)?)\s*(stunden|stunde|std)\b/i, (m) => Math.round(parseFloat(m[1].replace(",", ".")) * 60)) ??
      take(state, /\b(\d+)\s*(minuten|minute|min)\b/i, (m) => +m[1]) ??
      null
    );
  }
  function matchOwner(state) {
    return (
      take(state, /\b(?:verantwortlich(?:er|e)?(?:\s+ist)?|zuständig(?:\s+ist)?)\s+((?:herr|frau)\s+)?([\p{Lu}][\p{L}.\-]+(?:\s+[\p{Lu}][\p{L}.\-]+)?)/u, (m) => m[2]) ||
      take(state, /\b(?:für|an)\s+(herrn?|frau)\s+([\p{Lu}][\p{L}.\-]+)/u, (m) => (lc(m[1]).startsWith("frau") ? "Frau " : "Herr ") + m[2]) ||
      ""
    );
  }
  const FILLER = /\b(bitte|mal|noch|neue[nrs]?|eine[nrs]?|ein|lege?|leg|erstelle?|erstell|notiere?|trag(?:e)?|ein(?:tragen)?|anlegen|erstellen|eintragen|notieren|hinzufügen|speichern|erfassen|erfasse|dokumentiere|mir|mich|ich|habe|hab|soll|sollte|muss)\b/gi;
  function cleanTitle(s) {
    let t = String(s || "")
      .replace(FILLER, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s,.:;\-–]+|[\s,.:;\-–]+$/g, "")
      .replace(/^(?:(?:an|für|zu|zum|zur|über|wegen|dass|mit|und|der|die|das|den|dem|am|um|bis)\s+)+/i, "")
      .replace(/\s+(?:an|für|zu|zum|zur|und|am|um|bis|mit|im|in)$/i, "")
      .trim();
    return t ? t[0].toUpperCase() + t.slice(1, 180) : "";
  }
  function detectKind(state) {
    const r = state.rest;
    const rules = [
      ["complete", /^\s*(?:hake?\s+(?:ab\s+)?|abhaken\s+|erledige\s+|erledigt\s*:?\s+|markiere\s+(?:als\s+erledigt\s+)?|schließe\s+ab\s+|fertig\s*:?\s+)/i],
      ["nav", /^\s*(?:öffne|zeige?|zeig|gehe?\s+zu|geh\s+zu|wechsle\s+zu|wechsel\s+zu|navigiere\s+zu)\s+(?:mir\s+)?(?:den|die|das|zum|zur)?\s*/i],
      ["print", /^\s*(?:drucke?|druck|ausdrucken)\s+(?:mir\s+)?(?:den|die|das)?\s*/i],
      ["search", /^\s*(?:suche?|such|finde?)\s+(?:nach\s+)?/i],
      ["fault", /^\s*(?:(?:neue|eine)\s+)?(?:störung|stoerung|ausfall|stillstand|anlagenstörung)(?:smeldung)?\b\s*:?\s*/i],
      ["shift", /^\s*(?:(?:neuer|einen|ein)\s+)?(?:schichtbuch(?:eintrag)?|ins\s+schichtbuch|ereignis|vermerk)\b\s*:?\s*/i],
      ["action", /^\s*(?:(?:neue|eine)\s+)?(?:maßnahme|massnahme|todo|to-do)\b\s*:?\s*/i],
      ["handover", /^\s*(?:(?:neue|eine|einen)\s+)?(?:übergabe(?:punkt)?|uebergabe|offener\s+punkt|für\s+die\s+(?:nächste|folge)schicht)\b\s*:?\s*/i],
      ["kvp", /^\s*(?:(?:neuer|neue|einen|eine)\s+)?(?:kvp|verbesserung(?:svorschlag)?|idee)\b\s*:?\s*/i],
      ["note", /^\s*(?:(?:neue|eine)\s+)?(?:notiz|merke\s+dir|merk\s+dir)\b\s*:?\s*/i],
      ["task", /^\s*(?:(?:neue[nrs]?|eine[nrs]?)\s+)?(aufgabe|termin|wiedervorlage|meilenstein)\b\s*:?\s*/i],
      ["remind", /^\s*erinnere?\s+mich\s+(?:daran\s+|an\s+)?/i],
    ];
    for (const [k, re] of rules) {
      const m = re.exec(r);
      if (!m) continue;
      state.rest = r.slice(m.index + m[0].length);
      if (k === "task") state.type = { aufgabe: "Aufgabe", termin: "Termin", wiedervorlage: "Wiedervorlage", meilenstein: "Meilenstein" }[lc(m[1])];
      if (k === "remind") {
        state.remind = true;
        return "task";
      }
      return k;
    }
    // Keyword in the sentence (e.g. "An EMO Störung …")
    if (/\b(störung|stoerung|ausfall|stillstand)\b/i.test(r)) {
      state.rest = r.replace(/\b(störung|stoerung|ausfall|stillstand)\b\s*:?/i, " ");
      return "fault";
    }
    return "task";
  }
  function parse(input, today = todayKey()) {
    const state = { rest: normalize(input), type: "", remind: false };
    const kind = detectKind(state);
    const d = { kind, raw: input, title: "", date: "", time: "", topic: "", priority: "normal", type: state.type || "Aufgabe", reminder: -1, line: "", station: "", minutes: null, category: "", owner: "", due: "", target: "", targetLabel: "", query: "", candidates: [], guessed: [] };
    if (kind === "nav") {
      const q = lc(state.rest);
      const hit = NAV.find(([re]) => re.test(q));
      if (hit) {
        d.target = NAV.indexOf(hit);
        d.targetLabel = hit[2];
      }
      d.title = hit ? hit[2] : cleanTitle(state.rest);
      return d;
    }
    if (kind === "print") {
      const q = lc(state.rest);
      const hit = PRINTS.find(([re]) => re.test(q));
      if (hit) {
        d.target = hit[1];
        d.targetLabel = hit[2];
      }
      d.title = hit ? hit[2] : cleanTitle(state.rest);
      return d;
    }
    if (kind === "search") {
      d.query = d.title = state.rest.replace(/^(nach|den|die|das)\s+/i, "").replace(/[.?!]+$/, "").trim();
      return d;
    }
    if (kind === "complete") {
      d.title = cleanTitle(state.rest.replace(/\s+(ab|als\s+erledigt|erledigt)$/i, ""));
      d.candidates = completionCandidates(d.title);
      return d;
    }
    if (kind === "note") {
      d.title = cleanTitle(state.rest);
      return d;
    }
    const past = kind === "fault" || kind === "shift";
    state.task = kind === "task";
    if (kind === "fault") d.minutes = matchMinutes(state);
    d.time = parseTime(state);
    const pd = parseDate(state, today, past);
    d.line = matchLine(state);
    d.station = matchStation(state);
    if (kind === "task") {
      d.priority = matchPriority(state) || "normal";
      d.topic = matchTopic(state);
    } else matchPriority(state);
    if (kind === "action" || kind === "handover") d.owner = matchOwner(state);
    if (kind === "fault") {
      d.category = take(state, /\bkategorie\s+([\p{L}/ ]{3,30}?)(?=$|[,.;])/iu, (m) => {
        const q = lc(m[1]);
        return faultCatalog().find((c) => lc(c).startsWith(q.slice(0, 4))) || m[1].trim().replace(/^./, (x) => x.toUpperCase());
      }) || "";
    }
    if (kind === "action") {
      d.date = past ? pd.date || today : today;
      d.due = pd.date || "";
    } else d.date = pd.date || (kind === "task" ? (pd.due ? pd.date : "") : today);
    if (kind === "task" && !d.date && d.time) d.date = today;
    if (past && !d.date) d.date = today;
    if ((kind === "fault" || kind === "shift") && !d.time && d.date === today) {
      const n = new Date();
      d.time = `${pad(n.getHours())}:${pad(n.getMinutes())}`;
    }
    d.title = cleanTitle(state.rest);
    if (kind === "fault" && !d.category) {
      const hit = CATEGORY_HINTS.find(([re]) => re.test(d.title));
      if (hit && faultCatalog().includes(hit[1])) {
        d.category = hit[1];
        d.guessed.push("category");
      }
    }
    if (kind === "task") {
      if (!d.topic) d.topic = $("topicFilter")?.value || baseTopics[0];
      if (state.remind) d.reminder = 0;
      if (d.type === "Aufgabe" && d.time && /\b(termin|besprechung|meeting|gespräch|arzt|zahnarzt)\b/i.test(d.title)) d.type = "Termin";
    }
    return d;
  }
  function completionCandidates(q) {
    const words = lc(q).split(/\s+/).filter((w) => w.length > 2);
    if (!words.length) return [];
    const score = (title) => {
      const t = lc(title);
      const hits = words.filter((w) => t.includes(w) || t.split(/\s+/).some((x) => x.length > 3 && lev(x, w) <= 1)).length;
      return hits / words.length;
    };
    return [
      ...data.filter(active).map((t) => ({ kind: "task", id: t.id, title: t.title, sub: (t.date ? fmt(t.date) + " · " : "") + t.topic, s: score(t.title) })),
      ...workRecords.filter((r) => r.status !== "done" && ["action", "fault", "handover"].includes(r.kind)).map((r) => ({ kind: r.kind, id: r.id, title: r.title, sub: workKinds[r.kind][0] + (r.line ? " · " + r.line : ""), s: score(r.title) })),
    ]
      .filter((x) => x.s >= 0.5)
      .sort((a, b) => b.s - a.s || a.title.length - b.title.length)
      .slice(0, 4);
  }

  /* ---------- learning from manual text corrections ---------- */
  function diffRules(heard, corrected) {
    const a = String(heard || "").trim().split(/\s+/).filter(Boolean),
      b = String(corrected || "").trim().split(/\s+/).filter(Boolean);
    if (!a.length || !b.length || a.length > 60 || b.length > 60) return [];
    const norm = (w) => lc(w).replace(/[.,;:!?]+$/, "");
    const L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = norm(a[i]) === norm(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const rules = [];
    let i = 0, j = 0, fromBuf = [], toBuf = [];
    const flush = () => {
      const strip = (w) => w.replace(/[.,;:!?]+$/, "");
      if (fromBuf.length && fromBuf.length === toBuf.length) {
        // gleich viele Wörter: einzeln lernen ("Fall Greifa" → "FAL Greifer" = 2 Regeln)
        fromBuf.forEach((w, k) => {
          if (strip(w) !== strip(toBuf[k])) rules.push({ from: strip(w), to: strip(toBuf[k]) });
        });
      } else if (fromBuf.length && toBuf.length && fromBuf.length <= 4 && toBuf.length <= 4) {
        const from = strip(fromBuf.join(" ")), to = strip(toBuf.join(" "));
        if (from !== to) rules.push({ from, to });
      }
      fromBuf = [];
      toBuf = [];
    };
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && norm(a[i]) === norm(b[j])) {
        flush();
        if (a[i] !== b[j] && a[i].replace(/[.,;:!?]+$/, "") !== b[j].replace(/[.,;:!?]+$/, "")) rules.push({ from: a[i].replace(/[.,;:!?]+$/, ""), to: b[j].replace(/[.,;:!?]+$/, "") });
        i++;
        j++;
      } else if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) toBuf.push(b[j++]);
      else fromBuf.push(a[i++]);
    }
    flush();
    const known = new Set(voice.corrections.map((r) => lc(r.from)));
    return rules.filter((r) => r.from.length >= 2 && !known.has(lc(r.from)) && !/^\d+$/.test(r.from)).slice(0, 6);
  }
  async function commitVoice(next) {
    if (storageBlocked) throw Error("Speicher blockiert. Bitte Daten sichern.");
    assertFreshStorage();
    archivePrevious(persistedBaseline);
    await writeMain(JSON.stringify({ ...snapshot(), voice: cleanVoice(next) }));
    voice = cleanVoice(next);
  }
  async function addRules(rules) {
    const next = { ...voice, corrections: [...rules, ...voice.corrections] };
    await commitVoice(next);
  }

  /* ---------- execution ---------- */
  async function execute(d) {
    const now = Date.now();
    if (d.kind === "nav") {
      if (d.target === "" || d.target == null) throw Error("Ziel nicht erkannt. Z. B. „Öffne Kalender“.");
      NAV[d.target][1]();
      return { message: "Geöffnet: " + NAV[d.target][2], close: true };
    }
    if (d.kind === "print") {
      if (!d.target) throw Error("Bericht nicht erkannt. Z. B. „Drucke Schichtübergabe“.");
      return { message: "Druckvorschau: " + d.targetLabel, close: true, after: () => PrintCenter.open(d.target, d.target === "worklist" ? { kind: "fault", status: "active", days: "all" } : {}) };
    }
    if (d.kind === "search") {
      if (!d.query) throw Error("Suchbegriff fehlt.");
      setView("work");
      openWorkTab("globalsearch");
      const q = document.querySelector("#extra input[type=search]");
      if (q) {
        q.value = d.query;
        q.dispatchEvent(new Event("input"));
      }
      return { message: "Suche: " + d.query, close: true };
    }
    if (d.kind === "complete") {
      const c = d.candidates[d.pick || 0];
      if (!c) throw Error("Kein passender offener Eintrag gefunden.");
      if (c.kind === "task") {
        const t = data.find((x) => x.id === c.id);
        const before = t.status;
        t.status = "done";
        if (!(await save())) throw Error("Nicht gespeichert.");
        return { message: "Erledigt: " + t.title, undo: async () => { t.status = before; await save(); } };
      }
      const r = workRecords.find((x) => x.id === c.id);
      const next = workRecords.map((x) => (x.id === c.id ? { ...x, status: "done", updated: now } : x));
      await commitWork(next);
      renderExtra();
      return { message: "Erledigt: " + r.title, undo: async () => { await commitWork(workRecords.map((x) => (x.id === c.id ? { ...x, status: r.status } : x))); renderExtra(); } };
    }
    if (!d.title.trim()) throw Error("Titel fehlt – bitte im Feld „Titel“ ergänzen.");
    if (d.kind === "task") {
      const t = validate([{ id: uniqueId(), title: d.title, type: d.type, topic: d.topic, date: d.date, time: d.date ? d.time : "", priority: d.priority, status: "open", reminder: d.date ? d.reminder : -1, notes: "Per Sprache erfasst.", subs: [] }])[0];
      data.push(t);
      if (!(await save())) {
        data = data.filter((x) => x.id !== t.id);
        throw Error("Nicht gespeichert.");
      }
      return { message: `${t.type} gespeichert: ${t.title}${t.date ? " · " + fmt(t.date) + (t.time ? " " + t.time : "") : ""}`, open: () => openEditor(t), undo: async () => { data = data.filter((x) => x.id !== t.id); await save(); } };
    }
    if (d.kind === "note") {
      const n = { id: uniqueId(), title: d.title.slice(0, 120), text: d.raw };
      notes.unshift(n);
      if (!(await save())) throw Error("Nicht gespeichert.");
      return { message: "Notiz gespeichert: " + n.title, undo: async () => { notes = notes.filter((x) => x.id !== n.id); await save(); } };
    }
    if (d.kind === "kvp") {
      const r = cleanProduction([{ id: uniqueId(), kind: "kvp", title: d.title, date: d.date || todayKey(), line: d.line, station: d.station, shift: shiftFor(todayKey()), phase: "Plan", status: "open", problem: d.raw, updated: now }])[0];
      validateProduction(r);
      await commitProduction([r, ...productionRecords]);
      renderExtra();
      return { message: "KVP gespeichert: " + r.title, open: () => openProductionEditor("kvp", r), undo: async () => { await commitProduction(productionRecords.filter((x) => x.id !== r.id)); renderExtra(); } };
    }
    if (["fault", "shift", "action", "handover"].includes(d.kind)) {
      if (d.minutes != null && !(d.minutes >= 0 && d.minutes <= 10080)) throw Error("Stillstand 0 bis 10 080 Minuten.");
      const base = { id: uniqueId(), kind: d.kind, title: d.title, date: d.date || todayKey(), time: d.time, line: d.line, station: d.station, shift: shiftFor(d.date || todayKey()), status: "open", created: now, updated: now };
      if (d.kind === "fault") Object.assign(base, { minutes: d.minutes, category: d.category, description: d.raw });
      if (d.kind === "shift") Object.assign(base, { description: d.raw, status: "done" });
      if (d.kind === "action") Object.assign(base, { owner: d.owner, due: d.due, action: d.raw });
      if (d.kind === "handover") Object.assign(base, { owner: d.owner, action: d.raw });
      const r = cleanWork([base])[0];
      await commitWork([r, ...workRecords]);
      renderExtra();
      return { message: `${workKinds[d.kind][0].replace(/en$/, "").replace("Schichtbuch", "Schichtbucheintrag")} gespeichert: ${r.title}${r.line ? " · " + r.line : ""}${r.minutes != null ? " · " + r.minutes + " min" : ""}`, open: () => openWorkEditor(d.kind, r), undo: async () => { await commitWork(workRecords.filter((x) => x.id !== r.id)); renderExtra(); } };
    }
    throw Error("Unbekannte Aktion.");
  }
  function openInEditor(d) {
    if (d.kind === "task") {
      openEditor(null, d.date, d.title);
      $("taskTime").value = d.time;
      $("taskType").value = d.type;
      $("taskPriority").value = d.priority;
      if ([...$("taskTopic").options].some((o) => o.value === d.topic) || $("taskTopic").tagName === "INPUT") $("taskTopic").value = d.topic;
      $("taskReminder").value = String(d.reminder);
      return true;
    }
    if (["fault", "shift", "action", "handover"].includes(d.kind)) {
      openWorkEditor(d.kind, null, { title: d.title, date: d.date, time: d.time, line: d.line, station: d.station, shift: shiftFor(d.date || todayKey()), minutes: d.minutes, category: d.category, owner: d.owner, due: d.due, description: d.kind === "fault" || d.kind === "shift" ? d.raw : "", action: d.kind === "action" || d.kind === "handover" ? d.raw : "", status: "open" });
      return true;
    }
    if (d.kind === "kvp") {
      openProductionEditor("kvp", null, null, null, { title: d.title, line: d.line, station: d.station, problem: d.raw, phase: "Plan", status: "open" });
      return true;
    }
    return false;
  }
  function speak(text) {
    if (!voice.speak || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE";
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) {}
  }


  /* ---------- robuste Aufnahme ----------
     Safari/iOS beendet die Erkennung oft nach kurzer Pause, meldet das Ende manchmal
     gar nicht oder schickt Ergebnisse doppelt. Deshalb: eine Aufnahme-Sitzung mit
     Zustandsautomat, kurzen Erkennungs-Abschnitten mit automatischem Neustart,
     Stilleerkennung, Watchdogs und eigenem Text je Abschnitt (keine Dopplungen). */
  const timing = { silence: 1800, noSpeech: 9000, max: 45000, startTimeout: 5000, stopTimeout: 1500, restartDelay: 180, tapGuard: 450 };
  const diag = { lastError: "", lastEnd: "", sessions: 0, restarts: 0, fatal: "" };
  let session = null;
  const nowMs = () => Date.now();
  function listening() {
    return !!session;
  }
  function stopSpeaking() {
    try {
      if (window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
    } catch (e) {}
  }
  function listen(h) {
    if (!SR) return h.done("", "unsupported");
    if (session) return;
    stopSpeaking();
    const s = { h, segs: [], idx: -1, inst: null, started: nowMs(), lastChange: 0, launchedAt: 0, gotStart: false, heard: false, stopping: false, stopAt: 0, restarts: 0, fatal: "", timer: 0, ended: false };
    session = s;
    diag.sessions++;
    h.state("starting");
    s.timer = setInterval(() => tick(s), 200);
    launch(s);
  }
  function fullText(s) {
    return s.segs.map((x) => x.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  }
  function launch(s) {
    if (session !== s || s.stopping) return;
    let r;
    try {
      r = new SR();
    } catch (e) {
      s.fatal = "unavailable";
      return finish(s, "unavailable");
    }
    const idx = ++s.idx;
    s.segs[idx] = "";
    r.lang = "de-DE";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    s.instStarted = false;
    r.onstart = r.onaudiostart = () => {
      if (session !== s || s.inst !== r) return;
      s.instStarted = true;
      if (!s.gotStart) {
        s.gotStart = true;
        s.h.state("listening");
      }
    };
    r.onresult = (e) => {
      if (session !== s) return;
      // Immer den gesamten Abschnitt neu zusammensetzen – Safari sendet Ergebnisse teils mehrfach.
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += " " + (e.results[i][0]?.transcript || "");
      t = t.replace(/\s+/g, " ").trim();
      if (s.inst === r) s.instStarted = true;
      if (t === s.segs[idx]) return;
      s.segs[idx] = t;
      if (t) {
        s.heard = true;
        s.lastChange = nowMs();
      }
      if (!s.gotStart) {
        s.gotStart = true;
        s.h.state("listening");
      }
      s.h.text(fullText(s));
    };
    r.onerror = (e) => {
      diag.lastError = e.error || "unbekannt";
      if (["not-allowed", "service-not-allowed", "audio-capture", "network", "language-not-supported"].includes(e.error)) s.fatal = e.error;
    };
    r.onend = () => {
      diag.lastEnd = new Date().toLocaleTimeString("de-DE");
      if (s.inst !== r) return;
      s.inst = null;
      if (session !== s) return;
      if (s.stopping || s.fatal) return finish(s, s.fatal || "stopped");
      const t = nowMs();
      if (s.heard && t - s.lastChange >= timing.silence) return finish(s, "silence");
      if (t - s.started >= timing.max) return finish(s, "max");
      if (!s.heard && t - s.started >= timing.noSpeech) return finish(s, "no-speech");
      if (s.restarts >= 40) return finish(s, "max");
      // Safari hat zu früh beendet: nahtlos weiterhören.
      s.restarts++;
      diag.restarts++;
      setTimeout(() => launch(s), timing.restartDelay);
    };
    s.inst = r;
    s.launchedAt = nowMs();
    try {
      r.start();
    } catch (e) {
      s.inst = null;
      diag.lastError = "start: " + (e.name || e.message);
      if (s.restarts > 0) return finish(s, s.heard ? "silence" : "no-speech");
      s.fatal = "start";
      finish(s, "start");
    }
  }
  function tick(s) {
    if (session !== s) return clearInterval(s.timer);
    const t = nowMs();
    // Watchdog: Mikrofon startet nicht (z. B. Berechtigungsdialog ignoriert, Audio belegt)
    if (s.inst && !s.instStarted && t - s.launchedAt > timing.startTimeout) {
      kill(s);
      if (s.idx === 0) {
        s.fatal = s.fatal || "start-timeout";
        return finish(s, s.fatal);
      }
      return finish(s, s.heard ? "silence" : "no-speech");
    }
    // Stille nach dem Sprechen: Abschnitt beenden
    if (s.heard && s.inst && !s.stopping && t - s.lastChange >= timing.silence) {
      s.stopping = true;
      s.stopAt = t;
      try {
        s.inst.stop();
      } catch (e) {}
    }
    if (!s.heard && !s.stopping && t - s.started >= timing.noSpeech) {
      s.stopping = true;
      s.stopAt = t;
      try {
        s.inst?.stop();
      } catch (e) {}
      if (!s.inst) return finish(s, "no-speech");
    }
    if (!s.stopping && t - s.started >= timing.max) {
      s.stopping = true;
      s.stopAt = t;
      try {
        s.inst?.stop();
      } catch (e) {}
    }
    // Watchdog: Ende wird nicht gemeldet
    if (s.stopping && t - s.stopAt > timing.stopTimeout) {
      kill(s);
      finish(s, s.heard ? "silence" : "no-speech");
    }
  }
  function kill(s) {
    const r = s.inst;
    s.inst = null;
    if (!r) return;
    r.onend = r.onresult = r.onerror = r.onstart = r.onaudiostart = null;
    try {
      r.abort();
    } catch (e) {
      try {
        r.stop();
      } catch (e2) {}
    }
  }
  function finish(s, reason) {
    if (s.ended) return;
    s.ended = true;
    clearInterval(s.timer);
    kill(s);
    if (session === s) session = null;
    if (["not-allowed", "service-not-allowed", "audio-capture", "unavailable", "start", "start-timeout", "language-not-supported"].includes(reason)) diag.fatal = reason;
    else if (s.heard) diag.fatal = "";
    s.h.done(fullText(s), reason);
  }
  function stopListening() {
    const s = session;
    if (!s) return;
    if (!s.inst) return finish(s, "stopped");
    s.stopping = true;
    s.stopAt = nowMs();
    try {
      s.inst.stop();
    } catch (e) {
      finish(s, "stopped");
    }
  }
  function cancelListening() {
    const s = session;
    if (!s) return;
    s.h = { state() {}, text() {}, done() {} };
    finish(s, "cancelled");
  }

  /* ---------- dialog ---------- */
  function open(prefill = "") {
    $("voiceDialog")?.remove();
    const d = node("dialog");
    d.id = "voiceDialog";
    d.setAttribute("aria-label", "Sprachsteuerung");
    const bar = node("div", undefined, "bar");
    bar.append(node("h2", "Sprachsteuerung"), button("✕", () => d.close()));
    bar.lastChild.setAttribute("aria-label", "Sprachsteuerung schließen");
    const micWrap = node("div", undefined, "voice-mic-wrap");
    let lastTap = 0;
    const mic = button("", () => {
      if (Date.now() - lastTap < timing.tapGuard) return; // Doppeltipp ignorieren
      lastTap = Date.now();
      listening() ? stopListening() : start();
    }, "voice-mic");
    mic.id = "voiceMic";
    mic.setAttribute("aria-label", "Sprechen starten");
    mic.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    const status = node("p", SR ? (diag.fatal ? "Spracherkennung war zuletzt nicht möglich. Mikrofon antippen zum erneuten Versuch oder Tastatur-Diktat nutzen." : "Mikrofon antippen und sprechen.") : "Spracherkennung im Browser nicht verfügbar – ins Textfeld tippen und das Mikrofon der iPhone-Tastatur (Diktat) verwenden.", "voice-status");
    status.id = "voiceStatus";
    status.setAttribute("aria-live", "polite");
    micWrap.append(mic, status);
    const text = makeArea(prefill, 500);
    text.id = "voiceText";
    text.rows = 3;
    text.placeholder = "z. B. „Störung an EMO Station 20 Greifer verliert Teil 15 Minuten“";
    const textField = hubField("Gesagt / Text (korrigierbar)", text);
    textField.classList.add("wide");
    const applied = node("div", undefined, "voice-applied");
    const preview = node("section", undefined, "voice-preview");
    preview.id = "voicePreview";
    const learn = node("div", undefined, "voice-learn");
    learn.id = "voiceLearn";
    const err = node("p", undefined, "work-error");
    err.setAttribute("role", "alert");
    const result = node("div", undefined, "voice-result");
    result.id = "voiceResult";
    const run = button("Ausführen", () => doExecute(), "primary");
    run.id = "voiceRun";
    const edit = button("Im Editor öffnen", () => {
      if (!draft) return;
      if (openInEditor(draft)) d.close();
      else err.textContent = "Für diese Aktion gibt es keinen Editor.";
    });
    edit.id = "voiceEdit";
    const actions = node("div", undefined, "voice-actions");
    actions.append(run, edit);
    const help = node("details", undefined, "settings-help voice-help");
    help.append(node("summary", "Beispiele"));
    const ul = node("ul");
    for (const x of [
      "Aufgabe Audit vorbereiten morgen um 9 Uhr wichtig",
      "Termin Zahnarzt am 12. Januar um halb drei",
      "Erinnere mich Freitag um 14 Uhr an die Schichtplanung",
      "Störung an EMO Station 20 Greifer verliert Teil 15 Minuten",
      "Schichtbuch Materialwechsel Charge 4711 erledigt",
      "Maßnahme Sensor tauschen an FAL bis Freitag verantwortlich Weber",
      "Übergabe Charge an Linie MBGL nachfüllen",
      "KVP Rüstzeit an FAL reduzieren",
      "Notiz Kamera an Station 30 prüfen",
      "Erledigt Audit vorbereiten",
      "Öffne Kalender · Öffne Werkzeuge · Drucke Schichtübergabe",
      "Suche Lichtschranke",
    ]) {
      const li = node("li");
      li.append(button(x, () => { text.value = x.split(" · ")[0]; heard = ""; update(); }, "voice-example"));
      ul.append(li);
    }
    help.append(ul);
    const corr = node("details", undefined, "settings-help voice-corr");
    corr.id = "voiceCorr";
    const speakOpt = node("label", undefined, "voice-speak");
    const speakCb = node("input");
    speakCb.type = "checkbox";
    speakCb.checked = voice.speak;
    speakCb.onchange = async () => {
      try {
        await commitVoice({ ...voice, speak: speakCb.checked });
      } catch (e) {
        speakCb.checked = voice.speak;
        err.textContent = e.message;
      }
    };
    speakOpt.append(speakCb, document.createTextNode(" Ergebnis vorlesen"));
    const privacy = node("p", "Die Spracherkennung übernimmt der Browser bzw. das iPhone (Apple). In der App wird nur der Text verarbeitet und erst nach „Ausführen“ gespeichert.", "muted voice-privacy");
    d.append(bar, micWrap, textField, applied, preview, learn, err, actions, result, help, corr, speakOpt, privacy);
    document.body.append(d);

    let heard = "", draft = null, base = null;
    function drawCorrections() {
      corr.replaceChildren(node("summary", `Korrekturliste (${voice.corrections.length})`));
      corr.append(node("p", "Wörter, die die Erkennung regelmäßig falsch schreibt, werden vor der Auswertung ersetzt. Eintrag entsteht auch über „Korrektur merken“ nach dem Ändern des Textes.", "muted"));
      const list = node("div", undefined, "voice-corr-list");
      for (const r of voice.corrections) {
        const row = node("div", undefined, "voice-corr-row");
        const del = button("✕", async () => {
          try {
            await commitVoice({ ...voice, corrections: voice.corrections.filter((x) => x !== r) });
            drawCorrections();
            update();
          } catch (e) {
            err.textContent = e.message;
          }
        });
        del.setAttribute("aria-label", `Korrektur ${r.from} entfernen`);
        row.append(node("span", r.from, "from"), node("span", "→", "arrow"), node("span", r.to, "to"), del);
        list.append(row);
      }
      if (!voice.corrections.length) list.append(node("p", "Noch keine Korrekturen.", "muted"));
      const from = makeInput("text", "", 60), to = makeInput("text", "", 80);
      from.placeholder = "gehört, z. B. Emo";
      to.placeholder = "gemeint, z. B. EMO";
      from.id = "voiceCorrFrom";
      to.id = "voiceCorrTo";
      const add = button("+ Hinzufügen", async () => {
        if (!from.value.trim() || !to.value.trim()) return (err.textContent = "Gehört und gemeint eintragen.");
        try {
          await addRules([{ from: from.value, to: to.value }]);
          drawCorrections();
          update();
          corr.open = true;
        } catch (e) {
          err.textContent = e.message;
        }
      });
      add.id = "voiceCorrAdd";
      const addRow = node("div", undefined, "voice-corr-add");
      addRow.append(from, to, add);
      corr.append(list, addRow);
    }
    function field(label, ctrl, key, guessed) {
      const f = hubField(label + (guessed ? " (vermutet)" : ""), ctrl);
      ctrl.dataset.key = key;
      if (!ctrl.id) ctrl.id = "voice-" + key;
      ctrl.addEventListener("input", () => setField(key, ctrl));
      ctrl.addEventListener("change", () => setField(key, ctrl));
      return f;
    }
    function setField(key, ctrl) {
      if (!draft) return;
      let v = ctrl.value;
      if (key === "minutes") v = v.trim() === "" ? null : Math.round(Number(v.replace(",", ".")));
      if (key === "pick") v = +v;
      draft[key] = v;
      if (key === "kind") {
        draft = reinterpret(v);
        drawPreview();
      }
    }
    function reinterpret(kind) {
      // Text neu als gewählte Art interpretieren
      const prefix = { task: "Aufgabe", fault: "Störung", shift: "Schichtbuch", action: "Maßnahme", handover: "Übergabe", kvp: "KVP", note: "Notiz", complete: "Erledigt", nav: "Öffne", print: "Drucke", search: "Suche" }[kind];
      const body = (applyCorrections(text.value).text || "").replace(/^\s*(aufgabe|termin|störung|stoerung|schichtbuch|maßnahme|massnahme|übergabe|kvp|notiz|erledigt|erledige|öffne|zeige|drucke|suche)\b\s*:?/i, "");
      const out = parse(prefix + " " + body);
      out.raw = applyCorrections(text.value).text;
      return out;
    }
    function sel(opts, v) {
      const s = node("select");
      for (const [k, l] of opts) s.append(new Option(l, k));
      s.value = v;
      return s;
    }
    function drawPreview() {
      preview.replaceChildren();
      if (!draft) return;
      const d0 = draft;
      preview.append(node("h3", "Erkannt als – bei Bedarf korrigieren"));
      const grid = node("div", undefined, "formgrid");
      const kindSel = sel(Object.entries(KINDS), d0.kind);
      kindSel.id = "voiceKind";
      grid.append(field("Aktion", kindSel, "kind"));
      const inp = (key, type, max) => {
        const c = makeInput(type, d0[key] ?? "", max || 180);
        c.id = "voice-" + key;
        return c;
      };
      if (d0.kind === "nav") {
        const s = sel([["", "– Ziel wählen –"], ...NAV.map((n, i) => [String(i), n[2]])], d0.target === "" ? "" : String(d0.target));
        s.id = "voice-target";
        s.onchange = () => { draft.target = s.value === "" ? "" : +s.value; };
        grid.append(hubField("Ziel", s));
      } else if (d0.kind === "print") {
        const s = sel([["", "– Bericht wählen –"], ...PRINTS.map((n) => [n[1], n[2]])], d0.target || "");
        s.id = "voice-target";
        s.onchange = () => { draft.target = s.value; draft.targetLabel = PRINTS.find((x) => x[1] === s.value)?.[2] || ""; };
        grid.append(hubField("Bericht", s));
      } else if (d0.kind === "search") {
        grid.append(field("Suchbegriff", inp("query", "text"), "query"));
      } else if (d0.kind === "complete") {
        if (d0.candidates.length) {
          const s = sel(d0.candidates.map((c, i) => [String(i), `${c.title} (${c.sub})`]), String(d0.pick || 0));
          s.id = "voice-pick";
          grid.append(field("Eintrag", s, "pick"));
        } else grid.append(node("p", "Kein passender offener Eintrag. Titel im Text korrigieren.", "muted wide"));
      } else {
        const title = inp("title", "text");
        const tf = field("Titel", title, "title");
        tf.classList.add("wide");
        grid.append(tf);
        if (d0.kind === "task") {
          grid.append(
            field("Art", sel(types.map((t) => [t, t]), d0.type), "type"),
            field("Datum", inp("date", "date"), "date"),
            field("Uhrzeit", inp("time", "time"), "time"),
            field("Thema", sel([...new Set([...allTopics(), d0.topic].filter(Boolean))].map((t) => [t, t]), d0.topic), "topic"),
            field("Priorität", sel(Object.entries(priorities), d0.priority), "priority"),
            field("Erinnerung", sel([["-1", "Keine"], ["0", "Zum Termin"], ["15", "15 Min. vorher"], ["60", "1 Std. vorher"], ["1440", "1 Tag vorher"]], String(d0.reminder)), "reminder"),
          );
          grid.lastChild.querySelector("select").addEventListener("change", (e) => (draft.reminder = +e.target.value));
        } else if (d0.kind !== "note") {
          grid.append(field(d0.kind === "action" ? "Erfasst am" : "Datum", inp("date", "date"), "date"));
          if (d0.kind !== "kvp" && d0.kind !== "action") grid.append(field("Uhrzeit", inp("time", "time"), "time"));
          const lines = prodLines();
          grid.append(field("Anlage / Linie", sel([["", "–"], ...[...new Set([...lines, d0.line].filter(Boolean))].map((l) => [l, l])], d0.line), "line"), field("Station", inp("station", "text", 80), "station"));
          if (d0.kind === "fault") {
            const m = makeInput("text", d0.minutes ?? "", 6);
            m.inputMode = "numeric";
            m.id = "voice-minutes";
            grid.append(field("Stillstand (min)", m, "minutes"), field("Fehlerkategorie", sel([["", "–"], ...faultCatalog().map((c) => [c, c])], d0.category), "category", d0.guessed.includes("category")));
          }
          if (d0.kind === "action" || d0.kind === "handover") grid.append(field("Verantwortlich", inp("owner", "text", 100), "owner"));
          if (d0.kind === "action") grid.append(field("Fällig am", inp("due", "date"), "due"));
        }
      }
      preview.append(grid);
      edit.hidden = !["task", "fault", "shift", "action", "handover", "kvp"].includes(d0.kind);
      run.textContent = { nav: "Öffnen", print: "Druckvorschau", search: "Suchen", complete: "Als erledigt markieren" }[d0.kind] || "Speichern";
    }
    function drawLearn() {
      learn.replaceChildren();
      if (!heard || heard.trim() === text.value.trim()) return;
      const rules = diffRules(heard, text.value);
      if (!rules.length) return;
      learn.append(node("h3", "Korrektur merken?"));
      const box = node("div", undefined, "voice-learn-list");
      const picks = rules.map((r) => {
        const l = node("label", undefined, "voice-learn-item");
        const cb = node("input");
        cb.type = "checkbox";
        cb.checked = true;
        l.append(cb, node("span", `„${r.from}“ → „${r.to}“`));
        box.append(l);
        return [cb, r];
      });
      const save = button("Korrektur merken", async () => {
        const chosen = picks.filter(([cb]) => cb.checked).map(([, r]) => r);
        if (!chosen.length) return;
        try {
          await addRules(chosen);
          heard = text.value;
          drawCorrections();
          drawLearn();
          toast(`${chosen.length} Korrektur${chosen.length > 1 ? "en" : ""} gemerkt.`);
        } catch (e) {
          err.textContent = e.message;
        }
      });
      save.id = "voiceLearnSave";
      learn.append(box, save);
    }
    function update() {
      err.textContent = "";
      const c = applyCorrections(text.value);
      applied.replaceChildren();
      if (c.applied.length) {
        applied.append(node("span", "Korrigiert: ", "muted"));
        for (const r of c.applied) applied.append(node("span", `${r.from} → ${r.to}`, "cal-chip"));
      }
      draft = text.value.trim() ? parse(c.text) : null;
      if (draft) draft.raw = c.text;
      drawPreview();
      drawLearn();
      run.disabled = !draft;
      edit.disabled = !draft;
    }
    async function doExecute() {
      if (!draft) return (err.textContent = "Zuerst sprechen oder Text eingeben.");
      err.textContent = "";
      run.disabled = true;
      try {
        const res = await execute(draft);
        speak(res.message);
        if (res.close) {
          d.close();
          toast(res.message);
          res.after?.();
          return;
        }
        result.replaceChildren(node("p", "✓ " + res.message, "voice-ok"));
        const row = node("div", undefined, "voice-result-actions");
        if (res.undo)
          row.append(button("Rückgängig", async () => {
            try {
              await res.undo();
              result.replaceChildren(node("p", "Rückgängig gemacht.", "muted"));
            } catch (e) {
              err.textContent = e.message;
            }
          }));
        if (res.open) row.append(button("Öffnen", () => { d.close(); res.open(); }));
        row.append(button("Nächster Befehl", () => {
          result.replaceChildren();
          stopSpeaking();
          setTimeout(start, 250); // Audio der Sprachausgabe freigeben
        }, "primary"));
        result.append(row);
        text.value = "";
        heard = "";
        update();
      } catch (e) {
        err.textContent = e.message;
      } finally {
        run.disabled = !draft;
      }
    }
    const MSG = {
      "not-allowed": "Mikrofon nicht erlaubt. iPhone: Einstellungen → Apps → Safari → Mikrofon „Fragen“ oder „Erlauben“. Bis dahin Tastatur-Diktat im Textfeld nutzen.",
      "service-not-allowed": "Spracherkennung in dieser Ansicht gesperrt (häufig in der Home-Bildschirm-App). Tastatur-Diktat im Textfeld nutzen oder die App in Safari öffnen.",
      "audio-capture": "Mikrofon ist belegt (Telefonat, andere App, Diktat der Tastatur?). Kurz warten und erneut antippen.",
      network: "Spracherkennung braucht eine Netzverbindung. Offline das Tastatur-Diktat nutzen.",
      "language-not-supported": "Deutsch wird von der Spracherkennung nicht angeboten. Tastatur-Diktat nutzen.",
      unavailable: "Spracherkennung nicht verfügbar. Tastatur-Diktat im Textfeld nutzen.",
      start: "Mikrofon ließ sich nicht starten. Erneut antippen; sonst Tastatur-Diktat nutzen.",
      "start-timeout": "Mikrofon hat nicht reagiert. Erneut antippen; bei Wiederholung die App schließen und neu öffnen oder Tastatur-Diktat nutzen.",
      "no-speech": "Nichts gehört. Mikrofon antippen und direkt sprechen.",
    };
    let before = "";
    function setMic(state) {
      mic.dataset.state = state;
      mic.classList.toggle("listening", state === "listening");
      mic.classList.toggle("starting", state === "starting");
      mic.setAttribute("aria-label", state === "idle" ? "Sprechen starten" : "Zuhören beenden");
      mic.setAttribute("aria-pressed", String(state !== "idle"));
    }
    function start() {
      if (!SR) {
        text.focus();
        status.textContent = "Ins Textfeld tippen und auf der iPhone-Tastatur das Mikrofon (Diktat) nutzen.";
        return;
      }
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // Tastatur schließen
      before = text.value.trim();
      err.textContent = "";
      listen({
        state(st) {
          setMic(st);
          status.textContent = st === "starting" ? "Mikrofon startet … (bei Nachfrage erlauben)" : "Höre zu … Sprechen, danach kurz Pause – oder antippen zum Beenden.";
        },
        text(t) {
          text.value = (before ? before + " " : "") + t;
          update();
        },
        done(t, reason) {
          setMic("idle");
          if (t) {
            text.value = (before ? before + " " : "") + t;
            heard = text.value;
            status.textContent = "Verstanden. Text und Felder prüfen, dann ausführen.";
          } else status.textContent = MSG[reason] || (reason === "cancelled" ? "" : "Nichts verstanden. Mikrofon antippen und erneut sprechen.");
          update();
          drawDiag();
        },
      });
    }
    const diagBox = node("details", undefined, "settings-help voice-diag");
    function drawDiag() {
      diagBox.replaceChildren(node("summary", "Diagnose"));
      const rows = [
        ["Spracherkennung", SR ? "verfügbar" : "nicht verfügbar"],
        ["Ansicht", navigator.standalone || matchMedia("(display-mode: standalone)").matches ? "Home-Bildschirm-App" : "Browser"],
        ["Netz", navigator.onLine ? "online" : "offline"],
        ["Letzter Fehler", diag.lastError || "–"],
        ["Aufnahmen / Neustarts", `${diag.sessions} / ${diag.restarts}`],
      ];
      const t = node("table", undefined, "tool-table");
      for (const [k, v] of rows) {
        const tr = node("tr");
        tr.append(node("th", k), node("td", v));
        t.append(tr);
      }
      diagBox.append(t, node("p", "Tipp: Erst antippen, wenn „Höre zu“ erscheint, sprechen. Eine kurze Pause beendet die Aufnahme. Vorlesen, Telefonate und das Tastatur-Diktat belegen das Mikrofon.", "muted"));
    }
    text.addEventListener("input", PlannerPerf.debounce(update, 150));
    d.addEventListener("close", () => { cancelListening(); stopSpeaking(); d.remove(); }, { once: true });
    drawCorrections();
    update();
    d.showModal();
    d.append(diagBox);
    drawDiag();
    setMic("idle");
    if (!prefill && SR && !diag.fatal) start();
    return d;
  }
  return { open, parse, normalize, applyCorrections, diffRules, execute, supported: !!SR, KINDS, wordNum, timing, diag, listening };
})();
