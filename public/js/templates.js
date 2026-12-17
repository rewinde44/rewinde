// Process templates and fictitious demo data. Generated with fresh ids every time.
import { newStep, uid, ensureRole, mergeResources, SCHEMA_VERSION } from './domain.js';

function build(def) {
  const res = new Map();
  const resources = (def.resources || []).map(([key, name, kind, owner = '', description = '']) => {
    const r = { id: uid(), name, kind, owner, description };
    res.set(key, r.id);
    return r;
  });
  const ids = new Map();
  const steps = def.steps.map(d => {
    const s = newStep(d.title, d.kind || 'activity');
    ids.set(d.key, s.id);
    Object.assign(s, {
      owner: d.owner || '', description: d.description || '', notes: d.notes || '',
      minutes: d.minutes || 0, waitMinutes: d.wait || 0, reworkRate: d.rework || 0, value: d.value || 'unrated'
    });
    s.assessment = { potential: d.potential || 'unchecked', character: d.character || 'manual', reason: d.reason || '' };
    s.links = (d.links || []).flatMap(([key, dir = 'uses']) => (dir === 'both' ? ['input', 'output'] : [dir]).map(direction => ({ resourceId: res.get(key), direction })));
    return s;
  });
  const now = new Date().toISOString();
  const process = {
    id: uid(), title: def.title, category: def.category, owner: def.owner || '', description: def.description || '',
    createdAt: now, updatedAt: now, frequency: def.frequency || { count: 0, period: 'month' }, hourlyRate: def.hourlyRate ?? 60,
    steps, edges: def.edges.map(([from, to]) => ({ from: ids.get(from), to: ids.get(to) }))
  };
  // Every responsible role becomes a directory entry, so it is suggested everywhere.
  const roles = { resources: [], processes: [process] };
  for (const owner of [process.owner, ...steps.map(s => s.owner)]) ensureRole(roles, owner);
  return { process, resources: [...resources, ...roles.resources] };
}

const invoice = () => build({
  title: 'Rechnungseingang bis Zahlung', category: 'Finanzen', owner: 'Leitung Buchhaltung',
  description: 'Von der eingehenden Lieferantenrechnung bis zur korrekten, fristgerechten Zahlung. Beispiel mit zwei parallelen Prüfungen, die gemeinsam erfüllt sein müssen.',
  frequency: { count: 400, period: 'month' }, hourlyRate: 55,
  resources: [
    ['mail', 'E-Mail-Postfach', 'software', 'Buchhaltung', 'Zentraler Rechnungseingang (Beispiel).'],
    ['dms', 'Dokumentenmanagement', 'software', 'IT', 'Digitale Ablage der Belege.'],
    ['erp', 'ERP-System', 'software', 'IT / Finanzen', 'Rechnungserfassung, Buchung und Zahlungsvorschlag.'],
    ['bank', 'Online-Banking', 'software', 'Treasury', 'Zahlungslauf mit Vier-Augen-Freigabe.'],
    ['invoice', 'Eingangsrechnung', 'data', 'Lieferant', 'Rechnungsnummer, Betrag, Fälligkeit, Lieferant, Beleg.'],
    ['scan', 'Digitaler Beleg', 'data', 'Poststelle', 'Gescannte und verschlagwortete Rechnung.'],
    ['booked', 'Erfasste Rechnung', 'data', 'Buchhaltung', 'Rechnung als offener Posten im ERP.'],
    ['order', 'Bestell- & Lieferdaten', 'data', 'Einkauf', 'Bestellpositionen, Wareneingang, Konditionen.'],
    ['formal', 'Formale Prüfung bestätigt', 'data', 'Buchhaltung', 'Pflichtangaben, Bankverbindung, Rechenwerte geprüft.'],
    ['release', 'Sachliche Freigabe', 'data', 'Fachbereich', 'Leistung und Betrag sind bestätigt.'],
    ['payment', 'Zahlungsbestätigung', 'data', 'Treasury', 'Bankreferenz, Valuta, Betrag.']
  ],
  steps: [
    { key: 'in', title: 'Rechnung geht ein', kind: 'input', owner: 'Lieferant', description: 'Der Lieferant sendet die Rechnung per E-Mail oder Post.', links: [['mail'], ['invoice', 'output']] },
    { key: 'scan', title: 'Papierrechnung scannen und ablegen', owner: 'Poststelle', description: 'Papierbelege werden gescannt, umbenannt und im DMS abgelegt.', minutes: 4, wait: 480, value: 'waste', potential: 'high', character: 'rules', reason: 'Mit E-Rechnungen entfällt der Schritt weitgehend.', links: [['invoice', 'input'], ['dms'], ['scan', 'output']] },
    { key: 'cap', title: 'Rechnung erfassen', owner: 'Buchhaltung', description: 'Beleg im ERP anlegen, dem Lieferanten zuordnen und Dubletten ausschließen.', minutes: 8, wait: 240, rework: 5, value: 'support', potential: 'high', character: 'rules', reason: 'Strukturierte Datenerfassung; Belegerkennung möglich. Unleserliche Belege bleiben manuell.', links: [['scan', 'input'], ['erp'], ['booked', 'output']] },
    { key: 'formal', title: 'Formal prüfen', owner: 'Buchhaltung', description: 'Pflichtangaben, Bankverbindung, Rechenwerte und Dubletten kontrollieren.', minutes: 6, wait: 60, rework: 12, value: 'support', potential: 'high', character: 'rules', reason: 'Prüfregeln sind eindeutig. Änderungen der Bankverbindung immer manuell prüfen.', links: [['booked', 'input'], ['erp'], ['formal', 'output']] },
    { key: 'fact', title: 'Sachlich freigeben', owner: 'Fachbereich', description: 'Positionen mit Bestellung und tatsächlicher Leistung abgleichen und freigeben.', minutes: 12, wait: 2400, value: 'value', potential: 'low', character: 'judgment', reason: 'Die Beurteilung der Leistung erfordert Fachwissen.', notes: 'Rückfragen dauern oft mehrere Tage, weil Freigeber selten im System sind.', links: [['booked', 'input'], ['order', 'input'], ['mail'], ['release', 'output']] },
    { key: 'pay', title: 'Zahlung ausführen', owner: 'Treasury', description: 'Zahlungslauf vorbereiten und im Vier-Augen-Prinzip freigeben.', minutes: 10, wait: 1440, value: 'support', potential: 'medium', character: 'rules', reason: 'Zahlungsvorschlag automatisierbar, Freigabe bleibt menschlich.', links: [['formal', 'input'], ['release', 'input'], ['bank'], ['payment', 'output']] },
    { key: 'goal', title: 'Rechnung ist fehlerfrei bezahlt', kind: 'goal', owner: 'Leitung Buchhaltung', description: 'Die richtige Rechnung ist in korrekter Höhe fristgerecht bezahlt, der offene Posten ausgeglichen.', value: 'value', links: [['payment', 'input'], ['erp']] }
  ],
  edges: [['in', 'scan'], ['scan', 'cap'], ['cap', 'formal'], ['cap', 'fact'], ['formal', 'pay'], ['fact', 'pay'], ['pay', 'goal']]
});

