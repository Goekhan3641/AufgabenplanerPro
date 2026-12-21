"use strict";
// V5.3: Mehr Einträge pro Seite – auf dem iPhone wird gescrollt statt geblättert.
const PAGE = 10;
const $ = (id) => document.getElementById(id),
  KEY = "jahresplaner_2027_v1",
  baseTopics = [
    "Beruf & Schichtleitung",
    "Projekte & Technik",
    "Weiterbildung",
    "Familie & Privat",
    "Finanzen & Verwaltung",
    "Gesundheit",
    "Persönliche Ziele",
  ];
const months = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];
const statuses = { open: "Offen", progress: "In Arbeit", done: "Erledigt" },
  priorities = { normal: "Normal", high: "Hoch", low: "Niedrig" },
  types = ["Aufgabe", "Termin", "Wiedervorlage", "Meilenstein"];
const pad = (n) => String(n).padStart(2, "0"),
  dayKey = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  todayKey = () => dayKey(new Date()),
  parseDay = (s) =>
    new Date(
      Number(s.slice(0, 4)),
      Number(s.slice(5, 7)) - 1,
      Number(s.slice(8, 10)),
    ),
  fmt = (s) =>
    s
      ? parseDay(s).toLocaleDateString("de-DE", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : "Ohne Datum";
const validDay = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number(s.slice(0, 4)) >= 1900 &&
    dayKey(parseDay(s)) === s,
  validTime = (s) =>
    typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const uniqueId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let workRecords = [],
  projects = [],
  notes = [],
  hubTab = "reminders",
  projectPage = 0, notePage = 0,
  pendingProject = "",
  storageBlocked = false;
const BACKUP_KEY = KEY + "_recovery_v31";
let persistedBaseline = null, backupWarning = "",
  reminderFilter = "due",
  snoozeTarget = null;
let voice = { corrections: [], speak: false },
  shifts = { anchor: "2027-01-01", pattern: [] },
  view = "home",
  weekStart = "2027-01-04";
let data = [],
  storageOK = true,
  editing = null,
  selectedDay = "",
  current =
    new Date().getFullYear() >= 2027 ? new Date() : new Date(2027, 0, 1),
  year = current.getFullYear(),
  month = current.getMonth();
function cleanShifts(raw) {
  return {
    anchor: validDay(raw?.anchor) ? raw.anchor : "2027-01-01",
    pattern: Array.isArray(raw?.pattern)
      ? raw.pattern
          .filter((x) => typeof x === "string" && x.trim())
          .slice(0, 366)
          .map((x) => x.trim().slice(0, 25))
      : [],
  };
}
function plusDays(k, n) {
  const d = parseDay(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
function dayDiff(a, b) {
  const utc = (k) =>
    Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
  return Math.round((utc(a) - utc(b)) / 86400000);
}
function shiftFor(k) {
  const n = shifts.pattern.length;
  if (!n) return "";
  return shifts.pattern[((dayDiff(k, shifts.anchor) % n) + n) % n];
}
// V6.1: Schichtart aus dem frei eingetragenen Schichtnamen ableiten (Farbe im Kalender).
function shiftKind(label) {
  const x = String(label || "").trim().toLocaleLowerCase("de");
  if (!x) return "";
  if (/^(frei|urlaub|off|ruhe|ru$|u$|x$|-|–)/.test(x)) return "off";
  if (/^(f$|fr$|fr(ü|ue)h|early|morgen)/.test(x)) return "early";
  if (/^(s$|sp$|sp(ä|ae)t|late|mittag)/.test(x)) return "late";
  if (/^(n$|na$|nacht|night)/.test(x)) return "night";
  return "other";
}
function shiftShort(label) {
  const k = shiftKind(label);
  if (k === "off") return "frei";
  if (k === "early") return "F";
  if (k === "late") return "S";
  if (k === "night") return "N";
  return String(label || "").trim().slice(0, 4);
}
function monday(k) {
  const d = parseDay(k);
  return plusDays(k, -((d.getDay() + 6) % 7));
}
const recurrenceLabels = {
  daily: "Täglich",
  weekdays: "Mo–Fr",
  weekly: "Wöchentlich",
  biweekly: "Alle zwei Wochen",
  monthly: "Monatlich",
  quarterly: "Quartalsweise",
  halfyearly: "Halbjährlich",
  yearly: "Jährlich",
  custom: "Benutzerdefiniert",
};
function cleanRule(raw) {
  if (!raw || !Object.hasOwn(recurrenceLabels, raw.mode) || !validDay(raw.end))
    return null;
  return {
    mode: raw.mode,
    end: raw.end,
    interval:
      Number.isInteger(raw.interval) && raw.interval >= 1 && raw.interval <= 365
        ? raw.interval
        : 1,
    unit: ["days", "weeks", "months", "years"].includes(raw.unit)
      ? raw.unit
      : "days",
    days: Array.isArray(raw.days)
      ? [
          ...new Set(
            raw.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
          ),
        ]
      : [],
  };
}
function occurrenceDates(start, raw) {
  const rule = cleanRule(raw);
  if (!rule || !validDay(start) || rule.end < start)
    throw Error("Bitte gültiges Start- und Enddatum eingeben.");
  const { mode, end, interval, unit, days } = rule;
  let out = [start];
  const add = (k) => {
    if (k > start && k <= end) {
      if (out.length >= 730)
        throw Error("Maximal 730 Termine pro Serie. Bitte Enddatum verkürzen.");
      out.push(k);
    }
  };
  const d = parseDay(start);
  if (mode === "weekdays" || (mode === "weekly" && days.length)) {
    const picks = mode === "weekdays" ? [1, 2, 3, 4, 5] : days;
    for (let i = 1; i <= dayDiff(end, start); i++) {
      const k = plusDays(start, i);
      if (picks.includes(parseDay(k).getDay())) add(k);
    }
    return out;
  }
  const stepDays = { daily: 1, weekly: 7, biweekly: 14 },
    stepMonths = { monthly: 1, quarterly: 3, halfyearly: 6, yearly: 12 };
  let ds = stepDays[mode],
    ms = stepMonths[mode];
  if (mode === "custom") {
    if (unit === "days" || unit === "weeks")
      ds = interval * (unit === "weeks" ? 7 : 1);
    else ms = interval * (unit === "years" ? 12 : 1);
  }
  for (let i = 1; i <= 730; i++) {
    let k;
    if (ds) k = plusDays(start, i * ds);
    else {
      const next = new Date(d.getFullYear(), d.getMonth() + i * ms, 1);
      if (next.getFullYear() > 9999) break;
      next.setDate(
        Math.min(
          d.getDate(),
          new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate(),
        ),
      );
      k = dayKey(next);
    }
    if (!validDay(k) || k > end) break;
    add(k);
  }
  return out;
}
function expandSeries(t, mode, end, extra = {}) {
  if (mode === "none") return [t];
  const rule = cleanRule({ mode, end, ...extra });
  const dates = occurrenceDates(t.date, rule),
    series = t.series || uniqueId();
  return dates.map((date, i) => ({
    ...t,
    id: i ? uniqueId() : t.id,
    date,
    series,
    rule,
    status: i ? "open" : t.status,
    snooze: i ? 0 : t.snooze,
    ack: i ? 0 : t.ack,
    subs: t.subs.map((x) => ({ ...x, done: i ? false : x.done })),
  }));
}
function readRule(prefix) {
  return {
    interval: Number($(prefix + "Interval").value),
    unit: $(prefix + "Unit").value,
    days: [
      ...document.querySelectorAll('input[name="' + prefix + 'Day"]:checked'),
    ].map((e) => Number(e.value)),
  };
}
function updateRuleFields(prefix) {
  const mode = $(prefix + "Repeat").value;
  $(prefix + "WeekField").hidden = mode !== "weekly";
  $(prefix + "CustomField").hidden = mode !== "custom";
  if (prefix === "task")
    $("repeatEndField").hidden = mode === "none" || !!editing;
}
function setRuleFields(prefix, rule, start) {
  $(prefix + "Repeat").value =
    rule?.mode || (prefix === "task" ? "none" : "weekly");
  $(prefix + "Interval").value = rule?.interval || 1;
  $(prefix + "Unit").value = rule?.unit || "days";
  document
    .querySelectorAll('input[name="' + prefix + 'Day"]')
    .forEach(
      (e) =>
        (e.checked = (
          rule?.days?.length
            ? rule.days
            : validDay(start)
              ? [parseDay(start).getDay()]
              : []
        ).includes(Number(e.value))),
    );
  updateRuleFields(prefix);
}
function members(t) {
  return data
    .filter((x) => x.series && x.series === t.series)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.time.localeCompare(b.time) ||
        a.id.localeCompare(b.id),
    );
}
function inferRule(group) {
  const a = group.filter((x) => validDay(x.date));
  if (a.length < 2) return null;
  const dates = a.map((x) => x.date),
    end = dates.at(-1);
  for (const mode of Object.keys(recurrenceLabels).filter(
    (x) => x !== "custom",
  )) {
    const r = { mode, end, interval: 1, unit: "days", days: [] };
    try {
      if (occurrenceDates(dates[0], r).join() === dates.join()) return r;
    } catch (e) {}
  }
  return null;
}
let seriesTarget = "";
function selectedSeries() {
  return data.find((t) => t.id === seriesTarget && t.series);
}
function openSeries(t) {
  if (!t?.series) return;
  seriesTarget = t.id;
  const g = members(t),
    sel = $("seriesOccurrence");
  sel.replaceChildren(
    ...g.map(
      (x) =>
        new Option(
          fmt(x.date) +
            " " +
            x.time +
            " · " +
            x.title +
            (x.status === "done" ? " (erledigt)" : ""),
          x.id,
        ),
    ),
  );
  sel.value = t.id;
  $("seriesTitle").textContent = t.title;
  $("seriesMessage").textContent = "";
  showSeriesActions();
  $("seriesDialog").showModal();
}
function showSeriesActions() {
  const t = selectedSeries();
  if (!t) return;
  const g = members(t),
    n = g.filter((x) => x.date > t.date).length;
  $("seriesInfo").textContent =
    `${g.length} Termine in dieser Serie · ${n} nach dem gewählten Datum. Löschoptionen betreffen auch erledigte Termine im ausgewählten Umfang.`;
  $("seriesForm").hidden = true;
  $("seriesActions").hidden = false;
}
async function commitSeries(next, msg) {
  const previous = persistedBaseline;
  if (storageBlocked) {
    $("seriesMessage").textContent =
      "Speicher blockiert. Bitte zuerst JSON sichern.";
    return false;
  }
  if (
    !archivePrevious(previous, "Vor Serienänderung", true) &&
    !confirm(
      "Keine lokale Rückfallsicherung möglich (Speicher voll). Ohne Rückfallstand fortfahren? Empfehlung: vorher JSON-Sicherung teilen.",
    )
  ) {
    $("seriesMessage").textContent =
      "Abgebrochen. Bitte zuerst JSON sichern.";
    return false;
  }
  try {
    await writeMain(JSON.stringify({ ...snapshot(), tasks: next }));
  } catch (e) {
    $("seriesMessage").textContent =
      "Speichern fehlgeschlagen. Keine Änderung übernommen.";
    return false;
  }
  data = next;
  storageOK = true;
  $("storageWarning").hidden = true;
  $("seriesDialog").close();
  render();
  toast(msg);
  return true;
}
function seriesDeletion(t, mode, source = data) {
  const same = (x) => x.series === t.series;
  return source
    .filter((x) => {
      if (!same(x)) return true;
      if (mode === "one") return x.id !== t.id;
      if (mode === "all") return false;
      if (mode === "future") return x.id !== t.id && x.date < t.date;
      return x.id === t.id || x.date < t.date;
    })
    .map((x) =>
      mode === "stop" && x.id === t.id ? { ...x, series: "", rule: null } : x,
    );
}
function deleteSeries(mode) {
  const t = selectedSeries();
  if (!t) return;
  const next = seriesDeletion(t, mode),
    n = data.length - next.length;
  if (
    !confirm(
      `${n} Termin(e) entfernen?${mode === "stop" ? " Der ausgewählte Termin bleibt als Einzeltermin bestehen." : ""} Bereits exportierte Apple-Kalender-Einträge bleiben dort erhalten.`,
    )
  )
    return;
  commitSeries(
    next,
    mode === "stop" ? "Wiederholung aufgehoben." : `${n} Termin(e) gelöscht.`,
  );
}
function editSeries() {
  const t = selectedSeries(),
    g = members(t),
    r = t.rule || inferRule(g);
  $("seriesActions").hidden = true;
  $("seriesForm").hidden = false;
  $("seriesRepeatEnd").value = r?.end >= t.date ? r.end : g.at(-1).date;
  setRuleFields("series", r, t.date);
  $("seriesError").textContent = r
    ? ""
    : "Alte Serie: Intervall nicht eindeutig erkennbar. Bitte gewünschte Wiederholung auswählen.";
}
function revisedSeries(source, t, rule) {
  const dates = occurrenceDates(t.date, rule),
    keep = source.filter(
      (x) =>
        x.series !== t.series ||
        x.date < t.date ||
        x.id === t.id ||
        x.status === "done",
    );
  const occupied = new Set(
    keep.filter((x) => x.series === t.series).map((x) => x.date),
  );
  const selected = keep.map((x) => (x.id === t.id ? { ...x, rule } : x));
  return selected.concat(
    dates
      .filter((k) => !occupied.has(k))
      .map((date) => ({
        ...t,
        id: uniqueId(),
        date,
        rule,
        status: "open",
        snooze: 0,
        ack: 0,
        subs: t.subs.map((x) => ({ ...x, done: false })),
      })),
  );
}
function bindSeries() {
  for (const p of ["task", "series"])
    $(p + "Repeat").onchange = () => updateRuleFields(p);
  $("seriesClose").onclick = $("seriesCancel").onclick = () =>
    $("seriesDialog").close();
  $("seriesOccurrence").onchange = () => {
    seriesTarget = $("seriesOccurrence").value;
    const t = selectedSeries();
    $("seriesTitle").textContent = t?.title || "";
    showSeriesActions();
  };
  $("seriesOne").onclick = () => deleteSeries("one");
  $("seriesStop").onclick = () => deleteSeries("stop");
  $("seriesFuture").onclick = () => deleteSeries("future");
  $("seriesAll").onclick = () => deleteSeries("all");
  $("seriesEdit").onclick = editSeries;
  $("seriesBack").onclick = showSeriesActions;
  $("seriesForm").onsubmit = (e) => {
    e.preventDefault();
    const t = selectedSeries();
    if (!t) return;
    try {
      const raw = {
        mode: $("seriesRepeat").value,
        end: $("seriesRepeatEnd").value,
        ...readRule("series"),
      };
      if (
        raw.mode === "custom" &&
        (!Number.isInteger(raw.interval) ||
          raw.interval < 1 ||
          raw.interval > 365)
      )
        throw Error("Intervall 1 bis 365 eingeben.");
      const rule = cleanRule(raw),
        next = revisedSeries(data, t, rule);
      const oldIds = new Set(data.map((x) => x.id)),
        nextIds = new Set(next.map((x) => x.id));
      const removed = data.filter((x) => !nextIds.has(x.id)).length,
        added = next.filter((x) => !oldIds.has(x.id)).length;
      if (
        confirm(
          `${removed} offene Folgetermine ersetzen, ${added} neue Termine anlegen? Individuelle Änderungen daran gehen verloren. Erledigte Termine bleiben erhalten.`,
        )
      )
        commitSeries(next, "Wiederholung aktualisiert.");
    } catch (err) {
      $("seriesError").textContent = err.message;
    }
  };
}
function renderSeriesHub(grid) {
  const groups = new Map();
  for (const t of data)
    if (t.series) {
      if (!groups.has(t.series)) groups.set(t.series, []);
      groups.get(t.series).push(t);
    }
  if (!groups.size)
    grid.append(node("p", "Keine Terminserien vorhanden.", "muted"));
  const page = hubSlice(grid,[...groups.values()]);
  for (const g of page) {
    g.sort((a, b) => a.date.localeCompare(b.date));
    const t =
        g.find((x) => x.date >= todayKey() && active(x)) ||
        g.find(active) ||
        g.at(-1),
      c = node("article", undefined, "hubcard");
    c.append(
      node("h3", t.title),
      node(
        "p",
        `${g.length} Termine · ${fmt(g[0].date)} – ${fmt(g.at(-1).date)}`,
        "muted",
      ),
      button("↻ Serie verwalten", () => openSeries(t), "primary"),
    );
    grid.append(c);
  }
}
function appendSubs(root, t) {
  if (!t.subs?.length) return;
  const done = t.subs.filter((x) => x.done).length;
  root.append(node("div", `Checkliste: ${done}/${t.subs.length}`, "muted"));
  t.subs.forEach((x) => {
    const label = node("label", undefined, "checkline"),
      cb = node("input");
    cb.type = "checkbox";
    cb.checked = x.done;
    cb.onchange = () => {
      x.done = cb.checked;
      save();
    };
    label.append(cb, node("span", x.text, x.done ? "subdone" : ""));
    root.append(label);
  });
}
function validate(raw) {
  if (!Array.isArray(raw)) throw Error("Keine gültige Aufgabenliste.");
  const seen = new Set();
  return raw.map((t) => {
    if (!t || typeof t.title !== "string" || !t.title.trim())
      throw Error("Ein Eintrag besitzt keinen gültigen Titel.");
    let id = typeof t.id === "string" && t.id.length < 180 ? t.id : uniqueId();
    if (seen.has(id)) id = uniqueId();
    seen.add(id);
    return {
      id,
      title: t.title.trim().slice(0, 180),
      type: types.includes(t.type) ? t.type : "Aufgabe",
      topic:
        typeof t.topic === "string" && t.topic.trim()
          ? t.topic.trim().slice(0, 80)
          : "Sonstiges",
      date: validDay(t.date) ? t.date : "",
      time: validTime(t.time) ? t.time : "",
      priority: Object.prototype.hasOwnProperty.call(priorities, t.priority)
        ? t.priority
        : "normal",
      status: Object.prototype.hasOwnProperty.call(statuses, t.status)
        ? t.status
        : "open",
      reminder: [-1, 0, 15, 60, 1440, 10080].includes(t.reminder)
        ? t.reminder
        : -1,
      notes: typeof t.notes === "string" ? t.notes.slice(0, 10000) : "",
      subs: Array.isArray(t.subs)
        ? t.subs
            .filter((x) => x && typeof x.text === "string" && x.text.trim())
            .slice(0, 100)
            .map((x) => ({
              text: x.text.trim().slice(0, 300),
              done: x.done === true,
            }))
        : [],
      series: typeof t.series === "string" ? t.series.slice(0, 180) : "",
      rule: cleanRule(t.rule),
      project: typeof t.project === "string" ? t.project.slice(0, 180) : "",
      snooze: Number.isFinite(t.snooze) && t.snooze > 0 ? t.snooze : 0,
      ack: Number.isFinite(t.ack) && t.ack > 0 ? t.ack : 0,
    };
  });
}
function cleanProjects(raw) {
  return Array.isArray(raw)
    ? raw
        .filter(
          (x) =>
            x &&
            typeof x.name === "string" &&
            x.name.trim() &&
            typeof x.id === "string",
        )
        .map((x) => ({
          id: x.id.slice(0, 180),
          name: x.name.trim().slice(0, 120),
          date: validDay(x.date) ? x.date : "",
          notes: typeof x.notes === "string" ? x.notes.slice(0, 3000) : "",
          kind: x.kind === "goal" ? "goal" : "project",
        }))
    : [];
}
// V6.1: Sprachsteuerung – gelernte Korrekturen ("gehört" → "gemeint") und Vorlese-Option.
function cleanVoice(raw) {
  const out = { corrections: [], speak: raw?.speak === true };
  const seen = new Set();
  for (const x of Array.isArray(raw?.corrections) ? raw.corrections : []) {
    if (!x || typeof x.from !== "string" || typeof x.to !== "string") continue;
    const from = x.from.trim().replace(/\s+/g, " ").slice(0, 60), to = x.to.trim().replace(/\s+/g, " ").slice(0, 80);
    const key = from.toLocaleLowerCase("de");
    if (!from || !to || from === to || seen.has(key)) continue;
    seen.add(key);
    out.corrections.push({ from, to });
    if (out.corrections.length >= 200) break;
  }
  return out;
}
function cleanNotes(raw) {
  return Array.isArray(raw)
    ? raw
        .filter(
          (x) =>
            x &&
            typeof x.id === "string" &&
            typeof x.title === "string" &&
            x.title.trim(),
        )
        .map((x) => ({
          id: x.id.slice(0, 180),
          title: x.title.trim().slice(0, 120),
          text: typeof x.text === "string" ? x.text.slice(0, 10000) : "",
        }))
    : [];
}
function snapshot() {
  return {
    version: 6.1,
    tasks: data,
    shifts,
    voice,
    projects,
    notes,
    workRecords,
    productionRecords,
  };
}
function parseSnapshot(text) {
  const raw = typeof text === "string" ? JSON.parse(text) : text;
  if (!raw || typeof raw !== "object") throw Error("Ungültige Sicherung.");
  if (Number(raw.version)>6.1) throw Error("Sicherung stammt aus einer neueren App-Version.");
  if (!Array.isArray(raw) && !Array.isArray(raw.tasks)) throw Error("Aufgabenliste fehlt.");
  for (const k of ["projects", "notes", "workRecords", "productionRecords"])
    if (raw[k] != null && !Array.isArray(raw[k])) throw Error("Ungültiger Bereich: " + k);
  for (const [k, field] of [["projects", "name"], ["notes", "title"]]) {
    const ids = new Set();
    for (const x of raw[k] || []) {
      if (!x || typeof x.id !== "string" || !x.id.trim() || x.id.length > 180 || ids.has(x.id) || typeof x[field] !== "string" || !x[field].trim()) throw Error("Ungültiger oder doppelter Eintrag: " + k);
      ids.add(x.id);
    }
  }
  return {
    tasks: validate(raw.tasks ?? raw),
    shifts: cleanShifts(raw.shifts),
    voice: cleanVoice(raw.voice),
    projects: cleanProjects(raw.projects),
    notes: cleanNotes(raw.notes),
    workRecords: cleanWork(raw.workRecords),
    productionRecords: cleanProduction(raw.productionRecords),
  };
}
function applySnapshot(raw) {
  data = raw.tasks;
  shifts = raw.shifts;
  voice = raw.voice || cleanVoice();
  projects = raw.projects;
  notes = raw.notes;
  workRecords = raw.workRecords || [];
  productionRecords = raw.productionRecords || [];
}
let dbRev=0, dbReady=false, dbBusy=false, dbBackups=[], stagedBackups=null, legacyOriginal=null, legacyRescue=null, legacyArchive=null, dbUpdated=0;
let dbChannel=null;
const stableJSON = v => JSON.stringify(v, (k,x) => x && typeof x==='object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(key=>[key,x[key]])) : x);
function recoveryList(){ return dbBackups; }
function archivePrevious(payload, reason="Tagesstand", force=false){
  if(!payload)return true;
  try{
    const entries=[...(stagedBackups||dbBackups)];
    if(!force && entries.some(x=>x.reason==="Tagesstand" && dayKey(new Date(x.at))===todayKey()))return true;
    parseSnapshot(payload);
    entries.unshift({id:uniqueId(),at:Date.now(),reason,payload});
    stagedBackups=entries.slice(0,10);
    return true;
  }catch(e){return false;}
}
function setDBBusy(v){ dbBusy=v; document.body.setAttribute('aria-busy',String(v)); const el=$('dbBusy'); if(el)el.hidden=!v; }
for(const type of ['click','submit','keydown','pointerdown','change','cancel'])document.addEventListener(type,e=>{
  if(dbBusy){e.preventDefault();e.stopImmediatePropagation();}
},true);
function assertFreshStorage(){
  if(!dbReady || storageBlocked)throw Error('Datenbank nicht schreibbereit. Bitte Daten sichern und App neu öffnen.');
  if(dbBusy)throw Error('Ein Speichervorgang läuft bereits.');
}
function dbFailure(e){
  storageOK=false;
  if(/Schreibkonflikt/.test(e.message))storageBlocked=true;
  $('storageWarning').hidden=false;
  $('storageWarning').textContent='Nicht gespeichert: '+e.message+' – Arbeitsstand als JSON sichern, bevor die App geschlossen wird.';
}
async function writeMain(next){
  assertFreshStorage();
  const backups=stagedBackups||dbBackups;
  stagedBackups=null;
  setDBBusy(true);
  const started=performance.now();
  try{
    const parsed={version:6.1,...parseSnapshot(next)};
    next=JSON.stringify(parsed);
    dbRev=await PlannerDB.commit(dbRev,persistedBaseline?JSON.parse(persistedBaseline):null,parsed,dbBackups,backups);
    persistedBaseline=next;dbBackups=backups;dbUpdated=Date.now();
    PlannerPerf.record("Speichern", started);
    storageOK=true; $('storageWarning').hidden=true;
    try{dbChannel?.postMessage(dbRev);}catch(e){}
  }catch(e){dbFailure(e);throw e;}
  finally{setDBBusy(false);}
}
// V5.1: Einzelne ungültige Datensätze dürfen nie den gesamten Bestand blockieren.
// Ungültige Einträge werden ausgesondert; der unveränderte Originalstand bleibt
// unter RESCUE_KEY erhalten, bis der Nutzer ihn bewusst verwirft.
const RESCUE_KEY = KEY + "_rescue_v51";
let rescueInfo = "";
function lenientList(arr, cleanOne) {
  if (arr == null) return { ok: [], bad: 0 };
  if (!Array.isArray(arr)) return { ok: [], bad: 1 };
  const ok = [];
  let bad = 0;
  for (const x of arr) {
    try {
      ok.push(cleanOne(x));
    } catch (e) {
      bad++;
    }
  }
  return { ok, bad };
}
function parseSnapshotLenient(text) {
  const raw = typeof text === "string" ? JSON.parse(text) : text;
  if (!raw || typeof raw !== "object") throw Error("Ungültige Sicherung.");
  const tasks = lenientList(raw.tasks ?? (Array.isArray(raw) ? raw : []), (x) => validate([x])[0]);
  const work = lenientList(raw.workRecords, (x) => cleanWork([x])[0]);
  const prod = lenientList(raw.productionRecords, (x) => cleanProduction([x])[0]);
  const dedup = (group) => {
    const seen = new Set();
    group.ok = group.ok.filter(x => { if (seen.has(x.id)) { group.bad++; return false; } seen.add(x.id); return true; });
  };
  dedup(work);
  const cleanNamed = (arr, field, cleaner) => {
    const group = lenientList(arr, x => {
      if (!x || typeof x.id !== "string" || !x.id.trim() || x.id.length > 180 || typeof x[field] !== "string" || !x[field].trim()) throw Error("Ungültiger Eintrag");
      return cleaner([x])[0];
    });
    dedup(group);
    return group;
  };
  const pro = cleanNamed(raw.projects, "name", cleanProjects), not = cleanNamed(raw.notes, "title", cleanNotes);
  // Doppelte IDs und doppelte OEE-Schichtdatensätze: erster Eintrag gewinnt.
  const ids = new Set(), oeeKeys = new Set(), prodOk = [];
  for (const r of prod.ok) {
    const k = [r.date, r.line.trim().toLowerCase(), r.shift.trim().toLowerCase()].join("\u001f");
    if (ids.has(r.id) || (r.kind === "oee" && oeeKeys.has(k))) {
      prod.bad++;
      continue;
    }
    ids.add(r.id);
    if (r.kind === "oee") oeeKeys.add(k);
    prodOk.push(r);
  }
  return {
    snap: {
      tasks: validate(tasks.ok),
      shifts: cleanShifts(raw.shifts),
      voice: cleanVoice(raw.voice),
      projects: pro.ok,
      notes: not.ok,
      workRecords: work.ok,
      productionRecords: cleanProduction(prodOk),
    },
    dropped: tasks.bad + work.bad + prod.bad + pro.bad + not.bad,
  };
}
async function bootDatabase(){
  dbReady=false;
  if(dbChannel){dbChannel.close();dbChannel=null;}
  setDBBusy(true);
  try{
    await PlannerDB.open();
    let state=await PlannerDB.read();
    if(!state.snapshot){
      // Legacy data is read only, never overwritten/deleted. Preserve exact original in DB too.
      let raw=null, archive=null, rescue=null;
      raw=localStorage.getItem(KEY); archive=localStorage.getItem(BACKUP_KEY); rescue=localStorage.getItem(RESCUE_KEY);
      legacyOriginal=raw;legacyArchive=archive;legacyRescue=rescue;
      let incoming;
      if(raw){
        try{incoming=parseSnapshot(raw);}
        catch(e){
          const decoded=JSON.parse(raw);
          if(!Array.isArray(decoded)&&!Array.isArray(decoded?.tasks))throw e;
          const repaired=parseSnapshotLenient(raw);incoming=repaired.snap;
          rescueInfo=`${repaired.dropped} ungültige Einträge bei Migration ausgesondert. Originalstand unverändert exportierbar.`;
        }
      }else incoming=parseSnapshot([]);
      const next={version:6.1,...incoming};
      let backups=[];
      try{const a=JSON.parse(archive||'[]');if(Array.isArray(a))backups=a.filter(x=>x&&Number.isFinite(x.at)&&typeof x.payload==='string').map(x=>({...x,id:uniqueId()})).slice(0,9);}catch(e){}
      if(raw)backups.unshift({id:uniqueId(),at:Date.now(),reason:'Vor Migration 5.5',payload:raw});
      try{await PlannerDB.commit(0,null,next,[],backups,{legacy:raw,rescue,legacyArchive:archive});}
      catch(e){if(!/Schreibkonflikt/.test(e.message))throw e;}
      state=await PlannerDB.read();
    }
    if(!state.snapshot)throw Error('Keine Datenbank nach Migration gefunden.');
    legacyOriginal=state.original??legacyOriginal;legacyRescue=state.rescue??legacyRescue;legacyArchive=state.legacyArchive??legacyArchive;
    const checked=parseSnapshot(state.snapshot);
    if(stableJSON(checked.shifts)!==stableJSON(state.snapshot.shifts))throw Error("Integritätsprüfung fehlgeschlagen: Schichtplan");
    // Do not silently normalize a corrupted current database.
    for(const g of PlannerDB.GROUPS)if(stableJSON(checked[g])!==stableJSON(state.snapshot[g]))throw Error('Integritätsprüfung fehlgeschlagen: '+g);
    applySnapshot(checked); dbRev=state.rev; dbBackups=state.recovery;dbUpdated=state.updated;
    persistedBaseline=JSON.stringify({version:6.1,...checked});dbReady=true;storageBlocked=false;storageOK=true;$("storageWarning").hidden=true;
    try{dbChannel=new BroadcastChannel('jahresplaner_2027_v55');dbChannel.onmessage=e=>{if(e.data>dbRev&&!dbBusy){storageBlocked=true;dbFailure(Error('Schreibkonflikt: Neuere Daten in anderem App-Fenster.'));}};}catch(e){}
  }catch(e){storageBlocked=true;dbFailure(e); $('storageWarning').textContent='Datenbankstart fehlgeschlagen: '+e.message+' – keine Änderungen möglich. Unter Mehr › App & Sicherung Originaldaten sichern. App neu laden.';}
  finally{setDBBusy(false);}
}
async function save(){
  try{
    assertFreshStorage(); archivePrevious(persistedBaseline);
    await writeMain(JSON.stringify(snapshot()));
  }catch(e){dbFailure(e);}
  render();
  if(!storageOK)toast('Nicht dauerhaft gespeichert. Bitte Arbeitsstand als JSON sichern.');
  return storageOK;
}
async function restoreSnapshot(raw,reason){
  try{
    assertFreshStorage();
    if(!storageOK)throw Error("Arbeitsstand zuerst extern sichern und App neu laden.");
    if(!archivePrevious(persistedBaseline,reason,true))throw Error('Rückfallsicherung nicht möglich.');
    await writeMain(JSON.stringify({version:6.1,...raw}));
    applySnapshot(raw); selectedDay=''; $('search').value=''; $('topicFilter').value=''; $('statusFilter').value='all';
    render();toast('Sicherung wiederhergestellt.');return true;
  }catch(e){dbFailure(e);toast('Wiederherstellung fehlgeschlagen: '+e.message);return false;}
}
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn, cls) {
  const b = node("button", text, cls);
  b.type = "button";
  b.addEventListener("click", fn);
  return b;
}
let toastTimer;
function toast(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 3500);
}
const active = (t) => t.status !== "done",
  dueDate = (t) =>
    t.date ? new Date(`${t.date}T${t.time || "09:00"}:00`) : null,
  late = (t) =>
    active(t) &&
    t.date &&
    (t.date < todayKey() ||
      (t.date === todayKey() && t.time && dueDate(t) < new Date())),
  week = (t) => {
    if (!active(t) || !t.date) return false;
    const d = new Date();
    d.setDate(d.getDate() + 6);
    return t.date >= todayKey() && t.date <= dayKey(d);
  };
function allTopics() {
  return [...new Set([...baseTopics, ...data.map((t) => t.topic)])].sort(
    (a, b) => a.localeCompare(b, "de"),
  );
}
let topicSignature = "";
function options() {
  const old = $("topicFilter").value,
    topics = allTopics(),
    sig = JSON.stringify(topics);
  if (sig === topicSignature) return;
  topicSignature = sig;
  $("topicFilter").replaceChildren(new Option("Alle Themen", ""));
  $("topicList").replaceChildren();
  topics.forEach((t) => {
    $("topicFilter").append(new Option(t, t));
    $("topicList").append(new Option(t, t));
  });
  $("topicFilter").value = topics.includes(old) ? old : "";
}
let printAll = false;
const expandedTasks = new Set();
let taskPage = 0,
  hubPage = 0,
  weekDay = 0,
  boardStatus = "open",
  calendarMode = "month",
  statsMode = "months";
const mainViewIds = ["home", "calendar", "tasks", "work", "menu"];
let editorTab = "basic",
  lanePage = 0;
function editorPage(tab) {
  editorTab = tab;
  for (const pane of document.querySelectorAll("[data-editor-pane]"))
    pane.hidden = pane.dataset.editorPane !== tab;
  for (const b of document.querySelectorAll("[data-editor-tab]"))
    b.setAttribute("aria-pressed", String(b.dataset.editorTab === tab));
  $("editor").scrollTop = 0;
}
function editorInit() {
  const form = $("taskForm"),
    old = form.querySelector(".formgrid"),
    tabs = node("div", undefined, "segmented editor-tabs");
  tabs.setAttribute("aria-label", "Aufgabeneinstellungen");
  old.before(tabs);
  const groups = {
    basic: [
      "taskTitle",
      "taskTopic",
      "taskType",
      "taskDate",
      "taskTime",
      "taskPriority",
      "taskStatus",
    ],
    reminder: [
      "taskReminder",
      "repeatField",
      "repeatEndField",
      "taskWeekField",
      "taskCustomField",
      "editorSeries",
    ],
    detail: ["taskProject", "taskSubs", "taskNotes"],
  };
  for (const [id, label] of [
    ["basic", "Allgemein"],
    ["reminder", "Erinnerung & Serie"],
    ["detail", "Details"],
  ]) {
    const b = button(label, () => editorPage(id));
    b.dataset.editorTab = id;
    tabs.append(b);
    const pane = node("div", undefined, "formgrid editor-pane");
    pane.dataset.editorPane = id;
    for (const key of groups[id]) {
      const e = $(key);
      if (e)
        pane.append(e.classList.contains("field") ? e : e.closest(".field"));
    }
    old.before(pane);
  }
  old.remove();
  form.addEventListener(
    "invalid",
    (e) => {
      const pane = e.target.closest("[data-editor-pane]");
      if (pane) editorPage(pane.dataset.editorPane);
    },
    true,
  );
  editorPage("basic");
}
function pagedLane(lane, items, withMove = false) {
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  lanePage = Math.max(0, Math.min(lanePage, pages - 1));
  if (!items.length) lane.append(node("p", "Keine Einträge.", "muted"));
  items
    .slice(lanePage * PAGE, lanePage * PAGE + PAGE)
    .forEach((t) => lane.append(mini(t, withMove)));
  const pager = node("div", undefined, "pager");
  lane.append(pager);
  pagerInto(pager, pages, lanePage, (i) => {
    lanePage = i;
    renderExtra();
    document.querySelector("main").scrollTop = 0;
  });
}
function compactInit() {
  const main = document.querySelector("main"),
    nav = document.querySelector("nav.nav"),
    oldHome = $("home");
  const cal = oldHome.querySelector(".calendar-panel"),
    topicsPanel = oldHome.querySelector(".topics-panel"),
    agendaPanel = $("agenda"),
    backup = oldHome.querySelector(".backup-panel");
  const iconMap = Object.fromEntries(
    [...nav.querySelectorAll("button")].map((b) => [
      b.dataset.view,
      b.querySelector("svg"),
    ]),
  );
  const dash = node("section", undefined, "compact-screen");
  dash.id = "dashboard";
  oldHome.append(dash);
  const welcome = node("div", undefined, "dash-title");
  const date = node("div", undefined, "muted");
  date.id = "dashDate";
  welcome.append(node("h2", "Mein Tag"), date);
  dash.append(welcome, $("metrics"));
  const today = node("section", undefined, "panel today-panel");
  const b = node("div", undefined, "bar");
  b.append(
    node("h2", "Heute"),
    button("Alle anzeigen", () => quickAgenda("all", todayKey())),
  );
  const list = node("div");
  list.id = "dashToday";
  today.append(b, list);
  dash.append(today, $("quickbar"));
  const quick = $("quickbar");
  $("quickToday").textContent = "☀ Heute";
  $("quickInbox").textContent = "☷ Aufgaben";
  $("quickReminder").textContent = "🔔 Erinnerungen";
  $("quickBackup").textContent = "↥ Sicherung";
  const calScreen = node("section", undefined, "compact-screen");
  calScreen.id = "calScreen";
  oldHome.append(calScreen);
  const calTabs = node("div", undefined, "segmented");
  for (const [id, title] of [
    ["month", "Monat"],
    ["year", "Jahr"],
  ]) {
    const x = button(title, () => {
      calendarMode = id;
      syncCalendarMode();
    });
    x.dataset.calMode = id;
    calTabs.append(x);
  }
  calScreen.append(calTabs, cal);
  const bars = cal.querySelectorAll(".bar");
  const yearWrap = node("div");
  yearWrap.id = "yearWrap";
  yearWrap.append(bars[1], $("yeargrid"));
  cal.append(yearWrap);
  const monthWrap = node("div");
  monthWrap.id = "monthWrap";
  monthWrap.append(bars[0], $("calendar"), cal.querySelector(".calendar-hint"));
  cal.prepend(monthWrap);
  const hint = cal.querySelector(".calendar-hint");
  hint.querySelector("p").remove();
  hint.hidden = true;
  const legend = node("div", undefined, "calendar-legend");
  legend.id = "calendarLegend";
  const agendaBox = node("section", undefined, "cal-agenda");
  agendaBox.id = "calendarAgenda";
  agendaBox.setAttribute("aria-live", "polite");
  hint.before(legend, agendaBox);
  // Wischen wechselt den Monat.
  let touch = null;
  $("calendar").addEventListener("touchstart", (e) => {
    const t = e.changedTouches[0];
    touch = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  $("calendar").addEventListener("touchend", (e) => {
    if (!touch) return;
    const t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 45) shiftMonth(dx < 0 ? 1 : -1);
  }, { passive: true });
  const tasksScreen = node("section", undefined, "compact-screen");
  tasksScreen.id = "tasksScreen";
  tasksScreen.append(agendaPanel);
  const topicsScreen = node("section", undefined, "compact-screen");
  topicsScreen.id = "topicsScreen";
  topicsScreen.append(
    button("‹ Organisation", () => setView("menu"), "back-link"),
    topicsPanel,
  );
  const menu = node("section", undefined, "compact-screen");
  menu.id = "menuScreen";
  menu.append(
    node("h2", "Organisation"),
    node("p", "Alle Funktionen auf einen Blick.", "muted"),
  );
  const tiles = node("div", undefined, "menu-tiles");
  for (const [label, sub, ico, c, action] of [
    [
      "Arbeit",
      "Schichtbuch & Störungen",
      "▣",
      "cyan",
      () => {
        workTab = "home";
        workHomeMode = "overview";
        setView("work");
      },
    ],
    ["Globale Suche", "Alle Einträge durchsuchen", "⌕", "violet", () => { setView("work"); openWorkTab("globalsearch"); }],
    ["Druckcenter", "Berichte, Listen, PDF", "⎙", "green", () => PrintCenter.show("menu")],
    ["Werkzeuge", "Rechner & Checklisten", "⚒", "pink", () => { workTab = "home"; workHomeMode = "tools"; setView("work"); }],
    ["Sprachsteuerung", "Sprechen statt tippen", "🎙", "cyan", () => VoiceControl.open()],
    ["Textscanner", "Kamera / Live Text", "▣", "cyan", () => typeof TextScanner!=="undefined" ? TextScanner.open() : toast("Textscanner nicht geladen. App aktualisieren.")],
    ["Woche", "Wochenübersicht", "▦", "cyan", () => setView("weekly")],
    [
      "Erinnerungen",
      "Fällig & geplant",
      "🔔",
      "cyan",
      () => {
        hubTab = "reminders";
        setView("hub");
      },
    ],
    [
      "Terminserien",
      "Wiederholungen",
      "↻",
      "violet",
      () => {
        hubTab = "series";
        setView("hub");
      },
    ],
    [
      "Projekte & Ziele",
      "Fortschritt",
      "◎",
      "green",
      () => {
        hubTab = "projects";
        setView("hub");
      },
    ],
    [
      "Notizbuch",
      "Gedanken & Ideen",
      "✎",
      "pink",
      () => {
        hubTab = "notes";
        setView("hub");
      },
    ],
    ["Themen", "Kategorien", "▦", "violet", () => setView("topics")],
    ["Kanban", "Aufgabenstatus", "▥", "cyan", () => setView("board")],
    ["Statistik", "Jahresfortschritt", "▤", "green", () => setView("stats")],
    ["Schichtplan", "Schichtfolge", "◷", "pink", () => setView("shift")],
    [
      "App & Sicherung",
      "Backup & Kalender",
      "↥",
      "cyan",
      () => {
        hubTab = "update";
        setView("hub");
      },
    ],
  ]) {
    const t = button("", action, "menu-tile " + c);
    t.append(
      node("span", ico, "tile-icon"),
      node("strong", label),
      node("small", sub),
    );
    tiles.append(t);
  }
  menu.append(tiles);
  oldHome.replaceChildren(dash, calScreen, tasksScreen, topicsScreen, menu);
  oldHome.className = "compact-home";
  // Keep the original export/import elements and installation status for the settings screen.
  const utility = node("div");
  utility.id = "utilityVault";
  utility.hidden = true;
  utility.append(backup, $("iosSetup"));
  main.append(utility);
  nav.replaceChildren();
  for (const [id, label, icon] of [
    ["home", "Start", "home"],
    ["calendar", "Kalender", "weekly"],
    ["tasks", "Aufgaben", "board"],
    ["work", "Arbeit", "shift"],
    ["menu", "Mehr", "hub"],
  ]) {
    const b = node("button");
    b.type = "button";
    b.dataset.view = id;
    b.setAttribute("aria-pressed", String(id === "home"));
    b.append(iconMap[icon].cloneNode(true), node("span", label));
    nav.append(b);
  }
  document.body.insertBefore(nav, $("editor"));
  const pager = node("div", undefined, "pager");
  pager.id = "taskPager";
  agendaPanel.append(pager);
}
function syncCalendarMode() {
  $("monthWrap").hidden = calendarMode !== "month";
  $("yearWrap").hidden = calendarMode !== "year";
  document
    .querySelectorAll("[data-cal-mode]")
    .forEach((x) =>
      x.setAttribute(
        "aria-pressed",
        String(x.dataset.calMode === calendarMode),
      ),
    );
  calendarAgenda();
}
// V6.1: Kalender-Fokus = gewählter Tag, sonst heute (bzw. 1. des angezeigten Monats).
function calendarFocus() {
  if (selectedDay) return selectedDay;
  const t = todayKey();
  return +t.slice(0, 4) === year && +t.slice(5, 7) - 1 === month ? t : `${year}-${pad(month + 1)}-01`;
}
function calendarAgenda() {
  const root = $("calendarAgenda");
  if (!root) return;
  const day = calendarFocus(),
    w = isoWeek(day),
    sh = shiftFor(day),
    items = data.filter((t) => t.date === day).sort((a, b) => (a.time || "99").localeCompare(b.time || "99") || a.title.localeCompare(b.title, "de"));
  root.replaceChildren();
  const head = node("div", undefined, "cal-agenda-head");
  const title = node("h3", parseDay(day).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" }));
  const chips = node("div", undefined, "cal-agenda-chips");
  if (sh) chips.append(node("span", sh, "cal-chip shift-" + shiftKind(sh)));
  chips.append(node("span", "KW " + w.week, "cal-chip"));
  if (day === todayKey()) chips.append(node("span", "Heute", "cal-chip today"));
  head.append(title, chips);
  root.append(head);
  const list = node("div", undefined, "cal-agenda-list");
  for (const t of items) {
    const row = node("div", undefined, "cal-agenda-row" + (active(t) ? "" : " done"));
    const cb = node("input");
    cb.type = "checkbox";
    cb.checked = !active(t);
    cb.setAttribute("aria-label", `${t.title} als ${active(t) ? "erledigt" : "offen"} markieren`);
    cb.onchange = () => {
      t.status = cb.checked ? "done" : "open";
      save();
    };
    const dot = node("span", undefined, "dot");
    dot.style.backgroundColor = topicColor(t.topic);
    const body = button("", () => openEditor(t), "cal-agenda-item");
    body.append(node("span", t.time || (t.type === "Termin" ? "ganztägig" : "–"), "cal-time"), dot, node("span", t.title, "cal-title"));
    if (t.priority === "high" && active(t)) body.append(node("span", "hoch", "cal-pill urgent"));
    if (late(t)) body.append(node("span", "überfällig", "cal-pill urgent"));
    row.append(cb, body);
    list.append(row);
  }
  const tech = [
    ...workRecords.filter((r) => r.kind === "action" && r.status !== "done" && r.due === day).map((r) => ["Maßnahme", r, () => openWorkEditor("action", r)]),
    ...productionRecords.filter((r) => r.kind === "maintenance" && r.status !== "done" && nextMaintenance(r) === day).map((r) => ["Wartung", r, () => openProductionEditor("maintenance", r)]),
  ];
  for (const [label, r, fn] of tech) {
    const row = node("div", undefined, "cal-agenda-row tech");
    const body = button("", fn, "cal-agenda-item");
    body.append(node("span", label, "cal-time"), node("span", r.title + (r.line ? " · " + r.line : ""), "cal-title"), node("span", "fällig", "cal-pill due"));
    row.append(node("span", "⚙", "cal-tech-icon"), body);
    list.append(row);
  }
  if (!items.length && !tech.length)
    list.append(node("p", shiftKind(sh) === "off" ? "Frei – keine Einträge." : "Keine Einträge für diesen Tag.", "muted cal-empty"));
  root.append(list);
  const actions = node("div", undefined, "cal-agenda-actions");
  const add = button("+ Aufgabe", () => openEditor(null, day), "primary");
  add.id = "calAddDay";
  const open = button("In Aufgabenliste", () => quickAgenda("all", day));
  open.id = "dayOpen";
  const weekBtn = button("Woche", () => openCalendarWeek(monday(day)));
  actions.append(add, open, weekBtn);
  root.append(actions);
}
function drawDashboard() {
  const k = todayKey();
  $("dashDate").textContent = new Date().toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  Cockpit.home();
  const list = $("dashToday");
  list.replaceChildren();
  const a = data
    .filter((t) => t.date === k && active(t))
    .sort((x, y) => x.time.localeCompare(y.time));
  if (!a.length)
    list.append(node("p", "Heute keine offenen Aufgaben.", "muted"));
  for (const t of a.slice(0, 2)) {
    const row = node("div", undefined, "today-row");
    const cb = node("input");
    cb.type = "checkbox";
    cb.setAttribute("aria-label", t.title + " abschließen");
    cb.onchange = () => {
      t.status = "done";
      save();
    };
    const b = button(t.title, () => openEditor(t), "today-link");
    row.append(cb, b, node("span", t.time || "", "muted"));
    list.append(row);
  }
  if (a.length > 2)
    list.append(node("p", `+ ${a.length - 2} weitere Aufgaben`, "muted"));
}
function pagerInto(root, total, index, onPage) {
  root.replaceChildren();
  root.hidden = total <= 1;
  if (total <= 1) return;
  const prev = button("‹ Zurück", () => onPage(index - 1)),
    next = button("Weiter ›", () => onPage(index + 1));
  prev.disabled = index === 0;
  next.disabled = index === total - 1;
  root.append(prev, node("span", `${index + 1} / ${total}`, "muted"), next);
}
function metrics() {
  const now=new Date(), today=dayKey(now), end=plusDays(today,6);
  let open=0, upcoming=0, overdue=0, completed=0;
  for (const t of data) {
    if (!active(t)) {completed++;continue;}
    open++;
    if (t.date && t.date>=today && t.date<=end) upcoming++;
    if (t.date && (t.date<today || (t.date===today && t.time && dueDate(t)<now))) overdue++;
  }
  const counts = [
    ["Offene Aufgaben", open, "open"], ["Nächste 7 Tage", upcoming, "week"],
    ["Überfällig", overdue, "late"], ["Erledigt", completed, "done"],
  ];
  $("metrics").replaceChildren();
  counts.forEach(([label, num, filter]) => {
    const b = button(
      "",
      () => {
        selectedDay = "";
        $("topicFilter").value = "";
        $("search").value = "";
        $("statusFilter").value = filter;
        taskPage = 0;
        setView("tasks");
      },
      "metric metric-" + filter,
    );
    b.append(
      node("strong", String(num), filter === "late" && num ? "late" : ""),
      node("span", label),
    );
    $("metrics").append(b);
  });
}
// ISO 8601: week starts on Monday; week 1 contains 4 January.
function isoWeek(k) {
  const d = new Date(
    Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)),
  );
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear();
  return {
    year: y,
    week: Math.ceil(((d - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7),
  };
}
function openCalendarWeek(k) {
  setView("weekly", k);
}
function calendar() {
  const root = $("calendar");
  root.replaceChildren();
  $("monthLabel").textContent = `${months[month]} ${year}`;
  $("yearLabel").textContent = `Jahresübersicht ${year}`;
  const start = new Date(year, month, 1),
    offset = (start.getDay() + 6) % 7,
    days = new Date(year, month + 1, 0).getDate(),
    rows = Math.ceil((offset + days) / 7),
    today = todayKey();
  const byDate = new Map(), openByMonth = new Map();
  for (const t of data) {
    if (t.date) {
      if (!byDate.has(t.date)) byDate.set(t.date, []);
      byDate.get(t.date).push(t);
      if (active(t)) {
        const k=t.date.slice(0,7);
        openByMonth.set(k,(openByMonth.get(k)||0)+1);
      }
    }
  }
  const kw = node("div", "KW", "weekday kw-head");
  kw.title = "Kalenderwoche (ISO 8601)";
  root.append(kw);
  ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach((w, i) =>
    root.append(node("div", w, "weekday" + (i >= 5 ? " weekend-head" : ""))),
  );
  for (let r = 0; r < rows; r++) {
    const first = dayKey(new Date(year, month, 1 - offset + r * 7)),
      w = isoWeek(first);
    const wb = button(
      pad(w.week),
      () => openCalendarWeek(first),
      "kw-cell" + (monday(today) === first ? " kw-current" : ""),
    );
    wb.setAttribute("aria-label", `Kalenderwoche ${w.week}, ${w.year} öffnen`);
    wb.title = `KW ${w.week} / ${w.year}`;
    root.append(wb);
    for (let i = 0; i < 7; i++) {
      const d = new Date(year, month, 1 - offset + r * 7 + i),
        key = dayKey(d),
        items = byDate.get(key) || [],
        open = items.filter(active),
        done = items.length - open.length;
      const b = button(
        "",
        () => {
          selectedDay = key;
          if (d.getMonth() !== month) {
            year = d.getFullYear();
            month = d.getMonth();
          }
          render();
        },
        `day${d.getMonth() !== month ? " out" : ""}${i >= 5 ? " weekend" : " workday"}${key === today ? " today" : ""}${key === calendarFocus() ? " selected" : ""}${open.some((t) => t.priority === "high") ? " urgent-day" : ""}${shiftFor(key) ? " shift-" + shiftKind(shiftFor(key)) : ""}`,
      );
      b.setAttribute(
        "aria-label",
        `${fmt(key)}${shiftFor(key) ? ", " + shiftFor(key) : ""}, ${open.length} offen, ${done} erledigt`,
      );
      b.setAttribute("aria-pressed", String(key === calendarFocus()));
      if (key === today) b.setAttribute("aria-current", "date");
      b.append(node("span", String(d.getDate()), "num"));
      const sh = shiftFor(key);
      b.append(node("span", sh ? shiftShort(sh) : "", "shift-tag"));
      const dots = node("span", undefined, "dots");
      const colors = [...new Set(open.map((t) => topicColor(t.topic)))];
      for (const color of colors.slice(0, 3)) {
        const dot = node("span", undefined, "dot");
        dot.style.backgroundColor = color;
        dots.append(dot);
      }
      if (open.some((t) => t.priority === "high"))
        dots.append(node("span", "!", "urgent-marker"));
      else if (items.length && !open.length) dots.append(node("span", "✓", "done-marker"));
      b.append(dots);
      if (!matchMedia("(pointer:coarse)").matches)
        b.addEventListener("dblclick", () => openEditor(null, key));
      root.append(b);
    }
  }
  const legend = $("calendarLegend");
  if (legend) {
    legend.replaceChildren();
    const seen = new Set();
    for (const label of shifts.pattern) {
      const k = shiftKind(label);
      if (seen.has(label) || seen.size >= 5) continue;
      seen.add(label);
      legend.append(node("span", label, "cal-chip shift-" + k));
    }
    legend.append(node("span", "● Thema", "legend-topic"), node("span", "! hoch", "legend-urgent"), node("span", "✓ erledigt", "legend-done"));
  }
  const yg = $("yeargrid");
  yg.replaceChildren();
  months.forEach((m, i) => {
    const num = openByMonth.get(`${year}-${pad(i + 1)}`) || 0;
    const b = button(
      "",
      () => {
        month = i;
        selectedDay = "";
        calendarMode = "month";
        render();
      },
      "year-month" + (i === month ? " active" : ""),
    );
    b.append(
      node("span", pad(i + 1), "month-number"),
      node("strong", m),
      node("small", `${num} offen`),
    );
    yg.append(b);
  });
}
function topicColor(t) {
  const colors = [
    "#60a5fa",
    "#2dd4bf",
    "#a78bfa",
    "#f9a8d4",
    "#fbbf24",
    "#fb7185",
    "#818cf8",
  ];
  let i = baseTopics.indexOf(t);
  if (i < 0)
    i = Array.from(t).reduce((a, c) => a + c.codePointAt(0), 0) % colors.length;
  return colors[i];
}
function topics() {
  const root = $("topics");
  root.replaceChildren();
  const grouped = PlannerPerf.groupBy(data, t=>t.topic);
  allTopics().forEach((topic) => {
    const items = grouped.get(topic) || [],
      done = items.filter((t) => !active(t)).length;
    const r = node("div", undefined, "topic");
    r.style.setProperty("--topic-color", topicColor(topic));
    r.append(
      button(topic, () => {
        selectedDay = "";
        $("topicFilter").value = topic;
        $("statusFilter").value = "all";
        $("search").value = "";
        taskPage = 0;
        setView("tasks");
      }),
      node("span", `${done} / ${items.length}`, "count"),
    );
    const track = node("div", undefined, "track"),
      fill = node("span");
    fill.style.width = `${items.length ? (100 * done) / items.length : 0}%`;
    track.append(fill);
    r.append(track);
    root.append(r);
  });
}
function reminderText(t) {
  return t.reminder === -1
    ? ""
    : {
        0: "Zum Termin",
        15: "15 Min. vorher",
        60: "1 Std. vorher",
        1440: "1 Tag vorher",
        10080: "1 Woche vorher",
      }[t.reminder];
}
function resetAgenda() {
  selectedDay = "";
  $("search").value = "";
  $("topicFilter").value = "";
  $("statusFilter").value = "all";
  taskPage = 0;
}
function sortAgenda(items) {
  return items.sort(
    (a, b) =>
      (a.status === "done") - (b.status === "done") ||
      (a.date || "9999").localeCompare(b.date || "9999") ||
      (a.time || "09:00").localeCompare(b.time || "09:00") ||
      { high: 0, normal: 1, low: 2 }[a.priority] -
        { high: 0, normal: 1, low: 2 }[b.priority] ||
      a.title.localeCompare(b.title, "de"),
  );
}
function agenda() {
  const q = $("search").value.trim().toLocaleLowerCase("de"),
    topic = $("topicFilter").value,
    st = $("statusFilter").value;
  const projectNames = q ? new Map(projects.map(p=>[p.id,p.name])) : null;
  let items = data.filter(
    (t) =>
      (!selectedDay || t.date === selectedDay) &&
      (!topic || t.topic === topic) &&
      (!q ||
        [
          t.title,
          t.topic,
          t.notes,
          t.type,
          projectNames.get(t.project) || "",
          ...(t.subs || []).map((x) => x.text),
        ]
          .join(" ")
          .toLocaleLowerCase("de")
          .includes(q)) &&
      (st === "all" ||
        (st === "open" && active(t)) ||
        (st === "late" && late(t)) ||
        (st === "week" && week(t)) ||
        t.status === st),
  );
  sortAgenda(items);
  $("resetFilters").disabled = !selectedDay && !q && !topic && st === "all";
  $("agendaLabel").textContent = selectedDay
    ? `Aufgaben am ${fmt(selectedDay)}`
    : "Aufgaben & Termine";
  $("clearDay").hidden = !selectedDay;
  $("addForDay").hidden = !selectedDay;
  $("resultCount").textContent = `${items.length} Einträge`;
  const root = $("tasks");
  root.replaceChildren();
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  taskPage = Math.max(0, Math.min(taskPage, pages - 1));
  pagerInto($("taskPager"), pages, taskPage, (i) => {
    taskPage = i;
    agenda();
    document.querySelector("main").scrollTop = 0;
  });
  if (!items.length) {
    const empty = node("div", undefined, "empty");
    empty.append(
      node(
        "p",
        data.length
          ? "Keine Aufgaben entsprechen den aktuellen Filtern."
          : "Noch keine Aufgaben vorhanden.",
      ),
    );
    if (q)
      empty.append(
        button(
          "＋ Suchtext als neue Aufgabe",
          () => openEditor(null, selectedDay, $("search").value.trim()),
          "primary",
        ),
      );
    else
      empty.append(
        button(
          "＋ Neue Aufgabe",
          () => openEditor(null, selectedDay),
          "primary",
        ),
      );
    if (selectedDay || q || topic || st !== "all")
      empty.append(
        button("Alle Aufgaben anzeigen", () => {
          resetAgenda();
          agenda();
        }),
      );
    root.append(empty);
    return;
  }
  (printAll ? items : items.slice(taskPage * PAGE, taskPage * PAGE + PAGE)).forEach(
    (t) => {
      const row = node("article", undefined, `task${active(t) ? "" : " done"}`);
      row.dataset.taskId = t.id;
      const cb = node("input");
      cb.type = "checkbox";
      cb.checked = !active(t);
      cb.setAttribute(
        "aria-label",
        `${t.title} als ${active(t) ? "erledigt" : "offen"} markieren`,
      );
      cb.onchange = () => {
        t.status = cb.checked ? "done" : "open";
        save();
      };
      const body = node("div");
      const title = node("h3");
      title.append(button(t.title, () => openEditor(t), "task-title-link"));
      body.append(title);
      const meta = node("div", undefined, "meta");
      [
        t.topic,
        t.type,
        `${fmt(t.date)}${t.time ? " · " + t.time : ""}`,
        statuses[t.status],
      ].forEach((v) => meta.append(node("span", v, "tag")));
      if (t.priority !== "normal")
        meta.append(
          node(
            "span",
            priorities[t.priority],
            "tag " + (t.priority === "high" ? "high" : ""),
          ),
        );
      if (late(t)) meta.append(node("span", "Überfällig", "tag high"));
      if (t.reminder >= 0 && t.date)
        meta.append(node("span", "🔔 " + reminderText(t), "tag"));
      if (t.snooze)
        meta.append(node("span", "↻ " + localStamp(t.snooze), "tag"));
      if (t.project && projects.some((p) => p.id === t.project))
        meta.append(
          node("span", projects.find((p) => p.id === t.project).name, "tag"),
        );
      body.append(meta);
      const detail = node("details", undefined, "task-detail");
      detail.append(node("summary", "Details & Aktionen"));
      detail.open = printAll || expandedTasks.has(t.id);
      detail.querySelector("summary").addEventListener("click", () => {
        if (detail.open) expandedTasks.delete(t.id);
        else expandedTasks.add(t.id);
      });
      if (t.notes) detail.append(node("div", t.notes, "notes"));
      if (t.series) body.append(node("span", "↻ Serientermin", "tag"));
      appendSubs(detail, t);
      const actions = node("div", undefined, "actions");
      actions.append(
        button("Bearbeiten", () => openEditor(t)),
        button(
          "Löschen",
          () => {
            if (t.series) {
              openSeries(t);
              return;
            }
            if (confirm(`„${t.title}“ wirklich löschen?`)) {
              data = data.filter((x) => x.id !== t.id);
              save();
            }
          },
          "danger",
        ),
      );
      if (t.series)
        actions.append(button("↻ Wiederholung verwalten", () => openSeries(t)));
      if (t.date) actions.append(button("Kalender", () => exportCalendar([t])));
      if (active(t))
        actions.append(button("Wiedervorlegen", () => postpone(t)));
      detail.append(actions);
      body.append(detail);
      row.append(cb, body);
      root.append(row);
    },
  );
}
let lastBadge = null;
function reminders() {
  if (!dbReady || document.hidden) return;
  const now = Date.now();
  let count=0;
  for (const t of data) {
    if (!active(t)) continue;
    const due=dueAt(t);
    if (due>0 && due<=now && t.ack!==due) count++;
  }
  const el = $("reminderNotice");
  el.hidden = !count;
  el.onclick = () => {hubTab = "reminders";setView("hub");};
  if (lastBadge!==count) {
    try {
      const op=count ? navigator.setAppBadge?.(count) : navigator.clearAppBadge?.();
      if(op) {lastBadge=count;op.catch(()=>{if(lastBadge===count)lastBadge=null;});}
    } catch(e) {lastBadge=null;}
  }
  const label=count ? `🔔 Erinnerungen (${count})` : "🔔 Erinnerungen";
  const message=count ? `🔔 ${count} fällige Erinnerung${count===1?"":"en"} · Öffnen ›` : "";
  if($("quickReminder").textContent!==label)$("quickReminder").textContent=label;
  if(el.textContent!==message)el.textContent=message;
}
function render() {
  const started=performance.now();
  options();
  if (view === "home") {
    metrics();
    drawDashboard();
  } else if (view === "calendar") {
    calendar();
  } else if (view === "topics") {
    topics();
  } else if (view === "tasks") {
    agenda();
  }
  reminders();
  renderExtra();
  PlannerPerf.record("Ansicht", started);
}
function initExtra() {
  weekStart = monday(dayKey(current));
  document.querySelectorAll("[data-view]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.view === "tasks") resetAgenda();
        if (b.dataset.view === "work") { workTab = "home"; workHomeMode = "overview"; }
        setView(b.dataset.view);
      }),
  );
}
function setView(v, targetWeek = "") {
  taskSearch.cancel();
  view = v;
  hubPage = 0;
  lanePage = 0;
  if (v === "weekly") {
    weekStart = monday(targetWeek || todayKey());
    weekDay = targetWeek ? 0 : Math.max(0, Math.min(6, dayDiff(todayKey(), weekStart)));
  }
  document
    .querySelectorAll("[data-view]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.view === (mainViewIds.includes(v) ? v : v === "weekly" ? "calendar" : v === "board" ? "tasks" : "menu")),
      ),
    );
  render();
  document.querySelector("main").scrollTop = 0;
  window.scrollTo(0, 0);
}
function mini(t, withMove = false) {
  const card = node("div", undefined, "mini");
  card.append(
    node("strong", t.title),
    node(
      "div",
      `${t.topic} · ${fmt(t.date)}${t.time ? " · " + t.time : ""}`,
      "muted",
    ),
  );
  if (t.priority === "high")
    card.append(node("span", "Hohe Priorität", "tag high"));
  if (t.subs.length)
    card.append(
      node(
        "div",
        `${t.subs.filter((x) => x.done).length}/${t.subs.length} Unteraufgaben`,
        "muted",
      ),
    );
  const tools = node("div", undefined, "tools");
  tools.append(button("Öffnen", () => openEditor(t)));
  if (t.series) tools.append(button("↻ Serie", () => openSeries(t)));
  if (withMove) {
    for (const [k, v] of Object.entries(statuses))
      if (k !== t.status)
        tools.append(
          button("→ " + v, () => {
            t.status = k;
            save();
          }),
        );
  } else if (active(t))
    tools.append(
      button("✓", () => {
        t.status = "done";
        save();
      }),
    );
  card.append(tools);
  return card;
}
function renderExtra() {
  const extra = $("extra");
  const local = ["home", "calendar", "tasks", "topics", "menu"].includes(view);
  extra.hidden = local;
  $("home").hidden = !local;
  for (const [id, v] of [
    ["dashboard", "home"],
    ["calScreen", "calendar"],
    ["tasksScreen", "tasks"],
    ["topicsScreen", "topics"],
    ["menuScreen", "menu"],
  ])
    $(id).hidden = view !== v;
  const vault = $("utilityVault");
  for (const el of [document.querySelector(".backup-panel"), $("iosSetup")])
    if (el && el.parentElement !== vault) vault.append(el);
  extra.replaceChildren();
  if (local) {
    if (view === "calendar") syncCalendarMode();
    return;
  }
  const panel = node("section", undefined, "panel"),
    bar = node("div", undefined, "bar"),
    head = node("h2"),
    tools = node("div", undefined, "tools");
  bar.append(head, tools);
  panel.append(bar);
  extra.append(panel);
  if (view === "work") {
    renderWork(panel, head);
    return;
  }
  if (view === "hub") {
    renderHub(panel, head);
    compactHub(panel);
    return;
  }
  if (view === "print") {
    PrintCenter.render(panel, head);
    return;
  }
  if (view !== "weekly") {
    panel.prepend(button("‹ Organisation", () => setView("menu"), "back-link"));
  }
  if (view === "weekly") {
    head.textContent = `KW ${isoWeek(weekStart).week} · ${fmt(weekStart)} – ${fmt(plusDays(weekStart, 6))}`;
    tools.append(
      button("‹", () => {
        weekStart = plusDays(weekStart, -7);
        renderExtra();
      }),
      button("Diese Woche", () => {
        weekStart = monday(todayKey());
        renderExtra();
      }),
      button("›", () => {
        weekStart = plusDays(weekStart, 7);
        renderExtra();
      }),
    );
    const jump = node("input");
    jump.type = "date";
    jump.value = weekStart;
    jump.setAttribute("aria-label", "Woche auswählen");
    jump.style.width = "auto";
    jump.onchange = () => {
      if (validDay(jump.value)) {
        weekStart = monday(jump.value);
        renderExtra();
      }
    };
    tools.append(jump, button("⎙", () => PrintCenter.open("week", { week: weekStart }), "print-icon"));
    tools.lastChild.setAttribute("aria-label", "Wochenplan drucken");
    const picker = node("div", undefined, "weekpick-compact");
    for (let i = 0; i < 7; i++) {
      const k = plusDays(weekStart, i),
        b = button(
          ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][i] +
            " " +
            parseDay(k).getDate(),
          () => {
            weekDay = i;
            lanePage = 0;
            renderExtra();
          },
        );
      b.setAttribute("aria-pressed", String(i === weekDay));
      picker.append(b);
    }
    panel.append(picker);
    const g = node("div", undefined, "weekgrid single");
    for (let i = weekDay; i <= weekDay; i++) {
      const k = plusDays(weekStart, i),
        lane = node("div", undefined, "lane");
      lane.append(
        node(
          "h3",
          parseDay(k).toLocaleDateString("de-DE", {
            weekday: "short",
            day: "numeric",
            month: "numeric",
          }),
        ),
      );
      if (shiftFor(k)) lane.append(node("p", shiftFor(k), "shift"));
      lane.append(button("+ Aufgabe", () => openEditor(null, k)));
      pagedLane(
        lane,
        data
          .filter((t) => t.date === k)
          .sort((a, b) => a.time.localeCompare(b.time)),
      );
      g.append(lane);
    }
    panel.append(g);
  }
  if (view === "board") {
    head.textContent = "Kanban · Aufgabenstatus";
    const sel = node("select");
    sel.style.width = "auto";
    sel.append(new Option("Alle Themen", ""));
    allTopics().forEach((x) => sel.append(new Option(x, x)));
    sel.value = boardTopic;
    sel.onchange = () => {
      boardTopic = sel.value;
      lanePage = 0;
      renderExtra();
    };
    tools.append(sel, button("⎙", () => PrintCenter.open("tasks", { status: boardStatus === "open" ? "notstarted" : boardStatus, topic: boardTopic }), "print-icon"));
    tools.lastChild.setAttribute("aria-label", "Aufgaben dieses Status drucken");
    const tabs = node("div", undefined, "segmented");
    for (const [k, v] of Object.entries(statuses)) {
      const b = button(v, () => {
        boardStatus = k;
        lanePage = 0;
        renderExtra();
      });
      b.setAttribute("aria-pressed", String(k === boardStatus));
      tabs.append(b);
    }
    panel.append(tabs);
    const g = node("div", undefined, "boardgrid single");
    for (const [k, v] of Object.entries(statuses).filter(
      ([k]) => k === boardStatus,
    )) {
      const items = data.filter(
          (t) => t.status === k && (!boardTopic || t.topic === boardTopic),
        ),
        lane = node("div", undefined, "lane");
      lane.append(node("h3", `${v} · ${items.length}`));
      pagedLane(
        lane,
        items.sort((a, b) =>
          (a.date || "9999").localeCompare(b.date || "9999"),
        ),
        true,
      );
      g.append(lane);
    }
    panel.append(g);
  }
  if (view === "stats") {
    head.textContent = `Jahresstatistik ${year}`;
    tools.append(
      button("‹ Jahr", () => {
        year--;
        renderExtra();
      }),
      button("Jahr ›", () => {
        year++;
        renderExtra();
      }),
      button("⎙", () => PrintCenter.open("year", { year: String(year) }), "print-icon"),
    );
    tools.lastChild.setAttribute("aria-label", "Jahresstatistik drucken");
    const items = data.filter((t) => t.date.startsWith(String(year) + "-")),
      done = items.filter((t) => !active(t)).length;
    panel.append(
      node(
        "p",
        `${done} von ${items.length} termingebundenen Einträgen erledigt · ${items.length ? Math.round((done / items.length) * 100) : 0}% · ${items.filter(late).length} überfällig`,
      ),
    );
    const tabs = node("div", undefined, "segmented");
    for (const [id, label] of [
      ["months", "Monate"],
      ["topics", "Themen"],
    ]) {
      const b = button(label, () => {
        statsMode = id;
        renderExtra();
      });
      b.setAttribute("aria-pressed", String(statsMode === id));
      tabs.append(b);
    }
    panel.append(tabs);
    const stat = (label, a) => {
      const d = a.filter((t) => !active(t)).length,
        r = node("div", undefined, "statsrow"),
        tr = node("div", undefined, "track"),
        fill = node("span");
      fill.style.width = `${a.length ? (100 * d) / a.length : 0}%`;
      tr.append(fill);
      r.append(
        node("span", label),
        tr,
        node("span", `${d} / ${a.length}`, "muted"),
      );
      panel.append(r);
    };
    const grouped = PlannerPerf.groupBy(items, t=>statsMode==="months" ? t.date.slice(0,7) : t.topic);
    if (statsMode === "months")
      months.forEach((m,i)=>stat(m,grouped.get(`${year}-${pad(i+1)}`)||[]));
    else allTopics().forEach(t=>stat(t,grouped.get(t)||[]));
    panel.append(
      node(
        "p",
        "Einträge ohne Datum werden nicht in die Jahresstatistik einbezogen.",
        "muted",
      ),
    );
  }
  if (view === "shift") {
    head.textContent = "Schichtkalender konfigurieren";
    panel.append(
      node(
        "p",
        "Startdatum und vollständige Schichtfolge eingeben. Jeder durch Komma getrennte Wert entspricht einem Kalendertag. Die Folge wiederholt sich automatisch vor und nach dem Startdatum.",
        "muted",
      ),
    );
    const f = node("div", undefined, "formgrid"),
      a = node("input"),
      p = node("textarea"),
      fa = node("div", undefined, "field"),
      fp = node("div", undefined, "field wide");
    a.type = "date";
    a.value = shifts.anchor;
    a.setAttribute("aria-label", "Startdatum");
    p.value = shifts.pattern.join(", ");
    p.placeholder =
      "Beispiel: Früh, Früh, Spät, Spät, Nacht, Nacht, Frei, Frei";
    p.setAttribute("aria-label", "Schichtfolge");
    fa.append(node("label", "Startdatum (erster Tag der Folge)"), a);
    fp.append(node("label", "Schichtfolge"), p);
    f.append(fa, fp);
    panel.append(
      f,
      button(
        "Schichtfolge speichern",
        async () => {
          if (!validDay(a.value)) {
            toast("Bitte ein gültiges Datum eingeben.");
            return;
          }
          const pattern = p.value
            .split(/[,;\n]/)
            .map((x) => x.trim())
            .filter(Boolean);
          if (pattern.length > 366 || pattern.some((x) => x.length > 25)) {
            toast("Max. 366 Tage und 25 Zeichen je Schicht.");
            return;
          }
          shifts = { anchor: a.value, pattern };
          if(await save())toast("Schichtfolge gespeichert.");
        },
        "primary",
      ),
    );
    const preview = node("details", undefined, "shift-preview");
    preview.append(node("summary", "Vorschau · 28 Tage ab Startdatum"));
    panel.append(preview);
    const grid = node("div", undefined, "yeargrid");
    for (let i = 0; i < 28; i++) {
      const k = plusDays(shifts.anchor, i),
        b = node("div", undefined, "mini");
      b.append(
        node("strong", fmt(k)),
        node("span", shiftFor(k) || "Nicht konfiguriert", "muted"),
      );
      grid.append(b);
    }
    preview.append(grid);
  }
}
let boardTopic = "";
function shiftMonth(delta) {
  const d = new Date(year, month + delta, 1);
  year = d.getFullYear();
  month = d.getMonth();
  selectedDay = "";
  render();
}
function editorError(message, tab) {
  if (tab) editorPage(tab);
  $("editorError").textContent = message;
  $("editorError").hidden = false;
}
function openEditor(t = null, date = "", prefill = "") {
  if ($("editor").open) return;
  editing = t?.id || null;
  $("editorError").hidden = true;
  $("editorError").textContent = "";
  $("saveTask").textContent = t ? "Änderungen speichern" : "Aufgabe speichern";
  $("editorTitle").textContent = t
    ? "Eintrag bearbeiten"
    : "Neue Aufgabe / Termin";
  $("taskTitle").value = t?.title || prefill.slice(0, 180);
  $("taskTopic").value = t?.topic || $("topicFilter").value || baseTopics[0];
  $("taskType").value = t?.type || "Aufgabe";
  $("taskDate").value = t?.date ?? (date || selectedDay || "");
  $("taskTime").value = t?.time || "";
  $("taskPriority").value = t?.priority || "normal";
  $("taskStatus").value = t?.status || "open";
  $("taskReminder").value = String(t?.reminder ?? -1);
  $("taskNotes").value = t?.notes || "";
  const ps = $("taskProject");
  ps.replaceChildren(new Option("Kein Projekt / Jahresziel", ""));
  projects.forEach((p) => ps.append(new Option(p.name, p.id)));
  ps.value = t?.project || pendingProject || "";
  pendingProject = "";
  $("taskSubs").value = (t?.subs || []).map((x) => x.text).join("\n");
  $("taskRepeat").value = "none";
  $("taskRepeatEnd").value =
    String(
      Math.max(year, Number(($("taskDate").value || todayKey()).slice(0, 4))),
    ) + "-12-31";
  $("repeatField").hidden = !!t;
  setRuleFields("task", null, $("taskDate").value);
  $("editorSeries").hidden = !t?.series;
  $("editorSeries").onclick = () => {
    $("editor").close();
    openSeries(t);
  };
  editorPage("basic");
  $("editor").showModal();
  if (!matchMedia("(pointer:coarse)").matches) $("taskTitle").focus();
}
$("taskDate").addEventListener("change", () => {
  const d = $("taskDate").value;
  if (d && $("taskRepeatEnd").value < d)
    $("taskRepeatEnd").value = d.slice(0, 4) + "-12-31";
});
$("taskForm").onsubmit = async (e) => {
  e.preventDefault();
  $("editorError").hidden = true;
  const title = $("taskTitle").value.trim(),
    topic = $("taskTopic").value.trim(),
    date = $("taskDate").value,
    time = $("taskTime").value,
    reminder = Number($("taskReminder").value),
    mode = $("taskRepeat").value;
  if (!title || !topic) {
    editorError("Bitte Titel und Thema eingeben.", "basic");
    (!title ? $("taskTitle") : $("taskTopic")).focus();
    return;
  }
  if ((date && !validDay(date)) || (time && !validTime(time))) {
    editorError(
      "Bitte ein gültiges Datum und eine gültige Uhrzeit wählen.",
      "basic",
    );
    return;
  }
  if (
    (reminder >= 0 ||
      time ||
      $("taskType").value === "Termin" ||
      (!editing && mode !== "none")) &&
    !date
  ) {
    editorError(
      "Bitte für Termin, Uhrzeit, Wiederholung oder Erinnerung ein Datum wählen.",
      "basic",
    );
    return;
  }
  const old = data.find((x) => x.id === editing);
  const subs = $("taskSubs")
    .value.split(/\r?\n/)
    .map((x) => x.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 100)
    .map((text) => ({
      text,
      done: old?.subs?.find((x) => x.text === text)?.done || false,
    }));
  const t = {
    id: editing || uniqueId(),
    title,
    topic,
    type: $("taskType").value,
    date,
    time,
    priority: $("taskPriority").value,
    status: $("taskStatus").value,
    reminder,
    notes: $("taskNotes").value.trim(),
    subs,
    series: old?.series || "",
    rule: old?.rule || null,
    project: $("taskProject").value,
    snooze:
      old && old.date === date && old.time === time && old.reminder === reminder
        ? old.snooze || 0
        : 0,
    ack:
      old && old.date === date && old.time === time && old.reminder === reminder
        ? old.ack || 0
        : 0,
  };
  let next;
  try {
    if (editing) next = data.map((x) => (x.id === editing ? t : x));
    else {
      const extra = readRule("task");
      if (
        mode === "custom" &&
        (!Number.isInteger(extra.interval) ||
          extra.interval < 1 ||
          extra.interval > 365)
      )
        throw Error("Intervall 1 bis 365 eingeben.");
      next = data.concat(
        expandSeries(t, mode, $("taskRepeatEnd").value, extra),
      );
    }
  } catch (err) {
    editorError(err.message, "reminder");
    return;
  }
  try {
    if (storageBlocked) throw Error("Speicher blockiert");
    assertFreshStorage();
    archivePrevious(persistedBaseline);
    await writeMain(JSON.stringify({ ...snapshot(), tasks: next }));
  } catch (err) {
    storageOK = false;
    $("storageWarning").hidden = false;
    editorError(
      "Speichern fehlgeschlagen: " + err.message + " – deine Eingaben bleiben im Dialog erhalten.",
    );
    return;
  }
  data = next;
  storageOK = true;
  $("storageWarning").hidden = true;
  $("editor").close();
  if (date) {
    year = Number(date.slice(0, 4));
    month = Number(date.slice(5, 7)) - 1;
  }
  resetAgenda();
  taskPage = Math.floor(
    Math.max(
      0,
      sortAgenda([...data]).findIndex((x) => x.id === t.id),
    ) / PAGE,
  );
  setView("tasks");
  const row = [...$("tasks").children].find((x) => x.dataset.taskId === t.id);
  if (row) {
    row.classList.add("just-saved");
    row.scrollIntoView({ block: "nearest" });
  }
  toast("Aufgabe gespeichert.");
};
async function download(name, content, type) {
  const blob = new Blob([content], { type }),
    file = new File([blob], name, { type: type.split(";")[0] });
  if (
    navigator.share &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if (e.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(blob),
    a = node("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
const icsText = (s) =>
  String(s)
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
function fold(line) {
  const enc = new TextEncoder();
  let out = "",
    part = "",
    bytes = 0;
  for (const c of line) {
    const n = enc.encode(c).length;
    if (bytes + n > 75) {
      out += part + "\r\n";
      part = " ";
      bytes = 1;
    }
    part += c;
    bytes += n;
  }
  return out + part;
}
async function exportCalendar(items) {
  const valid = items.filter((t) => t.date && active(t));
  if (!valid.length) {
    toast("Keine offenen Einträge mit Datum zum Exportieren.");
    return;
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jahresplaner//Aufgabenplaner 2027//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  // V5.3: Gleichförmige Terminserien als ein Serientermin (RRULE) exportieren.
  const plan = icsPlan(valid);
  for (const { t, rrule, exdates, uid } of plan) {
    const d = t.date.replace(/-/g, ""),
      tim = (t.time || "09:00").replace(":", "") + "00",
      timed = !!(t.time || t.reminder >= 0);
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + icsText(uid || t.id) + "@jahresplaner.local",
      "DTSTAMP:" + stamp,
      "SUMMARY:" + icsText(t.title),
      "CATEGORIES:" + icsText(t.topic),
      "DESCRIPTION:" +
        icsText([t.type, t.topic, t.notes].filter(Boolean).join("\n")),
    );
    if (timed) {
      lines.push("DTSTART:" + d + "T" + tim, "DURATION:PT30M");
    } else {
      lines.push("DTSTART;VALUE=DATE:" + d, "DURATION:P1D");
    }
    if (rrule) {
      lines.push(
        "RRULE:" + rrule + ";UNTIL=" + rrule_until(plan, t, timed),
      );
      for (let i = 0; i < exdates.length; i += 20) {
        const part = exdates.slice(i, i + 20).map((k) => k.replace(/-/g, "") + (timed ? "T" + tim : ""));
        lines.push((timed ? "EXDATE:" : "EXDATE;VALUE=DATE:") + part.join(","));
      }
    }
    if (t.reminder >= 0)
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + icsText(t.title),
        "TRIGGER:" + (t.reminder === 0 ? "PT0M" : "-PT" + t.reminder + "M"),
        "END:VALARM",
      );
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  const series = plan.filter((x) => x.rrule).length;
  if (series)
    toast(`${series} Terminserie${series === 1 ? "" : "n"} als Serientermin exportiert.`);
  if (
    await download(
      "Aufgabenplaner_Kalender.ics",
      lines.map(fold).join("\r\n") + "\r\n",
      "text/calendar;charset=utf-8",
    )
  )
    toast("Kalenderdatei bereit. Import und Alarm in der Kalender-App prüfen.");
}
// Abbildung der App-Wiederholregeln auf RFC 5545. Gibt null zurück, wenn die
// Serie nicht eindeutig abbildbar ist (dann Export als Einzeltermine).
function rruleFor(rule, start) {
  const wd = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"],
    day = parseDay(start),
    dom = day.getDate(),
    sw = day.getDay();
  const monthSafe = dom <= 28;
  switch (rule.mode) {
    case "daily":
      return "FREQ=DAILY";
    case "weekdays":
      return sw >= 1 && sw <= 5 ? "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" : null;
    case "weekly":
      if (!rule.days.length) return "FREQ=WEEKLY";
      return rule.days.includes(sw)
        ? "FREQ=WEEKLY;BYDAY=" + [...rule.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => wd[x]).join(",")
        : null;
    case "biweekly":
      return "FREQ=WEEKLY;INTERVAL=2";
    case "monthly":
      return monthSafe ? "FREQ=MONTHLY" : null;
    case "quarterly":
      return monthSafe ? "FREQ=MONTHLY;INTERVAL=3" : null;
    case "halfyearly":
      return monthSafe ? "FREQ=MONTHLY;INTERVAL=6" : null;
    case "yearly":
      return monthSafe ? "FREQ=YEARLY" : null;
    case "custom": {
      const n = rule.interval;
      if (rule.unit === "days") return "FREQ=DAILY;INTERVAL=" + n;
      if (rule.unit === "weeks") return "FREQ=WEEKLY;INTERVAL=" + n;
      if (!monthSafe) return null;
      return rule.unit === "months" ? "FREQ=MONTHLY;INTERVAL=" + n : "FREQ=YEARLY;INTERVAL=" + n;
    }
  }
  return null;
}
function icsPlan(valid) {
  const out = [],
    used = new Set(),
    bySeries = new Map();
  for (const t of valid)
    if (t.series && t.rule) {
      if (!bySeries.has(t.series)) bySeries.set(t.series, []);
      bySeries.get(t.series).push(t);
    }
  for (const [sid, g] of bySeries) {
    if (g.length < 2) continue;
    g.sort((a, b) => a.date.localeCompare(b.date));
    const a = g[0],
      same = (x) =>
        x.title === a.title &&
        x.time === a.time &&
        x.reminder === a.reminder &&
        x.notes === a.notes &&
        x.topic === a.topic &&
        x.type === a.type &&
        !x.snooze &&
        JSON.stringify(x.rule) === JSON.stringify(a.rule);
    if (!g.every(same)) continue;
    const rrule = rruleFor(a.rule, a.date);
    if (!rrule) continue;
    let expected;
    try {
      expected = occurrenceDates(a.date, a.rule);
    } catch (e) {
      continue;
    }
    const have = new Set(g.map((x) => x.date));
    if (have.size !== g.length || g.some((x) => !expected.includes(x.date))) continue;
    const last = g.at(-1).date;
    const exdates = expected.filter((k) => k <= last && !have.has(k));
    out.push({ t: a, rrule, exdates, uid: "series-" + sid + "-" + a.date, last });
    g.forEach((x) => used.add(x.id));
  }
  for (const t of valid) if (!used.has(t.id)) out.push({ t, rrule: null, exdates: [] });
  return out;
}
function rrule_until(plan, t, timed) {
  const e = plan.find((x) => x.t === t);
  return e.last.replace(/-/g, "") + (timed ? "T235959" : "");
}
function postpone(t) {
  snoozeTarget = t.id;
  $("snoozeTitle").textContent = t.title;
  const d =
    t.snooze > Date.now()
      ? new Date(t.snooze)
      : parseDay(plusDays(todayKey(), 1));
  if (!t.snooze || t.snooze <= Date.now()) d.setHours(9, 0, 0, 0);
  $("snoozeDate").value = dayKey(d);
  $("snoozeTime").value = pad(d.getHours()) + ":" + pad(d.getMinutes());
  $("snoozeError").textContent = "";
  $("snoozeDialog").showModal();
}
async function setSnooze(t, stamp) {
  t.snooze = stamp;
  t.ack = 0;
  return await save();
}
$("snoozeCancel").onclick = () => $("snoozeDialog").close();
$("snoozeForm").onsubmit = async (e) => {
  e.preventDefault();
  const d = $("snoozeDate").value,
    tim = $("snoozeTime").value,
    stamp = new Date(d + "T" + tim).getTime(),
    t = data.find((x) => x.id === snoozeTarget);
  if (!t || !validDay(d) || !validTime(tim) || !(stamp > Date.now())) {
    $("snoozeError").textContent =
      "Bitte einen gültigen Zeitpunkt in der Zukunft wählen.";
    return;
  }
  if(await setSnooze(t, stamp))$("snoozeDialog").close();
};
function dueAt(t) {
  return (
    t.snooze ||
    (t.date && t.reminder >= 0 ? dueDate(t).getTime() - t.reminder * 60000 : 0)
  );
}
function pendingReminder(t) {
  const due = dueAt(t);
  return active(t) && due > 0 && t.ack !== due;
}
function calendarReminderItem(t) {
  if (!t.snooze) return t;
  const d = new Date(t.snooze);
  return {
    ...t,
    id: t.id + "-followup-" + t.snooze,
    title: "Wiedervorlage: " + t.title,
    date: dayKey(d),
    time: pad(d.getHours()) + ":" + pad(d.getMinutes()),
    reminder: 0,
  };
}
function localStamp(ms) {
  return new Date(ms).toLocaleString("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
async function exportFollowup(t) {
  if (!t.snooze) return;
  const d = new Date(t.snooze);
  await exportCalendar([
    {
      ...t,
      id: t.id + "-followup-" + t.snooze,
      title: "Wiedervorlage: " + t.title,
      date: dayKey(d),
      time: pad(d.getHours()) + ":" + pad(d.getMinutes()),
      reminder: 0,
    },
  ]);
}
function hubField(label, control) {
  const f = node("label", undefined, "field");
  f.append(node("span", label), control);
  return f;
}
function makeInput(type, value = "", max = 120) {
  const a = node("input");
  a.type = type;
  a.value = value;
  if (type === "text") a.maxLength = max;
  return a;
}
function makeArea(value = "", max = 3000) {
  const a = node("textarea");
  a.value = value;
  a.maxLength = max;
  return a;
}
const settingsExpanded = new Set();
function settingsDisclosure(title, subtitle, key) {
  const details=node("details",undefined,"settings-disclosure");details.open=settingsExpanded.has(key);
  const summary=node("summary");const text=node("span");const summaryText=node("small",subtitle,"muted");text.append(node("strong",title),summaryText);summary.append(text,node("span","⌄","settings-chevron"));
  const body=node("div",undefined,"settings-body");details.append(summary,body);
  details.addEventListener("toggle",()=>{if(details.open)settingsExpanded.add(key);else settingsExpanded.delete(key);});
  return {details,body,summaryText};
}
function renderHub(panel, head) {
  head.textContent = {
    reminders: "Erinnerungen",
    projects: "Projekte & Ziele",
    notes: "Notizbuch",
    series: "Terminserien",
    update: "App & Sicherung",
  }[hubTab];
  panel.prepend(button("‹ Organisation", () => setView("menu"), "back-link"));
  const grid = node("div", undefined, "hubgrid");
  panel.append(grid);
  if (hubTab === "series") {
    renderSeriesHub(grid);
    return;
  }
  if (hubTab === "reminders") {
    const all = data
        .filter((t) => active(t) && dueAt(t) > 0)
        .sort((a, b) => dueAt(a) - dueAt(b)),
      now = Date.now();
    const bar = node("div", undefined, "reminder-actions");
    for (const [id, title] of [
      ["due", "Fällig"],
      ["future", "Geplant"],
      ["all", "Alle"],
      ["ack", "Gelesen"],
    ]) {
      const b = button(title, () => {
        reminderFilter = id;
        hubPage = 0;
        renderExtra();
      });
      b.setAttribute("aria-pressed", String(reminderFilter === id));
      if (reminderFilter === id) b.classList.add("primary");
      bar.append(b);
    }
    bar.append(
      button("Geplante Alarme exportieren", () =>
        exportCalendar(
          all
            .filter((t) => pendingReminder(t) && dueAt(t) > Date.now())
            .map(calendarReminderItem),
        ),
      ),
    );
    panel.insertBefore(bar, grid);
    const items = all.filter(
      (t) =>
        reminderFilter === "all" ||
        (reminderFilter === "ack"
          ? !pendingReminder(t)
          : pendingReminder(t) &&
            (reminderFilter === "due" ? dueAt(t) <= now : dueAt(t) > now)),
    );
    panel.insertBefore(
      node(
        "p",
        "Wiedervorlagen und Erinnerungen bleiben hier gespeichert. Für Meldungen bei gesperrtem iPhone muss der Termin in Apple Kalender importiert oder dort angelegt und der Alarm geprüft werden.",
        "muted",
      ),
      grid,
    );
    if (!items.length)
      grid.append(node("p", "Keine Erinnerungen in dieser Auswahl.", "muted"));
    for (const t of hubSlice(grid,items)) {
      const c = node("article", undefined, "hubcard"),
        when = dueAt(t);
      c.append(
        node("h3", t.title),
        node(
          "span",
          !pendingReminder(t)
            ? "Gelesen"
            : when <= Date.now()
              ? "Jetzt fällig"
              : "Geplant",
          "tag " + (when <= Date.now() ? "high" : ""),
        ),
        node("p", localStamp(when), "muted"),
        node("div", "Fälligkeitsdatum: " + fmt(t.date), "muted"),
      );
      if (t.snooze)
        c.append(
          node("div", "Wiedervorlage: " + localStamp(t.snooze), "muted"),
        );
      const a = node("div", undefined, "tools");
      a.append(
        button("Öffnen", () => openEditor(t)),
        button("Morgen", () => {
          const d = parseDay(plusDays(todayKey(), 1));
          d.setHours(9);
          setSnooze(t, d.getTime());
        }),
        button("In 1 Stunde", () => setSnooze(t, Date.now() + 3600000)),
        button("Datum wählen", () => postpone(t)),
        button(pendingReminder(t) ? "Gelesen" : "Erneut anzeigen", () => {
          t.ack = pendingReminder(t) ? dueAt(t) : 0;
          save();
        }),
        button("Erledigt", () => {
          t.status = "done";
          save();
        }),
      );
      if (t.snooze)
        a.append(
          button("Wiedervorlage → Kalender", () => exportFollowup(t)),
          button("Aufschub entfernen", () => {
            t.snooze = 0;
            t.ack = 0;
            save();
          }),
        );
      else if (t.date)
        a.append(button("→ Apple-Kalender", () => exportCalendar([t])));
      c.append(a);
      grid.append(c);
    }
  }
  if (hubTab === "projects") {
    const form = node("form", undefined, "hubcard"),
      name = makeInput("text"),
      date = makeInput("date"),
      desc = makeArea(),
      kind = node("select");
    name.required = true;
    kind.append(
      new Option("Projekt", "project"),
      new Option("Jahresziel", "goal"),
    );
    form.append(
      node("h3", "Neues Projekt / Jahresziel"),
      hubField("Name", name),
      hubField("Art", kind),
      hubField("Zieldatum (optional)", date),
      hubField("Beschreibung", desc),
    );
    const submit = node("button", "Anlegen", "primary");
    submit.type = "submit";
    form.append(submit);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!name.value.trim()) return;
      projects.push({
        id: uniqueId(),
        name: name.value.trim(),
        date: date.value,
        notes: desc.value.trim(),
        kind: kind.value,
      });
      projectPage = Math.floor((projects.length - 1) / PAGE);
      save();
    };
    grid.append(form);
    const total = Math.max(1, Math.ceil(projects.length / PAGE));
    projectPage = Math.min(projectPage, total - 1);
    const pager = node("div", undefined, "pager");
    pagerInto(pager, total, projectPage, n => { projectPage = n; renderExtra(); });
    grid.append(pager);
    const projectTasks = PlannerPerf.groupBy(data,t=>t.project);
    for (const p of projects.slice(projectPage * PAGE, (projectPage + 1) * PAGE)) {
      const c = node("article", undefined, "hubcard"),
        items = projectTasks.get(p.id) || [],
        done = items.filter((t) => !active(t)).length,
        percent = items.length ? Math.round((done / items.length) * 100) : 0;
      c.append(
        node("span", p.kind === "goal" ? "Jahresziel" : "Projekt", "tag"),
        node("h3", p.name),
        node("div", "Ziel: " + fmt(p.date), "muted"),
        node(
          "div",
          `${done} / ${items.length} Aufgaben · ${percent} %`,
          "muted",
        ),
      );
      const tr = node("div", undefined, "track"),
        fill = node("span");
      fill.style.width = percent + "%";
      tr.append(fill);
      c.append(tr);
      if (p.notes) c.append(node("p", p.notes, "notes"));
      const a = node("div", undefined, "tools");
      a.append(
        button(
          "+ Aufgabe",
          () => {
            pendingProject = p.id;
            openEditor(null, p.date);
          },
          "primary",
        ),
        button("Bearbeiten", () => {
          const n = prompt("Projektname", p.name);
          if (n === null || !n.trim()) return;
          const d = prompt("Zieldatum (JJJJ-MM-TT oder leer)", p.date);
          if (d === null) return;
          if (d && !validDay(d)) {
            toast("Ungültiges Datum.");
            return;
          }
          const note = prompt("Beschreibung", p.notes);
          if (note === null) return;
          p.name = n.trim().slice(0, 120);
          p.date = d;
          p.notes = note.slice(0, 3000);
          save();
        }),
        button(
          "Löschen",
          () => {
            if (
              confirm("Projekt löschen? Verknüpfte Aufgaben bleiben erhalten.")
            ) {
              projects = projects.filter((x) => x.id !== p.id);
              data.forEach((t) => {
                if (t.project === p.id) t.project = "";
              });
              save();
            }
          },
          "danger",
        ),
      );
      c.append(a);
      if (items.length) {
        const linked = node("details", undefined, "create-disclosure");
        linked.append(
          node("summary", `${items.length} verknüpfte Aufgaben`),
          button("Aufgaben ansehen", () => {
            selectedDay = "";
            $("topicFilter").value = "";
            $("search").value = p.name;
            $("statusFilter").value = "all";
            taskPage = 0;
            setView("tasks");
          }),
        );
        c.append(linked);
      }
      grid.append(c);
    }
  }
  if (hubTab === "notes") {
    const f = node("form", undefined, "hubcard"),
      n = makeInput("text"),
      a = makeArea("", 10000);
    n.required = true;
    f.append(
      node("h3", "Neue Notiz"),
      hubField("Titel", n),
      hubField("Notiz", a),
    );
    const b = node("button", "Notiz speichern", "primary");
    f.append(b);
    f.onsubmit = (e) => {
      e.preventDefault();
      if (!n.value.trim()) return;
      notePage = 0;
      notes.unshift({ id: uniqueId(), title: n.value.trim(), text: a.value });
      save();
    };
    grid.append(f);
    if(typeof TextScanner!=="undefined")TextScanner.attach(f,f.firstElementChild);
    const total = Math.max(1, Math.ceil(notes.length / PAGE));
    notePage = Math.min(notePage, total - 1);
    const pager = node("div", undefined, "pager");
    pagerInto(pager, total, notePage, n => { notePage = n; renderExtra(); });
    grid.append(pager);
    for (const note of notes.slice(notePage * PAGE, (notePage + 1) * PAGE)) {
      const c = node("article", undefined, "hubcard"),
        title = makeInput("text", note.title),
        body = makeArea(note.text, 10000);
      c.append(
        hubField("Titel", title),
        hubField("Notiz", body),
        button("Änderungen speichern", () => {
          if (!title.value.trim()) {
            toast("Titel fehlt.");
            return;
          }
          note.title = title.value.trim();
          note.text = body.value;
          save();
        }),
        button(
          "Löschen",
          () => {
            if (confirm("Notiz löschen?")) {
              notes = notes.filter((x) => x.id !== note.id);
              save();
            }
          },
          "danger",
        ),
      );
      if(typeof TextScanner!=="undefined")TextScanner.attach(c,c.firstElementChild);
      grid.append(c);
    }
  }
  if (hubTab === "update") {
    const c = node("article", undefined, "settings-center");
    const primary = node("div", undefined, "settings-actions");
    const recovery = settingsDisclosure("Wiederherstellung", "Lokale Sicherungspunkte", "recovery");
    const advanced = settingsDisclosure("Erweitert & Diagnose", "Technische Funktionen und Altbestände", "advanced");
    const tools = settingsDisclosure("Kalender & App-Einstellungen", "Export, Druck und Mitteilungen", "tools");
    c.append(

      button("Datensicherung teilen", () => $("exportJson").click(), "primary"),
      button("Sicherung laden", () => $("importJson").click()),
      button("Gespeicherten Datenstand exportieren", () => {
        try {
          const original = persistedBaseline || legacyOriginal || localStorage.getItem(KEY);
          if (!original) return toast("Kein gespeicherter Originalstand vorhanden.");
          download("Planer_Originalspeicher_" + todayKey() + ".json", original, "application/json");
        } catch (e) { toast("Originalspeicher nicht lesbar."); }
      }),
      button("App aktualisieren", async () => {
        try {
          if (!storageOK || storageBlocked) return toast("Bitte zuerst den Arbeitsstand und Originalspeicher sichern.");
          const r = await navigator.serviceWorker.getRegistration();
          if (!r) return toast("Kein Offline-Dienst eingerichtet. Safari über HTTPS öffnen.");
          await r.update();
          const worker = r.installing || r.waiting;
          if (worker && worker.state !== "activated") await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => { worker.removeEventListener("statechange", check); reject(Error("Zeitüberschreitung")); }, 20000);
            function check() {
              if (["activated", "redundant"].includes(worker.state)) {
                clearTimeout(timeout); worker.removeEventListener("statechange", check);
                worker.state === "activated" ? resolve() : reject(Error("Installation fehlgeschlagen"));
              }
            }
            worker.addEventListener("statechange", check); check();
          });
          if (!storageOK || storageBlocked) return toast("Bitte zuerst den Arbeitsstand sichern.");
          location.reload();
        } catch (e) {
          toast(
            "Aktualisierung nicht möglich. Bitte Internetverbindung prüfen.",
          );
        }
      }),
    );
    c.append(
      node(
        "p",
        "Bis zu 10 lokale Rückfallstände. Externe JSON-Sicherungen separat in Dateien/iCloud Drive ablegen. Keine automatische Cloud-Synchronisierung.",
        "muted",
      ),
    );
    if (backupWarning) c.append(node("p", backupWarning, "late"));
    const info=node('p',`Datenbank: ${dbReady?'IndexedDB · Revision '+dbRev:'nicht verfügbar'} · ${dbUpdated?localStamp(dbUpdated):'–'}`,'muted');
    c.append(info);
    const perf=PlannerPerf.metrics();
    c.append(node('p',`Lokale Laufzeitmessung (zuletzt): ${Object.entries(perf).map(([k,v])=>k+': '+Math.round(v)+' ms').join(' · ') || 'noch keine Messung'}. Keine Übertragung.`, 'muted'));
    c.append(button('Datenbankintegrität prüfen',async()=>{
      try{
        const st=await PlannerDB.read(); if(!st.snapshot)throw Error('Kein Datenstand');
        const checked=parseSnapshot(st.snapshot);
        if(stableJSON(checked.shifts)!==stableJSON(st.snapshot.shifts))throw Error("Inkonsistenz: Schichtplan");
        for(const g of PlannerDB.GROUPS)if(stableJSON(checked[g])!==stableJSON(st.snapshot[g]))throw Error('Inkonsistenz: '+g);
        const invalid=st.recovery.filter(x=>{try{parseSnapshot(x.payload);return false;}catch(e){return true;}}).length;
        toast(`Revision ${st.rev}: ${PlannerDB.GROUPS.reduce((n,g)=>n+checked[g].length,0)} Datensätze geprüft · ${invalid} nicht lesbare Rückfallstände.`);
      }catch(e){toast('Integritätsprüfung: '+e.message);}
    }));
    c.append(button('Wiederherstellungspunkt erstellen',async()=>{
      try{assertFreshStorage();if(!storageOK)throw Error('Ungespeicherte Änderungen zuerst sichern.');
        if(!archivePrevious(persistedBaseline,'Manuell',true))throw Error('Sicherung ungültig.');
        await writeMain(persistedBaseline); renderExtra();toast('Wiederherstellungspunkt gespeichert.');
      }catch(e){toast(e.message);}
    }));
    const quota=node('p','Speicherbelegung wird geprüft …','muted');c.append(quota);
    (async()=>{try{const e=await navigator.storage?.estimate?.();const fmt=n=>(n/1048576).toLocaleString('de-DE',{maximumFractionDigits:2})+' MB';quota.textContent=e&&Number.isFinite(e.usage)&&Number.isFinite(e.quota)?`Browser-Speicher (gesamter Ursprung): ${fmt(e.usage)} / ${fmt(e.quota)} (Schätzung).`:'Speicherschätzung nicht verfügbar.';}catch(e){quota.textContent='Speicherschätzung nicht verfügbar.';}})();
    for(const [label,name,get] of [
      ['V5.3-Original exportieren','Migration_Original',()=>legacyOriginal||localStorage.getItem(KEY)],
      ['Aktuellen Altbestand exportieren','Altbestand_aktuell',()=>localStorage.getItem(KEY)],
      ['Altes Sicherungsarchiv exportieren','Altes_Archiv',()=>legacyArchive||localStorage.getItem(BACKUP_KEY)],
      ['Alte Rettungskopie exportieren','Alte_Rettung',()=>{const r=legacyRescue||localStorage.getItem(RESCUE_KEY);if(!r)return null;try{return JSON.parse(r).payload||r;}catch(e){return r;}}]
    ])c.append(button(label,()=>{try{const payload=get();if(!payload)return toast('Kein entsprechender Altstand vorhanden.');download('Planer_'+name+'_'+todayKey()+'.json',payload,'application/json');}catch(e){toast('Altstand nicht lesbar.');}}));
    c.append(button('Datenbank-Rohdaten exportieren (Notfall)',async()=>{try{const raw=await PlannerDB.dump();await download('Planer_DB_Notfall_'+todayKey()+'.json',JSON.stringify(raw,null,2),'application/json');}catch(e){toast('Rohdaten nicht exportierbar: '+e.message);}}));
    if(dbReady&&!storageBlocked&&!storageOK)c.append(button('Arbeitsstand erneut speichern',()=>save()));
    c.append(button('App neu laden',()=>{if(confirm('Ungespeicherte Eingaben gehen verloren. Vorher JSON sichern. App neu laden?'))location.reload();}));
    // V5.1: Ohne Mitteilungs-Erlaubnis zeigt iOS keinen Zähler am App-Symbol.
    if (
      "Notification" in window &&
      navigator.setAppBadge &&
      Notification.permission === "default"
    )
      c.append(
        button("Zähler am App-Symbol erlauben", async () => {
          try {
            const p = await Notification.requestPermission();
            toast(
              p === "granted"
                ? "Erlaubt. Fällige Erinnerungen erscheinen als Zahl am App-Symbol."
                : "Nicht erlaubt. Änderbar in den iOS-Einstellungen › Mitteilungen.",
            );
            reminders();
            renderExtra();
          } catch (e) {
            toast("Auf diesem Gerät nicht verfügbar.");
          }
        }),
      );
    try {
      const entries = recoveryList();
      if (!entries.length)
        c.append(node("p", "Noch keine lokalen Rückfallstände.", "muted"));
      for (const x of entries) {
        const row = node("div", undefined, "backup-row");
        row.append(
          node("span", localStamp(x.at) + " · " + x.reason),
          button("Teilen", () =>
            download(
              "Planer_Rueckfall_" +
                new Date(x.at).toISOString().replace(/[:.]/g, "-") +
                ".json",
              x.payload,
              "application/json",
            ),
          ),
          button("Laden", async () => {
            try {
              const incoming = parseSnapshot(x.payload);
              if (
                confirm(
                  "Diesen Stand laden? Der aktuelle Stand wird vorher lokal gesichert.",
                )
              )
                await restoreSnapshot(incoming, "Vor Wiederherstellung");
            } catch (e) {
              toast("Sicherung ungültig.");
            }
          }),
        );
        c.append(row);
      }
    } catch (e) {
      c.append(
        node(
          "p",
          "Lokales Archiv nicht verfügbar. Externe JSON-Sicherung verwenden.",
          "late",
        ),
      );
    }
    c.append(
      button("Dauerhaften Speicher anfragen", async () => {
        try {
          const ok = await navigator.storage?.persist?.();
          toast(
            ok
              ? "Dauerhafter Speicher bestätigt. Externe Sicherung weiterhin empfohlen."
              : "Browser hat dauerhaften Speicher nicht bestätigt.",
          );
        } catch (e) {
          toast("Funktion auf diesem Gerät nicht verfügbar.");
        }
      }),
    );
    const children = [...c.children];
    const byName = name => children.find(el=>el.tagName==="BUTTON"&&el.textContent===name);
    const status = node("section", undefined, "settings-status");
    status.append(node("span", "VERSION 6.1.7 · ANLAGENMELDUNGEN", "settings-kicker"), node("h3", dbReady&&storageOK&&!storageBlocked ? "Datenbank bereit" : "Speicher prüfen"),node("p", dbUpdated?"Letzte Speicherung: "+localStamp(dbUpdated):"Noch keine Speicherung", "muted"));
    c.prepend(status);
    const frequent = ["Datensicherung teilen", "Sicherung laden", "App aktualisieren"];
    for (const name of frequent) {const b=byName(name);if(b)primary.append(b);}
    const recoveryNames = ["Wiederherstellungspunkt erstellen"];
    const utilityNames = ["Zähler am App-Symbol erlauben"];
    const recoveryInfo=children.find(el=>el.textContent.startsWith("Bis zu 10 lokale"));
    if(recoveryInfo) recovery.body.append(recoveryInfo);
    for(const name of recoveryNames){const b=byName(name);if(b)recovery.body.append(b);}
    const rows = children.filter(el=>el.classList.contains("backup-row"));
    recovery.summaryText.textContent = rows.length+(rows.length===1?" lokaler Sicherungspunkt":" lokale Sicherungspunkte");
    const list=node("div",undefined,"settings-history");
    for(const el of rows){const span=el.querySelector("span");if(span){const parts=span.textContent.split(" · ");span.replaceChildren(node("strong",parts[1]||"Sicherung"),node("small",parts[0],"muted"));}list.append(el);}
    if(!rows.length)list.append(node("p","Keine lokalen Sicherungspunkte vorhanden.","muted"));
    recovery.body.append(list);
    const infoCard=node("div",undefined,"settings-primary");
    infoCard.append(node("h3","Sicherung & Update"),primary,node("p","Daten und Bilder bleiben lokal. JSON-Sicherung außerhalb der App ablegen.","muted"));
    c.append(infoCard,recovery.details,tools.details,advanced.details);
    const help61=node("details",undefined,"settings-help");help61.append(node("summary","Neu in V6.1: Werkzeuge & Druckcenter"),node("p","Arbeit → Werkzeuge: OEE-, Takt-, Schichtzeit-, Qualitäts-, Prozessfähigkeits-, MTBF/MTTR-, Einheiten- und Elektro-Rechner sowie Checklisten. Ergebnisse werden nur auf ausdrücklichen Wunsch als Eintrag übernommen. Mehr → Druckcenter: Berichte, Listen und Formulare mit Vorschau; einzelne Einträge über Weitere Aktionen → Drucken. PDF über den Druckdialog (iPhone: Teilen → In Dateien sichern).","muted"));c.append(help61);const helpVoice=node("details",undefined,"settings-help");helpVoice.append(node("summary","Sprachsteuerung"),node("p","Mikrofon oben rechts oder Mehr → Sprachsteuerung. Befehl sprechen (z. B. „Störung an EMO Station 20 Greifer verliert Teil 15 Minuten“), Text und Interpretation prüfen und korrigieren, dann Ausführen. Geänderte Wörter mit „Korrektur merken“ speichern – sie werden künftig automatisch ersetzt. Ohne Browser-Spracherkennung das Diktat der iPhone-Tastatur nutzen.","muted"));c.append(helpVoice);const help60=node("details",undefined,"settings-help");help60.append(node("summary","Kurzanleitung V6.0"),node("p","Arbeit → Optimierung → Prozessparameter & Grenzwerte: Profil anlegen, Vorgabereferenz dokumentieren, Freigegeben auswählen. Messreihe erfassen übernimmt die gespeicherten Grenzen. Neue Revision statt Überschreiben. Keine Maschinensteuerung. Vollständige PDF-Anleitung befindet sich im Vollpaket.","muted"));c.append(help60);
    // UI 6.1.4: keep all instructions, but group them behind one disclosure.
    const helpGroup=node("details",undefined,"settings-help settings-help-group");
    const helpSummary=node("summary");helpSummary.append(node("span","Hilfe & Bedienung"),node("span","⌄","settings-chevron"));
    const helpBody=node("div",undefined,"settings-body");helpBody.append(help61,helpVoice,help60);helpGroup.append(helpSummary,helpBody);c.append(helpGroup);
    for(const name of utilityNames){const b=byName(name);if(b)tools.body.append(b);}
    const legacy = node("details",undefined,"settings-help");legacy.append(node("summary","Altbestände & Notfallexport"));const legacyBox=node("div",undefined,"settings-body");legacy.append(legacyBox);
    const legacyLabels=["V5.3-Original exportieren","Aktuellen Altbestand exportieren","Altes Sicherungsarchiv exportieren","Alte Rettungskopie exportieren","Datenbank-Rohdaten exportieren (Notfall)","Gespeicherten Datenstand exportieren"];
    for (const name of legacyLabels) {const b=byName(name);if(b)legacyBox.append(b);}
    for(const el of children)if(el.parentElement===c){
      if(el.classList.contains("late")||el.textContent==="Arbeitsstand erneut speichern")status.append(el);
      else advanced.body.append(el);
    }
    advanced.body.append(legacy);
    const oldPanel=document.querySelector(".backup-panel");
    // Existing controls keep their IDs and event handlers in the hidden vault.
    for(const [label,id] of [["Apple-Kalender exportieren (.ics)","exportIcs"],["Drucken / PDF","printBtn"]])tools.body.append(button(label,()=>$(id).click()));
    const reminder=oldPanel?.querySelector("details");
    if(reminder){const help=node("details",undefined,"settings-help");help.append(node("summary","Hinweise zu Erinnerungen"));for(const child of [...reminder.querySelectorAll("p")])help.append(child.cloneNode(true));tools.body.append(help);}
    tools.body.append($("iosSetup"));
    if(storageBlocked||!storageOK)advanced.details.open=true;
    grid.append(c);
  }
}
function hubSlice(grid, items) {
  const p=PlannerPerf.page(items,hubPage,PAGE);
  hubPage=p.index;
  const pager=node("div",undefined,"pager");
  pagerInto(pager,p.pages,p.index,i=>{hubPage=i;renderExtra();document.querySelector("main").scrollTop=0;});
  grid.append(pager);
  return p.rows;
}
function compactHub(panel) {
  const grid = panel.querySelector(".hubgrid");
  if (!grid) return;
  if (hubTab === "update") {
    panel.classList.add("settings-panel");
    return;
  }
  const form = grid.querySelector(":scope > form");
  if (form) {
    const d = node("details", undefined, "create-disclosure");
    d.append(
      node(
        "summary",
        hubTab === "notes" ? "+ Neue Notiz" : "+ Projekt / Jahresziel",
      ),
    );
    form.replaceWith(d);
    d.append(form);
  }
  const cards = [...grid.children].filter(
    (x) => x.matches("article,.hubcard") && x !== form,
  );
  if (cards.length > PAGE) {
    const pages = Math.ceil(cards.length / PAGE);
    hubPage = Math.min(hubPage, pages - 1);
    cards.forEach(
      (c, i) => (c.hidden = i < hubPage * PAGE || i >= hubPage * PAGE + PAGE),
    );
    const p = node("div", undefined, "pager");
    grid.after(p);
    pagerInto(p, pages, hubPage, (i) => {
      hubPage = i;
      renderExtra();
      document.querySelector("main").scrollTop = 0;
    });
  }
}

const baseFaultCategories = [
  "Mechanik",
  "Elektrik",
  "Sensorik",
  "Pneumatik / Hydraulik",
  "Steuerung / Software",
  "Material / Zulieferteil",
  "Werkzeug / Rüsten",
  "Bedienung / Methode",
  "Qualität / Messung",
  "Logistik / Versorgung",
  "Sonstiges",
];
function faultCatalog() {
  return [
    ...new Set([
      ...baseFaultCategories,
      ...workRecords.map((r) => r.category).filter(Boolean),
    ]),
  ];
}
function cleanWork(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw Error("Ungültige Arbeitsdaten.");
  const text = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const seen = new Set();
  return raw.map((x) => {
    if (
      !x ||
      typeof x.id !== "string" || !x.id.trim() || x.id.length > 180 || seen.has(x.id) ||
      !validDay(x.date) ||
      !["shift", "fault", "handover", "action"].includes(x.kind) ||
      typeof x.title !== "string" ||
      !x.title.trim()
    )
      throw Error("Ungültiger oder doppelter Arbeitsbucheintrag.");
    seen.add(x.id);
    return {
      id: text(x.id, 180),
      kind: x.kind,
      date: x.date,
      time: validTime(x.time) ? x.time : "",
      shift: text(x.shift, 40),
      line: text(x.line, 100),
      station: text(x.station, 100),
      title: text(x.title, 180),
      description: text(x.description, 5000),
      cause: text(x.cause, 2000),
      category: text(x.category, 60).trim(),
      action: text(x.action, 3000),
      owner: text(x.owner, 100),
      due: validDay(x.due) ? x.due : "",
      minutes:
        Number.isInteger(x.minutes) && x.minutes >= 0 && x.minutes <= 10080
          ? x.minutes
          : null,
      status: ["open", "progress", "done"].includes(x.status)
        ? x.status
        : "open",
      ...photoProperty(x.photos),
      created: Number.isFinite(x.created) ? x.created : 0,
      updated: Number.isFinite(x.updated) ? x.updated : 0,
    };
  });
}
let workTab = "home",
  workPage = 0,
  workQuery = "",
  workStatus = "all";
const workKinds = {
  shift: ["Schichtbuch", "Schichtverlauf & Ereignisse", "▤", "cyan"],
  fault: ["Störungen", "Anlage → Station → Meldungen", "⚠", "pink"],
  handover: [
    "Schichtübergabe",
    "Offene Punkte für die Folgeschicht",
    "⇄",
    "violet",
  ],
  action: ["Maßnahmen", "Aufgaben & Verantwortliche", "✓", "green"],
};
async function commitWork(next) {
  if (storageBlocked) throw Error("Speicher blockiert. Bitte Daten sichern.");
  assertFreshStorage();
  archivePrevious(persistedBaseline);
  await writeMain(JSON.stringify({ ...snapshot(), workRecords: next }));
  workRecords = next;
  storageOK = true;
  $("storageWarning").hidden = true;
}
function openWorkTab(k, filters = {}) {
  if(k==="etvarchive")k="fault";
  productionPage = 0;
  productionFilter.search = "";
  productionFilter.status = filters.status || "all";
  productionFilter.days = filters.days || (["oee", "pareto"].includes(k) ? "30" : "all");
  productionFilter.line = filters.line || "";
  workTab = k;
  workPage = 0;
  workQuery = "";
  workStatus = filters.status || "all";
  renderExtra();
  document.querySelector("main").scrollTop = 0;
}
function renderWork(panel, head) {
  panel.classList.add("work-panel");
  if (Tools.has(workTab)) {
    Tools.render(panel, head, workTab);
    return;
  }
  if (Object.hasOwn(productionKinds, workTab)) {
    renderProduction(panel, head);
    return;
  }
  head.textContent = workTab === "home" ? "Arbeit" : workKinds[workTab][0];
  panel.prepend(
    button(
      workTab === "home" ? "‹ Start" : "‹ Arbeit",
      () => (workTab === "home" ? setView("home") : openWorkTab("home")),
      "back-link",
    ),
  );
  if (workTab === "home") {
    const tabs = node("div", undefined, "segmented");
    for (const [k, label] of [
      ["overview", "Cockpit"],
      ["operations", "Schichtbetrieb"],
      ["engineering", "Optimierung"],
      ["reports", "Analyse"],
      ["tools", "Werkzeuge"],
    ]) {
      const b = button(label, () => {
        workHomeMode = k;
        renderExtra();
      });
      b.setAttribute("aria-pressed", String(workHomeMode === k));
      tabs.append(b);
    }
    tabs.classList.add("cockpit-tabs", "five");
    panel.append(tabs);
    if (workHomeMode === "tools") {
      Tools.home(panel);
      return;
    }
    if (workHomeMode === "overview") {
      panel.classList.add("cockpit-panel");
      Cockpit.render(panel);
      return;
    }
    if (workHomeMode !== "operations") {
      productionHome(panel);
      return;
    }
    const n = workRecords.filter(
        (r) => r.kind === "fault" && r.status !== "done",
      ).length,
      a = workRecords.filter(
        (r) => r.kind === "action" && r.status !== "done",
      ).length;
    const metrics = node("div", undefined, "work-metrics");
    for (const [v, t] of [
      [n, "Offene Störungen"],
      [a, "Offene Maßnahmen"],
    ]) {
      const m = node("div", undefined, "mini");
      m.append(node("strong", String(v)), node("small", t, "muted"));
      metrics.append(m);
    }
    panel.append(metrics);
    const tiles = node("div", undefined, "menu-tiles");
    for (const [k, [label, sub, ico, c]] of Object.entries(workKinds)) {
      const t = button("", () => openWorkTab(k), "menu-tile " + c);
      t.append(
        node("span", ico, "tile-icon"),
        node("strong", label),
        node("small", sub),
      );
      tiles.append(t);
    }
    const assetTile=button("",()=>openWorkTab("asset"),"menu-tile cyan");assetTile.append(node("span","▤","tile-icon"),node("strong","Anlagenakte"),node("small","Meldungen je Anlage und Station"));tiles.append(assetTile);
    panel.append(tiles);
    panel.append(handoverCard());
    panel.append(
      button("Arbeitsbuch exportieren (JSON)", () =>
        download(
          "Arbeitsbuch_" + todayKey() + ".json",
          JSON.stringify({ workRecords, productionRecords }, null, 2),
          "application/json",
        ),
      ),
    );
    panel.append(
      node(
        "p",
        "Arbeitsdaten sind auch in der vollständigen Planer-Datensicherung enthalten. Nur freigegebene betriebliche Daten erfassen.",
        "muted",
      ),
    );
    return;
  }
  if(workTab==="fault"){ETVArchive.renderMessages(panel,{initialLine:productionFilter.line,initialStatus:workStatus});return;}
  const add = button("+ Eintrag", () => openWorkEditor(workTab), "primary");
  const listActions = node("div", undefined, "list-actions");
  listActions.append(
    add,
    button("⎙ Drucken", () =>
      PrintCenter.open("worklist", { kind: workTab, status: workStatus, search: workQuery, days: "all" }),
    ),
  );

  panel.append(listActions);
  const filter = node("div", undefined, "work-filter"),
    q = makeInput("search", workQuery),
    status = node("select");
  q.placeholder = "Einträge suchen …";
  q.setAttribute("aria-label", "Arbeitsbucheinträge suchen");
  status.setAttribute("aria-label", "Status filtern");
  for (const [k, v] of [["all", "Alle Status"], ["active", "Offen / in Arbeit"], ...Object.entries(statuses)])
    status.append(new Option(v, k));
  status.value = workStatus;
  filter.append(q, status);
  panel.append(filter);
  const list = node("div", undefined, "work-list");
  panel.append(list);
  let indexedWork=null, workIndex=[];
  function draw() {
    list.replaceChildren();
    const match = workQuery.toLocaleLowerCase("de");
    if(indexedWork!==workRecords){
      indexedWork=workRecords;
      workIndex=workRecords.filter(r=>r.kind===workTab).map(r=>({r,text:[r.title,r.line,r.station,r.description,r.category,r.cause,r.action,r.owner,r.shift].join(" ").toLocaleLowerCase("de")})).sort((a,b)=>(b.r.date+b.r.time).localeCompare(a.r.date+a.r.time)||b.r.created-a.r.created);
    }
    const rows = workIndex.filter(({r,text})=>(workStatus==="all"||(workStatus==="active"?r.status!=="done":r.status===workStatus))&&text.includes(match)).map(x=>x.r);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    workPage = Math.min(workPage, pages - 1);
    list.append(node("p", rows.length + " Einträge", "muted"));
    if (workTab === "fault") {
      const known = rows.filter((r) => r.minutes !== null);
      list.append(
        node(
          "p",
          `Erfasste Stillstandsdauer: ${known.reduce((n, r) => n + r.minutes, 0)} min · ${known.length}/${rows.length} mit Dauer (keine OEE-Berechnung)`,
          "muted",
        ),
      );
    }
    if (!rows.length)
      list.append(
        node("div", "Noch keine Einträge in dieser Auswahl.", "empty"),
      );
    for (const r of rows.slice(workPage * PAGE, workPage * PAGE + PAGE)) {
      const c = node("article", undefined, "work-card"),
        top = node("div", undefined, "bar");
      top.append(
        node("span", fmt(r.date) + (r.time ? " · " + r.time : ""), "muted"),
        node("span", statuses[r.status], "tag work-status-" + r.status),
      );
      c.append(
        top,
        button(r.title, () => openWorkEditor(r.kind, r), "task-title-link"),
        node(
          "div",
          [r.line, r.station, r.shift].filter(Boolean).join(" · ") ||
            "Ohne Anlagenzuordnung",
          "muted",
        ),
      );
      if (r.kind === "fault" && r.minutes !== null)
        c.append(node("span", r.minutes + " min Stillstand", "tag"));
      if (r.kind === "fault" && r.category)
        c.append(node("span", r.category, "tag"));
      if (r.due) c.append(node("div", "Fällig: " + fmt(r.due), "muted"));
      if(r.photos?.length)c.append(node("span",r.photos.length+" Bild(er)","tag photo-count"));
      const tools = node("div", undefined, "tools");
      tools.append(button("Öffnen", () => openWorkEditor(r.kind, r)));
      if (r.status !== "done")
        tools.append(
          button("✓ Erledigt", async () => {
            try {
              await commitWork(
                workRecords.map((x) =>
                  x.id === r.id
                    ? { ...x, status: "done", updated: Date.now() }
                    : x,
                ),
              );
              draw();
              toast("Eintrag abgeschlossen.");
            } catch (e) {
              toast("Speichern fehlgeschlagen.");
            }
          }),
        );
      c.append(tools);
      list.append(c);
    }
    const pager = node("div", undefined, "pager");
    list.append(pager);
    pagerInto(pager, pages, workPage, (i) => {
      workPage = i;
      draw();
    });
  }
  const delayedDraw=PlannerPerf.debounce(()=>{if(list.isConnected&&!dbBusy)draw();});
  q.oninput = () => {workQuery=q.value;workPage=0;delayedDraw();};
  status.onchange = () => {delayedDraw.cancel();workStatus=status.value;workPage=0;draw();};
  draw();
}
// V5.3: Schichtübergabe-Bericht als Text (Teilen-Menü / Zwischenablage).
function handoverText(day, shift) {
  const sh = shift.trim().toLocaleLowerCase("de"),
    // Einträge ohne Schichtangabe werden mitgenommen, damit nichts verloren geht.
    ofShift = (r) => !sh || !(r.shift || "").trim() || (r.shift || "").trim().toLocaleLowerCase("de") === sh,
    line = (r) => [r.line, r.station].filter(Boolean).join(" · "),
    byTime = (a, b) => (a.time || "").localeCompare(b.time || ""),
    today = workRecords.filter((r) => r.date === day && ofShift(r));
  const faults = today.filter((r) => r.kind === "fault").sort(byTime),
    log = today.filter((r) => r.kind === "shift").sort(byTime),
    handover = workRecords.filter(
      (r) => r.kind === "handover" && r.status !== "done" && r.date <= day,
    ),
    actions = workRecords
      .filter((r) => r.kind === "action" && r.status !== "done" && r.date <= day)
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")),
    stillOpen = workRecords.filter(
      (r) => r.kind === "fault" && r.status !== "done" && (r.date < day || (r.date === day && !ofShift(r))),
    ),
    oee = productionRecords.filter(
      (r) => r.kind === "oee" && r.date === day && ofShift(r),
    ),
    mins = faults.reduce((n, r) => n + (r.minutes ?? 0), 0),
    out = [];
  out.push(`Schichtübergabe ${fmt(day)}${shift.trim() ? " · " + shift.trim() : ""}`, "");
  out.push(`STÖRUNGEN DIESER SCHICHT (${faults.length}, ${mins} min erfasst)`);
  if (!faults.length) out.push("– keine");
  for (const r of faults)
    out.push(
      `- ${r.time ? r.time + " " : ""}${line(r) ? line(r) + " · " : ""}${r.title}${r.minutes !== null ? " – " + r.minutes + " min" : ""} – ${statuses[r.status]}${r.cause ? "\n  Ursache: " + r.cause : ""}${r.action ? "\n  Maßnahme: " + r.action : ""}`,
    );
  if (stillOpen.length) {
    out.push("", `WEITERE OFFENE STÖRUNGEN (VORSCHICHTEN / ANDERE SCHICHTEN) (${stillOpen.length})`);
    for (const r of stillOpen)
      out.push(`- ${fmt(r.date)} ${line(r) ? line(r) + " · " : ""}${r.title}`);
  }
  out.push("", "OFFENE PUNKTE FÜR DIE FOLGESCHICHT");
  if (!handover.length) out.push("– keine");
  for (const r of handover)
    out.push(`- ${r.title}${r.action ? ": " + r.action : ""}${r.owner ? " (" + r.owner + ")" : ""}`);
  out.push("", `OFFENE MASSNAHMEN (${actions.length})`);
  if (!actions.length) out.push("– keine");
  for (const r of actions.slice(0, 15))
    out.push(`- ${r.title}${r.owner ? " · " + r.owner : ""}${r.due ? " · fällig " + fmt(r.due) : ""}${r.due && r.due < day ? " (ÜBERFÄLLIG)" : ""}`);
  if (oee.length) {
    out.push("", "OEE");
    for (const r of oee) {
      const v = oeeValues(r);
      out.push(`- ${r.line}: OEE ${pct(v.o)} (V ${pct(v.a)} · L ${pct(v.p)} · Q ${pct(v.q)}), ${r.total} Stk, ${r.reject} N.I.O.`);
    }
  }
  if (log.length) {
    out.push("", "SCHICHTBUCH");
    for (const r of log)
      out.push(`- ${r.time ? r.time + " " : ""}${r.title}${r.description ? ": " + r.description : ""}`);
  }
  return out.join("\n");
}
function handoverCard() {
  const c = node("details", undefined, "create-disclosure");
  c.append(node("summary", "⇄ Übergabebericht erstellen"));
  const day = makeInput("date", todayKey()),
    shift = makeInput("text", shiftFor(todayKey()), 40),
    preview = node("pre", undefined, "handover-preview");
  shift.placeholder = "leer = alle Schichten";
  const update = () => {
    if (!shift.dataset.touched) shift.value = validDay(day.value) ? shiftFor(day.value) : "";
    preview.textContent = validDay(day.value) ? handoverText(day.value, shift.value) : "";
  };
  day.onchange = update;
  shift.oninput = () => {
    shift.dataset.touched = "1";
    update();
  };
  const share = button(
    "Bericht teilen",
    async () => {
      const text = preview.textContent;
      if (!text) return;
      try {
        if (navigator.share) {
          await navigator.share({ title: "Schichtübergabe", text });
          return;
        }
      } catch (e) {
        if (e.name === "AbortError") return;
      }
      try {
        await navigator.clipboard.writeText(text);
        toast("Bericht in die Zwischenablage kopiert.");
      } catch (e) {
        download("Schichtuebergabe_" + day.value + ".txt", text, "text/plain;charset=utf-8");
      }
    },
    "primary",
  );
  const copy = button("Kopieren", async () => {
    try {
      await navigator.clipboard.writeText(preview.textContent);
      toast("Kopiert.");
    } catch (e) {
      toast("Kopieren nicht möglich – bitte „Bericht teilen“ nutzen.");
    }
  });
  const print = button("⎙ Drucken", () =>
    PrintCenter.open("handover", { date: validDay(day.value) ? day.value : todayKey(), shift: shift.value }),
  );
  const tools = node("div", undefined, "tools");
  tools.append(share, print, copy);
  c.append(hubField("Datum", day), hubField("Schicht", shift), tools, preview);
  update();
  return c;
}
function openWorkEditor(kind, record = null, prefill = null) {
  // V6.1: prefill = new entry with proposed values (duplicate, tools, checklists).
  const seed = record || prefill || {};
  if (document.getElementById("workEditor")?.open) return;
  const d = node("dialog");
  d.id = "workEditor";
  d.setAttribute("aria-label", workKinds[kind][0]);
  const top = node("div", undefined, "bar");
  top.append(
    node(
      "h2",
      record
        ? "Eintrag bearbeiten"
        : (prefill?.__copy ? "Kopie: " : "Neuer ") +
            {
              shift: "Schichtbucheintrag",
              fault: "Störungseintrag",
              handover: "Übergabeeintrag",
              action: "Maßnahmeneintrag",
            }[kind],
    ),
    button("✕", () => d.close()),
  );
  d.append(top);
  const tabs = node("div", undefined, "segmented editor-tabs"),
    form = node("form"),
    fields = {};
  const panes = {};
  for (const [key, label] of [
    ["basic", "Allgemein"],
    ["detail", "Details"],
  ]) {
    const b = button(label, () => switchPane(key));
    b.dataset.workPane = key;
    tabs.append(b);
    panes[key] = node("div", undefined, "formgrid editor-pane");
  }
  function switchPane(key) {
    Object.entries(panes).forEach(([k, p]) => (p.hidden = k !== key));
    tabs
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.workPane === key)),
      );
    d.scrollTop = 0;
  }
  function field(p, key, label, type, value, required = false, max = 180) {
    let f =
      type === "area" ? makeArea(value, max) : makeInput(type, value, max);
    f.required = required;
    f.id = "work-" + key;
    fields[key] = f;
    const w = hubField(label, f);
    if (type === "area" || key === "title") w.classList.add("wide");
    panes[p].append(w);
    return f;
  }
  field("basic", "title", "Titel", "text", seed.title || "", true);
  field("basic", "date", "Datum", "date", seed.date || todayKey(), true);
  field("basic", "time", "Uhrzeit", "time", seed.time || "");
  field(
    "basic",
    "line",
    "Anlage / Linie",
    "text",
    seed.line || "",
    false,
    100,
  );
  field(
    "basic",
    "station",
    "Modul / Station",
    "text",
    seed.station || "",
    false,
    100,
  );
  field(
    "basic",
    "shift",
    "Schicht",
    "text",
    seed.shift || shiftFor(todayKey()),
    false,
    40,
  );
  const status = node("select");
  for (const [k, v] of Object.entries(statuses))
    status.append(new Option(v, k));
  status.value = seed.status || "open";
  fields.status = status;
  panes.basic.append(hubField("Status", status));
  field(
    "detail",
    "description",
    kind === "fault" ? "Fehlerbild / Meldung" : "Beschreibung / Ereignis",
    "area",
    seed.description || "",
    false,
    5000,
  );
  if (kind === "fault") {
    // V5.3: Fehlerkatalog – einheitliche Kategorie statt nur Freitext für die Pareto-Analyse.
    const cat = field(
      "basic",
      "category",
      "Fehlerkategorie",
      "text",
      seed.category || "",
      false,
      60,
    );
    cat.setAttribute("list", "faultCatalog");
    const dl = node("datalist");
    dl.id = "faultCatalog";
    for (const x of faultCatalog()) dl.append(new Option(x));
    panes.basic.append(dl);
    field(
      "detail",
      "cause",
      "Ursache (falls bekannt)",
      "area",
      seed.cause || "",
      false,
      2000,
    );
    const m = field(
      "detail",
      "minutes",
      "Stillstand in Minuten (optional)",
      "number",
      seed.minutes ?? "",
    );
    m.min = "0";
    m.max = "10080";
    m.step = "1";
  }
  field(
    "detail",
    "action",
    kind === "handover"
      ? "Offene Punkte für Folgeschicht"
      : "Maßnahme / nächste Schritte",
    "area",
    seed.action || "",
    false,
    3000,
  );
  field(
    "detail",
    "owner",
    "Verantwortlich (optional)",
    "text",
    seed.owner || "",
    false,
    100,
  );
  field("detail", "due", "Fällig am (optional)", "date", seed.due || "");
  const error = node("p", undefined, "work-error");
  error.hidden = true;
  error.setAttribute("role", "alert");
  const footer = node("div", undefined, "footer tools");
  footer.append(button("Abbrechen", () => d.close()));
  const submit = node("button", "Speichern", "primary");
  submit.type = "submit";
  footer.append(submit);
  const photos=photoEditor(record?.photos);
  form.append(tabs, panes.basic, panes.detail, photos.element, error, footer);
  form.addEventListener(
    "invalid",
    (e) => {
      switchPane(panes.basic.contains(e.target) ? "basic" : "detail");
    },
    true,
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const v = Object.fromEntries(
        Object.entries(fields).map(([k, f]) => [k, f.value.trim()]),
      );
      if (!v.title || !validDay(v.date))
        throw Error("Titel und Datum sind erforderlich.");
      const r = cleanWork([
        {
          ...record,
          ...v,
          photos:photos.value(),
          id: record?.id || uniqueId(),
          kind,
          minutes:
            v.minutes !== undefined && v.minutes !== ""
              ? Number(v.minutes)
              : null,
          created: record?.created || Date.now(),
          updated: Date.now(),
        },
      ])[0];
      await commitWork(
        record
          ? workRecords.map((x) => (x.id === r.id ? r : x))
          : [r, ...workRecords],
      );
      d.close();
      workPage = 0;
      workQuery = "";
      workStatus = "all";
      renderExtra();
      toast("Eintrag gespeichert.");
    } catch (e) {
      error.hidden = false;
      error.textContent = "Nicht gespeichert: " + e.message;
    }
  };
  d.append(form);
  if(typeof TextScanner!=="undefined")TextScanner.attach(form,form.firstElementChild);
  if (record) {
    const options = node("div", undefined, "tools work-options");
    if (kind === "fault")
      for (const k of ["kvp", "analysis", "experiment", "eightd", "fmea"])
        options.append(
          button("→ " + productionKinds[k][0], () => {
            d.close();
            setTimeout(() => openProductionEditor(k, null, record), 0);
          }),
        );
    options.append(
      button("⎙ Drucken / PDF", () => PrintCenter.record(kind, record)),
      button("Duplizieren", () => {
        d.close();
        setTimeout(() => openWorkEditor(kind, null, { ...record, __copy: true, title: (record.title + " (Kopie)").slice(0, 180), date: todayKey(), time: "", status: "open", shift: shiftFor(todayKey()) }), 0);
      }),
    );
    options.append(
      button("Als Aufgabe übernehmen", () => {
        d.close();
        openEditor(null, record.due || record.date, record.title);
        $("taskNotes").value = [
          record.line,
          record.station,
          record.description,
          record.action,
        ]
          .filter(Boolean)
          .join("\n");
      }),
      button(
        "Eintrag löschen",
        async () => {
          if (!confirm("Diesen Arbeitsbucheintrag löschen?")) return;
          try {
            await commitWork(workRecords.filter((x) => x.id !== record.id));
            d.close();
            renderExtra();
            toast("Eintrag gelöscht.");
          } catch (e) {
            error.hidden = false;
            error.textContent = "Löschen fehlgeschlagen.";
          }
        },
        "danger",
      ),
    );
    d.append(editorActions(options,"Weitere Aktionen"));
  }
  d.addEventListener("close", () => d.remove(), { once: true });
  document.body.append(d);
  switchPane("basic");
  d.showModal();
}

