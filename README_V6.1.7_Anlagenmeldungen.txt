AUFGABENPLANER 2027 · V6.1.7 – ANLAGENMELDUNGEN
================================================
Basis: V6.1.6 (V6.1.4 UI/UX, V6.1.5 Textscanner bleiben erhalten).

BEDIENUNG
Arbeit → Schichtbetrieb → Störungen → Anlage → Station → Meldung.
Alternativ: Arbeit → Schichtbetrieb → Anlagenakte → Anlage →
Störungsmeldungen & Service → Station.
Keine separate ETV-Archiv-Kachel mehr. ETV-Meldungen und selbst erfasste
Störungen erscheinen gemeinsam in der gleichen Anlagen-/Stationsstruktur.
Innerhalb jeder Station: neueste zuerst, zehn Meldungen je Seite.
Suche über Fehlerbild, Kategorie, Ursache, Maßnahme, Anlage und Station;
Filter für Meldungsart und Status. Die Anlagenzahl reagiert auf die Filter.
Über + Störung wird Anlage/Station für einen neuen Eintrag vorausgefüllt.
Die Druckaktion "Meldungen der Anlage" öffnet die vollständige Eintragsliste
der Anlage; weitere Filter stehen in der Druckmaske zur Verfügung.

DATENÜBERNAHME
Falls die ETV-Daten in V6.1.6 bereits importiert wurden: kein erneuter Import.
Andernfalls: Störungen öffnen und unten "ETV-Meldungen übernehmen" aufklappen.
Private ETV-JSON-Datei auswählen, Importvorschau kontrollieren und bestätigen.
Die Datei aus dem separaten Download darf NICHT in ein öffentliches
GitHub-Repository geladen werden. Die App-Dateien enthalten keine Betriebsdaten.
Quellbestand vom 19.10.2026: 176 Fälle, 170 Störungen, 4 Wartung/Service,
2 Tickets. EMO 85, FAL 64, MBGL 11, PL2 9, AFA 7 (alle Meldungsarten).
PanelLine2 wird als PL2 angezeigt. Quellstationen bleiben unverändert;
fehlende Stationen stehen unter "Station nicht zugeordnet". Die Zuordnung
von importierten ETV-Meldungen lässt sich im Detail korrigieren; das Original
inkl. Quell-ID, Revisionen und Feedback bleibt erhalten. Der ursprüngliche
Quelltext ist schreibgeschützt. Geänderte Zuordnungen bleiben bei erneutem
Import derselben Quelle erhalten. Abweichende Quell-IDs werden nicht überschrieben.
ETV-Meldungen werden nicht als neue aktuelle Stillstände oder offene Aufgaben
gezählt. Datenbankname, Schema und bisheriger Backup-Stand bleiben kompatibel.
Technisch wird der bestehende Datensatztyp beibehalten, um Datenverlust bei der
Umstellung zu vermeiden; nur die separate Archivoberfläche entfällt.

UPDATE
1. Externe JSON-Sicherung anlegen; weitere geöffnete App-Fenster schließen.
2. Die 7 Dateien des UPDATE-Pakets gemeinsam ins bestehende Repository laden:
   index.html, planner-v61.js, production-v61.js, print-v61.js, sw.js,
   anlagen-v617.js, anlagen-v617.css.
   Für eine Neuinstallation alle Dateien aus APP_DATEIEN_V6.1.7.txt verwenden.
3. Nach Veröffentlichung App & Sicherung → App aktualisieren.
4. Version 6.1.7 prüfen, vorhandene Daten kontrollieren, EMO/FAL und weitere
   Anlagen öffnen. Keine Website-Daten löschen. Daten extern sichern.
5. Alte etv-archive-v616.js/.css werden nicht mehr referenziert; die Dateien
   können nach erfolgreichem Update aus dem Repository entfernt werden.

TESTSTATUS
39 Logiktests bestanden (Node, simulierte Speicherung, tatsächlicher ETV-Export).
JavaScript-Syntax aller Laufzeitdateien geprüft. Browserstart in Testumgebung
nicht erfolgreich; UI-, native IndexedDB-, Offline- und iPhone-Prüfung offen.
Die älteren Prüfprotokolle und das V6.1-PDF sind historische Dokumentation.