const support = () => build({
  title: 'Kundenanfrage beantworten', category: 'Kundenservice', owner: 'Leitung Kundenservice',
  description: 'Von der eingehenden Kundenanfrage bis zur hilfreichen Antwort. Zeigt Übergaben zwischen First und Second Level.',
  frequency: { count: 60, period: 'day' }, hourlyRate: 48,
  resources: [
    ['mail', 'E-Mail-Postfach', 'software', 'Kundenservice', ''],
    ['ticket', 'Ticketsystem', 'software', 'Kundenservice', 'Erfassung und Verfolgung von Anfragen.'],
    ['crm', 'CRM', 'software', 'Vertrieb', 'Kundenstammdaten, Verträge, Historie.'],
    ['kb', 'Wissensdatenbank', 'software', 'Kundenservice', 'Standardantworten und Lösungen.'],
    ['req', 'Kundenanfrage', 'data', 'Kunde', ''],
    ['tk', 'Ticket', 'data', 'Kundenservice', 'Anliegen, Kategorie, Priorität.'],
    ['ctx', 'Kundenkontext', 'data', 'Kundenservice', 'Vertrag, Produkte, bisherige Kontakte.'],
    ['ana', 'Technische Analyse', 'data', 'Second Level', ''],
    ['sol', 'Lösungsvorschlag', 'data', 'Kundenservice', ''],
    ['ans', 'Antwort an Kunden', 'data', 'Kundenservice', '']
  ],
  steps: [
    { key: 'in', title: 'Kundenanfrage geht ein', kind: 'input', owner: 'Kunde', description: 'Anfrage per E-Mail oder Kontaktformular.', links: [['mail'], ['req', 'output']] },
    { key: 'ticket', title: 'Ticket manuell anlegen', owner: 'First Level', description: 'Inhalt der E-Mail ins Ticketsystem übertragen.', minutes: 5, wait: 90, value: 'waste', potential: 'high', character: 'rules', reason: 'E-Mail-Import ins Ticketsystem macht den Schritt überflüssig.', links: [['req', 'input'], ['mail'], ['ticket'], ['tk', 'output']] },
    { key: 'class', title: 'Anliegen klassifizieren und zuweisen', owner: 'First Level', description: 'Kategorie und Priorität setzen, zuständiges Team bestimmen.', minutes: 3, wait: 120, rework: 15, value: 'support', potential: 'high', character: 'rules', reason: 'Klassifizierung nach Regeln und Stichworten vorschlagbar; Kontrolle durch Mitarbeitende.', links: [['tk', 'both'], ['ticket']] },
    { key: 'crm', title: 'Kundenkontext nachschlagen', owner: 'First Level', description: 'Vertrag und Historie im CRM prüfen.', minutes: 6, value: 'support', potential: 'medium', character: 'rules', reason: 'Kontext könnte automatisch im Ticket angezeigt werden.', links: [['tk', 'input'], ['crm'], ['ctx', 'output']] },
    { key: 'tech', title: 'Technische Prüfung', owner: 'Second Level', description: 'Fehlerbild nachstellen und Ursache eingrenzen.', minutes: 30, wait: 960, value: 'value', potential: 'low', character: 'judgment', reason: 'Erfordert Fachwissen und Urteil.', links: [['tk', 'input'], ['ticket'], ['ana', 'output']] },
    { key: 'sol', title: 'Lösung erarbeiten', owner: 'First Level', description: 'Analyse und Kundenkontext zu einer Lösung zusammenführen.', minutes: 15, wait: 240, value: 'value', potential: 'medium', character: 'judgment', reason: 'Wissensdatenbank liefert Vorschläge für Standardfälle.', links: [['ctx', 'input'], ['ana', 'input'], ['kb'], ['sol', 'output']] },
    { key: 'ans', title: 'Antwort formulieren und senden', owner: 'First Level', description: 'Verständliche Antwort schreiben und Ticket abschließen.', minutes: 10, rework: 8, value: 'value', potential: 'medium', character: 'judgment', links: [['sol', 'input'], ['ticket'], ['ans', 'output']] },
    { key: 'goal', title: 'Kunde hat eine hilfreiche Antwort erhalten', kind: 'goal', owner: 'Leitung Kundenservice', description: 'Das Anliegen ist gelöst oder der Kunde weiß verbindlich, wie es weitergeht.', value: 'value', links: [['ans', 'input']] }
  ],
  edges: [['in', 'ticket'], ['ticket', 'class'], ['class', 'crm'], ['class', 'tech'], ['crm', 'sol'], ['tech', 'sol'], ['sol', 'ans'], ['ans', 'goal']]
});

