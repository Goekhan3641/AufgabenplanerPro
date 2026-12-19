AUFGABENPLANER 2027 – V6.1 | Production Management System
Werkzeuge & Druckcenter

UPDATE VON V5.5–V6.0 (gleiches Repository, gleiche App-Adresse)
1. In der bisherigen App unter Mehr > App & Sicherung eine externe JSON-Sicherung erstellen. Nicht in GitHub hochladen. Andere App-Fenster schließen.
2. ZIP entpacken. Diese 16 Laufzeitdateien gemeinsam in das bisherige Repository hochladen (ein Commit):
   index.html, planner-v61.js, planner-v61.css, production-v61.js,
   database-v61.js, performance-v61.js, cockpit-v61.js, cockpit-v61.css,
   print-v61.js, print-v61.css, tools-v61.js,
   sw.js, manifest.webmanifest, icon-180.png, icon-192.png, icon-512.png.
   Die alten *-v60-Dateien werden nicht mehr geladen und können im Repository bleiben oder gelöscht werden.
   PDF-Anleitungen, README, Prüfprotokoll und tests/ sind lokal zu behalten und keine Laufzeitdateien.
3. GitHub-Pages-Veröffentlichung prüfen. Bestehende Home-App öffnen, App & Sicherung > App aktualisieren; Version 6.1 im Kopf kontrollieren. App nicht deinstallieren, Website-Daten nicht löschen.
4. Datenbankintegrität prüfen; vorhandene Einträge und Bilder kontrollieren. Probeeintrag anlegen, neu öffnen und im Offlinebetrieb prüfen. Einen Testausdruck (Mehr > Druckcenter) als PDF sichern.

NEU: WERKZEUGE (Arbeit > Werkzeuge)
Rechner arbeiten lokal und speichern nichts, außer ein Ergebnis wird ausdrücklich übernommen.
- OEE-Rechner: Verfügbarkeit, Leistung, Qualität, Verlustzeiten; gleiche Berechnung wie das OEE-Modul. „Als OEE-Schichtdaten erfassen“ öffnet den vorausgefüllten Eintrag.
- Takt & Auftragsende: Kundentakt, Auslastung, Prognose des Auftragsendes; Ø OEE der Anlage (30 Tage) übernehmbar.
- Schicht- & Stillstandszeit: Netto-Planzeit (auch über Mitternacht) an den OEE-Rechner, Störungsdauer aus Beginn/Ende direkt als Störung erfassen, Minuten ⇄ h:mm ⇄ Industriestunden.
- Qualität & PPM: Ausschussquote, PPM, Gutteile, First Pass Yield, DPMO, Sigma-Niveau (Konvention 1,5 σ).
- Prozessfähigkeit: Cp/Cpk (σ innerhalb, MR̄/1,128) und Pp/Ppk (σ gesamt) aus gespeicherten SPC-Messreihen oder manueller Eingabe, Histogramm, erwartete ppm. Keine Normalverteilungsprüfung, keine automatische Freigabe.
- MTBF / MTTR: aus erfassten Störungen; Betriebszeit aus OEE-Planzeiten oder manuell. Störungen ohne Dauer zählen für MTBF, nicht für MTTR.
- Einheitenumrechner (Druck, Drehmoment, Kraft, Länge, Masse, Volumenstrom, Leistung, Geschwindigkeit, Temperatur) und Elektro-Rechner (Ohmsches Gesetz, Wirk-/Schein-/Blindleistung 1~/3~). Rechenhilfe ersetzt keine Messung; Arbeiten an elektrischen Anlagen nur durch Elektrofachkräfte.
- Checklisten: Vorlagen mit bis zu 60 Prüfpunkten anlegen, durchführen (i.O. / n.i.O. / n.a., Bemerkung), Ergebnis als Schichtbucheintrag speichern (offen bei n.i.O.), Folgeaktionen Störung/Maßnahme, leeres Formular oder Ergebnis drucken. Keine Beispielinhalte vorbelegt.

