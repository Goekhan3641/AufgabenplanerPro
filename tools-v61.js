/* V6.1: Werkzeuge für die Arbeit. Rechner arbeiten lokal und speichern nichts,
   außer der Benutzer übernimmt ein Ergebnis ausdrücklich in einen Eintrag
   (OEE-Schichtdaten, Störung, Schichtbuch). */
"use strict";
const Tools = (() => {
  const state = { planned: null, run: null, lastRun: null };
  const el = (tag, text, cls) => node(tag, text, cls);
  const n = (v, d = 2) =>
    v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toLocaleString("de-DE", { maximumFractionDigits: d });
  const sig = (v) => (Number.isFinite(v) ? v.toLocaleString("de-DE", { maximumSignificantDigits: 6 }) : "–");
  const pctN = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toLocaleString("de-DE", { maximumFractionDigits: d }) + " %" : "–");

  function card(panel, title, intro = "") {
    const c = el("section", undefined, "tool-card");
    c.append(el("h3", title));
    if (intro) c.append(el("p", intro, "muted"));
    panel.append(c);
    return c;
  }
  // fields: [key, label, kind('number'|'integer'|'time'|'datetime-local'|'select'|'text'|'area'), extra]
  function form(host, defs, values = {}, prefix = "tool-") {
    const grid = el("div", undefined, "formgrid"),
      f = {};
    for (const [k, label, kind = "number", extra = {}] of defs) {
      let c;
      if (kind === "number" || kind === "integer") c = numInput(values[k] ?? "", kind === "integer");
      else if (kind === "select") {
        c = el("select");
        for (const [v, l] of extra.options) c.append(new Option(l, v));
        if (values[k] != null) c.value = values[k];
      } else if (kind === "area") c = makeArea(values[k] ?? "", extra.max || 5000);
      else c = makeInput(kind, values[k] ?? "", extra.max || 80);
      if (extra.placeholder) c.placeholder = extra.placeholder;
      c.dataset.label = label;
      c.id = prefix + k;
      f[k] = c;
      const w = hubField(label, c);
      if (extra.wide || kind === "area") w.classList.add("wide");
      grid.append(w);
    }
    host.append(grid);
    return f;
  }
  const read = (c) => (c.dataset.num ? readNum(c, c.dataset.label) : c.value.trim());
  function readAll(f) {
    return Object.fromEntries(Object.entries(f).map(([k, c]) => [k, read(c)]));
  }
  function result(host) {
    const r = el("div", undefined, "tool-result");
    r.setAttribute("aria-live", "polite");
    host.append(r);
    return r;
  }
  const msg = (host, text, warn = false) => host.append(el("p", text, "tool-msg" + (warn ? " warn" : "")));
  function actions(host, list) {
    const a = el("div", undefined, "tool-actions");
    for (const [label, fn, cls] of list) a.append(button(label, fn, cls));
    host.append(a);
    return a;
  }
  function live(f, calc) {
    const run = PlannerPerf.debounce(calc, 120);
    for (const c of Object.values(f)) {
      c.addEventListener("input", run);
      c.addEventListener("change", calc);
    }
    calc();
  }
  const metrics = (host, list) => prodMetrics(host, list);
  function table(host, head, rows, sourceIndex = -1) {
    const t = el("table", undefined, "tool-table"),
      tr = el("tr");
    for (const h of head) tr.append(el("th", h));
    const th = el("thead");
    th.append(tr);
    const tb = el("tbody");
    rows.forEach((r, i) => {
      const row = el("tr");
      if (i === sourceIndex) row.className = "is-source";
      for (const c of r) row.append(el("td", c));
      tb.append(row);
    });
    t.append(th, tb);
    host.append(t);
    return t;
  }
  // Acklam approximation of the inverse standard normal distribution.
  function invNorm(p) {
    if (!(p > 0 && p < 1)) return NaN;
    const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239],
      b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1],
      c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
      d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425;
    let q, r;
    if (p < pl) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (p > 1 - pl) {
      q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    q = p - 0.5;
    r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  // Standard normal CDF via the Numerical-Recipes erfc approximation (relative error < 1.2e-7).
  function normCdf(x) {
    if (!Number.isFinite(x)) return x > 0 ? 1 : 0;
    const z = Math.abs(x) / Math.SQRT2,
      t = 1 / (1 + 0.5 * z);
    const y = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? 1 - y / 2 : y / 2;
  }
  function parseSamples(text) {
    const rows = String(text || "").split(/[\r\n;]+/).map((x) => x.trim()).filter(Boolean);
    if (rows.length > 500) throw Error("Maximal 500 Einzelwerte.");
    return rows.map((v, i) => {
      if (!/^-?\d+(?:[.,]\d+)?$/.test(v)) throw Error("Ungültiger Messwert in Zeile " + (i + 1) + ": " + v);
      return Number(v.replace(",", "."));
    });
  }
  function hhmm(min) {
    if (!Number.isFinite(min)) return "–";
    const s = min < 0 ? "-" : "",
      m = Math.round(Math.abs(min));
    return `${s}${Math.floor(m / 60)}:${pad(m % 60)} h`;
  }
  const timeMin = (t) => (validTime(t) ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);
  function localDateTime(d) {
    return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const lineSelect = (all = true) => [...(all ? [["", "Alle Anlagen"]] : [["", "Ohne Anlage"]]), ...prodLines().map((x) => [x, x])];

  /* ---------------- OEE ---------------- */
  function oeeTool(panel) {
    const c = card(panel, "OEE berechnen", "Schichtwerte eingeben. Berechnung wie im OEE-Modul (gewichtet nach idealer Zykluszeit). Es wird nichts gespeichert.");
    const f = form(c, [
      ["planned", "Geplante Produktionszeit (min, ohne Pausen)"],
      ["down", "Stillstand inkl. Rüsten (min)"],
      ["cycle", "Ideale Zykluszeit (s/Stück)"],
      ["total", "Gesamtstückzahl", "integer"],
      ["reject", "N.I.O.-Stückzahl", "integer"],
      ["line", "Anlage (für Übernahme)", "select", { options: lineSelect(false) }],
    ], { planned: state.planned ?? "" });
    const out = result(c);
    let last = null;
    function calc() {
      out.replaceChildren();
      last = null;
      let v;
      try {
        v = readAll(f);
      } catch (e) {
        return msg(out, e.message, true);
      }
      if (["planned", "down", "cycle", "total", "reject"].some((k) => v[k] === null)) return msg(out, "Alle fünf Werte eingeben (Stillstand und N.I.O. auch 0).");
      let o;
      try {
        o = oeeValues(v);
      } catch (e) {
        return msg(out, e.message, true);
      }
      last = { v, o };
      metrics(out, [["OEE", pct(o.o)], ["Verfügbarkeit", pct(o.a)], ["Leistung", pct(o.p)], ["Qualität", pct(o.q)]]);
      const losses = [
        ["Stillstand", o.planned - o.run],
        ["Leistungsverlust", o.run - o.ideal],
        ["Qualitätsverlust", o.ideal - o.goodIdeal],
        ["Wertschöpfende Zeit", o.goodIdeal],
      ];
      const chart = el("div", undefined, "prod-chart");
      chart.append(el("h3", "Zeitverteilung der Planzeit"));
      for (const [l, m] of losses) chart.append(prodBar(l, m / o.planned, n(m, 1) + " min"));
      out.append(chart);
      const maxPieces = Math.floor((o.run * 60) / v.cycle + 1e-9);
      msg(out, `Gutteile: ${n(v.total - v.reject, 0)} Stk · theoretisch möglich in der Laufzeit: ${n(maxPieces, 0)} Stk · in der Planzeit: ${n(Math.floor((o.planned * 60) / v.cycle + 1e-9), 0)} Stk.`);
    }
    live(f, calc);
    actions(c, [
      ["Als OEE-Schichtdaten erfassen", () => {
        if (!last) return toast("Zuerst gültige Werte eingeben.");
        const { v } = last;
        openProductionEditor("oee", null, null, null, { title: ("OEE " + (v.line || "")).trim(), line: v.line, shift: shiftFor(todayKey()), planned: v.planned, down: v.down, cycle: v.cycle, total: v.total, reject: v.reject });
      }, "primary"],
      ["Ergebnis drucken", () => {
        if (!last) return toast("Zuerst gültige Werte eingeben.");
        const { v, o } = last;
        PrintCenter.result("OEE-Berechnung", [
          { title: "Eingaben", kv: [["Planzeit", n(v.planned) + " min"], ["Stillstand", n(v.down) + " min"], ["Ideale Zykluszeit", n(v.cycle, 3) + " s"], ["Gesamt", n(v.total, 0) + " Stk"], ["N.I.O.", n(v.reject, 0) + " Stk"], ["Anlage", v.line || "–"]] },
          { title: "Ergebnis", metrics: [["OEE", pct(o.o)], ["Verfügbarkeit", pct(o.a)], ["Leistung", pct(o.p)], ["Qualität", pct(o.q)]] },
          { title: "Zeitverteilung", table: { head: ["Anteil", "Minuten", "% der Planzeit"], rows: [["Stillstand", n(o.planned - o.run, 1), pctN((o.planned - o.run) / o.planned)], ["Leistungsverlust", n(o.run - o.ideal, 1), pctN((o.run - o.ideal) / o.planned)], ["Qualitätsverlust", n(o.ideal - o.goodIdeal, 1), pctN((o.ideal - o.goodIdeal) / o.planned)], ["Wertschöpfend", n(o.goodIdeal, 1), pctN(o.goodIdeal / o.planned)]] } },
        ]);
      }],
    ]);
  }

  /* ---------------- Takt & Auftrag ---------------- */
  function taktTool(panel) {
    const a = card(panel, "Kundentakt", "Verfügbare Arbeitszeit geteilt durch Bedarf. Optional mit Zykluszeit für die Auslastung.");
    const fa = form(a, [["avail", "Verfügbare Zeit (min)"], ["demand", "Bedarf (Stück)", "integer"], ["cycle", "Zykluszeit (s/Stück, optional)"]]);
    const ra = result(a);
    live(fa, () => {
      ra.replaceChildren();
      let v;
      try { v = readAll(fa); } catch (e) { return msg(ra, e.message, true); }
      if (!(v.avail > 0) || !(v.demand > 0)) return msg(ra, "Verfügbare Zeit und Bedarf größer 0 eingeben.");
      const takt = (v.avail * 60) / v.demand;
      metrics(ra, [["Kundentakt", n(takt, 2) + " s/Stk"], ["Stück je Stunde im Takt", n(3600 / takt, 1)], ...(v.cycle > 0 ? [["Auslastung (Zyklus/Takt)", pctN(v.cycle / takt)]] : [])]);
      if (v.cycle > 0 && v.cycle > takt) msg(ra, `Zykluszeit liegt ${n(v.cycle - takt, 2)} s über dem Takt – Bedarf in der Zeit nicht erreichbar.`, true);
    });

    const b = card(panel, "Auftragsende prognostizieren", "Reststückzahl × Zykluszeit ÷ Leistungsgrad. Pausen und geplante Unterbrechungen zusätzlich eintragen.");
    const fb = form(b, [
      ["rest", "Reststückzahl", "integer"],
      ["cycle", "Zykluszeit (s/Stück)"],
      ["eff", "Leistungsgrad / OEE in % (leer = 100 %)", "number", { placeholder: "z. B. Ø OEE der Anlage" }],
      ["breaks", "Pausen / Unterbrechungen (min)"],
      ["start", "Start", "datetime-local"],
      ["line", "Anlage für Ø OEE (30 Tage)", "select", { options: lineSelect(false) }],
    ], { start: localDateTime(new Date()) }, "order-");
    const rb = result(b);
    let lastB = null;
    function calcB() {
      rb.replaceChildren();
      lastB = null;
      let v;
      try { v = readAll(fb); } catch (e) { return msg(rb, e.message, true); }
      if (!(v.rest >= 0) || !(v.cycle > 0)) return msg(rb, "Reststückzahl und Zykluszeit eingeben.");
      const eff = v.eff == null ? 1 : v.eff / 100;
      if (!(eff > 0 && eff <= 1.5)) return msg(rb, "Leistungsgrad zwischen 1 und 150 % eingeben.", true);
      const minutes = (v.rest * v.cycle) / eff / 60 + (v.breaks || 0);
      const start = v.start ? new Date(v.start) : new Date();
      if (Number.isNaN(start.getTime())) return msg(rb, "Startzeit prüfen.", true);
      const end = new Date(start.getTime() + minutes * 60000);
      lastB = { v, minutes, start, end, eff };
      metrics(rb, [["Benötigte Zeit", hhmm(minutes)], ["Voraussichtliches Ende", end.toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })], ["Ausbringung je Stunde", n((3600 / v.cycle) * eff, 1) + " Stk"]]);
      if (v.eff == null) msg(rb, "Ohne Leistungsgrad wird mit 100 % gerechnet – Ergebnis ist der frühestmögliche Zeitpunkt.");
    }
    live(fb, calcB);
    actions(b, [
      ["Ø OEE der Anlage übernehmen", () => {
        const line = fb.line.value;
        if (!line) return toast("Anlage auswählen.");
        const s = Cockpit.lineStats(30).find((x) => x.line === line);
        if (!s || s.oee == null) return toast("Keine OEE-Schichtdaten der letzten 30 Tage für " + line + ".");
        fb.eff.value = String(Math.round(s.oee * 1000) / 10).replace(".", ",");
        calcB();
        toast(`Ø OEE ${line}: ${pct(s.oee)} aus ${s.n} Schichten übernommen.`);
      }],
      ["Ergebnis drucken", () => {
        if (!lastB) return toast("Zuerst gültige Werte eingeben.");
        const { v, minutes, start, end, eff } = lastB;
        PrintCenter.result("Auftragsprognose", [
          { title: "Eingaben", kv: [["Reststückzahl", n(v.rest, 0)], ["Zykluszeit", n(v.cycle, 3) + " s"], ["Leistungsgrad", pctN(eff)], ["Unterbrechungen", n(v.breaks || 0) + " min"], ["Start", start.toLocaleString("de-DE")], ["Anlage", v.line || "–"]] },
          { title: "Ergebnis", metrics: [["Benötigte Zeit", hhmm(minutes)], ["Voraussichtliches Ende", end.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })]] },
        ]);
      }],
    ]);
  }

  /* ---------------- Schicht- & Stillstandszeit ---------------- */
  function shiftTimeTool(panel) {
    const a = card(panel, "Schichtzeit / Planzeit", "Nettozeit = Schichtdauer − Pausen − geplante Stillstände. Ende vor Beginn gilt als Nachtschicht über Mitternacht.");
    const fa = form(a, [["from", "Beginn", "time"], ["to", "Ende", "time"], ["breaks", "Pausen (min)"], ["planned", "Geplante Stillstände, z. B. Meeting (min)"]]);
    const ra = result(a);
    let net = null;
    live(fa, () => {
      ra.replaceChildren();
      net = null;
      let v;
      try { v = readAll(fa); } catch (e) { return msg(ra, e.message, true); }
      const s = timeMin(v.from),
        e = timeMin(v.to);
      if (s === null || e === null) return msg(ra, "Beginn und Ende eingeben.");
      const gross = e > s ? e - s : e + 1440 - s;
      net = gross - (v.breaks || 0) - (v.planned || 0);
      if (net <= 0) return msg(ra, "Pausen und Stillstände sind länger als die Schicht.", true);
      metrics(ra, [["Schichtdauer", hhmm(gross)], ["Netto-Planzeit", n(net, 1) + " min"], ["Industriestunden", n(net / 60, 2) + " h"]]);
    });
    actions(a, [["Als Planzeit in den OEE-Rechner", () => {
      if (!net) return toast("Zuerst Beginn und Ende eingeben.");
      state.planned = Math.round(net * 100) / 100;
      openWorkTab("tool:oee");
    }, "primary"]]);

    const b = card(panel, "Stillstandsdauer", "Beginn und Ende einer Störung. Ergebnis kann direkt als Störung mit Dauer erfasst werden.");
    const now = new Date();
    const fb = form(b, [["start", "Beginn", "datetime-local"], ["end", "Ende", "datetime-local"]], { end: localDateTime(now) }, "stop-");
    const rb = result(b);
    let dur = null;
    live(fb, () => {
      rb.replaceChildren();
      dur = null;
      const s = new Date(fb.start.value),
        e = new Date(fb.end.value);
      if (!fb.start.value || !fb.end.value || Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return msg(rb, "Beginn und Ende eingeben.");
      if (e <= s) return msg(rb, "Ende muss nach dem Beginn liegen.", true);
      const m = Math.round((e - s) / 60000);
      dur = { m, s };
      metrics(rb, [["Dauer", m + " min"], ["Stunden : Minuten", hhmm(m)], ["Industriestunden", n(m / 60, 2) + " h"]]);
      if (m > 10080) msg(rb, "Mehr als 7 Tage: im Störungseintrag sind höchstens 10 080 min möglich.", true);
    });
    actions(b, [["Störung mit dieser Dauer erfassen", () => {
      if (!dur) return toast("Zuerst Beginn und Ende eingeben.");
      if (dur.m > 10080) return toast("Dauer zu lang für einen Störungseintrag.");
      const k = dayKey(dur.s);
      openWorkEditor("fault", null, { date: k, time: `${pad(dur.s.getHours())}:${pad(dur.s.getMinutes())}`, minutes: dur.m, shift: shiftFor(k), status: "open" });
    }, "primary"]]);

    const c = card(panel, "Zeit umrechnen", "Minuten ⇄ Stunden:Minuten ⇄ Industriestunden (Dezimal).");
    const fc = form(c, [["min", "Minuten"], ["hm", "Stunden:Minuten", "text", { placeholder: "z. B. 7:45" }], ["dec", "Industriestunden (dezimal)"]], {}, "conv-");
    const set = (src) => {
      let m = null;
      try {
        if (src === "min") m = readNum(fc.min, "Minuten");
        if (src === "dec") { const d = readNum(fc.dec, "Industriestunden"); m = d == null ? null : d * 60; }
        if (src === "hm") { const x = /^(\d{1,4}):([0-5]\d)$/.exec(fc.hm.value.trim()); m = x ? +x[1] * 60 + +x[2] : null; }
      } catch (e) { return; }
      if (m == null) return;
      if (src !== "min") fc.min.value = String(Math.round(m * 100) / 100).replace(".", ",");
      if (src !== "hm") fc.hm.value = `${Math.floor(m / 60)}:${pad(Math.round(m % 60) % 60)}`;
      if (src !== "dec") fc.dec.value = String(Math.round((m / 60) * 1000) / 1000).replace(".", ",");
    };
    for (const k of ["min", "hm", "dec"]) fc[k].addEventListener("input", () => set(k));
  }

  /* ---------------- Qualität ---------------- */
  function qualityTool(panel) {
    const a = card(panel, "Ausschuss, PPM und First Pass Yield");
    const fa = form(a, [["total", "Geprüfte Teile gesamt", "integer"], ["nok", "N.I.O. / Ausschuss", "integer"], ["rework", "Nacharbeit (optional)", "integer"]]);
    const ra = result(a);
    let la = null;
    live(fa, () => {
      ra.replaceChildren();
      la = null;
      let v;
      try { v = readAll(fa); } catch (e) { return msg(ra, e.message, true); }
      if (!(v.total > 0) || v.nok === null) return msg(ra, "Gesamtzahl (> 0) und N.I.O. eingeben.");
      const rw = v.rework || 0;
      if (v.nok + rw > v.total) return msg(ra, "N.I.O. und Nacharbeit dürfen zusammen nicht größer als die Gesamtzahl sein.", true);
      la = { v, rw };
      metrics(ra, [["Ausschussquote", pctN(v.nok / v.total, 2)], ["PPM (N.I.O.)", n((v.nok / v.total) * 1e6, 0)], ["Gutteile", n(v.total - v.nok, 0)], ["First Pass Yield", pctN((v.total - v.nok - rw) / v.total, 2)], ...(rw ? [["Nacharbeitsquote", pctN(rw / v.total, 2)]] : [])]);
    });
    actions(a, [["Ergebnis drucken", () => {
      if (!la) return toast("Zuerst gültige Werte eingeben.");
      const { v, rw } = la;
      PrintCenter.result("Qualitätskennzahlen", [{ title: "Eingaben", kv: [["Gesamt", n(v.total, 0)], ["N.I.O.", n(v.nok, 0)], ["Nacharbeit", n(rw, 0)]] }, { title: "Ergebnis", metrics: [["Ausschussquote", pctN(v.nok / v.total, 2)], ["PPM", n((v.nok / v.total) * 1e6, 0)], ["First Pass Yield", pctN((v.total - v.nok - rw) / v.total, 2)], ["Gutteile", n(v.total - v.nok, 0)]] }]);
    }]]);

    const b = card(panel, "DPMO und Sigma-Niveau", "Fehler je Million Fehlermöglichkeiten. Sigma-Niveau nach üblicher Konvention mit 1,5 σ Verschiebung (Kurzzeit).");
    const fb = form(b, [["defects", "Gefundene Fehler", "integer"], ["units", "Geprüfte Einheiten", "integer"], ["opp", "Fehlermöglichkeiten je Einheit", "integer"]], {}, "dpmo-");
    const rb = result(b);
    live(fb, () => {
      rb.replaceChildren();
      let v;
      try { v = readAll(fb); } catch (e) { return msg(rb, e.message, true); }
      if (v.defects === null || !(v.units > 0) || !(v.opp > 0)) return msg(rb, "Fehler, Einheiten (> 0) und Fehlermöglichkeiten (> 0) eingeben.");
      const dpmo = (v.defects / (v.units * v.opp)) * 1e6;
      if (dpmo > 1e6) return msg(rb, "Mehr Fehler als Fehlermöglichkeiten – Eingaben prüfen.", true);
      const yieldV = 1 - dpmo / 1e6,
        sigma = yieldV >= 1 ? null : yieldV <= 0 ? null : invNorm(yieldV) + 1.5;
      metrics(rb, [["DPU (Fehler je Einheit)", n(v.defects / v.units, 4)], ["DPMO", n(dpmo, 0)], ["Ausbeute", pctN(yieldV, 4)], ["Sigma-Niveau", sigma == null ? (yieldV >= 1 ? "> 6 (keine Fehler)" : "–") : n(sigma, 2)]]);
    });
  }

  /* ---------------- Prozessfähigkeit ---------------- */
  function capabilityTool(panel) {
    const spc = productionRecords.filter((r) => r.kind === "spc").sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated);
    const c = card(panel, "Prozessfähigkeit Cp / Cpk / Pp / Ppk", "Werte aus einer gespeicherten SPC-Messreihe übernehmen oder manuell eingeben (ein Wert je Zeile, Dezimalkomma möglich). Änderungen hier werden nicht gespeichert.");
    const f = form(c, [
      ["source", "Datenquelle", "select", { options: [["", "Manuelle Eingabe"], ...spc.map((r) => [r.id, `${fmt(r.date)} · ${r.title} · ${r.parameter}`])], wide: true }],
      ["values", "Einzelwerte", "area"],
      ["lsl", "Untere Spezifikationsgrenze (UG)"],
      ["usl", "Obere Spezifikationsgrenze (OG)"],
      ["unit", "Einheit", "text", { max: 40 }],
    ]);
    f.values.rows = 6;
    f.source.onchange = () => {
      const r = spc.find((x) => x.id === f.source.value);
      if (r) {
        f.values.value = r.samples;
        f.lsl.value = r.lsl == null ? "" : String(r.lsl).replace(".", ",");
        f.usl.value = r.usl == null ? "" : String(r.usl).replace(".", ",");
        f.unit.value = r.unit;
      }
      calc();
    };
    const out = result(c);
    let last = null;
    function calc() {
      out.replaceChildren();
      last = null;
      let v, x;
      try {
        v = readAll(f);
        x = parseSamples(v.values);
      } catch (e) {
        return msg(out, e.message, true);
      }
      if (x.length < 2) return msg(out, "Mindestens zwei Einzelwerte eingeben.");
      if (v.lsl != null && v.usl != null && v.lsl >= v.usl) return msg(out, "UG muss kleiner als OG sein.", true);
      const nn = x.length,
        mean = x.reduce((a, b) => a + b, 0) / nn,
        s = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (nn - 1)),
        mr = x.slice(1).map((y, i) => Math.abs(y - x[i])),
        sw = mr.reduce((a, b) => a + b, 0) / mr.length / 1.128;
      const idx = (sig) => {
        if (!(sig > 0)) return { cp: null, cpk: null };
        const up = v.usl != null ? (v.usl - mean) / (3 * sig) : null,
          lo = v.lsl != null ? (mean - v.lsl) / (3 * sig) : null;
        return { cp: up != null && lo != null ? (v.usl - v.lsl) / (6 * sig) : null, cpk: up != null && lo != null ? Math.min(up, lo) : up ?? lo, up, lo };
      };
      const within = idx(sw),
        overall = idx(s);
      const outside = x.filter((y) => (v.lsl != null && y < v.lsl) || (v.usl != null && y > v.usl)).length;
      const expPpm = s > 0 && (v.lsl != null || v.usl != null) ? ((v.lsl != null ? normCdf((v.lsl - mean) / s) : 0) + (v.usl != null ? 1 - normCdf((v.usl - mean) / s) : 0)) * 1e6 : null;
      last = { v, x, nn, mean, s, sw, within, overall, outside, expPpm };
      const u = v.unit ? " " + v.unit : "";
      metrics(out, [
        [v.lsl != null && v.usl != null ? "Cpk (innerhalb)" : v.usl != null ? "Cpu (innerhalb)" : v.lsl != null ? "Cpl (innerhalb)" : "Cpk", n(within.cpk, 2)],
        ["Cp (innerhalb)", n(within.cp, 2)],
        ["Ppk (gesamt)", n(overall.cpk, 2)],
        ["Pp (gesamt)", n(overall.cp, 2)],
      ]);
      table(out, ["Kennwert", "Wert"], [
        ["Stichprobe n", String(nn)],
        ["Mittelwert", sig(mean) + u],
        ["σ innerhalb (MR̄ / 1,128)", sig(sw) + u],
        ["σ gesamt (s)", sig(s) + u],
        ["Minimum / Maximum", sig(Math.min(...x)) + " / " + sig(Math.max(...x)) + u],
        ["Außerhalb Spezifikation (beobachtet)", v.lsl == null && v.usl == null ? "Keine Grenzen" : `${outside} von ${nn}`],
        ["Erwartet außerhalb (Normalverteilung, σ gesamt)", expPpm == null ? "–" : n(expPpm, 0) + " ppm"],
      ]);
      out.append(histogram(x, v.lsl, v.usl, mean));
      if (v.lsl == null && v.usl == null) msg(out, "Ohne Spezifikationsgrenzen sind keine Fähigkeitsindizes berechenbar.", true);
      if (nn < 25) msg(out, `Kleine Stichprobe (n = ${nn}): Kennzahlen sind unsicher. Üblich sind mindestens 25–50 Werte aus einem stabilen Prozess.`, true);
      if (!(sw > 0)) msg(out, "Keine Streuung zwischen aufeinanderfolgenden Werten – Indizes nicht berechenbar.", true);
      msg(out, "Annahme: stabiler, annähernd normalverteilter Prozess (keine Prüfung auf Normalverteilung). Mindestanforderung, z. B. 1,33, nach Kunden- oder Werksvorgabe. Keine automatische Prozessfreigabe.");
    }
    live(f, calc);
    actions(c, [["Ergebnis drucken", () => {
      if (!last) return toast("Zuerst gültige Messwerte eingeben.");
      const { v, nn, mean, s, sw, within, overall, outside, expPpm, x } = last;
      const src = spc.find((r) => r.id === v.source);
      PrintCenter.result("Prozessfähigkeit", [
        { title: "Datenbasis", kv: [["Quelle", src ? `${src.title} (${fmt(src.date)})` : "Manuelle Eingabe"], ["Merkmal", src?.parameter || "–"], ["Anlage", src ? [src.line, src.station].filter(Boolean).join(" · ") : "–"], ["Einheit", v.unit || "–"], ["UG", valText(v.lsl)], ["OG", valText(v.usl)]] },
        { title: "Indizes", metrics: [["Cpk (innerhalb)", n(within.cpk, 2)], ["Cp (innerhalb)", n(within.cp, 2)], ["Ppk (gesamt)", n(overall.cpk, 2)], ["Pp (gesamt)", n(overall.cp, 2)]] },
        { title: "Statistik", table: { head: ["Kennwert", "Wert"], rows: [["n", String(nn)], ["Mittelwert", sig(mean)], ["σ innerhalb", sig(sw)], ["σ gesamt", sig(s)], ["Min / Max", sig(Math.min(...x)) + " / " + sig(Math.max(...x))], ["Außerhalb (beobachtet)", `${outside} / ${nn}`], ["Erwartet außerhalb", expPpm == null ? "–" : n(expPpm, 0) + " ppm"]] } },
        { title: "Histogramm", svg: histogram(x, v.lsl, v.usl, mean), note: "Annahme stabiler, normalverteilter Prozess; keine Normalverteilungsprüfung. Bewertung nach Kunden-/Werksvorgabe." },
      ]);
    }]]);
  }
  function histogram(x, lsl, usl, mean) {
    const ns = "http://www.w3.org/2000/svg",
      svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 320 150");
    svg.setAttribute("class", "tool-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Histogramm der Einzelwerte mit Spezifikationsgrenzen");
    const lo = Math.min(...x, ...(lsl != null ? [lsl] : [])),
      hi = Math.max(...x, ...(usl != null ? [usl] : []));
    const span = hi - lo || 1,
      min = lo - span * 0.05,
      max = hi + span * 0.05;
    const bins = Math.max(5, Math.min(20, Math.ceil(Math.sqrt(x.length)))),
      bw = (Math.max(...x) - Math.min(...x)) / bins || span / bins,
      start = Math.min(...x),
      counts = Array(bins).fill(0);
    for (const v of x) counts[Math.min(bins - 1, Math.floor((v - start) / bw))]++;
    const top = Math.max(...counts),
      X = (v) => 10 + ((v - min) / (max - min)) * 300,
      Y = (c) => 128 - (c / top) * 108;
    const add = (tag, attrs) => {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      svg.append(e);
      return e;
    };
    counts.forEach((cnt, i) => {
      if (!cnt) return;
      const a = X(start + i * bw),
        b = X(start + (i + 1) * bw);
      add("rect", { x: a + 0.5, y: Y(cnt), width: Math.max(1, b - a - 1), height: 128 - Y(cnt), fill: "#5aa9e6" });
    });
    add("line", { x1: 10, y1: 128, x2: 310, y2: 128, stroke: "#6b7f96", "stroke-width": 1 });
    add("line", { x1: X(mean), y1: 16, x2: X(mean), y2: 128, stroke: "#8a9bb0", "stroke-width": 1.2 });
    for (const [v, l] of [[lsl, "UG"], [usl, "OG"]]) {
      if (v == null) continue;
      add("line", { x1: X(v), y1: 12, x2: X(v), y2: 128, stroke: "#e2566a", "stroke-width": 1.4, "stroke-dasharray": "4 3" });
      add("text", { x: X(v), y: 10, "text-anchor": "middle", "font-size": 9, fill: "#e2566a" }).textContent = l;
    }
    add("text", { x: 10, y: 143, "font-size": 9, fill: "#6b7f96" }).textContent = sig(min);
    add("text", { x: 310, y: 143, "font-size": 9, fill: "#6b7f96", "text-anchor": "end" }).textContent = sig(max);
    add("text", { x: X(mean), y: 143, "font-size": 9, fill: "#6b7f96", "text-anchor": "middle" }).textContent = "x̄ " + sig(mean);
    return svg;
  }

  /* ---------------- MTBF / MTTR ---------------- */
  function mtbfTool(panel) {
    const c = card(panel, "MTBF / MTTR aus Störungsdaten", "Auswertung der erfassten Störungen. Betriebszeit aus OEE-Planzeiten oder manuell.");
    const f = form(c, [
      ["line", "Anlage", "select", { options: lineSelect(true) }],
      ["days", "Zeitraum", "select", { options: [["7", "7 Tage"], ["30", "30 Tage"], ["90", "90 Tage"], ["365", "365 Tage"]] }],
      ["source", "Betriebszeit", "select", { options: [["oee", "Aus OEE-Planzeiten (erfasste Schichten)"], ["manual", "Manuell in Stunden"]], wide: true }],
      ["hours", "Betriebsstunden (bei manuell)"],
    ], { line: productionFilter.line || "", days: "30" });
    const out = result(c);
    let last = null;
    function calc() {
      out.replaceChildren();
      last = null;
      let v;
      try { v = readAll(f); } catch (e) { return msg(out, e.message, true); }
      f.hours.closest(".field").hidden = v.source !== "manual";
      const end = todayKey(),
        start = plusDays(end, 1 - +v.days),
        inP = (r) => r.date >= start && r.date <= end && (!v.line || r.line === v.line);
      const faults = workRecords.filter((r) => r.kind === "fault" && inP(r)),
        known = faults.filter((r) => r.minutes !== null),
        down = known.reduce((a, r) => a + r.minutes, 0);
      const oee = productionRecords.filter((r) => r.kind === "oee" && inP(r)),
        op = v.source === "manual" ? (v.hours > 0 ? v.hours * 60 : null) : oee.reduce((a, r) => a + r.planned, 0) || null;
      if (op === null) return msg(out, v.source === "manual" ? "Betriebsstunden eingeben." : "Keine OEE-Planzeiten im Zeitraum – Betriebszeit manuell eingeben.", true);
      if (!faults.length) {
        metrics(out, [["Störungen", "0"], ["Betriebszeit", n(op / 60, 1) + " h"]]);
        return msg(out, "Keine Störungen im Zeitraum: MTBF nicht bestimmbar (größer als die Betriebszeit).");
      }
      const mttr = known.length ? down / known.length : null,
        mtbf = (op - down) / faults.length;
      last = { v, start, end, faults, known, down, op, mttr, mtbf };
      metrics(out, [
        ["MTBF", mtbf > 0 ? n(mtbf / 60, 2) + " h" : "–"],
        ["MTTR", mttr == null ? "–" : n(mttr, 1) + " min"],
        ["Technische Verfügbarkeit", mttr == null || !(mtbf > 0) ? "–" : pctN(mtbf / (mtbf + mttr))],
        ["Ausfallrate λ", n(faults.length / (op / 60), 4) + " /h"],
      ]);
      table(out, ["Basis", "Wert"], [
        ["Zeitraum", `${fmt(start)} – ${fmt(end)}`],
        ["Störungen gesamt", String(faults.length)],
        ["Davon mit Dauer", `${known.length} (${n(down, 0)} min)`],
        ["Betriebszeit", `${n(op / 60, 1)} h (${v.source === "manual" ? "manuell" : oee.length + " OEE-Schichten"})`],
      ]);
      if (down > op) msg(out, "Erfasste Stillstandszeit ist größer als die Betriebszeit – Daten oder Betriebszeit prüfen.", true);
      if (known.length < faults.length) msg(out, `${faults.length - known.length} Störung(en) ohne Dauer: zählen für MTBF, nicht für MTTR.`, true);
      if (v.source === "oee") msg(out, "Störungen außerhalb erfasster OEE-Schichten verfälschen das Ergebnis. Überlappende Meldungen sind nicht bereinigt.");
    }
    live(f, calc);
    actions(c, [["Ergebnis drucken", () => {
      if (!last) return toast("Keine auswertbaren Daten.");
      const { v, start, end, faults, known, down, op, mttr, mtbf } = last;
      PrintCenter.result("MTBF / MTTR", [
        { title: "Datenbasis", kv: [["Anlage", v.line || "Alle"], ["Zeitraum", `${fmt(start)} – ${fmt(end)}`], ["Störungen", String(faults.length)], ["Mit Dauer", `${known.length} (${n(down, 0)} min)`], ["Betriebszeit", n(op / 60, 1) + " h"], ["Quelle Betriebszeit", v.source === "manual" ? "Manuell" : "OEE-Planzeiten"]] },
        { title: "Ergebnis", metrics: [["MTBF", n(mtbf / 60, 2) + " h"], ["MTTR", mttr == null ? "–" : n(mttr, 1) + " min"], ["Techn. Verfügbarkeit", mttr == null ? "–" : pctN(mtbf / (mtbf + mttr))], ["Ausfallrate", n(faults.length / (op / 60), 4) + " /h"]] },
        { title: "Störungen", table: { head: ["Datum", "Anlage · Station", "Störung", "Min"], rows: faults.slice().sort((a, b) => a.date.localeCompare(b.date)).map((r) => [fmt(r.date), [r.line, r.station].filter(Boolean).join(" · "), r.title, r.minutes ?? "–"]) } },
      ]);
    }]]);
  }

  /* ---------------- Einheiten ---------------- */
  const unitSets = {
    pressure: ["Druck", [["bar", 1e5], ["mbar", 100], ["Pa", 1], ["kPa", 1e3], ["MPa", 1e6], ["N/mm²", 1e6], ["psi", 6894.757293168], ["atm", 101325], ["mmHg (Torr)", 133.322387415], ["mWS", 9806.65]]],
    torque: ["Drehmoment", [["Nm", 1], ["Ncm", 0.01], ["kNm", 1000], ["kp·m (kgf·m)", 9.80665], ["lbf·ft", 1.3558179483314], ["lbf·in", 0.1129848290276], ["ozf·in", 0.00706155181]]],
    force: ["Kraft", [["N", 1], ["daN", 10], ["kN", 1000], ["kp (kgf)", 9.80665], ["lbf", 4.4482216152605]]],
    length: ["Länge", [["µm", 1e-6], ["mm", 1e-3], ["cm", 1e-2], ["m", 1], ["inch", 0.0254], ["ft", 0.3048], ["mil (thou)", 2.54e-5]]],
    mass: ["Masse", [["g", 1e-3], ["kg", 1], ["t", 1000], ["lb", 0.45359237], ["oz", 0.028349523125]]],
    flow: ["Volumenstrom", [["l/min", 1 / 60000], ["l/h", 1 / 3600000], ["m³/h", 1 / 3600], ["m³/min", 1 / 60], ["gal/min (US)", 0.003785411784 / 60], ["cfm (ft³/min)", 0.028316846592 / 60]]],
    power: ["Leistung", [["W", 1], ["kW", 1000], ["PS", 735.49875], ["hp", 745.69987158227], ["BTU/h", 0.29307107]]],
    speed: ["Geschwindigkeit", [["mm/s", 1e-3], ["m/s", 1], ["m/min", 1 / 60], ["km/h", 1 / 3.6], ["ft/min", 0.00508]]],
    temperature: ["Temperatur", [["°C"], ["°F"], ["K"]]],
  };
  function toKelvin(v, u) {
    return u === "°C" ? v + 273.15 : u === "°F" ? ((v - 32) * 5) / 9 + 273.15 : v;
  }
  function fromKelvin(k, u) {
    return u === "°C" ? k - 273.15 : u === "°F" ? ((k - 273.15) * 9) / 5 + 32 : k;
  }
  function unitsTool(panel) {
    const c = card(panel, "Einheiten umrechnen", "Wert und Ausgangseinheit wählen – alle Einheiten der Kategorie werden angezeigt.");
    const f = form(c, [
      ["cat", "Kategorie", "select", { options: Object.entries(unitSets).map(([k, v]) => [k, v[0]]) }],
      ["value", "Wert"],
      ["unit", "Einheit", "select", { options: unitSets.pressure[1].map(([u]) => [u, u]) }],
    ], { cat: "pressure" });
    const out = result(c);
    f.cat.addEventListener("change", () => {
      f.unit.replaceChildren(...unitSets[f.cat.value][1].map(([u]) => new Option(u, u)));
    });
    live(f, () => {
      out.replaceChildren();
      let v;
      try { v = readNum(f.value, "Wert"); } catch (e) { return msg(out, e.message, true); }
      if (v === null) return msg(out, "Wert eingeben.");
      const [, units] = unitSets[f.cat.value];
      const rows = f.cat.value === "temperature"
        ? units.map(([u]) => [u, sig(fromKelvin(toKelvin(v, f.unit.value), u))])
        : units.map(([u, k]) => [u, sig((v * units.find((x) => x[0] === f.unit.value)[1]) / k)]);
      if (f.cat.value === "temperature" && toKelvin(v, f.unit.value) < 0) msg(out, "Unterhalb des absoluten Nullpunkts.", true);
      table(out, ["Einheit", "Wert"], rows, units.findIndex(([u]) => u === f.unit.value));
    });
  }

  /* ---------------- Elektro ---------------- */
  function electricTool(panel) {
    panel.append(el("p", "Arbeiten an elektrischen Anlagen nur durch Elektrofachkräfte und nach den betrieblichen Sicherheitsregeln. Rechenhilfe ersetzt keine Messung.", "tool-msg warn"));
    const a = card(panel, "Ohmsches Gesetz", "Genau zwei der drei Werte eingeben.");
    const fa = form(a, [["u", "Spannung U (V)"], ["i", "Strom I (A)"], ["r", "Widerstand R (Ω)"]], {}, "ohm-");
    const ra = result(a);
    live(fa, () => {
      ra.replaceChildren();
      let v;
      try { v = readAll(fa); } catch (e) { return msg(ra, e.message, true); }
      const given = ["u", "i", "r"].filter((k) => v[k] !== null);
      if (given.length !== 2) return msg(ra, "Genau zwei Werte eingeben, das Feld für das Ergebnis leer lassen.");
      let { u, i, r } = v;
      if (u === null) u = i * r;
      else if (i === null) { if (!r) return msg(ra, "R darf nicht 0 sein.", true); i = u / r; }
      else { if (!i) return msg(ra, "I darf nicht 0 sein.", true); r = u / i; }
      metrics(ra, [["U", sig(u) + " V"], ["I", sig(i) + " A"], ["R", sig(r) + " Ω"], ["P = U · I", sig(u * i) + " W"]]);
    });
    const b = card(panel, "Wirkleistung und Strom", "Drehstrom: P = √3 · U · I · cos φ (U = Leiterspannung). Wechselstrom: P = U · I · cos φ. Strom oder Leistung leer lassen.");
    const fb = form(b, [
      ["net", "Netz", "select", { options: [["3", "Drehstrom 3~"], ["1", "Wechselstrom 1~"]] }],
      ["u", "Spannung U (V)", "number", { placeholder: "z. B. 400" }],
      ["cos", "Leistungsfaktor cos φ", "number", { placeholder: "z. B. 0,85" }],
      ["i", "Strom I (A)"],
      ["p", "Wirkleistung P (kW)"],
    ], {}, "pw-");
    const rb = result(b);
    live(fb, () => {
      rb.replaceChildren();
      let v;
      try { v = readAll(fb); } catch (e) { return msg(rb, e.message, true); }
      if (!(v.u > 0) || !(v.cos > 0 && v.cos <= 1)) return msg(rb, "Spannung (> 0) und cos φ (0 bis 1) eingeben.");
      const k = v.net === "3" ? Math.sqrt(3) : 1;
      let { i, p } = v;
      if ((i === null) === (p === null)) return msg(rb, "Entweder Strom oder Leistung eingeben.");
      if (p === null) p = (k * v.u * i * v.cos) / 1000;
      else i = (p * 1000) / (k * v.u * v.cos);
      const s = (k * v.u * i) / 1000,
        q = Math.sqrt(Math.max(0, s * s - p * p));
      metrics(rb, [["Strom I", sig(i) + " A"], ["Wirkleistung P", sig(p) + " kW"], ["Scheinleistung S", sig(s) + " kVA"], ["Blindleistung Q", sig(q) + " kvar"]]);
    });
  }

  /* ---------------- Checklisten ---------------- */
  function checklistTool(panel) {
    if (state.run) return runChecklist(panel);
    if (state.lastRun) {
      const lr = state.lastRun,
        c = card(panel, "Prüfung gespeichert", `${lr.template.title} · ${fmt(lr.run.date)} · ${lr.run.summary}`);
      const nok = checklistItems(lr.template).map((x, i) => [x, i]).filter(([, i]) => lr.run.marks[i] === "nok");
      const list = [["Ergebnis drucken", () => PrintCenter.checklistRun(lr.template, lr.run), "primary"]];
      if (nok.length) list.push(["Maßnahme zu n.i.O.-Punkten", () => openWorkEditor("action", null, { title: "Checkliste " + lr.template.title + ": n.i.O.-Punkte", line: lr.template.line, station: lr.template.station, date: lr.run.date, action: nok.map(([x, i]) => "- " + x + (lr.run.notes[i] ? ": " + lr.run.notes[i] : "")).join("\n"), status: "open" })]);
      list.push(["Hinweis schließen", () => { state.lastRun = null; renderExtra(); }]);
      actions(c, list);
      for (const [x, i] of nok) {
        const b = button("Störung erfassen: " + x, () => openWorkEditor("fault", null, { title: x.slice(0, 180), line: lr.template.line, station: lr.template.station, date: lr.run.date, shift: lr.run.shift, description: `Checkliste ${lr.template.title}: n.i.O.${lr.run.notes[i] ? "\n" + lr.run.notes[i] : ""}`, status: "open" }));
        c.append(b);
      }
    }
    panel.append(el("p", "Vorlagen für wiederkehrende Kontrollen (z. B. Schichtbeginn, Anlagenstart, Sicherheitsrundgang). Durchgeführte Prüfungen werden als Schichtbucheintrag gespeichert; Vorlagen sind Teil der Datensicherung.", "muted"));
    actions(panel, [["+ Vorlage", () => openProductionEditor("checklist"), "primary"], ["Leeres Formular drucken", () => PrintCenter.open("checklist")]]);
    const list = PrintCenter.checklistTemplates();
    const host = el("div", undefined, "work-list");
    panel.append(host);
    host.append(el("p", list.length + (list.length === 1 ? " Vorlage" : " Vorlagen"), "muted"));
    if (!list.length) host.append(el("p", "Noch keine Vorlage. Mit „+ Vorlage“ Prüfpunkte anlegen (einer je Zeile). Es sind keine Beispielinhalte vorbelegt.", "empty"));
    for (const t of list) {
      const c = el("article", undefined, "work-card"),
        items = checklistItems(t);
      const runs = workRecords.filter((r) => r.kind === "shift" && r.title === "Checkliste: " + t.title).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
      c.append(
        el("small", [t.line, t.station].filter(Boolean).join(" · ") || "Ohne Anlagenzuordnung", "muted"),
        button(t.title, () => openProductionEditor("checklist", t), "task-title-link"),
        el("p", `${items.length} Prüfpunkte${runs.length ? " · zuletzt durchgeführt " + fmt(runs[0].date) : " · noch nicht durchgeführt"}`, "muted"),
      );
      const tools = el("div", undefined, "tools");
      tools.append(
        button("Durchführen", () => {
          state.run = { id: t.id, marks: {}, notes: {}, date: todayKey(), shift: shiftFor(todayKey()), inspector: "" };
          renderExtra();
        }, "primary"),
        button("Formular drucken", () => PrintCenter.checklistRun(t, null)),
        button("Bearbeiten", () => openProductionEditor("checklist", t)),
      );
      c.append(tools);
      host.append(c);
    }
  }
  function runChecklist(panel) {
    const run = state.run,
      t = productionRecords.find((r) => r.id === run.id && r.kind === "checklist");
    if (!t) {
      state.run = null;
      panel.append(el("p", "Vorlage nicht mehr vorhanden.", "empty"));
      return;
    }
    const items = checklistItems(t);
    panel.append(el("h3", "Prüfung: " + t.title), el("p", [t.line, t.station].filter(Boolean).join(" · "), "muted"));
    if (t.result) panel.append(el("p", t.result, "tool-msg"));
    const head = form(panel, [["date", "Datum", "date"], ["shift", "Schicht", "text", { max: 40 }], ["inspector", "Prüfer", "text", { max: 100 }]], run, "run-");
    for (const k of ["date", "shift", "inspector"]) head[k].addEventListener("input", () => (run[k] = head[k].value));
    const progress = el("div", undefined, "check-progress");
    progress.setAttribute("role", "status");
    const listHost = el("div", undefined, "checklist-run");
    panel.append(progress, listHost);
    const upd = () => {
      const done = items.filter((_, i) => run.marks[i]).length,
        nok = items.filter((_, i) => run.marks[i] === "nok").length;
      progress.textContent = `${done} / ${items.length} bewertet${nok ? ` · ${nok} n.i.O.` : ""}`;
    };
    items.forEach((text, i) => {
      const box = el("div", undefined, "check-item"),
        choice = el("div", undefined, "check-choice"),
        note = makeInput("text", run.notes[i] || "", 300);
      note.placeholder = "Bemerkung (bei n.i.O. empfohlen)";
      note.setAttribute("aria-label", "Bemerkung zu Punkt " + (i + 1));
      note.oninput = () => (run.notes[i] = note.value);
      const paint = () => {
        box.classList.toggle("ok", run.marks[i] === "ok");
        box.classList.toggle("nok", run.marks[i] === "nok");
        for (const b of choice.children) b.setAttribute("aria-pressed", String(b.dataset.v === run.marks[i]));
      };
      for (const [v, l] of [["ok", "i.O."], ["nok", "n.i.O."], ["na", "n.a."]]) {
        const b = button(l, () => {
          run.marks[i] = v;
          paint();
          upd();
        });
        b.dataset.v = v;
        b.setAttribute("aria-label", `${l}: ${text}`);
        choice.append(b);
      }
      box.append(el("p", `${i + 1}. ${text}`), choice, note);
      paint();
      listHost.append(box);
    });
    upd();
    const err = el("p", undefined, "work-error");
    err.setAttribute("role", "alert");
    panel.append(err);
    actions(panel, [
      ["Abbrechen", () => {
        if (Object.keys(run.marks).length && !confirm("Prüfung verwerfen? Eingaben gehen verloren.")) return;
        state.run = null;
        renderExtra();
      }],
      ["Prüfung speichern (Schichtbuch)", async () => {
        const open = items.map((x, i) => [x, i]).filter(([, i]) => !run.marks[i]);
        if (open.length) {
          err.textContent = `Noch ${open.length} Punkt(e) ohne Bewertung. Nicht zutreffende Punkte mit n.a. markieren.`;
          return;
        }
        if (!validDay(run.date)) {
          err.textContent = "Gültiges Datum eingeben.";
          return;
        }
        const nok = items.filter((_, i) => run.marks[i] === "nok").length,
          na = items.filter((_, i) => run.marks[i] === "na").length;
        run.summary = nok ? `${nok} n.i.O. von ${items.length}` : `Alle ${items.length - na} bewerteten Punkte i.O.${na ? ` (${na} n.a.)` : ""}`;
        const lines = items.map((x, i) => `${run.marks[i] === "ok" ? "✓" : run.marks[i] === "nok" ? "✗ n.i.O." : "– n.a."} ${x}${run.notes[i] ? " – " + run.notes[i].trim() : ""}`);
        const description = [`Ergebnis: ${run.summary}`, run.inspector ? "Prüfer: " + run.inspector.trim() : "", "", ...lines].filter((x, i) => x || i === 2).join("\n");
        const now = new Date();
        try {
          const r = cleanWork([{ id: uniqueId(), kind: "shift", title: ("Checkliste: " + t.title).slice(0, 180), date: run.date, time: run.date === todayKey() ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : "", shift: run.shift.trim(), line: t.line, station: t.station, description: description.slice(0, 5000), owner: run.inspector.trim().slice(0, 100), status: nok ? "open" : "done", created: Date.now(), updated: Date.now() }])[0];
          await commitWork([r, ...workRecords]);
          state.lastRun = { template: t, run: { ...run, marks: { ...run.marks }, notes: { ...run.notes } } };
          state.run = null;
          renderExtra();
          toast(nok ? "Prüfung gespeichert – n.i.O.-Punkte nachverfolgen." : "Prüfung gespeichert.");
        } catch (e) {
          err.textContent = "Nicht gespeichert: " + e.message;
        }
      }, "primary"],
    ]);
  }

  /* ---------------- registry & home ---------------- */
  const list = {
    oee: ["Rechner", "OEE-Rechner", "Verfügbarkeit, Leistung, Qualität, Verluste", "▥", "green", oeeTool],
    takt: ["Rechner", "Takt & Auftragsende", "Kundentakt, Prognose mit Ø OEE", "◷", "cyan", taktTool],
    shifttime: ["Rechner", "Schicht- & Stillstandszeit", "Planzeit, Störungsdauer, Industriezeit", "⏱", "violet", shiftTimeTool],
    quality: ["Rechner", "Qualität & PPM", "Ausschuss, PPM, FPY, DPMO, Sigma", "✓", "green", qualityTool],
    capability: ["Rechner", "Prozessfähigkeit", "Cp, Cpk, Pp, Ppk aus SPC-Messreihen", "∿", "cyan", capabilityTool],
    mtbf: ["Rechner", "MTBF / MTTR", "Aus erfassten Störungen und OEE", "⚠", "pink", mtbfTool],
    units: ["Technik", "Einheitenumrechner", "Druck, Drehmoment, Kraft, Temperatur …", "⇄", "cyan", unitsTool],
    electric: ["Technik", "Elektro-Rechner", "Ohmsches Gesetz, Leistung 1~ / 3~", "ϟ", "violet", electricTool],
    checklist: ["Arbeitsmittel", "Checklisten", "Vorlagen durchführen, ins Schichtbuch", "☑", "green", checklistTool],
  };
  const has = (k) => typeof k === "string" && k.startsWith("tool:") && Object.hasOwn(list, k.slice(5));
  function home(panel) {
    panel.append(el("p", "Rechner und Arbeitsmittel für den Schichtalltag. Ergebnisse werden nur gespeichert, wenn sie ausdrücklich übernommen werden.", "muted tool-intro"));
    const groups = new Map();
    for (const [k, v] of Object.entries(list)) {
      if (!groups.has(v[0])) groups.set(v[0], []);
      groups.get(v[0]).push([k, v]);
    }
    groups.get("Arbeitsmittel").push(
      ["print", [, "Druckcenter", "Berichte, Listen, Formulare, PDF", "⎙", "violet", () => PrintCenter.show("work")]],
      ["savings", [, "Nutzenrechner", "Zeit- und Kostenpotenzial", "€", "pink", () => openWorkTab("savings")]],
      ["voice", [, "Sprachsteuerung", "Befehle sprechen, korrigieren", "🎙", "cyan", () => VoiceControl.open()]],
    );
    for (const [g, items] of groups) {
      panel.append(el("h3", g, "tool-group"));
      const tiles = el("div", undefined, "menu-tiles");
      for (const [k, [, title, sub, icon, color, fn]] of items) {
        const t = button("", () => (["print", "savings", "voice"].includes(k) ? fn() : openWorkTab("tool:" + k)), "menu-tile " + color);
        t.dataset.tool = k;
        t.append(el("span", icon, "tile-icon"), el("strong", title), el("small", sub));
        tiles.append(t);
      }
      panel.append(tiles);
    }
  }
  function render(panel, head, key) {
    const k = key.slice(5),
      [, title, , , , fn] = list[k];
    head.textContent = title;
    panel.prepend(button("‹ Werkzeuge", () => {
      if (k === "checklist" && state.run && Object.keys(state.run.marks).length && !confirm("Laufende Prüfung verwerfen?")) return;
      if (k === "checklist") state.run = null;
      workHomeMode = "tools";
      openWorkTab("home");
    }, "back-link"));
    panel.classList.add("tool-panel");
    fn(panel);
  }
  return { has, home, render, state, invNorm, normCdf, parseSamples, unitSets };
})();
