# Produktentwicklung
Rewinde ist eine statische Browseranwendung ohne Datenbank, Speicherung von Prozessdaten beim Betreiber oder KI-Anbindung.

## Version 1.0
Rewinde wurde von einem Dokumentationswerkzeug zu einer Prozessanalyse-Anwendung erweitert:

- Neue Oberfläche mit Seitenleiste, Übersicht, Befehlspalette, Hell-/Dunkelmodus und mobiler Darstellung.
- Ablaufdiagramm mit Schnelleingabe, Zwischenschritten per „+“, Zoom, Farbcodierung und kritischem Pfad.
- Automatisches Speichern mit Rückgängig/Wiederholen statt expliziter Speichervorgänge.
- Analyse: Durchlaufzeit, Aufwand, Flusseffizienz, Kosten, Übergaben, Systembrüche, Wertbeitrag, Rollen, Engpass, Empfehlungen, Dokumentationsgrad und Szenario-Simulation.
- Tabellenansicht, Vorlagen, Beispielprozesse und Portfolio-Bewertung „Wo es sich lohnt“.
- BPMN-2.0-Export mit Diagrammdaten; überarbeiteter HTML-Bericht.
- Datenformat Version 2 (Liegezeit, Nacharbeit, Wertbeitrag, Häufigkeit, Stundensatz); bestehende Daten werden automatisch übernommen.

## Version 1.1
- Neues Logo: Zielring, in den zwei Vorgänger münden – Prozesse vom Ergebnis aus denken.
- Schlanke Kopfzeile: Prozessname, Ansichten und Aktionen in einer Zeile; die Arbeitsfläche nutzt den gesamten Platz.
- Arbeitsfläche im Stil moderner Workflow-Designer: Ablauf von links nach rechts, Anschlusspunkte, Verbindungen per Ziehen, Aktionen beim Überfahren von Schritten und Verbindungen.
- Lockeres, automatisches Layout: Schritte richten sich an ihren Nachbarn aus, lange Verbindungen erhalten eigene Bahnen und werden nicht mehr verdeckt. Schritte lassen sich frei verschieben; „Automatisch anordnen“ stellt das Layout wieder her.
- Großes Schrittfenster statt Seitenleiste: Vorgänger, Details und Nachfolger nebeneinander, Blättern zwischen Schritten.

## Version 1.2
- Prozessaktionen direkt in der Seitenleiste: Einstellungen, Duplizieren, Exportieren und Löschen erscheinen beim Überfahren eines Prozesses (per Tastatur beim Fokussieren, auf Touch-Geräten dauerhaft). Der Export-Button oben rechts entfällt.
- Rollen als eigene Art im Verzeichnis „Systeme & Daten“: Sie werden bei „Verantwortlich“ vorgeschlagen, neue Verantwortliche landen automatisch im Verzeichnis, eine Umbenennung wirkt in allen Schritten. Die Analyse (Übergaben, Abhängigkeit von einer Rolle) bleibt unverändert.
- Plausible Arten: Rolle / Team, System / Software, Daten / Dokument, Hilfsmittel / Gerät – mit Erklärung im Eintragsdialog.
- Einfachere Eingabe im Schritt: drei Felder „Eingehende Daten“, „Ergebnis“ und „Genutzte Systeme & Hilfsmittel“; Name tippen und Enter drücken verknüpft Vorhandenes oder legt es passend an. Vorschläge aus Vorgängern und Nachfolgern mit einem Klick.
- Reiterleiste im Schrittfenster ohne überflüssige Scrollleiste.
- Auch bei vielen Rollen übersichtlich: unter „Verantwortlich“ höchstens drei häufige Rollen des Prozesses (lange Namen gekürzt, voller Name als Hinweis) und „Alle Rollen“ für die vollständige, filterbare Liste.
- „Was wäre, wenn …?“: Die mögliche Entlastung wird je Hebel aufgeschlüsselt. Liegezeiten verkürzen die Durchlaufzeit (ohne Kostenwirkung), und nicht bewertete Aktivitäten beim Automatisierungspotenzial werden angezeigt.

## Version 1.3
- Autovervollständigung beim Eintragen von Rollen (Verantwortlich im Schritt, in der Tabelle und in den Prozesseinstellungen) sowie von Systemen, Daten und Hilfsmitteln: passende vorhandene Einträge werden beim Tippen gefiltert und hervorgehoben.
- Dublettenschutz: „ERP System“, „erp-system“ und „ERP-System“ gelten als derselbe Eintrag; Tippfehler wie „Buchaltung“ werden als ähnlich erkannt und vorgeschlagen. Nur wirklich neue Namen werden angelegt – bei Systemen wahlweise als System oder Hilfsmittel.
- Eintragsdialog: Hinweis auf vorhandene Einträge beim Tippen, gleichnamige Einträge werden abgelehnt (mit Link zum vorhandenen Eintrag).
- Tabellenansicht auf dem Smartphone: Die Seite wird nicht mehr seitlich verbreitert.

## Mögliche nächste Schritte
Alternative Voraussetzungen (Oder-Verzweigungen), Varianten eines Prozesses, Soll-/Ist-Vergleich als gespeicherte Szenarien, BPMN-Import, Verantwortungsbahnen und Prozesslandkarten über mehrere Prozesse. Austausch erfolgt weiterhin per Datei; Benutzerkonten und zentrale Prozessdatenbanken sind nicht vorgesehen.

Der MIT-lizenzierte Quellcode kann selbst betrieben werden. Abrechnung und Lizenzierung benötigen einen gesonderten Entwurf und dürfen das Datenkonzept nicht stillschweigend ändern.
