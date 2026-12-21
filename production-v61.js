"use strict";
// Additive schema: all records participate in the original planner backup.
let productionRecords = [];
const productionKinds = {
  etvarchive: ["ETV-Meldung", "Meldung aus dem Störungsassistenten", "▤", "cyan"],
  errorcode: ["Fehlercode-Bibliothek", "Hersteller, Modell und geprüfte Referenzen", "#", "pink"],
  parameter: ["Prozessparameter & Grenzwerte", "Soll / Ist, Toleranzen und Revisionen", "≡", "cyan"],
  asset: ["Anlagenakte", "Technischer Lebenslauf je Anlage", "▤", "cyan"],
  report: ["Technischer Bericht", "7 / 30 Tage, Kennzahlen und Engpassindikatoren", "▥", "green"],
  globalsearch: ["Globale Suche", "Aufgaben, Notizen und technische Einträge", "⌕", "violet"],
  diagnosis: ["Technischer Diagnoseassistent", "Erfahrungswissen und Fehlerhistorie", "⌕", "cyan"],
  fmea: ["FMEA – Prozessrisiken", "Fehlerfolgen und Maßnahmen", "◇", "pink"],
  spc: ["SPC – Messreihen", "Einzelwerte und Regelgrenzen", "▥", "cyan"],
  eightd: ["8D-Report", "Strukturierte Problemlösung", "8D", "violet"],
  smed: ["SMED – Rüstzeit", "Interne und externe Tätigkeiten", "◷", "green"],
  kvp: ["KVP & PDCA", "Verbesserung und Wirksamkeit", "↗", "green"],
  analysis: ["Ursachenanalyse", "5-Why und 6M", "⌕", "violet"],
  experiment: ["Versuche & Änderungen", "Parameter und Freigabe", "⚗", "cyan"],
  knowledge: ["Anlagenwissen", "Geprüfte Lösungen und Standards", "▤", "cyan"],
  maintenance: ["Wartung", "Intervalle und Befunde", "⚙", "pink"],
  oee: ["OEE & Leistung", "Schichtdaten und Trends", "▥", "green"],
  pareto: ["Störungsanalyse", "Pareto und Wiederholfehler", "⚠", "pink"],
  savings: ["Nutzenrechner", "Zeit und Kostenpotenzial", "€", "violet"],
  checklist: ["Checklisten-Vorlagen", "Prüfpunkte für wiederkehrende Kontrollen", "☑", "green"],
};
// [key,label,type,optional options]; common fields plus structured module fields.
const productionFields = {
  etvarchive: [["problem","Historisches Fehlerbild","area"],["cause","Dokumentierte Ursache","area"],["action","Dokumentierte Maßnahme","area"],["sourceStatus","Quellstatus","text"],["effectStatus","Wirksamkeit laut Quelle","text"],["reference","Quelle","area"]],
  errorcode: [
    ["manufacturer", "Hersteller", "text"], ["model", "Modell / Steuerung / Firmware", "text"], ["code", "Fehlercode (genau wie angezeigt)", "text"],
    ["problem", "Meldung / Fehlerbeschreibung", "area"], ["action", "Dokumentierte Prüfhinweise / Verweis", "area"], ["reference", "Herstellerdokument / Version / Seite", "text"], ["approval", "Wissensstatus", "select", ["Entwurf", "Geprüft", "Veraltet"]]
  ],
  parameter: [
    ["variant", "Produkt / Variante / Rezept (optional)", "text"],
    ["unit", "Einheit (z. B. Shore A, g, °C, s)", "text"],
    ["target", "Sollwert (optional)", "number"],
    ["actual", "Dokumentierter Ist-Einstellwert (optional)", "number"],
    ["lsl", "Untere Spezifikationsgrenze (optional)", "number"],
    ["usl", "Obere Spezifikationsgrenze (optional)", "number"],
    ["approval", "Dokumentationsstatus", "select", ["Entwurf", "Freigegeben", "Archiviert"]],
    ["reference", "Freigabe- / Vorgabedokument (bei Freigabe Pflicht)", "text"],
    ["result", "Änderungsgrund / Messbedingungen / Hinweise", "area"]
  ],
  fmea: [
    ["process", "Prozessschritt / Funktion", "area"], ["problem", "Potenzielle Fehlerart", "area"], ["effect", "Fehlerfolge", "area"], ["cause", "Potenzielle Ursache", "area"], ["controls", "Bestehende Vermeidungs- und Entdeckungsmaßnahmen", "area"],
    ["severity", "Bedeutung B (1–10)", "integer"], ["occurrence", "Auftreten A (1–10)", "integer"], ["detection", "Entdeckung E (1–10; 10 = schwer erkennbar)", "integer"],
    ["action", "Empfohlene Maßnahme", "area"], ["result", "Umsetzung / Wirksamkeitsnachweis", "area"], ["severityAfter", "B nach Maßnahme", "integer"], ["occurrenceAfter", "A nach Maßnahme", "integer"], ["detectionAfter", "E nach Maßnahme", "integer"]
  ],
  spc: [
    ["parameter", "Messmerkmal", "text"], ["unit", "Einheit", "text"], ["samples", "Einzelmesswerte in zeitlicher Reihenfolge (ein Wert je Zeile, Dezimalkomma möglich)", "area"], ["lsl", "Untere Spezifikationsgrenze (optional)", "number"], ["usl", "Obere Spezifikationsgrenze (optional)", "number"], ["result", "Messbedingungen / Bewertung / Maßnahmen", "area"]
  ],
  eightd: [
    ["d1", "D1 – Team / Zuständigkeiten", "area"], ["problem", "D2 – Problembeschreibung (Ist / Soll / Umfang)", "area"], ["d3", "D3 – Sofortmaßnahmen", "area"], ["cause", "D4 – Nachgewiesene Ursachen und Nichtentdeckung", "area"], ["d5", "D5 – Korrekturmaßnahmen auswählen und prüfen", "area"], ["action", "D6 – Maßnahmen umsetzen und Wirksamkeit belegen", "area"], ["d7", "D7 – Wiederholung verhindern / Standardisierung", "area"], ["result", "D8 – Abschluss / Freigabereferenz", "area"]
  ],
  smed: [
    ["problem", "Rüstvorgang / Produktwechsel / Ausgangslage", "area"], ["internalBefore", "Interne Rüstzeit vorher (min, Anlage steht)", "number"], ["externalBefore", "Externe Rüsttätigkeiten vorher (min)", "number"], ["internalAfter", "Interne Rüstzeit nachher (min, Anlage steht)", "number"], ["externalAfter", "Externe Rüsttätigkeiten nachher (min)", "number"], ["action", "Maßnahmen / interne zu externen Tätigkeiten", "area"], ["result", "Messbedingungen / Wiederholungsmessung / Freigabe", "area"]
  ],
  kvp: [
    ["problem", "Ist-Zustand / Problem", "area"],
    ["target", "Messbares Ziel / Soll", "area"],
    ["cause", "Bestätigte Ursache / Nachweis", "area"],
    ["immediate", "Sofortmaßnahme", "area"],
    ["action", "Dauermaßnahme", "area"],
    ["phase", "PDCA-Phase", "select", ["Plan", "Do", "Check", "Act"]],
    ["before", "Kennzahl vorher", "number"],
    ["after", "Kennzahl nachher", "number"],
    ["unit", "Einheit der Kennzahl", "text"],
    ["result", "Wirksamkeit / Prüfnachweis", "area"],
    ["standard", "Standardisierung / Dokumentreferenz", "area"],
  ],
  analysis: [
    ["problem", "Fehlerbild", "area"],
    ...Array.from({ length: 5 }, (_, i) => [
      "why" + (i + 1),
      "Warum " + (i + 1),
      "area",
    ]),
    ...["Mensch", "Maschine", "Material", "Methode", "Messung", "Milieu"].map(
      (x, i) => ["m" + i, x, "area"],
    ),
    ["cause", "Ursachenhypothese", "area"],
    ["evidence", "Prüfung / Nachweis", "area"],
    [
      "causeStatus",
      "Bewertung",
      "select",
      ["Vermutung", "In Prüfung", "Widerlegt", "Bestätigt"],
    ],
    ["action", "Nächste Maßnahme", "area"],
  ],
  experiment: [
    ["problem", "Fragestellung / Hypothese", "area"],
    ["parameter", "Parameter / Einflussgröße", "text"],
    ["old", "Ausgangswert", "text"],
    ["new", "Versuchswert", "text"],
    ["unit", "Einheit", "text"],
    ["sample", "Stichprobengröße", "integer"],
    ["reject", "N.I.O. Anzahl", "integer"],
    ["result", "Messwerte / Auswertung", "area"],
    ["rollback", "Rückfalllösung", "area"],
    [
      "approval",
      "Freigabestatus",
      "select",
      ["Nicht geprüft", "In Prüfung", "Freigegeben", "Abgelehnt"],
    ],
    ["approver", "Freigabe durch / Referenz", "text"],
  ],
  knowledge: [
    ["problem", "Fehlerbild / Anwendungsfall", "area"],
    ["cause", "Bestätigte Ursache", "area"],
    ["action", "Geprüfte Lösung / Vorgehen", "area"],
    ["evidence", "Nachweis / Dokumentreferenz", "area"],
    ["approval", "Wissensstatus", "select", ["Entwurf", "Geprüft", "Veraltet"]],
  ],
  maintenance: [
    ["action", "Wartungstätigkeit", "area"],
    ["interval", "Intervall in Tagen", "integer"],
    ["last", "Letzte Durchführung", "date"],
    ["result", "Befund / Nachweis", "area"],
  ],
  checklist: [
    ["items", "Prüfpunkte (einer je Zeile, max. 60)", "area"],
    ["result", "Hinweise / Vorgabedokument (optional)", "area"],
  ],
  oee: [
    ["planned", "Geplante Produktionszeit (min, ohne Pausen)", "number"],
    ["down", "Stillstand inkl. Rüsten/Umrüsten (min)", "number"],
    ["cycle", "Ideale Zykluszeit (s/Stück)", "number"],
    ["total", "Gesamtstückzahl", "integer"],
    ["reject", "N.I.O.-Stückzahl", "integer"],
    ["result", "Anmerkung / Datenquelle", "area"],
  ],
};
function cleanProduction(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw Error("Ungültige Produktionsdaten.");
  const seen = new Set(),
    shiftsSeen = new Set();
  const cleaned=raw.map((x) => {
    if (
      !x ||
      typeof x.id !== "string" || !x.id.trim() || x.id.length > 180 ||
      seen.has(x.id) ||
      !Object.hasOwn(productionFields, x.kind) ||
      !validDay(x.date) ||
      typeof x.title !== "string" ||
      !x.title.trim()
    )
      throw Error("Ungültiger Produktionseintrag.");
    seen.add(x.id);
    if(x.kind==="etvarchive") return ETVArchive.clean(x);
    const s = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
    const r = {
      id: s(x.id, 180),
      kind: x.kind,
      title: s(x.title, 180),
      date: x.date,
      line: s(x.line, 100),
      station: s(x.station, 100),
      shift: s(x.shift, 40),
      owner: s(x.owner, 100),
      due: validDay(x.due) ? x.due : "",
      source: s(x.source, 180),
      sourceKind: x.sourceKind === "production" ? "production" : "fault",
      status: ["open", "progress", "done"].includes(x.status)
        ? x.status
        : "open",
      updated: Number.isFinite(x.updated) ? x.updated : 0,
    };
    for (const [k, l, t, opts] of productionFields[x.kind]) {
      const v = x[k];
      if (["fmea","spc","smed","parameter"].includes(x.kind) && (t==="number"||t==="integer") && v!=null && (typeof v!=="number"||!Number.isFinite(v)||(t==="integer"&&!Number.isInteger(v)))) throw Error("Ungültiger Zahlenwert: "+l);
      if(x.kind==="spc"&&k==="samples"&&v!=null&&(typeof v!=="string"||v.length>5000))throw Error("SPC-Messreihe: maximal 5000 Zeichen.");
      r[k] =
        t === "number" || t === "integer"
          ? typeof v === "number" &&
            Number.isFinite(v) &&
            (t !== "integer" || Number.isInteger(v))
            ? v
            : null
          : t === "select"
            ? opts.includes(v)
              ? v
              : opts[0]
            : t === "date"
              ? validDay(v)
                ? v
                : ""
              : s(v, t === "area" ? 5000 : 180);
    }
    if (r.kind === "maintenance") {
      if (x.history != null && (!Array.isArray(x.history) || x.history.some(h => !h || !validDay(h.date))))
        throw Error("Ungültige Wartungshistorie.");
      r.history = (x.history || []).map(h => ({ date: h.date, note: s(h.note, 5000), by: s(h.by, 100) }));
    }
    if(r.kind==="parameter"){
      if(typeof x.profileKey!=="string"||!x.profileKey.trim()||x.profileKey.length>180||!Number.isSafeInteger(x.revision)||x.revision<1)throw Error("Parameterrevision ungültig.");
      r.profileKey=x.profileKey;r.revision=x.revision;
    }
    if(r.kind==="spc"&&x.parameterSpec!=null)r.parameterSpec=cleanParameterSpec(x.parameterSpec,r);
    const photos=cleanPhotos(x.photos); if(photos.length)r.photos=photos;
    validateProduction(r);
    if (r.kind === "oee") {
      const key = [
        r.date,
        r.line.trim().toLowerCase(),
        r.shift.trim().toLowerCase(),
      ].join("\u001f");
      if (shiftsSeen.has(key)) throw Error("Doppelte OEE-Schichtdaten.");
      shiftsSeen.add(key);
    }
    return r;
  });
  validateParameterHistory(cleaned);
  return cleaned;
}
function oeeValues(r) {
  const { planned, down, cycle, total, reject } = r;
  if (
    ![planned, down, cycle, total, reject].every(Number.isFinite) ||
    planned <= 0 ||
    down < 0 ||
    down > planned ||
    cycle <= 0 ||
    !Number.isInteger(total) ||
    !Number.isInteger(reject) ||
    total < 0 ||
    reject < 0 ||
    reject > total ||
    cycle * total > (planned - down) * 60 + 1e-7
  )
    throw Error(
      cycle * total > (planned - down) * 60 + 1e-7 && planned > down && cycle > 0
        ? `OEE: Leistung über 100 % – ideale Zykluszeit (${String(cycle).replace(".", ",")} s) oder Stückzahl prüfen. Bei ${total} Stück wären höchstens ${((planned - down) * 60 / Math.max(total, 1)).toLocaleString("de-DE", { maximumFractionDigits: 2 })} s/Stück möglich.`
        : "OEE: Zeiten, Zykluszeit und Stückzahlen prüfen (Stillstand ≤ Planzeit, N.I.O. ≤ Gesamtstückzahl).",
    );
  const run = planned - down;
  return {
    planned,
    run,
    ideal: (cycle * total) / 60,
    goodIdeal: (cycle * (total - reject)) / 60,
    total,
    reject,
    a: run / planned,
    p: run ? (cycle * total) / (run * 60) : null,
    q: total ? (total - reject) / total : null,
    o: (cycle * (total - reject)) / (planned * 60),
  };
}
// Internal engineering aids, not a normative risk classification or automated release.
function engineeringSummary(r) {
  if(r.kind==="fmea") {
    const group=(suffix)=>[r["severity"+suffix],r["occurrence"+suffix],r["detection"+suffix]];
    const valid=a=>a.every(x=>Number.isInteger(x)&&x>=1&&x<=10);
    const base=group(""), after=group("After");
    return {before:valid(base)?base.reduce((a,b)=>a*b,1):null,after:valid(after)?after.reduce((a,b)=>a*b,1):null};
  }
  if(r.kind==="spc") {
    const rows=(r.samples||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(rows.length>500)throw Error("Maximal 500 Einzelmesswerte je Messreihe.");
    const x=rows.map((v,i)=>{if(!/^-?\d+(?:[.,]\d+)?$/.test(v))throw Error("Ungültiger Messwert in Zeile "+(i+1));const n=Number(v.replace(",","."));if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error("Messwert außerhalb des Zahlenbereichs.");return n;});
    const lo=r.lsl,hi=r.usl;
    if(lo!=null&&hi!=null&&lo>=hi)throw Error("Untere Spezifikationsgrenze muss kleiner als obere sein.");
    if(!x.length)return {x,n:0};
    const mean=x.reduce((a,b)=>a+b,0)/x.length;
    const mr=x.slice(1).map((v,i)=>Math.abs(v-x[i]));const mrBar=mr.length?mr.reduce((a,b)=>a+b,0)/mr.length:null;
    const sigma=mrBar===null?null:mrBar/1.128;
    const lcl=sigma===null?null:mean-3*sigma,ucl=sigma===null?null:mean+3*sigma;
    return {x,n:x.length,mean,mrBar,lcl,ucl,low:lo,high:hi,ni:x.filter(v=>(lo!=null&&v<lo)||(hi!=null&&v>hi)).length,signals:lcl===null?null:x.filter(v=>v<lcl-1e-10||v>ucl+1e-10).length};
  }
  if(r.kind==="smed") {
    const a=r.internalBefore,b=r.internalAfter;
    return {minutes:a!=null&&b!=null?a-b:null,percent:a>0&&b!=null?100*(a-b)/a:null};
  }
  if(r.kind==="eightd")return {complete:["d1","problem","d3","cause","d5","action","d7","result"].filter(k=>r[k]?.trim()).length};
  return null;
}
function validateEngineering(r) {
  if(r.kind==="fmea") {
    for(const keys of [["severity","occurrence","detection"],["severityAfter","occurrenceAfter","detectionAfter"]]){
      const a=keys.map(k=>r[k]);if(a.some(v=>v!==null)&&!a.every(v=>Number.isInteger(v)&&v>=1&&v<=10))throw Error("FMEA: alle drei Bewertungen einer Bewertungsgruppe müssen ganzzahlig 1–10 sein.");
    }
    if(r.status==="done"&&(!r.problem.trim()||!r.effect.trim()||!r.cause.trim()||!r.action.trim()||!r.result.trim()||engineeringSummary(r).before===null||engineeringSummary(r).after===null))throw Error("FMEA-Abschluss: Fehler, Folge, Ursache, Maßnahme, Nachweis und beide Bewertungen erforderlich.");
  }
  if(r.kind==="spc") {const v=engineeringSummary(r);if(!v.n||!r.parameter.trim()||!r.unit.trim())throw Error("SPC: Messmerkmal, Einheit und mindestens ein Messwert erforderlich.");}
  if(r.kind==="eightd"&&r.status==="done"&&engineeringSummary(r).complete!==8)throw Error("8D-Abschluss erfordert alle acht dokumentierten Schritte.");
  if(r.kind==="smed") {if([r.internalBefore,r.externalBefore,r.internalAfter,r.externalAfter].some(v=>v!==null&&(v<0||v>1e7)))throw Error("SMED: Zeiten müssen nichtnegativ und plausibel sein.");if(r.status==="done"&&(r.internalBefore===null||r.internalAfter===null||!r.result.trim()))throw Error("SMED-Abschluss benötigt beide Stillstandszeiten und einen Prüfnachweis.");}
}
function engineeringText(r) {
  const v=engineeringSummary(r);if(!v)return "";
  const fmt=n=>n==null?"–":n.toLocaleString("de-DE",{maximumFractionDigits:4});
  if(r.kind==="fmea")return `RPZ vorher: ${fmt(v.before)} · nachher: ${fmt(v.after)}\nInterne B×A×E-Bewertung; keine AIAG/VDA-Aktionspriorität und keine automatische Freigabe.`;
  if(r.kind==="spc")return `${r.parameterSpec?"Profil: "+r.parameterSpec.title+" · Rev. "+r.parameterSpec.revision+"\n":""}${v.n?spcDisposition(r,v)+"\n":""}n = ${v.n} · Mittelwert: ${fmt(v.mean)} ${r.unit||""}\nI-Karte: UEG ${fmt(v.lcl)} · OEG ${fmt(v.ucl)}\nAußerhalb Spezifikation: ${r.lsl==null&&r.usl==null?"keine Grenzen hinterlegt":v.ni+" / "+v.n} · außerhalb Regelgrenzen: ${fmt(v.signals)}\n${v.n<20?"Kleine Stichprobe: Regelgrenzen nur explorativ. ":""}Regelgrenzen sind keine Toleranzen; keine automatische Prozessfreigabe.`;
  if(r.kind==="smed")return `Reduzierte Anlagenstillstandszeit: ${fmt(v.minutes)} min · ${fmt(v.percent)} %\nNegative Werte bedeuten längere Rüstzeit. Externe Tätigkeiten separat bewertet.`;
  return `${v.complete} / 8 Schritte dokumentiert · fachliche Freigabe separat`;
}
function engineeringChart(host,r){
  const v=engineeringSummary(r);if(r.kind!=="spc"||!v.n)return;
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 320 144");svg.setAttribute("role","img");svg.setAttribute("aria-label","Einzelwert-Regelkarte mit Messwerten, Mittelwert und vorhandenen Regel- und Spezifikationsgrenzen");
  const all=[...v.x,v.lcl,v.ucl,v.low,v.high].filter(Number.isFinite);let min=Math.min(...all),max=Math.max(...all);if(min===max){min-=1;max+=1;}
  const y=n=>12+(max-n)/(max-min)*120,xx=i=>12+296*i/Math.max(1,v.n-1);
  function line(a,b,c,d,color,dash){const el=document.createElementNS(ns,"line");for(const [k,val] of Object.entries({x1:a,y1:b,x2:c,y2:d,stroke:color,"stroke-width":1.2,"stroke-dasharray":dash||""}))el.setAttribute(k,val);svg.append(el);}
  for(const n of [v.lcl,v.ucl])if(n!=null)line(12,y(n),308,y(n),"#f0b76a","5 3");
  for(const n of [v.low,v.high])if(n!=null)line(12,y(n),308,y(n),"#fa8585","2 3");
  line(12,y(v.mean),308,y(v.mean),"#9fb1c5");
  for(let i=1;i<v.n;i++)line(xx(i-1),y(v.x[i-1]),xx(i),y(v.x[i]),"#76c9fa");
  for(let i=0;i<v.n;i++){const c=document.createElementNS(ns,"circle");c.setAttribute("cx",xx(i));c.setAttribute("cy",y(v.x[i]));c.setAttribute("r",v.n>100?1.5:2.5);c.setAttribute("fill",(v.low!=null&&v.x[i]<v.low)||(v.high!=null&&v.x[i]>v.high)?"#fa8585":"#76c9fa");svg.append(c);}
  host.append(svg,node("small","Blau: Messwerte · Grau: Mittelwert · Orange: Regelgrenzen · Rot: Spezifikation","muted"));
}
function validateProduction(r) {
  validateEngineering(r);
  if(r.kind==="checklist"){
    const lines=String(r.items||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(!lines.length)throw Error("Checkliste: mindestens ein Prüfpunkt erforderlich.");
    if(lines.length>60)throw Error("Checkliste: höchstens 60 Prüfpunkte.");
    if(lines.some(x=>x.length>180))throw Error("Checkliste: Prüfpunkt höchstens 180 Zeichen.");
  }
  if(r.kind==="parameter") validateParameter(r);
  if(r.kind==="errorcode"){
    if(!r.manufacturer.trim()||!r.model.trim()||!r.code.trim())throw Error("Fehlercode: Hersteller, Modell und Code erforderlich.");
    if(r.approval==="Geprüft"&&(!r.reference.trim()||!r.problem.trim()))throw Error("Geprüfter Fehlercode benötigt Herstellerreferenz und Fehlerbeschreibung.");
  }
  if (r.kind === "oee") {
    if (!r.line.trim() || !r.shift.trim())
      throw Error("Anlage und Schicht sind für OEE erforderlich.");
    oeeValues(r);
  }
  if (r.kind === "experiment") {
    if (
      (r.sample !== null && r.sample <= 0) ||
      (r.reject !== null &&
        (r.reject < 0 || r.sample === null || r.reject > r.sample))
    )
      throw Error("Stichprobe und N.I.O. prüfen.");
    if (
      r.approval === "Freigegeben" &&
      (!r.approver.trim() || !r.result.trim() || !r.rollback.trim())
    )
      throw Error(
        "Freigabereferenz, Ergebnis und Rückfalllösung erforderlich.",
      );
  }
  if (
    r.kind === "analysis" &&
    r.causeStatus === "Bestätigt" &&
    (!r.cause.trim() || !r.evidence.trim())
  )
    throw Error("Bestätigte Ursache benötigt einen Prüfnachweis.");
  if (
    r.kind === "kvp" &&
    r.status === "done" &&
    (!r.target.trim() ||
      !r.result.trim() ||
      !r.standard.trim() ||
      r.phase !== "Act")
  )
    throw Error(
      "KVP-Abschluss erfordert Phase Act, Ziel, Wirksamkeitsnachweis und Standardisierung.",
    );
  if (
    r.kind === "maintenance" &&
    r.interval !== null &&
    (r.interval < 1 || r.interval > 36500)
  )
    throw Error("Intervall: 1 bis 36500 Tage.");
  if (
    r.kind === "knowledge" &&
    r.approval === "Geprüft" &&
    (!r.action.trim() || !r.evidence.trim())
  )
    throw Error("Geprüftes Wissen erfordert Lösung und Nachweis.");
}
// V5.1: iOS Safari liefert bei <input type="number"> mit deutschem Komma je nach
// Version einen leeren Wert. Deshalb Textfeld mit Dezimaltastatur und eigener
// Auswertung: "12,5" und "12.5" werden beide akzeptiert.
function numInput(value, integer = false) {
  const c = makeInput("text", value === null || value === undefined || value === "" ? "" : String(value).replace(".", ","), 20);
  c.inputMode = integer ? "numeric" : "decimal";
  c.autocomplete = "off";
  c.dataset.num = integer ? "integer" : "number";
  return c;
}
function readNum(c, label = "Zahl") {
  const s = c.value.trim().replace(/\s/g, "");
  if (!s) return null;
  const ok = c.dataset.num === "integer" ? /^\d+$/ : /^-?\d+([.,]\d+)?$/;
  if (!ok.test(s)) throw Error(`„${label}“: ungültige Zahl (${c.value.trim()}).`);
  return Number(s.replace(",", "."));
}
async function commitProduction(next) {
  const checked = cleanProduction(next);
  if (storageBlocked) throw Error("Speicher blockiert. Bitte Daten sichern.");
  assertFreshStorage();
  archivePrevious(persistedBaseline);
  await writeMain(JSON.stringify({ ...snapshot(), productionRecords: checked }));
  productionRecords = checked;
  storageOK = true;
  $("storageWarning").hidden = true;
}
const productionFilter = {
  line: "",
  days: "30",
  status: "all",
  search: "",
  metric: "minutes",
  group: "title",
  repeat: 3,
};
let productionPage = 0,
  workHomeMode = "overview";
function prodSelect(options, value) {
  const s = node("select");
  for (const [k, v] of options) s.append(new Option(v, k));
  s.value = value;
  return s;
}
function prodCard(label, value, sub = "") {
  const c = node("div", undefined, "mini");
  c.append(node("strong", value), node("small", label, "muted"));
  if (sub) c.append(node("small", sub, "muted"));
  return c;
}
function prodMetrics(panel, entries) {
  const g = node("div", undefined, "work-metrics");
  for (const e of entries) g.append(prodCard(...e));
  panel.append(g);
}
function pct(v) {
  return v === null
    ? "–"
    : (v * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " %";
}
function prodLines() {
  return [
    ...new Set(
      [
        "MBGL",
        "FAL",
        "EMO",
        "PL2",
        "AFA",
        ...workRecords.map((x) => x.line),
        ...productionRecords.map((x) => x.line),
      ].filter(Boolean),
    ),
  ].sort();
}
function prodFilterUI(panel, { status = false, metric = false } = {}) {
  const g = node("div", undefined, "prod-filter");
  const line = prodSelect(
      [["", "Alle Anlagen"], ...prodLines().map((x) => [x, x])],
      productionFilter.line,
    ),
    days = prodSelect(
      [
        ["7", "7 Tage"],
        ["30", "30 Tage"],
        ["90", "90 Tage"],
        ["365", "365 Tage"],
        ["all", "Alle Daten"],
      ],
      productionFilter.days,
    );
  for (const [k, l, c] of [
    ["line", "Anlage", line],
    ["days", "Zeitraum", days],
  ]) {
    g.append(hubField(l, c));
    c.onchange = () => {
      productionFilter[k] = c.value;
      productionPage = 0;
      renderExtra();
    };
  }
  if (status) {
    const s = prodSelect(
      [["all", "Alle Status"], ["active", "Offen / in Arbeit"], ...(workTab === "maintenance" ? [["due", "Fällig"]] : []), ...Object.entries(statuses)],
      productionFilter.status,
    );
    g.append(hubField("Status", s));
    s.onchange = () => {
      productionFilter.status = s.value;
      productionPage = 0;
      renderExtra();
    };
  }
  if (metric) {
    const m = prodSelect(
      [
        ["minutes", "Stillstandszeit"],
        ["count", "Häufigkeit"],
      ],
      productionFilter.metric,
    );
    g.append(hubField("Sortieren nach", m));
    // V5.2: Gruppierungsebene für die Pareto-Analyse.
    const grp = prodSelect(
      [
        ["title", "Fehlerbild (Anlage · Station · Titel)"],
        ["category", "Fehlerkategorie"],
        ["line", "Anlage"],
        ["station", "Anlage · Station"],
      ],
      productionFilter.group,
    );
    g.append(hubField("Gruppieren nach", grp));
    grp.onchange = () => {
      productionFilter.group = grp.value;
      renderExtra();
    };
    m.onchange = () => {
      productionFilter.metric = m.value;
      renderExtra();
    };
    const threshold = makeInput("number", String(productionFilter.repeat));
    threshold.min = 2;
    threshold.max = 100;
    g.append(hubField("Wiederholfehler ab Anzahl", threshold));
    threshold.onchange = () => {
      if (
        Number.isInteger(+threshold.value) &&
        +threshold.value >= 2 &&
        +threshold.value <= 100
      ) {
        productionFilter.repeat = +threshold.value;
        renderExtra();
      }
    };
  }
  panel.append(g);
}
function productionMatcher() {
  const {line,days}=productionFilter, today=todayKey();
  const start=days==="all" ? null : plusDays(today,1-Number(days));
  return r=>(!line||r.line===line)&&(!start||(r.date>=start&&r.date<=today));
}
function productionHome(panel) {
  prodMetrics(panel, [
    [
      "Offene KVP",
      String(
        productionRecords.filter((r) => r.kind === "kvp" && r.status !== "done")
          .length,
      ),
    ],
    [
      "Wirksamkeitsprüfung",
      String(
        productionRecords.filter(
          (r) => r.kind === "kvp" && r.phase === "Check" && r.status !== "done",
        ).length,
      ),
    ],
    [
      "Wartung fällig",
      String(
        productionRecords.filter(
          (r) =>
            r.kind === "maintenance" &&
            r.status !== "done" &&
            nextMaintenance(r) &&
            nextMaintenance(r) <= todayKey(),
        ).length,
      ),
    ],
  ]);
  const g = node("div", undefined, "menu-tiles");
  for (const [k, [label, sub, ico, c]] of Object.entries(
    productionKinds,
  ).filter(([k]) =>
    workHomeMode === "reports"
      ? ["oee", "pareto", "savings", "report"].includes(k)
      : !["oee", "pareto", "savings", "report", "checklist", "etvarchive"].includes(k),
  )) {
    const t = button("", () => openWorkTab(k), "menu-tile " + c);
    t.append(
      node("span", ico, "tile-icon"),
      node("strong", label),
      node("small", sub),
    );
    g.append(t);
  }
  panel.append(g);
}
// Local text search only. Historical causes are not automatically treated as proven.
function diagnosisMatches(query,line="") {
  const terms=[...new Set(query.toLocaleLowerCase("de").trim().split(/\s+/).filter(Boolean))];
  if(!terms.length&&!line)return [];
  const records=[...productionRecords.filter(r=>r.kind==="knowledge"&&r.approval==="Geprüft").map(r=>({r,type:"knowledge"})),...productionRecords.filter(r=>r.kind==="errorcode"&&r.approval==="Geprüft").map(r=>({r,type:"errorcode"})),...workRecords.filter(r=>r.kind==="fault").map(r=>({r,type:"fault"})),...productionRecords.filter(r=>r.kind==="etvarchive").map(r=>({r,type:"archive"}))];
  return records.filter(({r})=>!line||r.line===line).map(item=>{const r=item.r;const text=item.type==="archive"?ETVArchive.searchText(r):[r.title,r.line,r.station,r.problem,r.description,r.cause,r.action,r.category,r.manufacturer,r.model,r.code,r.reference].filter(Boolean).join(" ").toLocaleLowerCase("de");return {...item,score:terms.filter(t=>text.includes(t)).length};}).filter(x=>!terms.length||x.score>0).sort((a,b)=>b.score-a.score||(({knowledge:0,errorcode:0,fault:1,archive:2}[a.type])-({knowledge:0,errorcode:0,fault:1,archive:2}[b.type]))||b.r.date.localeCompare(a.r.date)||b.r.updated-a.r.updated);
}
function renderDiagnosis(panel){
  panel.append(node("p","Suche in geprüften Wissenseinträgen, geprüften Fehlercodes, aktuellen Störungen und übernommenen ETV-Meldungen. Treffer sind Anhaltspunkte, keine automatische Ursachendiagnose oder Arbeitsfreigabe.","muted"));
  const query=makeInput("search", "", 180);query.placeholder="Fehlercode, Symptom, Bauteil …";
  const line=prodSelect([["","Alle Anlagen"],...prodLines().map(x=>[x,x])],productionFilter.line||"");
  panel.append(hubField("Fehlerbild / Suchbegriff",query),hubField("Anlage",line));const results=node("div",undefined,"work-list");panel.append(results);
  function draw(){results.replaceChildren();if(!query.value.trim()&&!line.value){results.append(node("p","Suchbegriff oder Anlage auswählen.","empty"));return;}
    const matches=diagnosisMatches(query.value,line.value);results.append(node("p",matches.length+" Treffer · maximal 30 angezeigt", "muted"));
    if(!matches.length)results.append(node("p","Keine passenden dokumentierten Fälle gefunden.","empty"));
    for(const {r,type} of matches.slice(0,30)){const card=node("article",undefined,"work-card");card.append(node("small",type==="knowledge"?"Geprüftes Anlagenwissen":type==="errorcode"?"Geprüfte Herstellerreferenz":type==="archive"?"ETV-Meldung · "+r.sourceStatus+" · Wirksamkeit: "+r.effectStatus:"Störungshistorie · Ursache nicht automatisch bestätigt","muted"),button(r.title,()=>type==="fault"?openWorkEditor("fault",r):openProductionEditor(r.kind,r),"task-title-link"),node("p",[r.line,r.station,fmt(r.date)].filter(Boolean).join(" · "),"muted"));if(r.problem||r.description)card.append(node("p",(r.problem||r.description).slice(0,500)));if((type==="knowledge"||type==="archive")&&r.action)card.append(node("p",(type==="archive"?"Historische Maßnahme: ":"Dokumentierte Lösung: ")+r.action.slice(0,500)));if(type==="knowledge"&&r.evidence)card.append(node("small","Nachweis: "+r.evidence.slice(0,300),"muted"));if(type==="errorcode")card.append(node("p",[r.manufacturer,r.model,r.code].join(" · ")),node("small","Herstellerreferenz: "+r.reference,"muted"));results.append(card);}
  }
  query.oninput=PlannerPerf.debounce(draw);line.onchange=draw;draw();
}
function renderProduction(panel, head) {
  const kind = workTab;
  head.textContent = productionKinds[kind][0];
  panel.prepend(button("‹ Arbeit", () => openWorkTab("home"), "back-link"));
  if (kind === "etvarchive") { ETVArchive.renderMessages(panel); return; }
  if (kind === "diagnosis") { renderDiagnosis(panel); return; }
  if (kind === "errorcode") panel.append(node("p","Eigene Herstellerreferenzen eintragen. Keine vorinstallierten Herstellerfehlercodes; Modelle und Firmware beachten. Angaben ersetzen nicht die Originaldokumentation.","muted"));
  if (kind === "parameter") { renderParameters(panel); return; }
  if (kind === "asset") { renderAsset(panel); return; }
  if (kind === "report") { renderTechReport(panel); return; }
  if (kind === "globalsearch") { renderGlobalSearch(panel); return; }
  if (kind === "pareto") {
    renderPareto(panel);
    return;
  }
  if (kind === "savings") {
    renderSavings(panel);
    return;
  }
  const listActions = node("div", undefined, "list-actions");
  listActions.append(
    button(
      "+ " + (kind === "oee" ? "Schichtdaten" : "Eintrag"),
      () => openProductionEditor(kind),
      "primary",
    ),
    button("⎙ Drucken", () => {
      const f = productionFilter;
      if (kind === "oee") PrintCenter.open("oee", { days: f.days, line: f.line });
      else if (kind === "maintenance") PrintCenter.open("maintenance", { line: f.line, scope: f.status === "due" ? "due" : "all" });
      else PrintCenter.open("worklist", { kind, status: f.status === "due" ? "active" : f.status, line: f.line, days: f.days, search: f.search });
    }),
  );
  panel.append(listActions);
  prodFilterUI(panel, { status: kind !== "oee" });
  const matches = productionMatcher();
  const rows = productionRecords
    .filter(
      (r) =>
        r.kind === kind &&
        matches(r) &&
        (kind === "oee" ||
          productionFilter.status === "all" ||
          (productionFilter.status === "active" && r.status !== "done") ||
          (productionFilter.status === "due" && kind === "maintenance" && r.status !== "done" && nextMaintenance(r) && nextMaintenance(r) <= todayKey()) ||
          r.status === productionFilter.status),
    )
    .sort((a, b) =>
      kind === "maintenance"
        ? (nextMaintenance(a) || "9999").localeCompare(nextMaintenance(b) || "9999") ||
          b.updated - a.updated
        : b.date.localeCompare(a.date) || b.updated - a.updated,
    );
  if (kind === "oee") renderOeeStats(panel, rows);
  const q = makeInput("search", productionFilter.search);
  q.placeholder = "Einträge suchen …";
  q.setAttribute("aria-label", "Produktionseinträge suchen");
  panel.append(q);
  const list = node("div", undefined, "work-list");
  panel.append(list);
  const searchIndex=rows.map(r=>({r,text:Object.values(r).join(" ").toLocaleLowerCase("de")}));
  const sources={production:PlannerPerf.byId(productionRecords),fault:PlannerPerf.byId(workRecords)};
  function draw() {
    list.replaceChildren();
    const query=q.value.toLocaleLowerCase("de");
    const match=searchIndex.filter(x=>x.text.includes(query)).map(x=>x.r);
    const pages = Math.max(1, Math.ceil(match.length / PAGE));
    productionPage = Math.min(productionPage, pages - 1);
    list.append(node("p", match.length + " Einträge", "muted"));
    if (!match.length)
      list.append(node("p", "Keine Einträge in dieser Auswahl.", "empty"));
    for (const r of match.slice(productionPage * PAGE, productionPage * PAGE + PAGE)) {
      const c = node("article", undefined, "work-card");
      c.append(
        node(
          "div",
          fmt(r.date) +
            " · " +
            [r.line, r.station, r.shift].filter(Boolean).join(" · "),
          "muted",
        ),
        button(r.title, () => openProductionEditor(kind, r), "task-title-link"),
        node(
          "p",
          kind === "oee"
            ? "OEE " + pct(oeeValues(r).o)
            : [
                statuses[r.status],
                r.phase,
                r.causeStatus,
                r.approval,
                r.due ? "Fällig " + fmt(r.due) : "",
              ]
                .filter(Boolean)
                .join(" · "),
          "muted",
        ),
      );
      if(kind==="errorcode")c.append(node("p",[r.manufacturer,r.model,r.code].join(" · ")),node("small",r.reference||"Keine Herstellerreferenz","muted"));
      if (["fmea","spc","eightd","smed"].includes(kind)) { const detail=node("div",engineeringText(r),"engineering-preview"); if(kind==="spc")engineeringChart(detail,r);c.append(detail); }
      if (r.source)
        c.append(
          node(
            "small",
            "Verknüpft: " +
              (sources[r.sourceKind]?.get(r.source)?.title || "Quelle gelöscht / nicht verfügbar"),
            "muted",
          ),
        );
      if (kind === "maintenance" && nextMaintenance(r)) {
        const nx = nextMaintenance(r),
          over = r.status !== "done" && nx <= todayKey();
        c.append(
          node(
            "p",
            (over ? "Fällig seit " : "Nächste Wartung: ") + fmt(nx),
            over ? "tag high" : "tag",
          ),
        );
      }
      if(r.photos?.length)c.append(node("span",r.photos.length+" Bild(er)","tag photo-count"));
      c.append(button("Öffnen", () => openProductionEditor(kind, r)));
      list.append(c);
    }
    const pager = node("div", undefined, "pager");
    list.append(pager);
    pagerInto(pager, pages, productionPage, (i) => {
      productionPage = i;
      draw();
    });
  }
  const delayedDraw=PlannerPerf.debounce(()=>{if(list.isConnected&&!dbBusy)draw();});
  q.oninput = () => {productionFilter.search=q.value;productionPage=0;delayedDraw();};
  draw();
}
function nextMaintenance(r) {
  return r.last && r.interval ? plusDays(r.last, r.interval) : r.due || "";
}
// V6.1: copy as a new draft entry (no id, history, photos or frozen parameter binding).
function duplicateProduction(r) {
  const { id, updated, history, photos, parameterSpec, profileKey, revision, source, sourceKind, ...rest } = r;
  const copy = { ...rest, __copy: true, date: todayKey(), status: "open", title: (r.title + " (Kopie)").slice(0, 180) };
  if (r.kind === "maintenance") copy.last = "";
  if (r.kind === "oee") copy.shift = shiftFor(todayKey());
  return copy;
}
function sourceRecord(r) {
  return (r.sourceKind === "production" ? productionRecords : workRecords).find(
    (x) => x.id === r.source,
  );
}
function openProductionEditor(kind, record = null, source = null, revisionFrom = null, prefill = null) {
  if(kind==="etvarchive")return record?ETVArchive.detail(record):openWorkTab("etvarchive");
  if(kind==="parameter"&&record)return openParameterDetail(record);
  if (document.querySelector("dialog[open]")) return;
  const d = node("dialog");
  d.id = "productionEditor";
  const h = node("div", undefined, "bar");
  h.append(
    node("h2", record ? "Bearbeiten" : (prefill?.__copy ? "Kopie: " : "") + productionKinds[kind][0]),
    button("✕", () => d.close()),
  );
  d.append(h);
  const f = node("form"),
    fields = {},
    grid = node("div", undefined, "formgrid prod-editor-grid");
  const initial = record || (revisionFrom ? {...revisionFrom,date:todayKey(),approval:"Entwurf",result:"",photos:[],reference:""} : prefill ? {...prefill} : {});
  function field(k, l, t, opts) {
    let c;
    const v =
      initial[k] ??
      (k === "title" && source
        ? source.title
        : k === "date"
          ? todayKey()
          : ["line", "station", "shift"].includes(k)
            ? source?.[k] || ""
            : k === "status"
              ? "open"
              : "");
    if (t === "select")
      c = prodSelect(
        opts.map((x) => (Array.isArray(x) ? x : [x, x])),
        v || (Array.isArray(opts[0]) ? opts[0][0] : opts[0]),
      );
    else if (t === "area") c = makeArea(v, 5000);
    else if (t === "number" || t === "integer") c = numInput(v, t === "integer");
    else c = makeInput(t, v, ({line:100,station:100,shift:40,owner:100})[k] || 180);
    c.dataset.label = l;
    if (
      ["title", "date"].includes(k) ||
      (kind === "oee" &&
        [
          "line",
          "shift",
          "planned",
          "down",
          "cycle",
          "total",
          "reject",
        ].includes(k))
    )
      c.required = true;
    if (k === "line") {
      c.setAttribute("list", "prodLineList");
      const dl = node("datalist");
      dl.id = "prodLineList";
      for (const x of prodLines()) dl.append(new Option(x));
      grid.append(dl);
    }
    fields[k] = c;
    const wrap = hubField(l, c);
    if (t === "area" || k === "title") wrap.classList.add("wide");
    grid.append(wrap);
  }
  for (const a of [
    ["title", "Titel", "text"],
    ["date", "Datum", "date"],
    ["line", "Anlage / Linie", "text"],
    ["station", "Modul / Station", "text"],
    ["shift", "Schicht", "text"],
    ["owner", "Verantwortlich", "text"],
    ["due", "Zieltermin", "date"],
    ["status", "Status", "select", Object.entries(statuses)],
  ])
    field(...a);
  for (const a of productionFields[kind]) field(...a);
  let specControl=null;
  if(kind==="spc") specControl=setupSPCProfile(grid,fields,initial,source);
  if(kind==="parameter"){
    const notice=node("p",revisionFrom?`Neue Revision ${revisionFrom.revision+1} · bisherige Revision bleibt erhalten.`:"Nur Dokumentation: keine Übertragung an Maschinen. Freigegebene Grenzwerte aus der gültigen Prozessvorgabe übernehmen.","muted wide");grid.prepend(notice);
    for(const k of ["line","unit"])fields[k].required=true;
    fields.status.closest(".field").hidden=true;
    if(revisionFrom)for(const k of ["title","line","station","variant"])fields[k].readOnly=true;
  }
  if(kind==="checklist"){
    fields.status.closest(".field").hidden=true;
    fields.items.rows=10;
    fields.items.placeholder="Ein Prüfpunkt je Zeile, z. B. Not-Halt-Taster geprüft";
    grid.prepend(node("p","Vorlage für wiederkehrende Kontrollen. Durchführung unter Arbeit → Werkzeuge → Checklisten; Ergebnis wird im Schichtbuch gespeichert.","muted wide"));
  }
  const photos=photoEditor(initial.photos);
  const err = node("p", undefined, "work-error");
  err.setAttribute("role", "alert");
  const footer = node("div", undefined, "footer tools");
  footer.append(button("Abbrechen", () => d.close()));
  const submit = node("button", "Speichern", "primary");
  submit.type = "submit";
  footer.append(submit);
  f.append(grid, photos.element, err, footer);
  compactProductionFields(grid,fields,kind);
  if(["fmea","spc","eightd","smed"].includes(kind)){
    const preview=node("div",undefined,"engineering-preview");
    const update=()=>{try{const r={kind};for(const [k,c] of Object.entries(fields))r[k]=c.dataset.num?readNum(c,c.dataset.label):c.value.trim();if(kind==="spc"&&specControl?.get())r.parameterSpec=specControl.get();preview.textContent=engineeringText(r);if(kind==="spc")engineeringChart(preview,r);}catch(e){preview.textContent=e.message;}};
    grid.after(preview);f.addEventListener("input",PlannerPerf.debounce(update));update();
  }
  let maintenanceDone = false;
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { __copy, ...base } = initial;
      const r = {
        ...base,
        photos:photos.value(),
        id: record?.id || uniqueId(),
        kind,
        updated: Date.now(),
        source: record?.source || source?.id || "",
        sourceKind:
          record?.sourceKind ||
          (source && Object.hasOwn(productionFields, source.kind)
            ? "production"
            : "fault"),
      };
      for (const [k, c] of Object.entries(fields))
        r[k] = c.dataset.num ? readNum(c, c.dataset.label) : c.value.trim();
      if (!r.title) throw Error("Titel erforderlich.");
      if(kind==="spc") { const spec=specControl.get(); if(spec){if(spec.id!==initial.parameterSpec?.id&&!activeParameters().some(x=>x.id===spec.id))throw Error("Vorgabe ist nicht mehr aktiv. Bitte aktuelle Revision auswählen.");r.parameterSpec=spec;cleanParameterSpec(spec,r);r.source=spec.id;r.sourceKind="production";}else {delete r.parameterSpec;if(source?.kind==="parameter"){r.source="";r.sourceKind="fault";}} }
      if(kind==="parameter"){
        if(revisionFrom){const latest=latestParameters().find(x=>x.profileKey===revisionFrom.profileKey);if(!latest||latest.id!==revisionFrom.id)throw Error("Neuere Revision vorhanden. Bitte diese öffnen.");}
        r.profileKey=revisionFrom?.profileKey||r.id;r.revision=(revisionFrom?.revision||0)+1;
        if(revisionFrom&&(!r.result.trim()))throw Error("Änderungsgrund für neue Revision erforderlich.");
        if(revisionFrom&&parameterIdentity(r)!==parameterIdentity(revisionFrom))throw Error("Anlage, Station, Merkmal und Variante müssen für eine Revision gleich bleiben. Anderes Merkmal als neues Profil anlegen.");
      }
      if (kind === "maintenance" && maintenanceDone && (!r.last || !r.interval || !r.result.trim())) throw Error("Durchführung benötigt Datum, Intervall und Befund.");
      if (kind === "maintenance" && maintenanceDone && r.last)
        r.history = [
          { date: r.last, note: r.result || "", by: r.owner || "" },
          ...(initial.history || []),
        ];
      if (
        kind === "oee" &&
        productionRecords.some(
          (x) =>
            x.kind === "oee" &&
            x.id !== r.id &&
            x.date === r.date &&
            x.line.toLowerCase() === r.line.toLowerCase() &&
            x.shift.toLowerCase() === r.shift.toLowerCase(),
        )
      )
        throw Error(
          "Für diese Anlage, Datum und Schicht existiert bereits ein OEE-Eintrag.",
        );
      await commitProduction(
        record
          ? productionRecords.map((x) => (x.id === r.id ? r : x))
          : [r, ...productionRecords],
      );
      d.close();
      openWorkTab(kind === "checklist" ? "tool:checklist" : kind);
      if (
        kind === "oee" &&
        (r.date < plusDays(todayKey(), -29) || r.date > todayKey())
      ) {
        productionFilter.days = "all";
        renderExtra();
      }
      toast("Eintrag gespeichert.");
    } catch (e) {
      err.textContent = "Nicht gespeichert: " + e.message;
    }
  };
  d.append(f);
  if(typeof TextScanner!=="undefined")TextScanner.attach(f,f.firstElementChild);
  if (record) {
    const options = node("div", undefined, "tools");
    if (record.source && sourceRecord(record))
      options.append(
        button("Quelle anzeigen", () => {
          const r = sourceRecord(record);
          d.close();
          setTimeout(
            () =>
              record.sourceKind === "production"
                ? openProductionEditor(r.kind, r)
                : openWorkEditor(r.kind, r),
            0,
          );
        }),
      );
    for (const k of ["analysis", "kvp", "experiment", "knowledge", "eightd", "fmea"].filter(
      (k) => k !== kind,
    ))
      options.append(
        button("→ " + productionKinds[k][0], () => {
          d.close();
          setTimeout(() => openProductionEditor(k, null, record), 0);
        }),
      );
    if (kind === "maintenance")
      options.append(
        button("Wartung heute durchgeführt", () => {
          // V5.2: Durchführung wird beim Speichern in die Wartungshistorie übernommen.
          maintenanceDone = true;
          fields.last.value = todayKey();
          if (fields.interval.value && +fields.interval.value > 0)
            fields.due.value = plusDays(todayKey(), +fields.interval.value);
          fields.status.value = "open";
          fields.result.focus();
          toast("Befund eintragen und speichern – wird in die Historie übernommen.");
        }),
      );
    options.append(button("⎙ Drucken / PDF", () => PrintCenter.record(kind, record)));
    if (kind !== "parameter")
      options.append(button("Duplizieren", () => {
        d.close();
        setTimeout(() => openProductionEditor(kind, null, null, null, duplicateProduction(record)), 0);
      }));
    options.append(
      button("Als Aufgabe übernehmen", () => {
        d.close();
        openEditor(null, record.due || record.date, record.title);
        $("taskNotes").value = [
          record.line,
          record.station,
          record.action,
          record.target,
        ]
          .filter(Boolean)
          .join("\n");
      }),
      button(
        "Löschen",
        async () => {
          if (
            !confirm(
              "Produktionseintrag löschen? Verknüpfungen bleiben als Hinweis erhalten.",
            )
          )
            return;
          try {
            await commitProduction(
              productionRecords.filter((x) => x.id !== record.id),
            );
            d.close();
            renderExtra();
            toast("Gelöscht.");
          } catch (e) {
            err.textContent = e.message;
          }
        },
        "danger",
      ),
    );
    d.append(editorActions(options,"Weitere Aktionen"));
  }
  if (kind === "maintenance" && record?.history?.length) {
    const h = node("details", undefined, "create-disclosure");
    h.append(node("summary", `Wartungshistorie · ${record.history.length} Durchführungen`));
    for (const x of record.history)
      h.append(
        node(
          "p",
          fmt(x.date) + (x.by ? " · " + x.by : "") + (x.note ? " – " + x.note : ""),
          "muted",
        ),
      );
    d.append(h);
  }
  d.addEventListener("close", () => d.remove(), { once: true });
  document.body.append(d);
  d.showModal();
}
// V5.2: CSV für Excel (Semikolon, Dezimalkomma, UTF-8 mit BOM).
function csvCell(v) {
  if (v === null || v === undefined) return "";
  let s =
    typeof v === "number"
      ? v.toLocaleString("de-DE", { useGrouping: false, maximumFractionDigits: 4 })
      : String(v);
  if (/^(?:[\s\uFEFF]*[=+\-@]|[\t\r\n])/.test(s) && typeof v !== "number") s = "'" + s; // Formel-Injektion verhindern
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCsv(name, head, rows) {
  const text =
    "\ufeff" +
    [head, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n") +
    "\r\n";
  return download(name, text, "text/csv;charset=utf-8");
}
function renderOeeStats(panel, rows) {
  if (!rows.length) {
    panel.append(
      node(
        "p",
        "Noch keine OEE-Daten. Keine Schätzung aus Störungszeiten.",
        "muted",
      ),
    );
    return;
  }
  panel.append(button("⎙ OEE-Bericht drucken", () => PrintCenter.open("oee", { days: productionFilter.days, line: productionFilter.line })));
  panel.append(
    button("OEE-Daten als CSV (Excel)", () =>
      exportCsv(
        "OEE_" + todayKey() + ".csv",
        ["Datum", "Anlage", "Schicht", "Planzeit (min)", "Stillstand (min)", "Ideale Zykluszeit (s)", "Gesamt (Stk)", "N.I.O. (Stk)", "Verfügbarkeit %", "Leistung %", "Qualität %", "OEE %"],
        rows
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((r) => {
            const v = oeeValues(r),
              p = (x) => (x === null ? null : Math.round(x * 1000) / 10);
            return [fmt(r.date), r.line, r.shift, r.planned, r.down, r.cycle, r.total, r.reject, p(v.a), p(v.p), p(v.q), p(v.o)];
          }),
      ),
    ),
  );
  const values = rows.map(oeeValues),
    sum = (k) => values.reduce((n, x) => n + x[k], 0),
    p = sum("planned"),
    run = sum("run"),
    ideal = sum("ideal");
  prodMetrics(panel, [
    ["OEE", pct(sum("goodIdeal") / p)],
    ["Verfügbarkeit", pct(run / p)],
    ["Leistung", pct(run ? ideal / run : null)],
    [
      "Qualität (idealzeitgewichtet)",
      pct(ideal ? sum("goodIdeal") / ideal : null),
    ],
  ]);
  panel.append(
    node(
      "p",
      "Gewichtet nach Produktions- und idealer Stückzeit. " +
        rows.length +
        " Schichtdatensätze.",
      "muted",
    ),
  );
  const groups = new Map();
  for (const r of rows) {
    const key =
        productionFilter.days === "365" || productionFilter.days === "all"
          ? r.date.slice(0, 7)
          : r.date,
      a = groups.get(key) || { p: 0, g: 0 };
    const v = oeeValues(r);
    a.p += v.planned;
    a.g += v.goodIdeal;
    groups.set(key, a);
  }
  const days = [...groups].sort(([a], [b]) => a.localeCompare(b));
  const chart = node("div", undefined, "prod-chart");
  chart.append(
    node(
      "h3",
      "OEE " +
        (productionFilter.days === "365" || productionFilter.days === "all"
          ? "Monatstrend"
          : "Tagestrend"),
    ),
  );
  for (const [k, v] of days.slice(-90)) {
    chart.append(
      prodBar(
        k.length === 7 ? k.slice(5) + "/" + k.slice(0, 4) : fmt(k),
        v.g / v.p,
        pct(v.g / v.p),
      ),
    );
  }
  if (days.length > 90)
    chart.append(
      node(
        "p",
        "Letzte 90 Zeitpunkte; Kennzahlen berücksichtigen den gesamten Filter.",
        "muted",
      ),
    );
  panel.append(chart);
}
function prodBar(label, ratio, detail) {
  const r = node("div", undefined, "prod-bar"),
    head = node("div", undefined, "bar");
  head.append(node("span", label), node("strong", detail));
  const track = node("div", undefined, "prod-track"),
    fill = node("div");
  fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + "%";
  track.append(fill);
  r.append(head, track);
  return r;
}
function faultGroupParts(r, mode) {
  return mode === "category"
    ? [r.category || "Ohne Kategorie"]
    : mode === "line"
      ? [r.line || "Ohne Anlage"]
      : mode === "station"
        ? [r.line || "Ohne Anlage", r.station]
        : [r.line, r.station, r.title];
}
function faultGroups(rows, mode = "title") {
  const groups = new Map(),
    norm = (s) => (s || "").trim().toLocaleLowerCase("de").replace(/\s+/g, " ");
  for (const r of rows) {
    const parts = faultGroupParts(r, mode),
      key = parts.map(norm).join("\u001f");
    const g = groups.get(key) || {
      title: parts.filter(Boolean).join(" · "),
      count: 0,
      minutes: 0,
      known: 0,
      latest: r,
    };
    g.count++;
    if (r.minutes !== null) {
      g.minutes += r.minutes;
      g.known++;
    }
    if ((r.date + (r.time || "")) > (g.latest.date + (g.latest.time || ""))) g.latest = r;
    groups.set(key, g);
  }
  return [...groups.values()];
}
function renderPareto(panel) {
  prodFilterUI(panel, { metric: true });
  panel.append(button("⎙ Pareto-Bericht drucken", () => PrintCenter.open("pareto", { days: productionFilter.days, line: productionFilter.line, group: productionFilter.group, metric: productionFilter.metric }), "print-inline"));
  const matches = productionMatcher();
  const rows = workRecords.filter((r) => r.kind === "fault" && matches(r)),
    groups = faultGroups(rows, productionFilter.group),
    key = productionFilter.metric;
  groups.sort((a, b) => b[key] - a[key]);
  const total = groups.reduce((n, g) => n + g[key], 0),
    known = rows.filter((r) => r.minutes !== null).length;
  prodMetrics(panel, [
    ["Störungen", String(rows.length)],
    [
      "Stillstandsminuten (erfasst)",
      String(rows.reduce((n, r) => n + (r.minutes ?? 0), 0)),
    ],
    [
      "Ø erfasste Dauer",
      known
        ? (
            rows.reduce((n, r) => n + (r.minutes ?? 0), 0) / known
          ).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " min"
        : "–",
      known + "/" + rows.length + " mit Dauer",
    ],
    [
      "Wiederholgruppen",
      productionFilter.group === "title"
        ? String(groups.filter((g) => g.count >= productionFilter.repeat).length)
        : "–",
    ],
  ]);
  panel.append(
    node(
      "p",
      ({ title: "Gruppierung nach Anlage, Station und gleichlautendem Titel.", category: "Gruppierung nach Fehlerkategorie (Fehlerkatalog im Störungseintrag).", line: "Gruppierung nach Anlage.", station: "Gruppierung nach Anlage und Station." })[productionFilter.group] + " Fehlende Zeiten zählen nicht als gemessener Nullstillstand; überlappende Meldungen können doppelt zählen.",
      "muted",
    ),
  );
  let cum = 0;
  for (const g of groups.slice(0, 20)) {
    // V5.1: A-Klasse = Gruppen, die zusammen die ersten 80 % ausmachen.
    const aClass = total > 0 && cum < 0.8 * total;
    cum += g[key];
    const c = node("article", undefined, "work-card");
    c.append(
      prodBar(
        g.title,
        total ? g[key] / total : 0,
        `${g[key]} ${key === "minutes" ? "min" : "×"}`,
      ),
      node(
        "small",
        `Kumuliert ${total ? pct(cum / total) : "–"} · ${g.count} Meldungen · ${g.known} mit Zeit`,
        "muted",
      ),
    );
    if (aClass) c.append(node("span", "A-Schwerpunkt (bis 80 %)", "tag"));
    if (productionFilter.group === "title" && g.count >= productionFilter.repeat)
      c.append(node("span", "Wiederholfehler-Kandidat", "tag high"));
    c.append(
      button("KVP aus Meldung anlegen", () =>
        openProductionEditor("kvp", null, g.latest),
      ),
    );
    panel.append(c);
  }
  if (!groups.length)
    panel.append(node("p", "Keine Störungen im Zeitraum.", "empty"));
  if (rows.length)
    panel.append(
      button("Störungen als CSV (Excel)", () =>
        exportCsv(
          "Stoerungen_" + todayKey() + ".csv",
          ["Datum", "Uhrzeit", "Schicht", "Anlage", "Station", "Kategorie", "Titel", "Stillstand (min)", "Ursache", "Maßnahme", "Status"],
          rows
            .slice()
            .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
            .map((r) => [fmt(r.date), r.time, r.shift, r.line, r.station, r.category, r.title, r.minutes, r.cause, r.action, statuses[r.status]]),
        ),
      ),
    );
  if (groups.length > 20)
    panel.append(
      node(
        "p",
        "Top 20 angezeigt; Gesamtwerte enthalten alle Gruppen.",
        "muted",
      ),
    );
}
function renderSavings(panel) {
  const g = node("div", undefined, "formgrid"),
    fields = {};
  for (const [k, l, v] of [
    ["before", "Stillstand vorher (min/Tag)", ""],
    ["after", "Stillstand nachher (min/Tag)", ""],
    ["days", "Produktionstage/Jahr", "250"],
    ["cost", "Maschinenkostensatz (€/h)", ""],
  ]) {
    const c = numInput(v);
    fields[k] = c;
    g.append(hubField(l, c));
  }
  const result = node("div");
  function calc() {
    result.replaceChildren();
    let v;
    try {
      v = Object.fromEntries(
        Object.entries(fields).map(([k, x]) => [k, readNum(x)]),
      );
    } catch (e) {
      v = null;
    }
    if (!v || Object.values(v).some((x) => x === null || x < 0)) {
      result.append(
        node("p", "Alle vier nichtnegativen Werte eingeben.", "muted"),
      );
      return;
    }
    const h = ((v.before - v.after) * v.days) / 60;
    prodMetrics(result, [
      [
        "Zeitgewinn / Jahr",
        h.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " h",
      ],
      [
        "Rechnerisches Potenzial / Jahr",
        (h * v.cost).toLocaleString("de-DE", {
          style: "currency",
          currency: "EUR",
        }),
      ],
    ]);
  }
  Object.values(fields).forEach((c) => (c.oninput = calc));
  panel.append(
    g,
    result,
    node(
      "p",
      "Kalkulatorischer Nutzen, keine garantierte Kosteneinsparung. Negative Werte bedeuten Mehrverlust.",
      "muted",
    ),
  );
  calc();
}

/* V5.9: bounded, local JPEG attachments. Stored in the parent row, so backups,
   revision checks and deletes are atomic without a schema migration. */
const PHOTO_MAX=3, PHOTO_BYTES=250*1024, PHOTO_SOURCE_MAX=20*1024*1024;
function cleanPhotos(raw){
  if(raw==null)return [];
  if(!Array.isArray(raw)||raw.length>PHOTO_MAX)throw Error('Maximal drei Bilder je Eintrag.');
  const ids=new Set();
  return raw.map(x=>{
    const prefix='data:image/jpeg;base64,';
    if(!x||typeof x.id!=='string'||!x.id.trim()||x.id.length>180||ids.has(x.id)||typeof x.caption!=='string'||x.caption.length>180||typeof x.data!=='string'||!x.data.startsWith(prefix)||x.data.length>prefix.length+4*Math.ceil(PHOTO_BYTES/3))throw Error('Ungültiger Bildanhang.');
    const encoded=x.data.slice(prefix.length);
    if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)||encoded.length%4!==0)throw Error('Ungültige Bildkodierung.');
    let bytes;try{bytes=atob(encoded);}catch(e){throw Error('Ungültige Bildkodierung.');}
    if(bytes.length>PHOTO_BYTES||bytes.length<4||bytes.charCodeAt(0)!==255||bytes.charCodeAt(1)!==216||bytes.charCodeAt(bytes.length-2)!==255||bytes.charCodeAt(bytes.length-1)!==217||btoa(bytes)!==encoded)throw Error('Ungültiges oder zu großes JPEG.');
    ids.add(x.id);return {id:x.id,caption:x.caption,data:x.data};
  });
}
function photoProperty(raw){const photos=cleanPhotos(raw);return photos.length?{photos}:{};}
async function compressPhoto(file){
  if(!file||file.size<1||file.size>PHOTO_SOURCE_MAX)throw Error('Bilddatei darf höchstens 20 MB groß sein.');
  if(file.type&&!file.type.startsWith('image/'))throw Error('Bitte eine Bilddatei auswählen.');
  // SVG and other active formats are not accepted; never insert source bytes into DOM.
  const header=new Uint8Array(await file.slice(0,16).arrayBuffer());
  const jpeg=header[0]===255&&header[1]===216;
  const png=header[0]===137&&header[1]===80&&header[2]===78&&header[3]===71;
  const webp=String.fromCharCode(...header.slice(0,4))==='RIFF'&&String.fromCharCode(...header.slice(8,12))==='WEBP';
  const heif=String.fromCharCode(...header.slice(4,8))==='ftyp'&&/^(heic|heix|hevc|hevx|mif1|msf1|avif|avis)$/.test(String.fromCharCode(...header.slice(8,12)));
  if(!jpeg&&!png&&!webp&&!heif)throw Error('Unterstützt: JPEG, PNG, WebP sowie HEIF/AVIF, falls der Browser sie lesen kann.');
  const url=URL.createObjectURL(file), img=new Image();
  try{
    await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(Error('Bild nicht lesbar. Bitte als JPEG oder PNG auswählen.'));img.src=url;});
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>50000000)throw Error('Bildauflösung zu groß (maximal 50 Megapixel).');
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Bildverarbeitung nicht verfügbar.');
    try{
      for(const edge of [1600,1280,1024,800]){
        const scale=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight));
        canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
        for(const q of [.85,.72,.60]){
          const data=canvas.toDataURL('image/jpeg',q);
          if(data.startsWith('data:image/jpeg;base64,')&&atob(data.split(',')[1]).length<=PHOTO_BYTES)return cleanPhotos([{id:uniqueId(),caption:'',data}])[0];
        }
      }
      throw Error('Bild zu detailreich. Bitte einen kleineren Bildausschnitt verwenden.');
    }finally{canvas.width=canvas.height=1;}
  }finally{URL.revokeObjectURL(url);}
}
function photoEditor(initial){
  let photos=cleanPhotos(initial),pending=false;
  const element=node('details',undefined,'photo-editor create-disclosure'), summary=node('summary'), body=node('div',undefined,'photo-body');
  const info=node('p','Bis zu 3 Bilder · komprimierte JPEG-Kopie (max. 250 KB je Bild). Original separat aufbewahren. Änderungen werden erst mit Speichern übernommen.','muted');
  const input=node('input');input.type='file';input.accept='image/*';input.multiple=true;input.hidden=true;input.setAttribute('aria-label','Bilddateien auswählen');
  const add=button('+ Bild hinzufügen',()=>input.click(),'photo-add');
  const status=node('p',undefined,'photo-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const list=node('div',undefined,'photo-list');
  function draw(){
    summary.textContent='Bilddokumentation · '+photos.length+'/'+PHOTO_MAX;
    add.disabled=pending||photos.length>=PHOTO_MAX;list.replaceChildren();
    for(const photo of photos){
      const card=node('div',undefined,'photo-card');
      const img=node('img');img.src=photo.data;img.alt=photo.caption||'Bildanhang';img.loading='lazy';img.className='photo-preview';
      const toggle=button('Vergrößern',()=>{const enlarged=img.classList.toggle('expanded');toggle.textContent=enlarged?'Verkleinern':'Vergrößern';},'photo-zoom');
      const caption=makeInput('text',photo.caption,180);caption.placeholder='Bildbeschreibung, z. B. Vorher / Nachher';caption.addEventListener('input',()=>{photo.caption=caption.value;img.alt=photo.caption||'Bildanhang';});
      const remove=button('Entfernen',()=>{if(pending)return;photos=photos.filter(x=>x.id!==photo.id);draw();},'photo-remove');
      card.append(img,hubField('Bildbeschreibung',caption));
      const actions=node('div',undefined,'photo-actions');actions.append(toggle,remove);card.append(actions);list.append(card);
    }
  }
  input.onchange=async()=>{
    if(pending)return;
    const files=[...input.files];input.value='';if(!files.length)return;
    if(files.length+photos.length>PHOTO_MAX){status.textContent='Maximal drei Bilder. Bitte weniger Bilder auswählen.';return;}
    pending=true;add.disabled=true;status.textContent='Bilder werden lokal verarbeitet …';
    try{const result=[];for(const file of files)result.push(await compressPhoto(file));photos.push(...result);status.textContent='Bilder hinzugefügt. Eintrag speichern.';}
    catch(e){status.textContent='Nicht hinzugefügt: '+e.message;}
    finally{pending=false;draw();}
  };
  body.append(info,input,add,status,list);element.append(summary,body);draw();
  return {element,value(){if(pending)throw Error('Bildverarbeitung läuft noch. Bitte danach speichern.');return cleanPhotos(photos);}};
}
function editorActions(content,title){const d=node('details',undefined,'editor-actions create-disclosure');d.append(node('summary',title),content);return d;}
function compactProductionFields(grid,fields,kind){
  // Keep the main capture fields visible and group later process phases.
  const groups={
    kvp:[['Ursache & Maßnahmen',['cause','immediate','action']],['Wirksamkeit & Standardisierung',['before','after','unit','result','standard']]],
    analysis:[['5-Why – Ursachenfragen',['why1','why2','why3','why4','why5']],['6M – Einflussfaktoren',['m0','m1','m2','m3','m4','m5']]],
    fmea:[['Maßnahmen & Neubewertung',['action','result','severityAfter','occurrenceAfter','detectionAfter']]],
    eightd:[['D4–D6 · Ursachen & Korrekturmaßnahmen',['cause','d5','action']],['D7–D8 · Standardisierung & Abschluss',['d7','result']]],
    smed:[['Maßnahmen & Wirksamkeit',['action','result']]],
    experiment:[['Versuchsauswertung & Freigabe',['sample','reject','result','rollback','approval','approver']]],
  };
  function section(title,keys){
    const details=node('details',undefined,'editor-meta create-disclosure wide'), inner=node('div',undefined,'formgrid prod-editor-grid');
    details.append(node('summary',title),inner);
    const wraps=keys.map(k=>fields[k]?.closest('.field')).filter(Boolean);
    if(!wraps.length)return;
    grid.insertBefore(details,wraps[0]);
    for(const wrap of wraps)inner.append(wrap);
  }
  section('Weitere Angaben (Schicht, Verantwortlich, Termin)',kind==='oee'?['owner','due']:['shift','owner','due']);
  for(const [title,keys] of groups[kind]||[])section(title,keys);
  grid.closest('form')?.addEventListener('invalid',e=>{const d=e.target.closest('details');if(d)d.open=true;},true);
}

/* V6.0: revisioned process specifications and frozen measurement context. */
function parameterIdentity(r){return [r.line,r.station,r.title,r.variant].map(v=>String(v||'').trim().toLocaleLowerCase('de')).join('\u001f');}
function validateParameter(r){
  if(!r.line.trim()||!r.unit.trim())throw Error('Parameter: Anlage und Einheit erforderlich.');
  if([r.target,r.actual,r.lsl,r.usl].some(v=>v!=null&&(!Number.isFinite(v)||Math.abs(v)>1e12)))throw Error('Parameter: Zahlenbereich überschritten.');
  if(r.lsl!=null&&r.usl!=null&&r.lsl>=r.usl)throw Error('Untere Grenze muss kleiner als obere Grenze sein.');
  if(r.target!=null&&((r.lsl!=null&&r.target<r.lsl)||(r.usl!=null&&r.target>r.usl)))throw Error('Sollwert muss innerhalb der hinterlegten Spezifikation liegen.');
  if(r.approval==='Freigegeben'&&(!r.reference.trim()||(r.target==null&&r.lsl==null&&r.usl==null)))throw Error('Freigabestatus benötigt Vorgabereferenz und mindestens einen Soll- oder Grenzwert.');
}
function validateParameterHistory(rows){
  const groups=new Map(), identities=new Map();
  for(const r of rows.filter(r=>r.kind==='parameter')){
    const key=parameterIdentity(r), previous=identities.get(key);
    if(previous&&previous!==r.profileKey)throw Error('Parameterprofil für Anlage, Station, Merkmal und Variante existiert bereits. Neue Revision verwenden.');
    identities.set(key,r.profileKey);
    const g=groups.get(r.profileKey)||[];g.push(r);groups.set(r.profileKey,g);
  }
  for(const g of groups.values()){
    g.sort((a,b)=>a.revision-b.revision);
    for(let i=0;i<g.length;i++)if(g[i].revision!==i+1||parameterIdentity(g[i])!==parameterIdentity(g[0]))throw Error('Parameterhistorie: fehlende, doppelte oder unpassende Revision.');
  }
  // Stored context remains meaningful even if a historical import lacks the profile.
  const profiles=new Map(rows.filter(r=>r.kind==='parameter').map(r=>[r.id,r]));
  for(const r of rows.filter(r=>r.kind==='spc'&&r.parameterSpec)){
    const p=profiles.get(r.parameterSpec.id);
    if(p&&JSON.stringify(parameterSnapshot(p))!==JSON.stringify(r.parameterSpec))throw Error('Messreihe: gespeicherte Vorgabe stimmt nicht mit referenzierter Revision überein.');
  }
}
function latestParameters(rows=productionRecords){const m=new Map();for(const r of rows)if(r.kind==='parameter'&&(!m.has(r.profileKey)||m.get(r.profileKey).revision<r.revision))m.set(r.profileKey,r);return [...m.values()];}
// Latest draft does not implicitly invalidate an earlier released revision; explicit archive does.
function activeParameters(rows=productionRecords){const m=new Map();for(const r of rows)if(r.kind==='parameter'&&r.approval!=='Entwurf'&&(!m.has(r.profileKey)||m.get(r.profileKey).revision<r.revision))m.set(r.profileKey,r);return [...m.values()].filter(r=>r.approval==='Freigegeben');}
function parameterSnapshot(p){return {id:p.id,profileKey:p.profileKey,revision:p.revision,title:p.title,line:p.line,station:p.station,variant:p.variant,unit:p.unit,target:p.target,lsl:p.lsl,usl:p.usl,reference:p.reference,date:p.date};}
function cleanParameterSpec(x,r){
  if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Ungültiger Grenzwertschnappschuss.');
  const out={};for(const k of ['id','profileKey','title','line','station','variant','unit','reference','date']){if(typeof x[k]!=='string'||x[k].length>180)throw Error('Ungültige Parameterreferenz: '+k);out[k]=x[k];}
  if(!out.id||!out.profileKey||!out.title.trim()||!out.line.trim()||!out.unit.trim()||!out.reference.trim()||!validDay(out.date)||!Number.isSafeInteger(x.revision)||x.revision<1)throw Error('Unvollständige Parameterreferenz.');
  for(const k of ['target','lsl','usl']){if(x[k]!==null&&(!Number.isFinite(x[k])||Math.abs(x[k])>1e12))throw Error('Ungültiger Grenzwert: '+k);out[k]=x[k];}
  out.revision=x.revision;
  if(out.target==null&&out.lsl==null&&out.usl==null)throw Error('Parameterreferenz ohne Vorgabe.');
  if(out.lsl!=null&&out.usl!=null&&out.lsl>=out.usl)throw Error('Ungültige Spezifikationsgrenzen.');
  if(out.target!=null&&((out.lsl!=null&&out.target<out.lsl)||(out.usl!=null&&out.target>out.usl)))throw Error('Ungültiger Sollwert.');
  if(r.parameter!==out.title||r.unit!==out.unit||r.line!==out.line||r.station!==out.station||r.lsl!==out.lsl||r.usl!==out.usl)throw Error('Messreihe und gespeicherte Spezifikation stimmen nicht überein.');
  return parameterSnapshot({...out});
}
function valText(v){return v==null?'–':v.toLocaleString('de-DE',{maximumFractionDigits:8});}
function specText(p){return `Soll ${valText(p.target)} · UG ${valText(p.lsl)} · OG ${valText(p.usl)} ${p.unit}`;}
function pointDisposition(v,p){if(v==null)return 'Nicht erfasst';if(p.lsl==null&&p.usl==null)return 'Keine Toleranz hinterlegt';return (p.lsl!=null&&v<p.lsl)||(p.usl!=null&&v>p.usl)?'N.I.O. (Spezifikation)':'Innerhalb hinterlegter Grenze(n)';}
function spcDisposition(r,v){return r.lsl==null&&r.usl==null?'Keine Spezifikationsbewertung möglich':v.ni?`N.I.O. · ${v.ni} von ${v.n} Einzelwerten außerhalb Spezifikation`:`Alle ${v.n} Einzelwerte innerhalb hinterlegter Grenze(n) · keine Freigabe`;}
function setupSPCProfile(grid,fields,initial,source){
  const box=node('section',undefined,'parameter-picker wide');box.append(node('h3','Grenzwerte / Parameterprofil'));
  let selected=initial.parameterSpec?structuredClone(initial.parameterSpec):null;
  const candidates=activeParameters().sort((a,b)=>[a.line,a.station,a.title,a.variant].join(' ').localeCompare([b.line,b.station,b.title,b.variant].join(' '),'de'));
  const selector=prodSelect([['','Manuelle Grenzwerte'],...candidates.map(p=>[p.id,`${p.line} · ${p.station||'–'} · ${p.title}${p.variant?' · '+p.variant:''} · R${p.revision}`])], '');
  selector.setAttribute('aria-label','Freigegebenes Parameterprofil');
  const info=node('p',undefined,'muted'), apply=button('Profil übernehmen',()=>{const p=candidates.find(x=>x.id===selector.value);if(!p){selected=null;sync(false);return;}selected=parameterSnapshot(p);sync(true);});
  const sync=(fill)=>{for(const k of ['line','station','parameter','unit','lsl','usl']){const c=fields[k];c.readOnly=!!selected;if(fill&&selected){const v=k==='parameter'?selected.title:selected[k];c.value=v==null?'':String(v).replace(c.dataset.num?'.':'\u0000',',');}}
    info.textContent=selected?`Gebunden: ${selected.title} · Revision ${selected.revision} · ${selected.variant||'ohne Variante'} · ${specText(selected)} · Quelle: ${selected.reference}`:'Manuell: Spezifikationsgrenzen unten selbst eingeben (Dezimalkomma möglich). Ohne Grenzen keine I.O./N.I.O.-Bewertung.';
    if(selected&&candidates.some(p=>p.id===selected.id))selector.value=selected.id;
    fields.samples.dispatchEvent(new Event('input',{bubbles:true}));
  };
  if(initial.parameterSpec){box.append(node('p','Gespeicherte Messreihe: Vorgaberevision bleibt unverändert. Für eine neue Revision eine neue Messreihe anlegen.','muted'),info);}else box.append(hubField('Profil auswählen',selector),apply,info);grid.prepend(box);
  if(!selected&&source?.kind==='parameter'&&source.approval==='Freigegeben'&&candidates.some(p=>p.id===source.id))selected=parameterSnapshot(source);
  sync(!!selected&&!initial.parameterSpec);
  return {get:()=>selected?structuredClone(selected):null};
}
function renderParameters(panel){
  panel.append(node('p','Freigegebene Prozessvorgaben selbst dokumentieren. Jede Änderung erzeugt eine neue Revision. Keine Änderung an SPS, Roboter oder Maschinensteuerung.','muted'),button('+ Parameterprofil',()=>openProductionEditor('parameter'),'primary'));
  const line=prodSelect([['','Alle Anlagen'],...prodLines().map(x=>[x,x])],productionFilter.line), query=makeInput('search','',180), list=node('div',undefined,'work-list');query.placeholder='Merkmal, Station, Variante …';panel.append(hubField('Anlage',line),query,button('⎙ Einstellblatt drucken',()=>PrintCenter.open('parameters',{line:line.value})),list);
  const render=()=>{list.replaceChildren();const active=new Map(activeParameters().map(p=>[p.profileKey,p]));const q=query.value.trim().toLocaleLowerCase('de');const rows=latestParameters().filter(r=>(!line.value||r.line===line.value)&&[r.title,r.line,r.station,r.variant,r.unit,r.reference].join(' ').toLocaleLowerCase('de').includes(q)).sort((a,b)=>a.line.localeCompare(b.line)||a.title.localeCompare(b.title));list.append(node('p',rows.length+' Parameterprofile','muted'));if(!rows.length)list.append(node('p','Noch keine Profile in dieser Auswahl. Es sind keine Beispielgrenzen vorbelegt.','empty'));
    const page= Math.max(0,Math.min(productionPage,Math.ceil(rows.length/PAGE)-1));productionPage=page;
    for(const r of rows.slice(page*PAGE,(page+1)*PAGE)){const c=node('article',undefined,'work-card');c.append(node('small',[r.line,r.station,r.variant].filter(Boolean).join(' · '),'muted'),button(r.title,()=>openParameterDetail(r),'task-title-link'),node('p',`Neueste Revision ${r.revision} · ${r.approval} · ${specText(r)}`));const a=active.get(r.profileKey);c.append(node('small',a?`Messvorgabe aktiv: R${a.revision}`:'Keine freigegebene Messvorgabe','muted'));if(r.actual!=null)c.append(node('p',`Ist-Einstellwert: ${valText(r.actual)} ${r.unit} · ${pointDisposition(r.actual,r)}`));if(a)c.append(button('Messreihe erfassen',()=>openProductionEditor('spc',null,a)));list.append(c);}
    if(rows.length>PAGE){const p=node('div',undefined,'pager');p.append(button('‹',()=>{productionPage=Math.max(0,page-1);render();}),node('span',`${page+1} / ${Math.ceil(rows.length/PAGE)}`),button('›',()=>{productionPage=Math.min(Math.ceil(rows.length/PAGE)-1,page+1);render();}));list.append(p);}
  };line.onchange=()=>{productionPage=0;render();};query.oninput=PlannerPerf.debounce(()=>{productionPage=0;render();});render();
}
function openParameterDetail(r){
  if(document.querySelector('dialog[open]'))return;
  const d=node('dialog');d.id='parameterDetail';const h=node('div',undefined,'bar');h.append(node('h2',r.title),button('✕',()=>d.close()));d.append(h,node('p',[r.line,r.station,r.variant].filter(Boolean).join(' · '),'muted'),node('p',`Revision ${r.revision} · ${r.approval} · ${fmt(r.date)}`),node('p',specText(r)),node('p',`Ist-Einstellwert: ${valText(r.actual)} ${r.unit} · ${pointDisposition(r.actual,r)}`),node('p','Vorgabe: '+(r.reference||'Nicht angegeben')),node('p',r.result||'Kein Änderungsgrund dokumentiert.','muted'));
  const current=latestParameters().find(x=>x.profileKey===r.profileKey),active=activeParameters().find(x=>x.profileKey===r.profileKey);
  const actions=node('div',undefined,'tools');actions.append(button('⎙ Drucken',()=>PrintCenter.record('parameter',r)));if(current)actions.append(button('+ Neue Revision',()=>{d.close();setTimeout(()=>openProductionEditor('parameter',null,null,current),0);},'primary'));if(active)actions.append(button('Messreihe erfassen',()=>{d.close();setTimeout(()=>openProductionEditor('spc',null,active),0);}));d.append(actions);
  if(r.photos?.length){const ph=node('details',undefined,'create-disclosure');ph.append(node('summary',`Bilder · ${r.photos.length}`));for(const x of r.photos){const im=node('img');im.src=x.data;im.alt=x.caption||'Bildanhang';im.className='photo-preview';ph.append(im,node('p',x.caption||'','muted'));}d.append(ph);}
  const history=node('details',undefined,'create-disclosure');const revisions=productionRecords.filter(x=>x.kind==='parameter'&&x.profileKey===r.profileKey).sort((a,b)=>b.revision-a.revision);history.append(node('summary',`Revisionshistorie · ${revisions.length}`));for(const x of revisions){const c=node('div',undefined,'work-card');c.append(node('strong',`R${x.revision} · ${x.approval} · ${fmt(x.date)}`),node('p',specText(x)),node('small',(x.reference||'Keine Vorgabe')+' · '+(x.result||'–'),'muted'));if(x.id!==r.id)c.append(button('Revision ansehen',()=>{d.close();setTimeout(()=>openParameterDetail(x),0);}));history.append(c);}d.append(history,node('p','Archivierung: neue Revision mit Status Archiviert speichern. Frühere Messreihen behalten ihre Vorgaberevision.','muted'));d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
/* Cross-module views: no synthetic production values. */
function technicalRecords(){return [...workRecords.map(r=>({r,label:workKinds[r.kind]?.[0]||r.kind,open:()=>openWorkEditor(r.kind,r)})),...productionRecords.map(r=>({r,label:r.kind==='etvarchive'?r.sourceType+' · ETV':productionKinds[r.kind]?.[0]||r.kind,open:()=>openProductionEditor(r.kind,r)}))];}
function drawRecordCards(host,rows,empty='Keine Einträge.',page=0,rerender=null){host.replaceChildren(node('p',rows.length+' Einträge','muted'));if(!rows.length)host.append(node('p',empty,'empty'));for(const x of rows.slice(page*PAGE,(page+1)*PAGE)){const c=node('article',undefined,'work-card');c.append(node('small',[x.label,x.r.date?fmt(x.r.date):'',x.r.line,x.r.station].filter(Boolean).join(' · '),'muted'),button(x.r.title||x.r.name||'Eintrag',x.open,'task-title-link'));host.append(c);}if(rows.length>PAGE&&rerender){const g=node('div',undefined,'pager');const a=button('‹',()=>rerender(page-1)),b=button('›',()=>rerender(page+1));a.disabled=page===0;b.disabled=page+1>=Math.ceil(rows.length/PAGE);g.append(a,node('span',`${page+1} / ${Math.ceil(rows.length/PAGE)}`),b);host.append(g);}}
function renderAsset(panel){
  const lines=prodLines(),line=prodSelect(lines.map(x=>[x,x]),productionFilter.line||lines[0]),kind=prodSelect([['meldungen','Störungsmeldungen & Service'],['','Alle technischen Einträge'],...Object.entries(workKinds).filter(([k])=>k!=='fault').map(([k,v])=>[k,v[0]]),...Object.keys(productionFields).filter(k=>k!=='etvarchive').map(k=>[k,productionKinds[k][0]])],'meldungen');const host=node('div');panel.append(hubField('Anlage',line),hubField('Eintragsart',kind),button('⎙ Anlagenakte drucken',()=>PrintCenter.open('asset',{line:line.value})),host);
  const draw=()=>{host.replaceChildren();if(kind.value==='meldungen'){ETVArchive.renderMessages(host,{fixedLine:line.value,showImport:true});return;}const q=makeInput('search','',180),list=node('div',undefined,'work-list');q.placeholder='Station oder Stichwort';host.append(q,list);const rows=technicalRecords().filter(x=>x.r.line===line.value);const show=(page=0)=>{const term=q.value.trim().toLocaleLowerCase('de'),found=rows.filter(x=>(!kind.value||x.r.kind===kind.value)&&searchableRecord(x.r).includes(term)).sort((a,b)=>String(a.r.station||'').localeCompare(String(b.r.station||''),'de',{numeric:true})||b.r.date.localeCompare(a.r.date));drawRecordCards(list,found,'Keine technischen Einträge zur Anlage.',Math.max(0,page),show);};q.oninput=PlannerPerf.debounce(()=>show());show();};line.onchange=()=>{productionFilter.line=line.value;draw();};kind.onchange=draw;draw();
}
function searchableRecord(r){return Object.entries(r).filter(([k,v])=>!['photos','id','updated'].includes(k)&&typeof v==='string').map(([,v])=>v).join(' ').toLocaleLowerCase('de');}
function renderGlobalSearch(panel){
  const q=makeInput('search','',180),list=node('div',undefined,'work-list');q.placeholder='Fehlercode, Aufgabe, Merkmal, Anlage …';panel.append(node('p','Lokale Textsuche über Aufgaben, Projekte, Notizen und technische Datensätze. Fotos werden nicht analysiert.','muted'),q,list);
  const draw=(page=0)=>{const term=q.value.trim().toLocaleLowerCase('de');if(!term){list.replaceChildren(node('p','Suchbegriff eingeben.','empty'));return;}
    const rows=[...technicalRecords(),...data.map(r=>({r,label:'Aufgabe / Termin',open:()=>openEditor(r)})),...projects.map(r=>({r,label:'Projekt',open:()=>{hubTab='projects';projectPage=Math.floor(projects.findIndex(x=>x.id===r.id)/PAGE);setView('hub');}})),...notes.map(r=>({r,label:'Notiz',open:()=>{hubTab='notes';notePage=Math.floor(notes.findIndex(x=>x.id===r.id)/PAGE);setView('hub');}}))].filter(x=>term.split(/\s+/).every(t=>searchableRecord(x.r).includes(t))).sort((a,b)=>String(b.r.date||'').localeCompare(String(a.r.date||'')));drawRecordCards(list,rows,'Keine Treffer.',Math.max(0,page),draw);};q.oninput=PlannerPerf.debounce(()=>draw());draw();
}
function reportRows(days,end=todayKey(),line=''){
  const start=plusDays(end,1-days), match=r=>r.date>=start&&r.date<=end&&(!line||r.line===line);const faults=workRecords.filter(r=>r.kind==='fault'&&match(r)),oee=productionRecords.filter(r=>r.kind==='oee'&&match(r)),map=new Map();
  for(const r of faults){const key=r.line||'Ohne Anlage',x=map.get(key)||{line:key,count:0,minutes:0,missing:0,planned:0,good:0,n:0};x.count++;if(Number.isFinite(r.minutes))x.minutes+=r.minutes;else x.missing++;map.set(key,x);}
  for(const r of oee){const key=r.line,x=map.get(key)||{line:key,count:0,minutes:0,missing:0,planned:0,good:0,n:0},v=oeeValues(r);x.planned+=v.planned;x.good+=v.goodIdeal;x.n++;map.set(key,x);}
  return [...map.values()].sort((a,b)=>b.minutes-a.minutes||b.count-a.count).map(x=>({...x,oee:x.n?x.good/x.planned:null}));
}
function renderTechReport(panel){
  const days=prodSelect([['7','7 Tage'],['30','30 Tage']], '7'),end=makeInput('date',todayKey()),line=prodSelect([['','Alle Anlagen'],...prodLines().map(x=>[x,x])],productionFilter.line),result=node('div',undefined,'work-list');panel.append(hubField('Zeitraum',days),hubField('Bis einschließlich',end),hubField('Anlage',line),result);
  const draw=()=>{result.replaceChildren();if(!validDay(end.value)){result.append(node('p','Gültiges Enddatum wählen.','late'));return;}const rows=reportRows(+days.value,end.value,line.value),start=plusDays(end.value,1-+days.value);const openActions=workRecords.filter(r=>r.kind==='action'&&r.status!=='done'&&(!line.value||r.line===line.value));result.append(node('h3',`${fmt(start)} – ${fmt(end.value)}`),node('p','Stillstandsminuten sind die Summe dokumentierter Störungen. Zeitüberschneidungen sind nicht bereinigt; Rangfolge ist ein Hinweis, kein nachgewiesener Engpass. OEE basiert nur auf vorhandenen Schichtdaten.','muted'));prodMetrics(result,[['Störungsmeldungen',String(rows.reduce((n,x)=>n+x.count,0))],['Gemeldete Minuten',valText(rows.reduce((n,x)=>n+x.minutes,0))],['Offene Maßnahmen (aktuell)',String(openActions.length)]]);for(const x of rows){const c=node('article',undefined,'work-card');c.append(node('strong',x.line),node('p',`${x.count} Störungen · ${valText(x.minutes)} min · ${x.missing} ohne Zeitangabe`),node('p',`OEE ${x.oee==null?'Keine Daten':pct(x.oee)} · ${x.n} Schichtdatensätze`,'muted'));result.append(c);}if(!rows.length)result.append(node('p','Keine Störungs- oder OEE-Daten im Zeitraum.','empty'));result.append(button('⎙ Bericht drucken',()=>PrintCenter.open('techreport',{days:days.value,end:end.value,line:line.value})),button('Bericht als CSV exportieren',()=>exportCsv(`Technikbericht_${end.value}.csv`,['Von','Bis','Anlage','Störungen','Gemeldete Minuten','Ohne Minuten','OEE %','OEE-Schichten'],rows.map(x=>[start,end.value,x.line,x.count,x.minutes,x.missing,x.oee==null?'':x.oee*100,x.n]))));if(openActions.length){const h=node('details',undefined,'create-disclosure');h.append(node('summary',`Offene Maßnahmen · ${openActions.length}`));for(const r of openActions.slice(0,30))h.append(button(r.title,()=>openWorkEditor('action',r),'task-title-link'));if(openActions.length>30)h.append(button('Alle offenen Maßnahmen',()=>openWorkTab('action',{status:'active'})));result.append(h);}};days.onchange=end.onchange=line.onchange=draw;draw();
}
