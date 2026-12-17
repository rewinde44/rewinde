# Prüfstand

Version 1.3.0 · Stand: 17. Dezember 2026.

## Automatisierte Prüfungen

`npm test`: **46 Tests bestanden**. Geprüft werden:

- Layout: Ablauf von links nach rechts ohne Überlappungen, eigene Bahnen für lange Verbindungen, Prüfung frei gesetzter Positionen.
- Prozessmodell mit genau einem Ergebnis, Rückwärtsverkettung (Vorgänger ergänzen, dazwischen einfügen, entfernen mit Neuverbindung) und kreisfreien Verbindungen.
- Ablehnung ungültiger IDs, Ressourcenverweise, Zeiten, Nacharbeitsquoten, Bewertungen und Importstrukturen.
- Übernahme von Arbeitsbereichen aus Version 0.4 (Schema 1) ohne Verlust fachlicher Angaben; Einträge „Rolle / Hilfsmittel“ aus Version 1.1 werden zu Rollen, wenn sie als Verantwortung genutzt werden.
- Namensabgleich: gleiche Namen trotz anderer Schreibweise (Groß-/Kleinschreibung, Leer- und Satzzeichen, Akzente), Tippfehler als „ähnlich“, keine Dubletten bei Neuanlage.
- Rollenverzeichnis: Vorschläge, Umbenennen in allen Schritten, keine Dubletten; Systeme & Daten per Name verknüpfen oder passend anlegen.
- Analyse: Durchlaufzeit über den längsten Pfad, kritischer Pfad, Flusseffizienz, Kosten, Übergaben, Wertbeitrag, Empfehlungen, Szenarien, Dokumentationsgrad sowie Lesen und Schreiben von Dauern.
- Exporte: HTML-Bericht mit maskierten Eingaben und ohne externe Inhalte, CSV mit Schutz vor Formel-Injektion, BPMN 2.0 mit vollständigen Diagrammdaten, SVG und JSON-Rundlauf.
- Browserpersistenz, konkurrierende Tabs, blockierter und voller Speicher, beschädigte Daten und begrenzte Löschung.
- Statische HTTP-Auslieferung, restriktive Header, keine Netzwerkclients in den App-Dateien und keine Daten-/Upload-API.
- Quellcodepaket ohne private Daten, Exporte oder Git-Historie.

`npm run build` erstellt 25 öffentliche Dateien.

## Manuelle Browserprüfung

Mit Chromium (Playwright) bei 1440 × 900 und 390 × 844 Pixeln geprüft: Willkommensseite, Beispiele, Übersicht, Arbeitsfläche, Schnelleingabe per Tastatur (Kette und parallel), Zwischenschritt, Schritte verschieben, Verbindungen ziehen und lösen, automatisch anordnen, Schrittfenster mit Fokusführung, Prozessaktionen in der Seitenleiste (Maus, Tastatur, Touch), Rollenvorschläge und Systeme & Daten per Enter, Analyse mit Szenario, Tabelle, Ressourcen, Einstellungen, Dunkelmodus, mobile Darstellung, Neuladen mit Datenerhalt sowie alle Exporte. Keine Konsolenfehler. Die BPMN-Exporte wurden mit bpmn-moddle ohne Warnungen eingelesen und mit dem bpmn-js-Viewer dargestellt.

## Grenzen

Docker, öffentliches Cloudflare-Deployment und eine abschließende rechtliche Prüfung sind nicht ausgeführt. Druck/PDF verwendet die Browserdruckfunktion. Namens-, Marken- und Domainrechte wurden nicht geprüft.
