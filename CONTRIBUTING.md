# Mitarbeit an Rewinde

## Entwicklungsumgebung
Node.js ab Version 22, empfohlen ist Version 24. Es sind keine zusätzlichen Pakete erforderlich.

```sh
npm start
npm test
npm run build
```

Die Anwendung läuft unter http://127.0.0.1:4173/. `npm run dev` startet den Testserver mit automatischem Neustart bei Dateiänderungen; die Browserseite wird manuell neu geladen.

## Änderungen prüfen
Änderungen bitte mit einem konkreten Anwendungsfall und nachvollziehbaren Prüfschritten beschreiben. Bei Änderungen am Datenformat müssen bestehende Browserdaten und JSON-Sicherungen lesbar bleiben. Verwende für Tests und Screenshots ausschließlich fiktive Inhalte.

Für isolierte manuelle Tests kann `node tests/preview-server.mjs` auf Port 4174 verwendet werden. Das ist ein anderer Browser-Speicherbereich als Port 4173. Automatisierte Tests verwenden temporäre Daten.

## Aufbau
- `public/js/domain.js` – Datenmodell, Rückwärtsverkettung, Validierung, Migration
- `public/js/analysis.js` – Kennzahlen, kritischer Pfad, Empfehlungen, Szenarien
- `public/js/reports.js` – Bericht, SVG, CSV, BPMN 2.0, JSON
- `public/js/storage.js` – Browserspeicher mit Tab-Konfliktschutz
- `public/js/core.js` – Zustand, Rendern, Rückgängig/Wiederholen, Routing
- `public/js/view-process.js` – Arbeitsfläche (Layout, Verschieben, Verbinden, Zoom)
- `public/js/view-step.js` – Schrittfenster (Vorher · Details · Danach)
- `public/js/combo.js` – Autovervollständigung für Rollen, Systeme & Daten (Filterung, ähnliche Namen, Neuanlage)
- `public/js/view-*.js`, `dialogs.js`, `app.js` – weitere Ansichten und Oberfläche
- `public/css/app.css` – Gestaltung (hell/dunkel, responsiv, Druck)

## Datenkonzept
Prozessdaten bleiben im Browser. Neue Funktionen dürfen keine Netzwerkübertragung von Prozessinhalten, zentrale Datenspeicherung, Telemetrie oder externe Assets einführen. Ressourcen werden über gemeinsame IDs zugeordnet. Das Modell enthält genau ein Ergebnis pro Prozess und bildet notwendige Voraussetzungen als kreisfreien Graphen ab.

## Quellcode und Hosting
`npm run package:github` kopiert die freigegebenen Quelldateien nach `outputs/github/rewinde/`. Neue Projektdateien müssen in die Liste in `scripts/prepare-github.mjs` aufgenommen werden. `scripts/build-static.mjs` übernimmt alle HTML-, JavaScript-, CSS- und SVG-Dateien aus `public/`. `dist/` ist ausschließlich die gebaute Website.

Beiträge stehen wie das Projekt unter der MIT-Lizenz.