$("newTask").onclick = () => openEditor();
$("agendaNew").onclick = () => openEditor(null, selectedDay);
$("voiceBtn").onclick = () => VoiceControl.open();
$("agendaPrint").onclick = () =>
  PrintCenter.open("tasks", {
    status: $("statusFilter").value,
    topic: $("topicFilter").value,
    search: $("search").value,
  });
$("resetFilters").onclick = () => {
  resetAgenda();
  agenda();
};
$("addForDay").onclick = () => openEditor(null, selectedDay);
$("closeEditor").onclick = $("cancelEditor").onclick = () =>
  $("editor").close();
$("prev").onclick = () => shiftMonth(-1);
$("next").onclick = () => shiftMonth(1);
$("prevYear").onclick = () => shiftMonth(-12);
$("nextYear").onclick = () => shiftMonth(12);
$("today").onclick = () => {
  const d = new Date();
  year = d.getFullYear();
  month = d.getMonth();
  selectedDay = dayKey(d);
  render();
};
$("clearDay").onclick = () => {
  selectedDay = "";
  render();
};
const taskSearch = PlannerPerf.debounce(()=>{if(view==="tasks"&&!dbBusy)agenda();});
$("search").oninput = () => {taskPage=0;taskSearch();};
$("topicFilter").onchange = $("statusFilter").onchange = () => {
  taskSearch.cancel();taskPage=0;agenda();
};
$("exportIcs").onclick = () => exportCalendar(data);
$("exportJson").onclick = () =>
  download(
    `Aufgabenplaner_Sicherung_${todayKey()}.json`,
    JSON.stringify(snapshot(), null, 2),
    "application/json",
  );
