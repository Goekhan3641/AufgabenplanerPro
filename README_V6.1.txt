AUFGABENPLANER 2027 – V6.1 | Production Management System
Werkzeuge & Druckcenter

UPDATE VON V5.5–V6.0 (gleiches Repository, gleiche App-Adresse)
1. In der bisherigen App unter Mehr > App & Sicherung eine externe JSON-Sicherung erstellen. Nicht in GitHub hochladen. Andere App-Fenster schließen.
2. ZIP entpacken. Diese 17 Laufzeitdateien gemeinsam in das bisherige Repository hochladen (ein Commit):
   index.html, planner-v61.js, planner-v61.css, production-v61.js,
   database-v61.js, performance-v61.js, cockpit-v61.js, cockpit-v61.css,
   print-v61.js, print-v61.css, tools-v61.js, voice-v61.js,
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

NEU: SPRACHSTEUERUNG MIT KORREKTUR (Mikrofon oben rechts, Mehr > Sprachsteuerung, Arbeit > Werkzeuge)
- Befehle sprechen: Aufgabe/Termin/Wiedervorlage, „Erinnere mich …“, Störung, Schichtbuch, Maßnahme, Übergabe, KVP, Notiz, Erledigt …, Öffne …, Drucke …, Suche …
- Erkennt Zahlwörter, Uhrzeiten („halb drei“, „viertel vor acht“), Tage („morgen“, „Freitag“, „nächsten Montag“, „in 2 Wochen“, „am 12. Januar“), Dauer („eine halbe Stunde“), buchstabierte Anlagen („M B G L“), Stationen („Station zwanzig“ → ST20), Priorität, Thema, Verantwortliche; Anlagen werden mit vorhandenen Namen abgeglichen.
- Korrektur in drei Stufen: erkannter Text editierbar · Interpretation (Aktion und Felder) editierbar · „Im Editor öffnen“ für Feinarbeit. Gespeichert wird erst nach „Ausführen“; danach „Rückgängig“.
- Lernen: Änderungen am erkannten Text werden als Regeln vorgeschlagen („Korrektur merken“) und künftig automatisch ersetzt; Korrekturliste mit bis zu 200 Regeln, Vorlese-Option. Beides in Datenbank und JSON-Sicherung.
- Ohne Browser-Spracherkennung (oder offline) das Diktat der iPhone-Tastatur im Textfeld nutzen. Die Spracherkennung selbst übernimmt Browser bzw. Apple.
- Zuverlässige Aufnahme (Update 19.12., Cache 6.1.3): Knopf gelb = Mikrofon startet, rot = hört zu. Safari beendet die Erkennung oft zu früh – die App hört automatisch weiter und beendet erst nach ca. 2 s Pause (oder per Antippen). Mehrfach gesendete Ergebnisse werden nicht doppelt übernommen. Watchdogs geben das Mikrofon frei, wenn Safari kein Ende meldet oder nicht startet; Doppeltipps werden ignoriert; laufendes Vorlesen und die Tastatur werden vor der Aufnahme beendet. Klare Meldungen je Fehlerart, „Diagnose“ im Dialog. Nach einem Fehler startet der Dialog nicht mehr automatisch.

NEU: KALENDER (Kalender > Monat)
- Kompakter Monat, Tage nach Schicht eingefärbt (Früh gelb, Spät violett, Nacht blau, Frei dunkel, eigene Schichtnamen türkis) mit Kürzel F/S/N/frei, Themenpunkte, „!“ hohe Priorität, „✓“ alles erledigt. Die Farben ergeben sich automatisch aus den Namen im Schichtplan.
- Tagesagenda direkt unter dem Monat: ohne Auswahl heute, sonst der angetippte Tag; Einträge nach Uhrzeit, abhaken per Kästchen, fällige Maßnahmen und Wartungen des Tages. Knöpfe + Aufgabe, In Aufgabenliste, Woche.
- Wischen nach links/rechts wechselt den Monat. Legende zeigt die Schichten des eigenen Schichtplans.

WEITERE VERBESSERUNGEN
- Duplizieren: Arbeits- und Optimierungseinträge als neuen Entwurf kopieren (heutiges Datum, Status offen; ohne Bilder, Wartungshistorie und Parameterbindung). Parameterprofile weiterhin nur über neue Revisionen.
- Schnellzugriffe: Cockpit „Schichtübergabe drucken“ und „Werkzeuge & Rechner“; Mehr-Menü „Druckcenter“ und „Werkzeuge“; Arbeit mit fünftem Bereich „Werkzeuge“.
- Bisheriger Knopf „Drucken / PDF“ (App & Sicherung) öffnet jetzt die Druckvorschau mit den aktuellen Aufgabenfiltern.
- Untere Navigation auf 320-px-Geräten einzeilig. Kopfzeile bleibt mit Mikrofon einzeilig (auf Telefonen ohne App-Symbol links).

DATENBANK UND TESTGRENZEN
Unveränderte IndexedDB-Datenbankadresse und Objektstores; keine Migration nötig. Neue Art „checklist“ im vorhandenen Produktionsdatenspeicher, Sprach-Korrekturliste in den Metadaten; Checklisten-Vorlagen sind Teil der vollständigen JSON-Sicherung, Prüfergebnisse liegen im Schichtbuch. Datenstand-Version 6.1: V6.0 kann V6.1-Sicherungen nicht laden (kein Downgrade).
311 automatisierte Prüfungen in Chromium mit simuliertem IndexedDB-Backend (149 Regression inkl. echter V6.0→V6.1-Übernahme, 162 neu für Werkzeuge, Checklisten, Druck, Duplizieren, Kalender und Sprachsteuerung inkl. simulierter iPhone-Fehlerbilder der Spracherkennung). Zusätzlich in Chromium mit echter IndexedDB: Speichern, Neustart, Service-Worker-Cache (6.1.3), Korrekturliste dauerhaft gespeichert und Offline-Start.
Offen: natives Safari/iOS (IndexedDB, Druckdialog/AirPrint, PDF-Export, Seitenformat @page, Spracherkennung in Safari und in der Home-App), HEIC/Kamera, GitHub-Pages-Update. Kein Nachweis einer vollständigen Produktionsfreigabe. Rechenwerkzeuge sind Hilfsmittel; Ergebnisse vor betrieblicher Verwendung fachlich prüfen.