const onboarding = () => build({
  title: 'Mitarbeitende einarbeiten', category: 'Personal', owner: 'Personalabteilung',
  description: 'Vom unterschriebenen Vertrag bis zur arbeitsfähigen neuen Kollegin oder zum neuen Kollegen.',
  frequency: { count: 4, period: 'month' }, hourlyRate: 62,
  resources: [
    ['hr', 'Personalsoftware', 'software', 'Personal', ''],
    ['itsm', 'IT-Serviceportal', 'software', 'IT', ''],
    ['iam', 'Benutzerverwaltung', 'software', 'IT', 'Konten, Rollen und Berechtigungen.'],
    ['contract', 'Arbeitsvertrag', 'data', 'Personal', ''],
    ['master', 'Personalstammdaten', 'data', 'Personal', ''],
    ['hw', 'Arbeitsplatz & Geräte', 'resource', 'IT', 'Laptop, Telefon, Zubehör.'],
    ['acc', 'Zugänge & Berechtigungen', 'data', 'IT', ''],
    ['plan', 'Einarbeitungsplan', 'data', 'Führungskraft', '']
  ],
  steps: [
    { key: 'in', title: 'Arbeitsvertrag ist unterschrieben', kind: 'input', owner: 'Personal', links: [['contract', 'output']] },
    { key: 'master', title: 'Personalstammdaten anlegen', owner: 'Personal', description: 'Daten aus dem Vertrag in die Personalsoftware übernehmen.', minutes: 30, wait: 480, value: 'support', potential: 'high', character: 'rules', links: [['contract', 'input'], ['hr'], ['master', 'output']] },
    { key: 'order', title: 'Arbeitsplatz bestellen', owner: 'Führungskraft', description: 'Hardware und Arbeitsplatz über das Serviceportal anfordern.', minutes: 15, wait: 4800, value: 'support', potential: 'medium', character: 'rules', reason: 'Standardpakete je Rolle könnten automatisch bestellt werden.', notes: 'Lieferzeiten von bis zu zwei Wochen.', links: [['master', 'input'], ['itsm'], ['hw', 'output']] },
    { key: 'acc', title: 'Zugänge einrichten', owner: 'IT', description: 'Konten anlegen und Berechtigungen nach Rolle vergeben.', minutes: 45, wait: 960, rework: 20, value: 'support', potential: 'high', character: 'rules', reason: 'Rollenbasierte Berechtigungen reduzieren Nacharbeit.', links: [['master', 'input'], ['hw', 'input'], ['iam'], ['acc', 'output']] },
    { key: 'plan', title: 'Einarbeitungsplan erstellen', owner: 'Führungskraft', description: 'Aufgaben, Ansprechpersonen und Ziele der ersten Wochen festlegen.', minutes: 60, wait: 1440, value: 'value', potential: 'low', character: 'judgment', links: [['contract', 'input'], ['plan', 'output']] },
    { key: 'day1', title: 'Ersten Arbeitstag durchführen', owner: 'Team', description: 'Begrüßung, Einweisung und Übergabe des Arbeitsplatzes.', minutes: 240, value: 'value', potential: 'unchecked', character: 'judgment', links: [['acc', 'input'], ['plan', 'input'], ['hw', 'input']] },
    { key: 'goal', title: 'Neue Person ist arbeitsfähig', kind: 'goal', owner: 'Führungskraft', description: 'Arbeitsplatz, Zugänge und Plan sind vorhanden; die Person kennt ihre Aufgaben.', value: 'value' }
  ],
  edges: [['in', 'master'], ['in', 'plan'], ['master', 'order'], ['master', 'acc'], ['order', 'acc'], ['acc', 'day1'], ['plan', 'day1'], ['day1', 'goal']]
});