$("importJson").onclick = () => $("importFile").click();
$("importFile").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const incoming = parseSnapshot(await f.text());
    if (
      confirm(
        `Sicherung laden: ${incoming.tasks.length} Aufgaben, ${incoming.projects.length} Projekte, ${incoming.notes.length} Notizen, ${incoming.workRecords.length} Arbeitsbuch- und ${incoming.productionRecords.length} Produktionseinträge, ${[...incoming.workRecords,...incoming.productionRecords].reduce((n,r)=>n+(r.photos?.length||0),0)} Bilder. Alle aktuellen Bereiche werden ersetzt und vorher lokal gesichert.`,
      )
    )
      await restoreSnapshot(incoming, "Vor JSON-Import");
  } catch (err) {
    alert("Sicherung konnte nicht geladen werden: " + err.message);
  } finally {
    e.target.value = "";
  }
};
// V6.1: Druckvorschau mit den aktuellen Aufgabenfiltern statt Bildschirmausdruck.
$("printBtn").onclick = () =>
  PrintCenter.open("tasks", {
    status: $("statusFilter").value,
    topic: $("topicFilter").value,
  });
window.addEventListener("focus", reminders);
setInterval(reminders, 30000);
function quickAgenda(filter, date = "") {
  selectedDay = date;
  $("search").value = "";
  $("topicFilter").value = "";
  $("statusFilter").value = filter;
  if (date) {
    year = +date.slice(0, 4);
    month = +date.slice(5, 7) - 1;
  }
  taskPage = 0;
  setView("tasks");
}
$("quickToday").onclick = () => quickAgenda("open", todayKey());
$("quickInbox").onclick = () => quickAgenda("open");
$("quickReminder").onclick = () => {
  hubTab = "reminders";
  reminderFilter = "due";
  setView("hub");
};
$("quickBackup").onclick = () => {
  hubTab = "update";
  setView("hub");
};
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;
function setupState(message) {
  const el = $("iosSetup");
  el.hidden = false;
  $("iosState").textContent = standalone()
    ? "Home-App · Planer 2027"
    : "iPhone Edition · App-Modus";
  $("iosDetail").textContent = message;
  $("iosInstall").hidden = standalone();
}
async function setupPWA() {
  if (
    !["http:", "https:"].includes(location.protocol) ||
    !window.isSecureContext ||
    !("serviceWorker" in navigator)
  ) {
    setupState(
      "Für den zuverlässigen iPhone-App-Modus muss die Anwendung über HTTPS bereitgestellt werden. Offline-Installation hier nicht verfügbar.",
    );
    return;
  }
  setupState("Offline-Funktion wird vorbereitet …");
  try {
    await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;
    setupState(
      "Offline-Speicher eingerichtet. IndexedDB bleibt lokal; regelmäßige Sicherung empfohlen.",
    );
  } catch (e) {
    setupState(
      "Offline-Funktion konnte nicht eingerichtet werden. Bitte Internetverbindung und Bereitstellung prüfen.",
    );
  }
}
async function startApp(){
  await bootDatabase();
compactInit();
editorInit();
bindSeries();
initExtra();
render();
$("previewWarning").hidden = true;
if (rescueInfo) {
  const n = button(rescueInfo + " Öffnen ›", () => {
    hubTab = "update";
    setView("hub");
  }, "notice warn");
  n.id = "rescueNotice";
  $("storageWarning").after(n);
}

  setupPWA();
}
startApp();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) reminders();
});
window.addEventListener("pageshow", reminders);
window.addEventListener('beforeunload', e=>{if(dbBusy||!storageOK){e.preventDefault();e.returnValue='';}});
// An old pre-5.5 app can still write legacy storage. Never overwrite or merge it silently.
window.addEventListener('storage',e=>{if(e.key===KEY&&dbReady){$('storageWarning').hidden=false;$('storageWarning').textContent='Eine ältere App-Version hat den Altbestand geändert. Bitte alte Version schließen und Altstand separat exportieren. IndexedDB bleibt unverändert.';}});
