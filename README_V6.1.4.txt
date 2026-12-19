AUFGABENPLANER 2027 – V6.1.4 | UI/UX ARCHITECTURE UPDATE
Basis: vom Benutzer bereitgestelltes V6.1-Vollpaket (Service-Worker-Cache 6.1.3).
Release: 6.1.4 – reines UI-Update mit unverändertem Datenstandformat 6.1.

INSTALLATION (GitHub Pages, bestehendes Repository / unveränderte App-Adresse)
1. Externe JSON-Sicherung erstellen, nicht in GitHub hochladen. Andere App-Fenster schließen.
2. ZIP entpacken; folgende 18 Laufzeitdateien gemeinsam in einem Commit hochladen:
   index.html
   cockpit-v61.js
   cockpit-v61.css
   print-v61.css
   ui-v614.css
   print-v61.js
   tools-v61.js
   voice-v61.js
   performance-v61.js
   database-v61.js
   planner-v61.css
   planner-v61.js
   production-v61.js
   manifest.webmanifest
   icon-180.png
   icon-192.png
   icon-512.png
   sw.js
3. GitHub-Pages-Veröffentlichung abwarten. In der Home-App Mehr > App & Sicherung > App aktualisieren.
4. Im Kopf Version 6.1.4 · UI/UX prüfen. Datenbankintegrität, Einträge und Bilder kontrollieren.
5. Kalender, Sprachdialog, Parameterformular, Druckvorschau und Offline-Start auf dem iPhone prüfen.
Nicht deinstallieren; keine Website-Daten löschen. PDF-Anleitung, alte README, Prüfprotokolle und Tests sind keine Laufzeitdateien.

ÄNDERUNGEN
- Neue zentrale, nur am Bildschirm wirksame Designschicht ui-v614.css. Bestehende CSS-Dateien bleiben unverändert.
- 8 px kleine Radien, 10 px Eingabefelder/Schaltflächen, 14 px Karten, 18 px Dialoge; Status-Chips und Kalender-Schichtfarben bleiben erhalten.
- Ruhige dunkelblaue Oberflächen, einheitliche Rahmen, Primäraktionen, Kopf- und Fußnavigation; klare Fokusmarkierungen.
- Einheitliche Abstände, zusammengehörige Karten, keine unnötigen verschachtelten Außenrahmen im Cockpit und Sicherungscenter.
- Dialoge zentriert mit Sicherheitsabständen (safe area), scrollbare Inhalte, einheitliche Aktionsleisten; Berücksichtigung von Querformat und reduzierter Bewegung.
- App & Sicherung: Hilfe zu Werkzeugen, Sprache und Grenzwerten in einem geschlossenen Bereich Hilfe & Bedienung zusammengefasst. Drei Hauptaktionen und alle Recovery-Optionen bleiben.
- Drucklayout bewusst nicht verändert; Bildschirm-Druckvorschau erhält den einheitlichen Dialograhmen.
- Cache 6.1.4 enthält die neue CSS-Datei. Keine Datenmigration, keine Schemaänderung; keine neuen betrieblichen Sollwerte.

DOKUMENTATION
Die bestehende V6.1-Funktions- und Bedienungsanleitung und das Druckmuster bleiben inhaltlich gültig. Screenshots können den älteren Stil zeigen. Dieses Blatt ergänzt die Anleitung um das neue UI. Die ursprüngliche README und das ursprüngliche Prüfprotokoll sind historische Referenzen.

TESTGRENZEN
Chromium mit Testdouble für IndexedDB und simulierten Sprachereignissen. 311 bestehende Regressionstests (inkl. V6.0-Vergleich) plus 110 UI-Prüfungen. Direkte Browsernavigation in der Testumgebung blockiert. Native iPhone/Safari, Tastatur-/Safe-Area-Verhalten, Service-Worker-Update und Offline-Start müssen auf dem Gerät bestätigt werden. Keine betriebliche Produktionsfreigabe.
