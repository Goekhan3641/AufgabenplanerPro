/* V6.1: Druckcenter. Builds dedicated print documents from the local data.
   Read-only: no storage writes. Printing uses the browser print dialog
   (iPhone: Teilen → In Dateien sichern ergibt ein PDF). */
"use strict";
const PrintCenter = (() => {
  const APP = "Aufgabenplaner 2027 · Production Management · V6.1";
  let back = "menu";

  /* ---------- small helpers ---------- */
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const BLANK = { blank: true }; // write-in field on paper
  const dash = (v) => (v === null || v === undefined || v === "" ? "–" : String(v));
  const num = (v, d = 2) =>
    v === null || v === undefined || !Number.isFinite(v)
      ? "–"
      : v.toLocaleString("de-DE", { maximumFractionDigits: d });
  const stamp = () =>
    new Date().toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
  const where = (r) => [r.line, r.station].filter(Boolean).join(" · ");
  const lineOptions = (all = true) => [
    ...(all ? [["", "Alle Anlagen"]] : []),
    ...prodLines().map((x) => [x, x]),
  ];
  const dayOptions = [
    ["7", "7 Tage"],
    ["30", "30 Tage"],
    ["90", "90 Tage"],
    ["365", "365 Tage"],
    ["all", "Alle Daten"],
  ];
  function period(days, end = todayKey()) {
    if (days === "all") return { start: "", end, label: "Alle Daten bis " + fmt(end) };
    const start = plusDays(end, 1 - Number(days));
    return { start, end, label: `${fmt(start)} – ${fmt(end)}` };
  }
  const inPeriod = (p, r) => (!p.start || r.date >= p.start) && r.date <= p.end;

  /* ---------- document builder ---------- */
  class Doc {
    constructor(title, subtitle = "", meta = []) {
      this.root = el("article", undefined, "pd");
      const head = el("div", undefined, "pd-head");
      const brand = el("div", APP, "pd-brand");
      const h = el("h1", title, "pd-title");
      head.append(brand, h);
      if (subtitle) head.append(el("p", subtitle, "pd-sub"));
      const m = el("div", undefined, "pd-meta");
      for (const [k, v] of [...meta, ["Erstellt", stamp()]]) {
        if (v === "" || v === null || v === undefined) continue;
        const s = el("span");
        s.append(el("b", k + ": "), document.createTextNode(String(v)));
        m.append(s);
      }
      head.append(m);
      this.root.append(head);
      this.host = this.root;
    }
    section(title, note = "") {
      const s = el("section", undefined, "pd-section");
      s.append(el("h2", title, "pd-h2"));
      if (note) s.append(el("p", note, "pd-note"));
      this.root.append(s);
      this.host = s;
      return this;
    }
    p(text, cls = "pd-p") {
      this.host.append(el("p", text, cls));
      return this;
    }
    note(text) {
      return this.p(text, "pd-note");
    }
    empty(text) {
      return this.p(text, "pd-empty");
    }
    kv(pairs, cols = 2) {
      const g = el("dl", undefined, "pd-kv pd-kv-" + cols);
      for (const [k, v] of pairs) {
        const w = el("div");
        w.append(el("dt", k), v === BLANK ? el("dd", "", "pd-write") : el("dd", dash(v)));
        g.append(w);
      }
      this.host.append(g);
      return this;
    }
    text(label, value) {
      const b = el("div", undefined, "pd-text");
      b.append(el("h3", label, "pd-h3"), el("p", dash(value && String(value).trim()), "pd-pre"));
      this.host.append(b);
      return this;
    }
    metrics(items) {
      const g = el("div", undefined, "pd-metrics");
      for (const [label, value, sub] of items) {
        const c = el("div", undefined, "pd-metric");
        c.append(el("strong", value), el("span", label));
        if (sub) c.append(el("small", sub));
        g.append(c);
      }
      this.host.append(g);
      return this;
    }
    // rows: arrays of string | Node | {text, cls}
    table(head, rows, { widths = [], cls = "", empty = "Keine Einträge.", check = false } = {}) {
      if (!rows.length) return this.empty(empty);
      const t = el("table", undefined, "pd-table " + cls);
      if (widths.length) {
        const cg = el("colgroup");
        for (const w of [...(check ? ["7mm"] : []), ...widths]) {
          const c = el("col");
          if (w) c.style.width = w;
          cg.append(c);
        }
        t.append(cg);
      }
      const th = el("thead"),
        tr = el("tr");
      for (const x of [...(check ? ["✓"] : []), ...head]) tr.append(el("th", x));
      th.append(tr);
      const tb = el("tbody");
      for (const row of rows) {
        const r = el("tr");
        if (row.cls) r.className = row.cls;
        if (check) r.append(el("td", "☐", "pd-box"));
        for (const cell of row.cells || row) {
          const td = el("td");
          if (cell instanceof Node) td.append(cell);
          else if (cell && cell.blank) td.className = "pd-write";
          else if (cell && typeof cell === "object") {
            td.textContent = dash(cell.text);
            if (cell.cls) td.className = cell.cls;
          } else td.textContent = dash(cell);
          r.append(td);
        }
        tb.append(r);
      }
      t.append(th, tb);
      this.host.append(t);
      return this;
    }
    bars(items, unit = "") {
      if (!items.length) return this;
      const g = el("div", undefined, "pd-bars");
      for (const { label, ratio, text } of items) {
        const r = el("div", undefined, "pd-barrow");
        const track = el("span", undefined, "pd-bartrack"),
          fill = el("span", undefined, "pd-barfill");
        fill.style.width = Math.max(0, Math.min(100, (ratio || 0) * 100)) + "%";
        track.append(fill);
        r.append(el("span", label, "pd-barlabel"), track, el("span", text + unit, "pd-barvalue"));
        g.append(r);
      }
      this.host.append(g);
      return this;
    }
    node(n) {
      this.host.append(n);
      return this;
    }
    photos(list) {
      if (!list?.length) return this;
      const g = el("div", undefined, "pd-photos");
      for (const x of list) {
        const f = el("figure");
        const img = el("img");
        img.src = x.data;
        img.alt = x.caption || "Bildanhang";
        f.append(img, el("figcaption", x.caption || "Ohne Bildbeschreibung"));
        g.append(f);
      }
      this.host.append(g);
      return this;
    }
    lines(label, n = 4) {
      const b = el("div", undefined, "pd-lines");
      b.append(el("h3", label, "pd-h3"));
      for (let i = 0; i < n; i++) b.append(el("div", undefined, "pd-line"));
      this.host.append(b);
      return this;
    }
    signatures(labels) {
      const g = el("div", undefined, "pd-signs");
      for (const l of labels) {
        const s = el("div", undefined, "pd-sign");
        s.append(el("span", undefined, "pd-signline"), el("small", l + " · Name, Datum, Unterschrift"));
        g.append(s);
      }
      this.root.append(g);
      return this;
    }
    finish(disclaimer = "") {
      const f = el("div", undefined, "pd-foot");
      f.append(
        el(
          "p",
          (disclaimer ? disclaimer + " " : "") +
            "Ausdruck aus lokalen App-Daten; maßgeblich sind die betrieblich freigegebenen Dokumente.",
        ),
        el("p", APP + " · " + stamp()),
      );
      this.root.append(f);
      return this;
    }
  }

  /* ---------- report definitions ---------- */
  const statusOpts = [
    ["all", "Alle Status"],
    ["active", "Offen / in Arbeit"],
    ["open", "Offen"],
    ["progress", "In Arbeit"],
    ["done", "Erledigt"],
  ];
  const statusMatch = (s, r) =>
    s === "all" || (s === "active" ? r.status !== "done" : r.status === s);
  const listKinds = () => [
    ...Object.entries(workKinds).map(([k, v]) => [k, v[0]]),
    ...Object.keys(productionFields)
      .filter((k) => !["parameter", "oee", "etvarchive"].includes(k))
      .map((k) => [k, productionKinds[k][0]]),
  ];

  function taskRows(p) {
    const from = validDay(p.from) ? p.from : "",
      to = validDay(p.to) ? p.to : "",
      q = String(p.search || "").trim().toLocaleLowerCase("de");
    return data
      .filter((t) => {
        if (q && ![t.title, t.topic, t.notes, ...t.subs.map((x) => x.text)].join(" ").toLocaleLowerCase("de").includes(q)) return false;
        if (p.topic && t.topic !== p.topic) return false;
        if (from && (!t.date || t.date < from)) return false;
        if (to && (!t.date || t.date > to)) return false;
        if (p.status === "open") return active(t);
        if (p.status === "notstarted") return t.status === "open";
        if (p.status === "late") return late(t);
        if (p.status === "week") return week(t);
        return p.status === "all" || t.status === p.status;
      })
      .sort(
        (a, b) =>
          (a.date || "9999").localeCompare(b.date || "9999") ||
          (a.time || "").localeCompare(b.time || "") ||
          a.title.localeCompare(b.title, "de"),
      );
  }

  function taskCell(t, detail) {
    const box = el("div", undefined, "pd-cell");
    box.append(el("strong", t.title));
    if (t.type && t.type !== "Aufgabe") box.append(el("small", t.type, "pd-muted"));
    const project = t.project && projects.find((x) => x.id === t.project);
    if (project) box.append(el("small", "Projekt: " + project.name, "pd-muted"));
    if (detail) {
      if (t.subs.length) {
        const ul = el("ul", undefined, "pd-subs");
        for (const s of t.subs) ul.append(el("li", (s.done ? "☑ " : "☐ ") + s.text));
        box.append(ul);
      }
      if (t.notes) box.append(el("small", t.notes, "pd-pre pd-muted"));
    }
    return box;
  }

  const reports = {
    tasks: {
      group: "Organisation",
      title: "Aufgabenliste",
      sub: "Gefilterte Aufgaben mit Abhakfeldern",
      params: () => [
        ["status", "Auswahl", "select", [["open", "Offen / in Arbeit"], ["all", "Alle Status"], ["notstarted", "Offen (nicht begonnen)"], ["progress", "In Arbeit"], ["done", "Erledigt"], ["late", "Überfällig"], ["week", "Nächste 7 Tage"]], "open"],
        ["topic", "Thema", "select", [["", "Alle Themen"], ...allTopics().map((x) => [x, x])], ""],
        ["search", "Suchbegriff (optional)", "text", null, ""],
        ["from", "Von (optional)", "date", null, ""],
        ["to", "Bis (optional)", "date", null, ""],
        ["detail", "Unteraufgaben & Notizen", "select", [["yes", "Mit Details"], ["no", "Kompakt"]], "yes"],
      ],
      build(p) {
        const rows = taskRows(p),
          sel = this.params().find((x) => x[0] === "status")[3].find((x) => x[0] === p.status)?.[1];
        const d = new Doc("Aufgabenliste", `${rows.length} ${rows.length === 1 ? "Eintrag" : "Einträge"} · ${sel}`, [
          ["Thema", p.topic || "Alle"],
          ["Zeitraum", p.from || p.to ? `${p.from ? fmt(p.from) : "…"} – ${p.to ? fmt(p.to) : "…"}` : "Alle Daten"],
          ["Suche", p.search],
        ]);
        d.table(
          ["Datum", "Zeit", "Aufgabe", "Thema", "Prio", "Status"],
          rows.map((t) => ({
            cls: late(t) ? "pd-late" : "",
            cells: [t.date ? fmt(t.date) : "Ohne Datum", t.time, taskCell(t, p.detail === "yes"), t.topic, priorities[t.priority], statuses[t.status] + (late(t) ? " · überfällig" : "")],
          })),
          { widths: ["21mm", "12mm", "", "30mm", "15mm", "22mm"], check: true, empty: "Keine Aufgaben in dieser Auswahl." },
        );
        return d.finish();
      },
    },
    week: {
      group: "Organisation",
      title: "Wochenplan",
      sub: "Aufgaben und Schichten einer Kalenderwoche",
      params: () => [["week", "Woche (beliebiger Tag)", "date", null, weekStart || monday(todayKey())]],
      build(p) {
        const start = monday(validDay(p.week) ? p.week : todayKey()),
          kw = isoWeek(start);
        const d = new Doc(`Wochenplan KW ${kw.week} / ${kw.year}`, `${fmt(start)} – ${fmt(plusDays(start, 6))}`);
        const rows = [];
        for (let i = 0; i < 7; i++) {
          const k = plusDays(start, i),
            list = data.filter((t) => t.date === k).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
          const cell = el("div", undefined, "pd-cell");
          if (!list.length) cell.append(el("small", "–", "pd-muted"));
          for (const t of list)
            cell.append(el("div", `${t.status === "done" ? "☑" : "☐"} ${t.time ? t.time + " " : ""}${t.title}${t.priority === "high" ? " (!)" : ""} · ${t.topic}`));
          rows.push({
            cls: k === todayKey() ? "pd-today" : "",
            cells: [parseDay(k).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit" }), shiftFor(k), cell, BLANK],
          });
        }
        d.table(["Tag", "Schicht", "Aufgaben & Termine", "Notizen"], rows, { widths: ["32mm", "22mm", "", "48mm"], cls: "pd-tall" });
        return d.finish();
      },
    },
    month: {
      group: "Organisation",
      title: "Monatskalender",
      sub: "Kalenderblatt mit Aufgaben und Schichten",
      orientation: "landscape",
      params: () => [["month", "Monat", "month", null, `${year}-${pad(month + 1)}`]],
      build(p) {
        const m = /^\d{4}-\d{2}$/.test(p.month || "") ? p.month : todayKey().slice(0, 7);
        const first = m + "-01",
          y = +m.slice(0, 4),
          mo = +m.slice(5, 7);
        const d = new Doc(`Monatskalender ${months[mo - 1]} ${y}`, "Aufgaben, Termine und Schichtfolge");
        const t = el("table", undefined, "pd-table pd-month");
        const hr = el("tr");
        for (const x of ["KW", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]) hr.append(el("th", x));
        const thead = el("thead");
        thead.append(hr);
        const tb = el("tbody");
        let k = monday(first);
        while (k.slice(0, 7) <= m) {
          const tr = el("tr");
          tr.append(el("td", String(isoWeek(k).week), "pd-kw"));
          for (let i = 0; i < 7; i++, k = plusDays(k, 1)) {
            const td = el("td", undefined, k.slice(0, 7) === m ? "" : "pd-out");
            if (k === todayKey()) td.classList.add("pd-today");
            const top = el("div", undefined, "pd-day");
            top.append(el("b", String(parseDay(k).getDate())), el("small", shiftFor(k) || ""));
            td.append(top);
            if (k.slice(0, 7) === m) {
              const list = data.filter((x) => x.date === k).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
              for (const x of list.slice(0, 4))
                td.append(el("div", `${x.status === "done" ? "✓ " : ""}${x.time ? x.time + " " : ""}${x.title}`, "pd-entry"));
              if (list.length > 4) td.append(el("small", `+${list.length - 4} weitere`, "pd-muted"));
            }
            tr.append(td);
          }
          tb.append(tr);
        }
        t.append(thead, tb);
        d.node(t);
        return d.finish();
      },
    },
    year: {
      group: "Organisation",
      title: "Jahresstatistik",
      sub: "Erledigungsquote nach Monaten und Themen",
      params: () => [["year", "Jahr", "select", Array.from({ length: 7 }, (_, i) => String(new Date().getFullYear() - 3 + i)).map((x) => [x, x]), String(year)]],
      build(p) {
        const items = data.filter((t) => t.date.startsWith(p.year + "-")),
          done = items.filter((t) => !active(t)).length;
        const d = new Doc(`Jahresstatistik ${p.year}`, "Termingebundene Einträge");
        d.metrics([
          ["Einträge", String(items.length)],
          ["Erledigt", String(done)],
          ["Quote", items.length ? Math.round((100 * done) / items.length) + " %" : "–"],
          ["Überfällig", String(items.filter(late).length)],
        ]);
        const row = (label, a) => {
          const dn = a.filter((t) => !active(t)).length;
          return [label, String(a.length), String(dn), a.length ? Math.round((100 * dn) / a.length) + " %" : "–", String(a.filter(late).length)];
        };
        d.section("Nach Monaten").table(["Monat", "Einträge", "Erledigt", "Quote", "Überfällig"], months.map((mo, i) => row(mo, items.filter((t) => t.date.slice(5, 7) === pad(i + 1)))));
        d.section("Nach Themen").table(
          ["Thema", "Einträge", "Erledigt", "Quote", "Überfällig"],
          allTopics().map((x) => row(x, items.filter((t) => t.topic === x))).filter((r) => r[1] !== "0"),
          { empty: "Keine Einträge im Jahr." },
        );
        return d.finish("Einträge ohne Datum sind nicht enthalten.");
      },
    },
    projects: {
      group: "Organisation",
      title: "Projekte & Ziele",
      sub: "Fortschritt und offene Aufgaben je Projekt",
      params: () => [["scope", "Aufgaben", "select", [["open", "Nur offene Aufgaben"], ["all", "Alle Aufgaben"]], "open"]],
      build(p) {
        const d = new Doc("Projekte & Ziele", `${projects.length} Projekte / Ziele`);
        if (!projects.length) d.empty("Noch keine Projekte angelegt.");
        for (const pr of projects) {
          const list = data.filter((t) => t.project === pr.id),
            dn = list.filter((t) => !active(t)).length;
          d.section(`${pr.kind === "goal" ? "Jahresziel" : "Projekt"}: ${pr.name}`);
          d.kv([
            ["Zieltermin", pr.date ? fmt(pr.date) : ""],
            ["Fortschritt", list.length ? `${dn} / ${list.length} erledigt (${Math.round((100 * dn) / list.length)} %)` : "Keine Aufgaben"],
          ]);
          if (pr.notes) d.p(pr.notes, "pd-p pd-pre");
          const rows = list.filter((t) => p.scope === "all" || active(t)).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
          d.table(["Datum", "Aufgabe", "Status"], rows.map((t) => ({ cls: late(t) ? "pd-late" : "", cells: [t.date ? fmt(t.date) : "Ohne Datum", t.title, statuses[t.status]] })), { widths: ["24mm", "", "26mm"], check: true, empty: "Keine Aufgaben in dieser Auswahl." });
        }
        return d.finish();
      },
    },
    handover: {
      group: "Schichtbetrieb",
      title: "Schichtübergabe",
      sub: "Störungen, offene Punkte, Maßnahmen, OEE",
      params: () => [
        ["date", "Datum", "date", null, todayKey()],
        ["shift", "Schicht (leer = alle)", "text", null, shiftFor(todayKey())],
      ],
      build(p) {
        const day = validDay(p.date) ? p.date : todayKey(),
          shift = String(p.shift || "").trim(),
          sh = shift.toLocaleLowerCase("de");
        const ofShift = (r) => !sh || !(r.shift || "").trim() || r.shift.trim().toLocaleLowerCase("de") === sh,
          byTime = (a, b) => (a.time || "").localeCompare(b.time || ""),
          today = workRecords.filter((r) => r.date === day && ofShift(r));
        const faults = today.filter((r) => r.kind === "fault").sort(byTime),
          log = today.filter((r) => r.kind === "shift").sort(byTime),
          handover = workRecords.filter((r) => r.kind === "handover" && r.status !== "done" && r.date <= day),
          actions = workRecords.filter((r) => r.kind === "action" && r.status !== "done" && r.date <= day).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")),
          stillOpen = workRecords.filter((r) => r.kind === "fault" && r.status !== "done" && (r.date < day || (r.date === day && !ofShift(r)))),
          oee = productionRecords.filter((r) => r.kind === "oee" && r.date === day && ofShift(r)),
          mins = faults.reduce((n, r) => n + (r.minutes ?? 0), 0);
        const d = new Doc("Schichtübergabe", `${parseDay(day).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}`, [
          ["Schicht", shift || "Alle"],
          ["KW", isoWeek(day).week],
        ]);
        d.metrics([
          ["Störungen dieser Schicht", String(faults.length)],
          ["Stillstand erfasst", mins + " min"],
          ["Offene Punkte", String(handover.length)],
          ["Offene Maßnahmen", String(actions.length)],
        ]);
        d.section("Störungen dieser Schicht").table(
          ["Zeit", "Anlage · Station", "Störung", "Min", "Status", "Ursache / Maßnahme"],
          faults.map((r) => [r.time, where(r), r.title + (r.category ? ` (${r.category})` : ""), r.minutes ?? "–", statuses[r.status], [r.cause && "U: " + r.cause, r.action && "M: " + r.action].filter(Boolean).join("\n")]),
          { widths: ["12mm", "28mm", "", "11mm", "18mm", "52mm"], empty: "Keine Störungen erfasst." },
        );
        if (stillOpen.length)
          d.section("Weitere offene Störungen (Vorschichten / andere Schichten)").table(
            ["Datum", "Anlage · Station", "Störung", "Status"],
            stillOpen.map((r) => [fmt(r.date), where(r), r.title, statuses[r.status]]),
            { widths: ["22mm", "35mm", "", "22mm"] },
          );
        d.section("Offene Punkte für die Folgeschicht").table(
          ["Punkt", "Details", "Verantwortlich"],
          handover.map((r) => [r.title, r.action, r.owner]),
          { widths: ["50mm", "", "30mm"], check: true, empty: "Keine offenen Übergabepunkte." },
        );
        d.section("Offene Maßnahmen").table(
          ["Maßnahme", "Anlage", "Verantwortlich", "Fällig"],
          actions.map((r) => ({ cls: r.due && r.due < day ? "pd-late" : "", cells: [r.title, r.line, r.owner, r.due ? fmt(r.due) + (r.due < day ? " · überfällig" : "") : ""] })),
          { widths: ["", "22mm", "32mm", "32mm"], empty: "Keine offenen Maßnahmen." },
        );
        if (oee.length)
          d.section("OEE dieser Schicht").table(
            ["Anlage", "OEE", "Verfügb.", "Leistung", "Qualität", "Stück", "N.I.O."],
            oee.map((r) => {
              const v = oeeValues(r);
              return [r.line, pct(v.o), pct(v.a), pct(v.p), pct(v.q), r.total, r.reject];
            }),
          );
        if (log.length) d.section("Schichtbuch").table(["Zeit", "Ereignis", "Beschreibung"], log.map((r) => [r.time, r.title, r.description]), { widths: ["12mm", "55mm", ""] });
        d.section("Ergänzungen bei der Übergabe").lines("Hinweise", 4);
        d.signatures(["Übergeben", "Übernommen"]);
        return d.finish("Einträge ohne Schichtangabe werden der Schicht zugerechnet.");
      },
    },
    worklist: {
      group: "Schichtbetrieb",
      title: "Eintragsliste",
      sub: "Störungen, Maßnahmen, Schichtbuch, KVP, FMEA …",
      orientation: "landscape",
      params: () => [
        ["kind", "Eintragsart", "select", listKinds(), "fault"],
        ["status", "Status", "select", statusOpts, "all"],
        ["line", "Anlage", "select", lineOptions(), ""],
        ["days", "Zeitraum", "select", dayOptions, "30"],
        ["search", "Suchbegriff (optional)", "text", null, ""],
      ],
      build(p) {
        const isWork = Object.hasOwn(workKinds, p.kind),
          label = isWork ? workKinds[p.kind][0] : productionKinds[p.kind][0],
          per = period(p.days),
          q = String(p.search || "").trim().toLocaleLowerCase("de");
        let rows = (isWork ? workRecords : productionRecords)
          .filter((r) => r.kind === p.kind && statusMatch(p.status, r) && (!p.line || r.line === p.line) && inPeriod(per, r) && (!q || searchableRecord(r).includes(q)))
          .sort((a, b) => (b.date + (b.time || "")).localeCompare(a.date + (a.time || "")) || (b.updated || 0) - (a.updated || 0));
        if(p.kind==='fault') rows=ETVArchive.selectMessages(ETVArchive.messages(),{line:p.line,status:p.status,query:p.search}).filter(r=>inPeriod(per,r));
        const d = new Doc(label, `${rows.length} ${rows.length === 1 ? "Eintrag" : "Einträge"}`, [
          ["Zeitraum", per.label],
          ["Anlage", p.line || "Alle"],
          ["Status", statusOpts.find((x) => x[0] === p.status)[1]],
          ["Suche", p.search],
        ]);
        const late = (r) => r.status !== "done" && r.due && r.due < todayKey();
        if (p.kind === "fault") {
          const known = rows.filter((r) => r.kind==="fault" && r.minutes !== null);
          d.metrics([
            ["Meldungen", String(rows.length)],
            ["Stillstand (Planer)", known.reduce((n, r) => n + r.minutes, 0) + " min"],
            ["Planer mit Zeitangabe", String(known.length)],
            ["Offen", String(rows.filter((r) => r.status !== "done").length)],
          ]);
          d.table(
            ["Datum / Zeit", "Anlage · Station", "Störung", "Kategorie", "Min", "Ursache", "Maßnahme", "Status"],
            rows.map((r) => [fmt(r.date) + (r.time ? " " + r.time : ""), where(r), (r.kind==="etvarchive"?r.sourceType+" · ETV: ":"")+r.title, r.category, r.minutes ?? "–", r.cause, r.action, r.kind==="etvarchive"?r.sourceStatus:statuses[r.status]]),
            { widths: ["25mm", "30mm", "", "25mm", "11mm", "45mm", "45mm", "18mm"] },
          );
        } else if (p.kind === "action") {
          d.table(
            ["Maßnahme", "Anlage · Station", "Beschreibung", "Verantwortlich", "Fällig", "Status"],
            rows.map((r) => ({ cls: late(r) ? "pd-late" : "", cells: [r.title, where(r), r.action || r.description, r.owner, r.due ? fmt(r.due) + (late(r) ? " · überfällig" : "") : "", statuses[r.status]] })),
            { widths: ["50mm", "30mm", "", "32mm", "30mm", "20mm"], check: true },
          );
        } else if (p.kind === "shift") {
          d.table(["Datum / Zeit", "Schicht", "Anlage", "Ereignis", "Beschreibung", "Status"], rows.map((r) => [fmt(r.date) + (r.time ? " " + r.time : ""), r.shift, where(r), r.title, r.description, statuses[r.status]]), { widths: ["26mm", "18mm", "26mm", "50mm", "", "20mm"] });
        } else if (p.kind === "handover") {
          d.table(["Datum", "Schicht", "Punkt", "Offene Punkte", "Verantwortlich", "Status"], rows.map((r) => [fmt(r.date), r.shift, r.title, r.action, r.owner, statuses[r.status]]), { widths: ["22mm", "18mm", "50mm", "", "30mm", "20mm"], check: true });
        } else if (p.kind === "fmea") {
          d.table(
            ["Titel", "Anlage · Station", "Fehlerart", "Folge", "RPZ vorher", "RPZ nachher", "Status"],
            rows.map((r) => {
              const v = engineeringSummary(r);
              return [r.title, where(r), r.problem, r.effect, num(v.before), num(v.after), statuses[r.status]];
            }),
            { widths: ["40mm", "28mm", "", "", "18mm", "18mm", "20mm"] },
          );
        } else if (p.kind === "etvarchive") {
          d.table(["Datum","Anlage · Station","Fehlerbild","Historische Maßnahme","Quellstatus"],rows.map(r=>[fmt(r.date),where(r),r.problem,r.action,r.sourceStatus]),{widths:["22mm","35mm","","","25mm"]});
        } else if (p.kind === "errorcode") {
          d.table(["Hersteller", "Modell", "Code", "Meldung", "Prüfhinweis / Verweis", "Referenz", "Status"], rows.map((r) => [r.manufacturer, r.model, r.code, r.problem, r.action, r.reference, r.approval]), { widths: ["25mm", "28mm", "18mm", "", "", "35mm", "18mm"] });
        } else if (p.kind === "checklist") {
          d.table(["Vorlage", "Anlage · Station", "Prüfpunkte", "Hinweise"], rows.map((r) => [r.title, where(r), String(checklistItems(r).length), r.result]), { widths: ["55mm", "35mm", "22mm", ""] });
        } else {
          d.table(
            ["Datum", "Titel", "Anlage · Station", "Stand", "Verantwortlich", "Zieltermin", "Status"],
            rows.map((r) => ({ cls: late(r) ? "pd-late" : "", cells: [fmt(r.date), r.title, where(r), [r.phase, r.causeStatus, r.approval].filter(Boolean).join(" · ") || engineeringLabel(r), r.owner, r.due ? fmt(r.due) : "", statuses[r.status]] })),
            { widths: ["22mm", "", "32mm", "38mm", "30mm", "24mm", "20mm"] },
          );
        }
        return d.finish();
      },
    },
    maintenance: {
      group: "Schichtbetrieb",
      title: "Wartungsplan",
      sub: "Fällige Wartungen mit Quittierfeldern",
      orientation: "landscape",
      params: () => [
        ["line", "Anlage", "select", lineOptions(), ""],
        ["scope", "Umfang", "select", [["due", "Fällig (bis heute)"], ["30", "Fällig in den nächsten 30 Tagen"], ["all", "Alle offenen Wartungen"]], "30"],
      ],
      build(p) {
        const limit = p.scope === "due" ? todayKey() : p.scope === "30" ? plusDays(todayKey(), 30) : "9999-12-31";
        const rows = productionRecords
          .filter((r) => r.kind === "maintenance" && r.status !== "done" && (!p.line || r.line === p.line) && (p.scope === "all" || (nextMaintenance(r) && nextMaintenance(r) <= limit)))
          .sort((a, b) => (nextMaintenance(a) || "9999").localeCompare(nextMaintenance(b) || "9999"));
        const d = new Doc("Wartungsplan", `${rows.length} Wartungen`, [
          ["Anlage", p.line || "Alle"],
          ["Umfang", this.params()[1][3].find((x) => x[0] === p.scope)[1]],
        ]);
        d.table(
          ["Anlage · Station", "Wartung", "Tätigkeit", "Intervall", "Letzte", "Nächste", "Erledigt am", "Kürzel"],
          rows.map((r) => {
            const nx = nextMaintenance(r);
            return { cls: nx && nx <= todayKey() ? "pd-late" : "", cells: [where(r), r.title, r.action, r.interval ? r.interval + " Tage" : "", r.last ? fmt(r.last) : "", nx ? fmt(nx) + (nx <= todayKey() ? " · fällig" : "") : "", BLANK, BLANK] };
          }),
          { widths: ["30mm", "45mm", "", "18mm", "22mm", "28mm", "24mm", "16mm"], check: true, empty: "Keine Wartungen in dieser Auswahl." },
        );
        return d.finish("Durchführung in der App mit „Wartung heute durchgeführt“ dokumentieren.");
      },
    },
    checklist: {
      group: "Schichtbetrieb",
      title: "Checkliste (Formular)",
      sub: "Leeres Prüfformular aus einer Vorlage",
      params: () => [["template", "Vorlage", "select", checklistTemplates().map((r) => [r.id, r.title + (r.line ? " · " + r.line : "")]), checklistTemplates()[0]?.id || ""]],
      build(p) {
        const t = productionRecords.find((r) => r.id === p.template && r.kind === "checklist");
        if (!t) {
          const d = new Doc("Checkliste");
          d.empty("Noch keine Checklisten-Vorlage vorhanden. Arbeit → Werkzeuge → Checklisten → + Vorlage.");
          return d.finish();
        }
        return checklistDoc(t, null);
      },
    },
    techreport: {
      group: "Analyse & Technik",
      title: "Technischer Bericht",
      sub: "Störungen, Minuten und OEE je Anlage",
      params: () => [
        ["days", "Zeitraum", "select", [["7", "7 Tage"], ["30", "30 Tage"], ["90", "90 Tage"]], "7"],
        ["end", "Bis einschließlich", "date", null, todayKey()],
        ["line", "Anlage", "select", lineOptions(), ""],
      ],
      build(p) {
        const end = validDay(p.end) ? p.end : todayKey(),
          per = period(p.days, end),
          rows = reportRows(+p.days, end, p.line),
          faults = workRecords.filter((r) => r.kind === "fault" && inPeriod(per, r) && (!p.line || r.line === p.line)),
          openActions = workRecords.filter((r) => r.kind === "action" && r.status !== "done" && (!p.line || r.line === p.line));
        const total = rows.reduce((n, x) => n + x.minutes, 0);
        const d = new Doc("Technischer Bericht", per.label, [["Anlage", p.line || "Alle"]]);
        d.metrics([
          ["Störungsmeldungen", String(rows.reduce((n, x) => n + x.count, 0))],
          ["Gemeldete Minuten", num(total)],
          ["Ohne Zeitangabe", String(rows.reduce((n, x) => n + x.missing, 0))],
          ["Offene Maßnahmen (aktuell)", String(openActions.length)],
        ]);
        d.section("Kennzahlen je Anlage").table(
          ["Anlage", "Störungen", "Minuten", "Ohne Zeit", "OEE", "OEE-Schichten"],
          rows.map((x) => [x.line, x.count, num(x.minutes), x.missing, x.oee == null ? "Keine Daten" : pct(x.oee), x.n]),
          { empty: "Keine Störungs- oder OEE-Daten im Zeitraum." },
        );
        d.bars(rows.filter((x) => x.minutes > 0).map((x) => ({ label: x.line, ratio: total ? x.minutes / total : 0, text: num(x.minutes) })), " min");
        const groups = faultGroups(faults, "title").sort((a, b) => b.minutes - a.minutes || b.count - a.count).slice(0, 10);
        d.section("Top 10 Störungsbilder (nach Minuten)").table(["Störungsbild", "Meldungen", "Minuten", "Mit Zeit"], groups.map((g) => [g.title, g.count, g.minutes, g.known]), { widths: ["", "22mm", "22mm", "20mm"], empty: "Keine Störungen im Zeitraum." });
        d.section("Offene Maßnahmen").table(["Maßnahme", "Anlage", "Verantwortlich", "Fällig"], openActions.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")).map((r) => ({ cls: r.due && r.due < todayKey() ? "pd-late" : "", cells: [r.title, r.line, r.owner, r.due ? fmt(r.due) : ""] })), { widths: ["", "25mm", "35mm", "24mm"], check: true, empty: "Keine offenen Maßnahmen." });
        return d.finish("Stillstandsminuten sind die Summe dokumentierter Störungen, nicht überschneidungsbereinigt. Rangfolge ist ein Hinweis, kein nachgewiesener Engpass. OEE nur aus vorhandenen Schichtdaten.");
      },
    },
    oee: {
      group: "Analyse & Technik",
      title: "OEE-Bericht",
      sub: "Schichtdaten, Verluste und Trend",
      orientation: "landscape",
      params: () => [
        ["days", "Zeitraum", "select", dayOptions, "30"],
        ["line", "Anlage", "select", lineOptions(), ""],
      ],
      build(p) {
        const per = period(p.days);
        const rows = productionRecords.filter((r) => r.kind === "oee" && inPeriod(per, r) && (!p.line || r.line === p.line)).sort((a, b) => a.date.localeCompare(b.date) || a.line.localeCompare(b.line));
        const d = new Doc("OEE-Bericht", per.label, [["Anlage", p.line || "Alle"], ["Schichtdatensätze", rows.length]]);
        if (!rows.length) {
          d.empty("Keine OEE-Schichtdaten im Zeitraum. Keine Schätzung aus Störungszeiten.");
          return d.finish();
        }
        const v = rows.map(oeeValues),
          sum = (k) => v.reduce((n, x) => n + x[k], 0),
          planned = sum("planned"),
          run = sum("run"),
          ideal = sum("ideal"),
          good = sum("goodIdeal");
        d.metrics([
          ["OEE (gewichtet)", pct(good / planned)],
          ["Verfügbarkeit", pct(run / planned)],
          ["Leistung", pct(run ? ideal / run : null)],
          ["Qualität", pct(ideal ? good / ideal : null)],
        ]);
        d.section("Verlustzeiten", "Summe über den Filter in Minuten.").bars(
          [
            { label: "Stillstand", ratio: (planned - run) / planned, text: num(planned - run, 0) },
            { label: "Leistungsverlust", ratio: (run - ideal) / planned, text: num(run - ideal, 0) },
            { label: "Qualitätsverlust", ratio: (ideal - good) / planned, text: num(ideal - good, 0) },
            { label: "Wertschöpfend", ratio: good / planned, text: num(good, 0) },
          ],
          " min",
        );
        d.section("Schichtdaten").table(
          ["Datum", "Anlage", "Schicht", "Plan (min)", "Stillst.", "Zyklus (s)", "Stück", "N.I.O.", "V", "L", "Q", "OEE"],
          rows.map((r, i) => [fmt(r.date), r.line, r.shift, num(r.planned), num(r.down), num(r.cycle, 3), r.total, r.reject, pct(v[i].a), pct(v[i].p), pct(v[i].q), { text: pct(v[i].o), cls: "pd-strong" }]),
          { cls: "pd-num" },
        );
        const byDay = new Map();
        rows.forEach((r, i) => {
          const key = p.days === "365" || p.days === "all" ? r.date.slice(0, 7) : r.date,
            a = byDay.get(key) || { p: 0, g: 0 };
          a.p += v[i].planned;
          a.g += v[i].goodIdeal;
          byDay.set(key, a);
        });
        d.section(p.days === "365" || p.days === "all" ? "OEE-Monatstrend" : "OEE-Tagestrend").bars(
          [...byDay].slice(-62).map(([k, x]) => ({ label: k.length === 7 ? k.slice(5) + "/" + k.slice(0, 4) : fmt(k), ratio: x.g / x.p, text: pct(x.g / x.p) })),
        );
        return d.finish("Gewichtet nach Planzeit und idealer Stückzeit.");
      },
    },
    pareto: {
      group: "Analyse & Technik",
      title: "Störungsanalyse (Pareto)",
      sub: "Rangfolge nach Minuten oder Häufigkeit",
      params: () => [
        ["days", "Zeitraum", "select", dayOptions, productionFilter.days || "30"],
        ["line", "Anlage", "select", lineOptions(), productionFilter.line || ""],
        ["group", "Gruppieren nach", "select", [["title", "Fehlerbild"], ["category", "Fehlerkategorie"], ["line", "Anlage"], ["station", "Anlage · Station"]], productionFilter.group || "title"],
        ["metric", "Sortieren nach", "select", [["minutes", "Stillstandszeit"], ["count", "Häufigkeit"]], productionFilter.metric || "minutes"],
      ],
      build(p) {
        const per = period(p.days);
        const rows = workRecords.filter((r) => r.kind === "fault" && inPeriod(per, r) && (!p.line || r.line === p.line)),
          groups = faultGroups(rows, p.group).sort((a, b) => b[p.metric] - a[p.metric]),
          total = groups.reduce((n, g) => n + g[p.metric], 0);
        const d = new Doc("Störungsanalyse (Pareto)", per.label, [["Anlage", p.line || "Alle"], ["Kennzahl", p.metric === "minutes" ? "Stillstandsminuten" : "Häufigkeit"]]);
        d.metrics([
          ["Störungen", String(rows.length)],
          ["Minuten erfasst", String(rows.reduce((n, r) => n + (r.minutes ?? 0), 0))],
          ["Mit Zeitangabe", `${rows.filter((r) => r.minutes !== null).length} / ${rows.length}`],
          ["Gruppen", String(groups.length)],
        ]);
        let cum = 0;
        const table = groups.slice(0, 30).map((g, i) => {
          const aClass = total > 0 && cum < 0.8 * total;
          cum += g[p.metric];
          return { cls: aClass ? "pd-a" : "", cells: [String(i + 1), g.title, String(g[p.metric]), total ? pct(g[p.metric] / total) : "–", total ? pct(cum / total) : "–", String(g.count), aClass ? "A" : ""] };
        });
        d.bars(groups.slice(0, 12).map((g) => ({ label: g.title, ratio: total ? g[p.metric] / total : 0, text: String(g[p.metric]) })), p.metric === "minutes" ? " min" : " ×");
        d.section("Rangliste").table(["#", "Gruppe", p.metric === "minutes" ? "Minuten" : "Anzahl", "Anteil", "Kumuliert", "Meldungen", "A"], table, { widths: ["8mm", "", "18mm", "18mm", "20mm", "20mm", "8mm"], empty: "Keine Störungen im Zeitraum." });
        return d.finish("A = Gruppen bis 80 % kumuliert. Fehlende Zeiten zählen nicht als Nullstillstand; überlappende Meldungen können doppelt zählen.");
      },
    },
    parameters: {
      group: "Analyse & Technik",
      title: "Parameterübersicht (Einstellblatt)",
      sub: "Soll- und Grenzwerte mit Ist-Spalte",
      orientation: "landscape",
      params: () => [
        ["line", "Anlage", "select", lineOptions(), productionFilter.line || ""],
        ["scope", "Umfang", "select", [["active", "Aktive Freigaben"], ["latest", "Neueste Revisionen (alle Status)"]], "active"],
      ],
      build(p) {
        const rows = (p.scope === "active" ? activeParameters() : latestParameters()).filter((r) => !p.line || r.line === p.line).sort((a, b) => a.line.localeCompare(b.line) || (a.station || "").localeCompare(b.station || "") || a.title.localeCompare(b.title));
        const d = new Doc("Parameterübersicht", `${rows.length} Profile · ${p.scope === "active" ? "aktive Freigaben" : "neueste Revisionen"}`, [["Anlage", p.line || "Alle"]]);
        d.table(
          ["Anlage · Station", "Merkmal", "Variante", "Soll", "UG", "OG", "Einheit", "Rev.", "Status", "Vorgabe", "Ist gemessen", "Kürzel"],
          rows.map((r) => [where(r), r.title, r.variant, valText(r.target), valText(r.lsl), valText(r.usl), r.unit, "R" + r.revision, r.approval, r.reference, BLANK, BLANK]),
          { widths: ["28mm", "", "22mm", "15mm", "15mm", "15mm", "14mm", "10mm", "23mm", "32mm", "24mm", "14mm"], cls: "pd-num", empty: "Keine Parameterprofile in dieser Auswahl." },
        );
        return d.finish("Nur Dokumentation; keine Übertragung an Maschinensteuerungen. Grenzen inklusiv.");
      },
    },
    asset: {
      group: "Analyse & Technik",
      title: "Anlagenakte",
      sub: "Technische Datensätze einer Anlage",
      orientation: "landscape",
      params: () => [
        ["line", "Anlage", "select", lineOptions(false), productionFilter.line || prodLines()[0] || ""],
        ["days", "Zeitraum", "select", dayOptions, "all"],
      ],
      build(p) {
        const per = period(p.days);
        const all = technicalRecords().filter((x) => x.r.line === p.line && inPeriod(per, x.r)).sort((a, b) => String(a.r.station||"").localeCompare(String(b.r.station||""),"de",{numeric:true}) || b.r.date.localeCompare(a.r.date) || (b.r.updated || 0) - (a.r.updated || 0));
        const d = new Doc("Anlagenakte " + (p.line || ""), per.label);
        d.metrics([
          ["Einträge", String(all.length)],
          ["Störungen", String(all.filter((x) => x.r.kind === "fault" || (x.r.kind==="etvarchive"&&x.r.sourceType==="Störung")).length)],
          ["Offene Störungen", String(all.filter((x) => x.r.kind === "fault" && x.r.status !== "done").length)],
          ["Parameterprofile", String(latestParameters().filter((x) => x.line === p.line).length)],
        ]);
        d.table(
          ["Datum", "Art", "Titel", "Station", "Details", "Status"],
          all.map((x) => [fmt(x.r.date), x.label, x.r.title, x.r.station, (x.r.description || x.r.problem || x.r.action || "").slice(0, 220), x.r.kind === "etvarchive" ? "ETV: " + x.r.sourceStatus : x.r.kind === "parameter" ? x.r.approval : x.r.kind === "oee" ? "OEE " + pct(oeeValues(x.r).o) : statuses[x.r.status]]),
          { widths: ["22mm", "36mm", "55mm", "24mm", "", "24mm"], empty: "Keine technischen Einträge zur Anlage." },
        );
        return d.finish();
      },
    },
  };

  function engineeringLabel(r) {
    const v = engineeringSummary(r);
    if (!v) return "";
    if (r.kind === "spc") return v.n ? `n=${v.n} · ${spcDisposition(r, v)}` : "";
    if (r.kind === "smed") return v.minutes == null ? "" : `${num(v.minutes)} min reduziert`;
    if (r.kind === "eightd") return `${v.complete}/8 Schritte`;
    return "";
  }

  /* ---------- single records ---------- */
  const workLabels = {
    description: (k) => (k === "fault" ? "Fehlerbild / Meldung" : "Beschreibung / Ereignis"),
    cause: () => "Ursache",
    action: (k) => (k === "handover" ? "Offene Punkte für Folgeschicht" : "Maßnahme / nächste Schritte"),
  };
  function recordDoc(kind, r, o) {
    const isWork = Object.hasOwn(workKinds, kind),
      label = isWork ? workKinds[kind][0] : productionKinds[kind][0];
    const d = new Doc(r.title, label, [
      ["Datum", fmt(r.date) + (r.time ? " · " + r.time : "")],
      ["Anlage", where(r)],
    ]);
    if (isWork) {
      d.kv([
        ["Status", statuses[r.status]],
        ["Schicht", r.shift],
        ["Anlage / Linie", r.line],
        ["Modul / Station", r.station],
        ...(kind === "fault" ? [["Fehlerkategorie", r.category], ["Stillstand", r.minutes == null ? "Nicht erfasst" : r.minutes + " min"]] : []),
        ["Verantwortlich", r.owner],
        ["Fällig am", r.due ? fmt(r.due) : ""],
      ]);
      for (const k of ["description", ...(kind === "fault" ? ["cause"] : []), "action"]) if (!o.hideEmpty || r[k]) d.text(workLabels[k](kind), r[k]);
    } else {
      const common = [
        ["Anlage / Linie", r.line],
        ["Modul / Station", r.station],
        ["Schicht", r.shift],
        ["Verantwortlich", r.owner],
        ["Zieltermin", r.due ? fmt(r.due) : ""],
      ];
      if (kind !== "parameter" && kind !== "etvarchive") common.unshift(["Status", statuses[r.status]]);
      if (kind === "parameter") common.unshift(["Revision", "R" + r.revision]);
      const kvs = [],
        texts = [];
      for (const [k, l, t] of productionFields[kind]) {
        if (kind === "checklist" && k === "items") continue;
        const v = r[k];
        if (t === "area") texts.push([l, v]);
        else kvs.push([l, t === "date" ? (v ? fmt(v) : "") : t === "number" || t === "integer" ? valText(v) : v]);
      }
      d.kv([...common, ...kvs].filter(([, v]) => !o.hideEmpty || (v !== "" && v !== null && v !== "–")));
      if (kind === "oee") {
        const v = oeeValues(r);
        d.metrics([
          ["OEE", pct(v.o)],
          ["Verfügbarkeit", pct(v.a)],
          ["Leistung", pct(v.p)],
          ["Qualität", pct(v.q)],
        ]);
      }
      if (["fmea", "spc", "eightd", "smed"].includes(kind)) {
        d.section("Auswertung").p(engineeringText(r), "pd-p pd-pre pd-box-out");
        if (kind === "spc") {
          const host = el("div", undefined, "pd-chart");
          engineeringChart(host, r);
          d.node(host);
          const v = engineeringSummary(r);
          if (v.n) {
            const g = el("ol", undefined, "pd-values");
            for (const x of v.x) {
              const li = el("li", valText(x));
              if ((v.low != null && x < v.low) || (v.high != null && x > v.high)) li.className = "pd-late";
              g.append(li);
            }
            d.section("Einzelwerte (" + r.unit + ")").node(g);
          }
        }
        d.host = d.root;
      }
      if (kind === "checklist") d.section("Prüfpunkte").table(["#", "Prüfpunkt"], checklistItems(r).map((x, i) => [String(i + 1), x]), { widths: ["10mm", ""] });
      if (texts.some(([, v]) => !o.hideEmpty || (v && v.trim()))) d.section("Beschreibung");
      for (const [l, v] of texts) if (!o.hideEmpty || (v && v.trim())) d.text(l, v);
      d.host = d.root;
      if (kind === "maintenance") {
        const nx = nextMaintenance(r);
        d.section("Wartungsstatus").kv([
          ["Nächste Wartung", nx ? fmt(nx) : ""],
          ["Durchführungen", String(r.history?.length || 0)],
        ]);
        if (r.history?.length) d.table(["Datum", "Durchgeführt von", "Befund"], r.history.map((h) => [fmt(h.date), h.by, h.note]), { widths: ["24mm", "35mm", ""] });
      }
      if (kind === "parameter") {
        const revs = productionRecords.filter((x) => x.kind === "parameter" && x.profileKey === r.profileKey).sort((a, b) => b.revision - a.revision);
        d.section("Revisionshistorie").table(["Rev.", "Status", "Datum", "Vorgabe", "Grenzen", "Änderungsgrund"], revs.map((x) => [{ text: "R" + x.revision, cls: x.id === r.id ? "pd-strong" : "" }, x.approval, fmt(x.date), x.reference, specText(x), x.result]), { widths: ["10mm", "20mm", "22mm", "35mm", "45mm", ""] });
      }
      if (kind === "spc" && r.parameterSpec) d.section("Gebundene Vorgabe").kv([["Profil", r.parameterSpec.title], ["Revision", "R" + r.parameterSpec.revision], ["Vorgabe", r.parameterSpec.reference], ["Grenzen", specText(r.parameterSpec)]]);
      const src = r.source && sourceRecord(r);
      if (r.source) d.section("Verknüpfung").p(src ? `${(src.kind in workKinds ? workKinds : productionKinds)[src.kind]?.[0] || ""}: ${src.title} (${fmt(src.date)})` : "Quelle gelöscht / nicht verfügbar");
    }
    if (o.photos && r.photos?.length) d.section(`Bilddokumentation (${r.photos.length})`).photos(r.photos);
    d.host = d.root;
    if (o.signatures) d.signatures(["fmea", "eightd", "experiment", "kvp", "parameter", "knowledge"].includes(kind) ? ["Erstellt", "Geprüft", "Freigegeben"] : ["Erfasst", "Geprüft"]);
    return d.finish(kind === "fmea" ? "Interne B×A×E-Bewertung; keine AIAG/VDA-Aktionspriorität." : kind === "spc" ? "Regelgrenzen sind keine Toleranzen; keine automatische Prozessfreigabe." : "");
  }

  /* ---------- checklists ---------- */
  function checklistTemplates() {
    return productionRecords.filter((r) => r.kind === "checklist" && r.status !== "done").sort((a, b) => a.title.localeCompare(b.title, "de"));
  }
  function checklistDoc(t, run) {
    const items = checklistItems(t);
    const d = new Doc("Checkliste: " + t.title, run ? "Durchgeführte Prüfung" : "Prüfformular", [
      ["Anlage", where(t)],
      ["Prüfpunkte", items.length],
    ]);
    if (run) d.kv([["Datum", fmt(run.date)], ["Schicht", run.shift], ["Prüfer", run.inspector], ["Ergebnis", run.summary]], 2);
    else d.kv([["Datum", BLANK], ["Schicht", BLANK], ["Prüfer", BLANK], ["Anlage / Auftrag", BLANK]], 2);
    if (t.result) d.p(t.result, "pd-note pd-pre");
    const mark = (k, v) => (run ? (run.marks[k] === v ? "☒" : "☐") : "☐");
    d.table(
      ["#", "Prüfpunkt", "i.O.", "n.i.O.", "n.a.", "Bemerkung"],
      items.map((x, i) => ({ cls: run?.marks[i] === "nok" ? "pd-late" : "", cells: [String(i + 1), x, { text: mark(i, "ok"), cls: "pd-c" }, { text: mark(i, "nok"), cls: "pd-c" }, { text: mark(i, "na"), cls: "pd-c" }, run ? run.notes[i] || "" : BLANK] })),
      { widths: ["9mm", "", "11mm", "13mm", "11mm", "55mm"], cls: "pd-form" },
    );
    if (!run) d.lines("Feststellungen / Maßnahmen", 4);
    d.signatures(["Geprüft"]);
    return d.finish("Bei n.i.O. Störung oder Maßnahme in der App erfassen.");
  }

  /* ---------- tool results ---------- */
  function resultDoc(title, sections) {
    const d = new Doc(title, "Berechnung · Werkzeuge");
    for (const s of sections) {
      if (s.title) d.section(s.title);
      if (s.kv) d.kv(s.kv);
      if (s.metrics) d.metrics(s.metrics);
      if (s.table) d.table(s.table.head, s.table.rows, s.table.opts || {});
      if (s.svg) d.node(s.svg.cloneNode(true));
      if (s.note) d.note(s.note);
      d.host = d.root;
    }
    return d.finish("Rechenhilfe; Eingaben und Ergebnis vor Verwendung fachlich prüfen.");
  }

  /* ---------- printing ---------- */
  function ensureRoot() {
    let root = document.getElementById("printRoot");
    if (!root) {
      root = el("div");
      root.id = "printRoot";
      document.body.append(root);
    }
    let style = document.getElementById("printPageStyle");
    if (!style) {
      style = el("style");
      style.id = "printPageStyle";
      document.head.append(style);
    }
    return { root, style };
  }
  function cleanup() {
    document.body.classList.remove("print-mode");
    const root = document.getElementById("printRoot");
    if (root) root.replaceChildren();
  }
  function printNode(docNode, orientation = "portrait", compact = false) {
    const { root, style } = ensureRoot();
    root.replaceChildren(docNode.cloneNode(true));
    root.classList.toggle("pd-compact", compact);
    style.textContent = `@page{size:A4 ${orientation === "landscape" ? "landscape" : "portrait"};margin:11mm 10mm 12mm}`;
    document.body.classList.add("print-mode");
    window.addEventListener("afterprint", cleanup, { once: true });
    try {
      window.print();
    } catch (e) {
      cleanup();
      toast("Drucken ist in dieser Ansicht nicht verfügbar.");
    }
  }

  /* ---------- preview dialog ---------- */
  function control(type, opts, value) {
    let c;
    if (type === "select") {
      c = el("select");
      for (const [k, v] of opts) c.append(new Option(v, k));
      if (opts.some(([k]) => k === value)) c.value = value;
    } else {
      c = el("input");
      c.type = type;
      c.value = value ?? "";
      if (type === "text") c.maxLength = 80;
    }
    return c;
  }
  // spec: {title, build(params, options), params:[], orientation, photos, signatures}
  function preview(spec, initial = {}) {
    const previous = document.getElementById("printPreview");
    if (previous) {
      previous.close();
      previous.remove(); // synchronous: the close event fires later
    }
    const d = el("dialog");
    d.id = "printPreview";
    d.setAttribute("aria-label", "Druckvorschau " + spec.title);
    const bar = el("div", undefined, "bar");
    bar.append(el("h2", "Drucken: " + spec.title), button("✕", () => d.close()));
    bar.lastChild.setAttribute("aria-label", "Druckvorschau schließen");
    const form = el("div", undefined, "formgrid print-options"),
      values = {},
      controls = {};
    for (const [k, l, t, opts, def] of spec.params || []) {
      const v = initial[k] ?? (typeof def === "function" ? def() : def);
      const c = control(t, opts, v);
      values[k] = c.value;
      controls[k] = c;
      c.onchange = () => {
        values[k] = c.value;
        draw();
      };
      if (t === "text") c.oninput = PlannerPerf.debounce(() => { values[k] = c.value; draw(); });
      form.append(hubField(l, c));
    }
    const options = { orientation: initial.orientation || spec.orientation || "portrait", photos: true, signatures: spec.signatures !== false, compact: false, hideEmpty: true };
    const optionControls = [["orientation", "Ausrichtung", [["portrait", "A4 Hochformat"], ["landscape", "A4 Querformat"]]], ["compact", "Schrift", [["false", "Normal"], ["true", "Kompakt"]]]];
    if (spec.photos) optionControls.push(["photos", "Bilder", [["true", "Mit Bildern"], ["false", "Ohne Bilder"]]]);
    if (spec.record) optionControls.push(["hideEmpty", "Leere Felder", [["true", "Ausblenden"], ["false", "Anzeigen"]]], ["signatures", "Unterschriften", [["true", "Mit Feldern"], ["false", "Ohne"]]]);
    for (const [k, l, opts] of optionControls) {
      const c = control("select", opts, String(options[k]));
      c.onchange = () => {
        options[k] = c.value === "true" ? true : c.value === "false" ? false : c.value;
        draw();
      };
      form.append(hubField(l, c));
    }
    const settings = el("details", undefined, "create-disclosure print-settings");
    settings.append(el("summary", "Auswahl & Layout"), form);
    // Phone: keep the paper visible; selection stays one tap away.
    settings.open = !!(spec.params || []).length && !spec.record && window.innerWidth >= 700 && window.innerHeight >= 600;
    const summary = settings.firstChild;
    const describe = () => {
      const parts = (spec.params || [])
        .map(([k, , t, opts]) => (t === "select" ? opts.find(([v]) => v === values[k])?.[1] : t === "date" && validDay(values[k]) ? fmt(values[k]) : values[k]))
        .filter(Boolean);
      summary.textContent = "Auswahl & Layout" + (parts.length ? ": " + parts.join(" · ") : "") + " · " + (options.orientation === "landscape" ? "Quer" : "Hoch");
    };
    const paper = el("div", undefined, "print-paper");
    paper.setAttribute("aria-label", "Vorschau");
    const status = el("p", undefined, "muted print-hint");
    const actions = el("div", undefined, "footer tools print-actions");
    const printBtn = button("Drucken / PDF", () => current && printNode(current, options.orientation, options.compact), "primary");
    printBtn.id = "printNow";
    actions.append(button("Schließen", () => d.close()), printBtn);
    let current = null;
    function draw() {
      try {
        const doc = spec.build({ ...values }, options);
        current = doc.root;
        paper.replaceChildren(current);
        paper.classList.toggle("landscape", options.orientation === "landscape");
        paper.classList.toggle("pd-compact", options.compact);
        status.textContent = "PDF: im Druckdialog Teilen → „In Dateien sichern“ (iPhone) bzw. „Als PDF speichern“ (Computer). Seitenumbrüche entstehen erst beim Drucken.";
        printBtn.disabled = false;
        describe();
      } catch (e) {
        current = null;
        printBtn.disabled = true;
        paper.replaceChildren(el("p", "Vorschau nicht möglich: " + e.message, "late"));
      }
    }
    d.append(bar, settings, actions, status, paper);
    d.addEventListener("close", () => {
      if (!document.getElementById("printPreview") || document.getElementById("printPreview") === d) cleanup();
      d.remove();
    }, { once: true });
    document.body.append(d);
    draw();
    d.showModal();
    return d;
  }

  function open(key, initial = {}) {
    const r = reports[key];
    if (!r) throw Error("Unbekannter Bericht: " + key);
    return preview({ title: r.title, params: r.params(), orientation: r.orientation, build: (p, o) => r.build.call(r, p, o) }, initial);
  }
  function record(kind, r) {
    return preview({ title: r.title, record: true, photos: !!r.photos?.length, orientation: "portrait", build: (_, o) => recordDoc(kind, r, o) });
  }
  function result(title, sections) {
    return preview({ title, signatures: false, build: () => resultDoc(title, sections) });
  }
  function checklistRun(t, run) {
    return preview({ title: "Checkliste " + t.title, build: () => checklistDoc(t, run) });
  }

  /* ---------- Druckcenter view ---------- */
  function render(panel, head) {
    head.textContent = "Druckcenter";
    panel.classList.add("print-center");
    panel.prepend(button(back === "work" ? "‹ Werkzeuge" : "‹ Organisation", () => {
      if (back === "work") {
        workHomeMode = "tools";
        workTab = "home";
        setView("work");
      } else setView("menu");
    }, "back-link"));
    panel.append(el("p", "Berichte, Listen und Formulare als Ausdruck oder PDF. Auswahl in der Vorschau anpassen. Einzelne Einträge über „Weitere Aktionen → Drucken“ im Eintrag.", "muted"));
    const groups = new Map();
    for (const [k, r] of Object.entries(reports)) {
      if (!groups.has(r.group)) groups.set(r.group, []);
      groups.get(r.group).push([k, r]);
    }
    for (const [g, list] of groups) {
      panel.append(el("h3", g, "print-group"));
      const tiles = el("div", undefined, "menu-tiles");
      for (const [k, r] of list) {
        const t = button("", () => open(k), "menu-tile print-tile " + ({ Organisation: "cyan", Schichtbetrieb: "violet" }[g] || "green"));
        t.dataset.report = k;
        t.append(el("span", "⎙", "tile-icon"), el("strong", r.title), el("small", r.sub));
        tiles.append(t);
      }
      panel.append(tiles);
    }
  }
  function show(from = "menu") {
    back = from;
    setView("print");
  }

  return { open, record, result, checklistRun, render, show, reports, printNode, Doc, checklistTemplates };
})();

/* Shared by tools and print: checklist items are stored one per line. */
function checklistItems(r) {
  return String(r?.items || "")
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 60);
}
