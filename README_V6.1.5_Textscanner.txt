AUFGABENPLANER 2027 – V6.1.5 · TEXTSCANNER
Basis: V6.1.4 UI/UX. Datenbankname, Schema und Sicherungsformat 6.1 unverändert.

1. UPDATE (GitHub Pages)
Vorher externe JSON-Sicherung erstellen. Bestehende App-Adresse beibehalten.
Die folgenden sechs Dateien des Vollpakets ersetzen bzw. ergänzen:
  index.html, planner-v61.js, production-v61.js, sw.js,
  scanner-v615.js, scanner-v615.css.
Bei Neuinstallation alle 20 Laufzeitdateien (siehe APP_DATEIEN_V6.1.5.txt) nutzen.
Keine betrieblichen Sicherungen, Fotos oder Messwerte in GitHub hochladen.
Nach Veröffentlichung in der App Mehr > App & Sicherung > App aktualisieren.

2. SOFORT NUTZBAR: APPLE LIVE TEXT (kein OCR-Zusatzpaket)
Scanner-Symbol oben neben Mikrofon/Plus oder Mehr > Textscanner.
- Auf dem iPhone in das Textfeld tippen; im Bearbeitungsmenü, sofern angeboten,
  „Text scannen“ wählen. Text mit der Kamera erfassen und einfügen.
- Falls der Menüpunkt fehlt: iPhone-Kamera öffnen, Text erfassen, Live-Text-Symbol
  antippen, Text markieren und kopieren. Zur App zurückkehren, Text einfügen.
- In Einstellungen > Allgemein > Sprache & Region ggf. Live Text aktivieren.
- Text kontrollieren, Ziel wählen, Entwurf öffnen. Titel und vollständiger Text
  werden vorgeschlagen. Speichern erst im jeweiligen Zielformular.
- In bereits geöffneten Aufgaben-, Notiz- und technischen Formularen „Text scannen“
  wählen, Zielfeld und Anhängen/Ersetzen auswählen. Vor Ersetzen wird gefragt.
- Keine automatische Übernahme in Zahlenfelder oder SPC-Messreihen. Zahlen,
  Einheiten und Fehlercodes immer mit der Originalvorlage abgleichen.
- Die Kamera-Funktion des iOS-Bearbeitungsmenüs lässt sich nicht durch Web-JavaScript
  erzwingen. Falls sie nicht angezeigt wird, funktioniert der Kamera-Kopierweg.
Apple-Hilfe: https://support.apple.com/guide/iphone/use-live-text-iphcf0b71b0e/ios

3. OPTIONAL: AUTOMATISCHE FOTO-OCR DIREKT IN DER APP
Der Dialog bietet Foto aufnehmen, Bild auswählen, Bildvorschau, Sprache und Text erkennen.
Die Erkennung benötigt zusätzlich lokal gehostete Tesseract.js-Dateien. Diese konnten
in der Entwicklungsumgebung NICHT heruntergeladen werden und liegen NICHT im ZIP.
Die App lädt keine OCR-Programme von einem Drittanbieter zur Laufzeit nach. Bilder
werden in dieser Implementierung nicht an einen OCR-Server übertragen.
Einrichtung am Windows-PC mit Python 3 und Internet:
  OCR_INSTALLIEREN.cmd starten (oder python OCR_setup.py).
  Der Installer lädt die festgelegten npm-Pakete, prüft Archivintegrität und erstellt
  den vollständigen Ordner ocr einschließlich core, lang und Lizenztexten.
  Diesen Ordner mit Unterordnern neben index.html im bestehenden GitHub-Webverzeichnis
  veröffentlichen. Keine Originalbilder oder Sicherungen hochladen.
  Alternativ: OCR_setup.py ins Repository legen, OCR_Assets_GitHub_Actions.yml als
  .github/workflows/ocr-assets.yml speichern, unter Actions manuell ausführen.
  Das Artefakt OCR_Assets herunterladen, beide ZIP-Ebenen entpacken und den Ordner ocr
  samt Unterordnern in das Webverzeichnis übernehmen. Der Workflow selbst veröffentlicht
  oder verändert keine App-Dateien. Er ist optional und wurde nicht live ausgeführt.
  Danach im Scanner Foto automatisch erkennen aufklappen, Sprache wählen,
  Foto aufnehmen oder Bild auswählen, Text erkennen, korrigieren, Entwurf öffnen.
  Erst nach erfolgreichem Laden der OCR-Dateien kann der Service Worker sie offline
  bereithalten; Offlinebetrieb hängt vom Browser-Speicher ab. Safari-Test ausstehend.
  Bildgrenze: 20 MiB, temporäre lokale Skalierung bis 2400 Pixel. JPEG/PNG empfohlen,
  HEIC nur bei Browserunterstützung. Fotos werden vom Scanner nicht dauerhaft gespeichert.
  Mehrere Fotos können nacheinander erkannt werden; der Text wird angehängt.
  Keine automatische Format- oder Tabellenerkennung, Handschrift nur begrenzt geeignet.

4. PRÜFSTATUS
24 Scannerprüfungen in Chromium erfolgreich (vor abschließender Ergänzung des Schutzes
für numerische Felder und vorhandene Notizentwürfe). Reale Bilddekodierung und Canvas,
OCR-Worker-Ergebnis und IndexedDB simuliert. Weitere Regressionstests wurden begonnen,
aber durch die Testumgebung abgebrochen. Die Tests liegen im Ordner tests.
Kein tatsächlicher iPhone-Kamera-/Live-Text-Test; keine echte Tesseract.js-Erkennung,
kein nativer Offline-Test und kein ausgeführter Download-Installer. Diese Prüfungen
sind für die Freigabe der direkten Foto-OCR noch erforderlich.
Die bisherige PDF-Anleitung V6.1 bleibt im Vollpaket; dieses Dokument ergänzt sie.