NEU: DRUCKCENTER (Mehr > Druckcenter oder Arbeit > Werkzeuge)
Vorschau mit Auswahl (Zeitraum, Anlage, Status, Schicht …), A4 Hoch/Quer, Schrift normal/kompakt. Drucken / PDF öffnet den Druckdialog des Geräts; PDF auf dem iPhone über Teilen > „In Dateien sichern“.
14 Berichte: Aufgabenliste, Wochenplan, Monatskalender, Jahresstatistik, Projekte & Ziele, Schichtübergabe (mit Unterschriftsfeldern), Eintragsliste (alle Arbeits- und Optimierungsarten), Wartungsplan (Quittierfelder), Checkliste (Formular), Technischer Bericht, OEE-Bericht, Störungsanalyse (Pareto), Parameterübersicht/Einstellblatt (Ist-Spalte), Anlagenakte.
Einzelne Einträge: im Eintrag > Weitere Aktionen > Drucken / PDF (alle Felder, Auswertung, SPC-Karte mit Einzelwerten, Revisions-/Wartungshistorie, Bilder optional, Unterschriftsfelder).
Druckknöpfe zusätzlich in: Aufgabenliste, Kanban, Wochenplan, Statistik, Schichtübergabe, Listen im Arbeitsbereich, OEE, Pareto, Technischer Bericht, Parameter, Anlagenakte, Parameterprofil, Cockpit (Schichtübergabe), Rechner („Ergebnis drucken“).
Drucken ist rein lesend und verändert keine Daten.

NEU: KALENDER (Kalender > Monat)
- Kompakter Monat, Tage nach Schicht eingefärbt (Früh gelb, Spät violett, Nacht blau, Frei dunkel, eigene Schichtnamen türkis) mit Kürzel F/S/N/frei, Themenpunkte, „!“ hohe Priorität, „✓“ alles erledigt. Die Farben ergeben sich automatisch aus den Namen im Schichtplan.
- Tagesagenda direkt unter dem Monat: ohne Auswahl heute, sonst der angetippte Tag; Einträge nach Uhrzeit, abhaken per Kästchen, fällige Maßnahmen und Wartungen des Tages. Knöpfe + Aufgabe, In Aufgabenliste, Woche.
- Wischen nach links/rechts wechselt den Monat. Legende zeigt die Schichten des eigenen Schichtplans.

WEITERE VERBESSERUNGEN
- Duplizieren: Arbeits- und Optimierungseinträge als neuen Entwurf kopieren (heutiges Datum, Status offen; ohne Bilder, Wartungshistorie und Parameterbindung). Parameterprofile weiterhin nur über neue Revisionen.
- Schnellzugriffe: Cockpit „Schichtübergabe drucken“ und „Werkzeuge & Rechner“; Mehr-Menü „Druckcenter“ und „Werkzeuge“; Arbeit mit fünftem Bereich „Werkzeuge“.
- Bisheriger Knopf „Drucken / PDF“ (App & Sicherung) öffnet jetzt die Druckvorschau mit den aktuellen Aufgabenfiltern.
- Untere Navigation auf 320-px-Geräten einzeilig.

DATENBANK UND TESTGRENZEN
Unveränderte IndexedDB-Datenbankadresse und Objektstores; keine Migration nötig. Neue Art „checklist“ im vorhandenen Produktionsdatenspeicher; Checklisten-Vorlagen sind Teil der vollständigen JSON-Sicherung, Prüfergebnisse liegen im Schichtbuch. Datenstand-Version 6.1: V6.0 kann V6.1-Sicherungen nicht laden (kein Downgrade).
235 automatisierte Prüfungen in Chromium mit simuliertem IndexedDB-Backend (149 Regression inkl. echter V6.0→V6.1-Übernahme, 86 neu für Werkzeuge, Checklisten, Druck, Duplizieren, Kalender). Zusätzlich in Chromium mit echter IndexedDB: Speichern, Neustart, Service-Worker-Cache aller 16 Dateien (Cache 6.1.1) und Offline-Start.
Offen: natives Safari/iOS (IndexedDB, Druckdialog/AirPrint, PDF-Export, Seitenformat @page), HEIC/Kamera, GitHub-Pages-Update. Kein Nachweis einer vollständigen Produktionsfreigabe. Rechenwerkzeuge sind Hilfsmittel; Ergebnisse vor betrieblicher Verwendung fachlich prüfen.