const purchase = () => build({
  title: 'Bedarf beschaffen', category: 'Einkauf', owner: 'Einkauf',
  description: 'Vom gemeldeten Bedarf bis zur geprüften Lieferung.', frequency: { count: 0, period: 'month' }, hourlyRate: 58,
  steps: [
    { key: 'in', title: 'Bedarf ist gemeldet', kind: 'input', owner: 'Fachbereich' },
    { key: 'req', title: 'Bestellanforderung erstellen', owner: 'Fachbereich' },
    { key: 'app', title: 'Budget freigeben', owner: 'Kostenstellenverantwortung' },
    { key: 'offer', title: 'Angebote einholen und vergleichen', owner: 'Einkauf' },
    { key: 'po', title: 'Bestellung auslösen', owner: 'Einkauf' },
    { key: 'recv', title: 'Wareneingang prüfen', owner: 'Lager' },
    { key: 'goal', title: 'Bedarf ist vollständig und geprüft geliefert', kind: 'goal', owner: 'Einkauf' }
  ],
  edges: [['in', 'req'], ['req', 'app'], ['req', 'offer'], ['app', 'po'], ['offer', 'po'], ['po', 'recv'], ['recv', 'goal']]
});

const leave = () => build({
  title: 'Urlaub beantragen', category: 'Personal', owner: 'Personal',
  description: 'Vom Urlaubswunsch bis zum genehmigten und eingeplanten Urlaub.', frequency: { count: 0, period: 'month' }, hourlyRate: 55,
  steps: [
    { key: 'in', title: 'Urlaubswunsch besteht', kind: 'input', owner: 'Mitarbeitende' },
    { key: 'check', title: 'Resturlaub und Teamplanung prüfen', owner: 'Mitarbeitende' },
    { key: 'apply', title: 'Antrag stellen', owner: 'Mitarbeitende' },
    { key: 'ok', title: 'Antrag genehmigen', owner: 'Führungskraft' },
    { key: 'goal', title: 'Urlaub ist genehmigt und eingeplant', kind: 'goal', owner: 'Personal' }
  ],
  edges: [['in', 'check'], ['check', 'apply'], ['apply', 'ok'], ['ok', 'goal']]
});

export const TEMPLATES = [
  { id: 'invoice', title: 'Rechnungseingang', text: 'Rechnungen erfassen, prüfen und bezahlen', make: invoice, icon: 'receipt' },
  { id: 'support', title: 'Kundenanfrage', text: 'Anfragen beantworten mit First und Second Level', make: support, icon: 'chat' },
  { id: 'onboarding', title: 'Onboarding', text: 'Neue Mitarbeitende arbeitsfähig machen', make: onboarding, icon: 'person' },
  { id: 'purchase', title: 'Beschaffung', text: 'Vom Bedarf bis zur geprüften Lieferung', make: purchase, icon: 'box' },
  { id: 'leave', title: 'Urlaubsantrag', text: 'Antrag, Prüfung und Genehmigung', make: leave, icon: 'calendar' }
];

/** Fictitious demo workspace with three analysed processes. */
export function demoWorkspace() {
  const parts = [invoice(), support(), onboarding()];
  const w = { schemaVersion: SCHEMA_VERSION, processes: [], resources: [] };
  for (const x of parts) { mergeResources(w, [x.process], x.resources); w.processes.push(x.process); }
  return w;
}
