# Rewinde

**Prozesse vom Ergebnis her denken – und sofort sehen, wo es sich lohnt.**

Rewinde ist eine Webanwendung zur Geschäftsprozessanalyse mit Rückwärtsverkettung: Du legst zuerst fest, welches Ergebnis ein Prozess liefern soll, und fragst dann Schritt für Schritt „Was muss vorher erledigt sein?“. Aus Zeiten, Liegezeiten, Rollen und Bewertungen berechnet Rewinde Durchlaufzeit, kritischen Pfad, Flusseffizienz und Kosten, findet Engpässe und zeigt in einer Was-wäre-wenn-Simulation, was Verbesserungen bringen.

Alle Daten bleiben im Browser. Es gibt keine Konten, keine Datenbank, keine Telemetrie und keine Netzwerkanfragen – auch die Analysen laufen vollständig lokal. Demo: <https://rewinde.pages.dev/>

## Funktionen

**Modellieren**
- Ablaufdiagramm von unten (Ergebnis) nach oben (Auslöser) mit parallelen, gemeinsam notwendigen Vorgängern.
- Schnelleingabe: Titel tippen, <kbd>Enter</kbd> ergänzt den nächsten Vorgänger, <kbd>Umschalt</kbd>+<kbd>Enter</kbd> einen parallelen. Zwischenschritte über das „+“ auf jeder Verbindung.
- Seitenpanel mit Details, Zeit & Wert, Ressourcen und Verbindungen; Tabellenansicht zum schnellen Ausfüllen.
- Vorlagen (Rechnungseingang, Kundenanfrage, Onboarding, Bestellung, Urlaubsantrag) und Beispielprozesse.
- Gemeinsame Ressourcen (Rollen, Software, Daten, Dokumente) mit Input-/Output-/Nutzungszuordnung.
- Automatisches Speichern, Rückgängig/Wiederholen, Befehlspalette (<kbd>Strg</kbd>+<kbd>K</kbd>), Hell-/Dunkelmodus, mobil nutzbar.

**Analysieren**
- Durchlaufzeit, Bearbeitungsaufwand (inkl. Nacharbeit), Flusseffizienz, Kosten pro Durchlauf und pro Jahr.
- Kritischer Pfad und Engpass, Übergaben zwischen Rollen und Systembrüche.
- Lean-Wertbeitrag (wertschöpfend, unterstützend, Verschwendung) und Rollenauslastung.
- Konkrete, priorisierte Empfehlungen mit Sprung zum betroffenen Schritt.
- Szenario-Simulation: Automatisierung, kürzere Liegezeiten, weniger Nacharbeit, Verschwendung entfernen.
- Dokumentationsgrad mit offenen Punkten; Portfolio-Übersicht „Wo es sich lohnt“.

**Teilen**
- HTML-Bericht mit Kennzahlen, Empfehlungen und Diagramm, Druck/PDF, SVG, CSV, **BPMN 2.0** (mit Diagrammdaten für Camunda, bpmn.io, Signavio …) und JSON.
- Vollständige Sicherung und Import des Arbeitsbereichs als Datei.

## Entwicklung

Node.js ab Version 22, keine Abhängigkeiten.

```sh
npm start      # http://127.0.0.1:4173/
npm test
npm run build  # statische Website in dist/
```

Hosting, Datenhaltung und Cloudflare-Einstellungen: [docs/hosting.md](docs/hosting.md). Mitarbeit: [CONTRIBUTING.md](CONTRIBUTING.md). Lizenz: MIT.
