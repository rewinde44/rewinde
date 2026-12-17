// Process analysis: lead time, critical path, costs, handoffs, value mix,
// automation potential, maturity and rule-based recommendations.
// All calculations run locally on the given data.
import { goalOf, predecessors, ordered, hasOutput } from './domain.js';

export const PERIOD_FACTOR = { day: 220, week: 52, month: 12, year: 1 };
/** Share of the processing time that the assessed potential could save (documented estimate). */
export const AUTOMATION_FACTOR = { unchecked: 0, low: 0.15, medium: 0.4, high: 0.7 };
export const WORKDAY_MINUTES = 480;

export const runsPerYear = p => (p.frequency?.count || 0) * (PERIOD_FACTOR[p.frequency?.period] || 0);
/** Expected processing time including rework. */
export const effortOf = s => s.minutes * (1 + (s.reworkRate || 0) / 100);

const softwareIds = (s, resources) => new Set(s.links.filter(l => resources.get(l.resourceId)?.kind === 'software').map(l => l.resourceId));
const ownerKey = s => s.owner.trim().toLocaleLowerCase('de');

export function analyze(p, resourceList = []) {
  const resources = new Map(resourceList.map(r => [r.id, r]));
  const order = ordered(p);
  const finish = new Map(), via = new Map();
  for (const s of order) {
    let start = 0, from = null;
    for (const pre of predecessors(p, s.id)) {
      const f = finish.get(pre.id);
      if (from === null || f > start) { start = f; from = pre.id; }
    }
    via.set(s.id, from);
    finish.set(s.id, start + (s.waitMinutes || 0) + effortOf(s));
  }
  const goal = goalOf(p);
  const leadTime = finish.get(goal.id) || 0;
  const criticalPath = [];
  for (let id = goal.id; id; id = via.get(id)) criticalPath.unshift(id);
  const critical = new Set(criticalPath);
  const byId = new Map(p.steps.map(s => [s.id, s]));
  const cpSteps = criticalPath.map(id => byId.get(id));
  const cpTouch = cpSteps.reduce((sum, s) => sum + effortOf(s), 0);
  const cpWait = cpSteps.reduce((sum, s) => sum + (s.waitMinutes || 0), 0);

  const effort = p.steps.reduce((sum, s) => sum + effortOf(s), 0);
  const baseMinutes = p.steps.reduce((sum, s) => sum + s.minutes, 0);
  const reworkMinutes = effort - baseMinutes;
  const runs = runsPerYear(p);
  const rate = p.hourlyRate || 0;
  const costPerRun = effort / 60 * rate;

  // Edges into the result describe its acceptance, not a work handoff.
  const workEdges = p.edges.filter(e => byId.get(e.to).kind !== 'goal');
  const handoffs = workEdges.filter(e => {
    const a = byId.get(e.from), b = byId.get(e.to);
    return ownerKey(a) && ownerKey(b) && ownerKey(a) !== ownerKey(b);
  });
  const mediaBreaks = workEdges.filter(e => {
    const a = softwareIds(byId.get(e.from), resources), b = softwareIds(byId.get(e.to), resources);
    return a.size && b.size && ![...a].some(id => b.has(id));
  });

  const valueMix = { value: 0, support: 0, waste: 0, unrated: 0 };
  for (const s of p.steps) valueMix[s.value] += effortOf(s);

  const automationSteps = p.steps
    .map(s => ({ id: s.id, saved: effortOf(s) * AUTOMATION_FACTOR[s.assessment.potential] }))
    .filter(x => x.saved > 0).sort((a, b) => b.saved - a.saved);
  const automationMinutes = automationSteps.reduce((sum, x) => sum + x.saved, 0);
  const wasteMinutes = valueMix.waste;

  const rolesMap = new Map();
  for (const s of p.steps) {
    const name = s.owner.trim() || 'Nicht zugeordnet';
    const role = rolesMap.get(name) || { name, minutes: 0, steps: 0, assigned: Boolean(s.owner.trim()) };
    role.minutes += effortOf(s); role.steps += 1; rolesMap.set(name, role);
  }
  const roles = [...rolesMap.values()].sort((a, b) => b.minutes - a.minutes || b.steps - a.steps);

  let bottleneck = null;
  for (const s of cpSteps) {
    const span = effortOf(s) + (s.waitMinutes || 0);
    if (span > 0 && (!bottleneck || span > bottleneck.span)) bottleneck = { id: s.id, span, share: leadTime ? span / leadTime : 0 };
  }

  const maturity = maturityOf(p);
  const timesKnown = p.steps.some(s => s.minutes > 0 || s.waitMinutes > 0);
  const systems = new Set(p.steps.flatMap(s => [...softwareIds(s, resources)]));

  return {
    leadTime, criticalPath, critical, cpTouch, cpWait,
    flowEfficiency: leadTime ? cpTouch / leadTime : null,
    effort, reworkMinutes, costPerRun, runs, rate,
    annualCost: costPerRun * runs, annualHours: effort / 60 * runs,
    handoffs, mediaBreaks, valueMix, roles, bottleneck, maturity, timesKnown,
    systems: systems.size,
    automation: { steps: automationSteps, minutesPerRun: automationMinutes, annualHours: automationMinutes / 60 * runs, annualCost: automationMinutes / 60 * rate * runs },
    waste: { minutesPerRun: wasteMinutes, annualCost: wasteMinutes / 60 * rate * runs },
    stepCount: p.steps.length
  };
}

export function maturityOf(p) {
  const checks = [];
  const add = (ok, label, stepId) => checks.push({ ok: Boolean(ok), label, stepId });
  add(p.description.trim(), 'Zweck und Abgrenzung des Prozesses beschreiben');
  add(p.owner.trim(), 'Prozessverantwortung festlegen');
  add(runsPerYear(p) > 0, 'Häufigkeit des Prozesses angeben');
  add(p.steps.some(s => s.kind === 'input'), 'Auslöser des Prozesses erfassen');
  for (const s of p.steps) {
    const name = s.title.trim() || 'Unbenannter Schritt';
    add(s.title.trim(), 'Schritt benennen', s.id);
    add(s.owner.trim(), `Verantwortung für „${name}“ festlegen`, s.id);
    if (s.kind === 'activity') {
      add(s.description.trim(), `„${name}“ beschreiben`, s.id);
      add(s.minutes > 0, `Bearbeitungszeit für „${name}“ erfassen`, s.id);
      add(s.value !== 'unrated', `Wertbeitrag von „${name}“ einstufen`, s.id);
      add(s.assessment.potential !== 'unchecked', `Automatisierungspotenzial von „${name}“ bewerten`, s.id);
    }
    if (s.kind !== 'goal') add(hasOutput(s), `Output von „${name}“ zuordnen`, s.id);
  }
  const done = checks.filter(c => c.ok).length;
  return { percent: checks.length ? Math.round(done / checks.length * 100) : 0, done, total: checks.length, open: checks.filter(c => !c.ok) };
}

/** Apply improvement levers to a copy of the process. */
export function applyScenario(p, { automation = 0, waitReduction = 0, removeWaste = false, reworkReduction = 0 } = {}) {
  const q = structuredClone(p);
  for (const s of q.steps) {
    if (removeWaste && s.value === 'waste') { s.minutes = 0; s.waitMinutes = 0; s.reworkRate = 0; continue; }
    s.minutes *= 1 - AUTOMATION_FACTOR[s.assessment.potential] * automation;
    s.waitMinutes *= 1 - waitReduction;
    s.reworkRate *= 1 - reworkReduction;
  }
  return q;
}

/** Rule-based recommendations. Each item: level (critical|warning|tip|info), title, text, stepId, impact. */
export function insights(p, a) {
  const out = [];
  const byId = new Map(p.steps.map(s => [s.id, s]));
  const name = id => byId.get(id)?.title.trim() || 'Unbenannter Schritt';
  const money = v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);
  const dur = formatDuration;

  if (p.steps.length === 1) {
    out.push({ level: 'info', title: 'Vom Ergebnis aus rückwärts denken', text: 'Ergänze, was unmittelbar vor dem Ergebnis erfüllt sein muss. Wiederhole die Frage für jeden neuen Schritt, bis du beim Auslöser ankommst.', stepId: goalOf(p).id, impact: 1000 });
    return out;
  }
  if (!p.steps.some(s => s.kind === 'input')) {
    const open = p.steps.find(s => !predecessors(p, s.id).length);
    out.push({ level: 'warning', title: 'Auslöser fehlt', text: 'Verfolge die Voraussetzungen weiter zurück, bis ein konkretes auslösendes Ereignis erreicht ist (z. B. „Anfrage geht ein“).', stepId: open?.id, impact: 900 });
  }
  if (!a.timesKnown) {
    out.push({ level: 'info', title: 'Zeiten erfassen, um Engpässe zu erkennen', text: 'Ohne Bearbeitungs- und Liegezeiten lassen sich Durchlaufzeit, kritischer Pfad und Kosten nicht berechnen. Grobe Schätzungen genügen für den Anfang.', impact: 800 });
  }
  if (a.timesKnown && a.runs === 0) {
    out.push({ level: 'info', title: 'Häufigkeit angeben', text: 'Mit der Anzahl der Durchläufe pro Zeitraum berechnet Rewinde jährliche Kosten, Arbeitsstunden und Einsparpotenziale.', impact: 700 });
  }
  if (a.bottleneck && a.bottleneck.share >= 0.3 && p.steps.length > 2) {
    const s = byId.get(a.bottleneck.id);
    const waitHeavy = s.waitMinutes > effortOf(s);
    out.push({ level: a.bottleneck.share >= 0.5 ? 'critical' : 'warning', title: `Engpass: ${name(s.id)}`, text: `Dieser Schritt verursacht ${Math.round(a.bottleneck.share * 100)} % der Durchlaufzeit (${dur(a.bottleneck.span)}). ${waitHeavy ? 'Der Großteil ist Liegezeit – prüfe Warteschlangen, Freigabewege und Erreichbarkeit.' : 'Prüfe, ob der Schritt aufgeteilt, parallelisiert oder vereinfacht werden kann.'}`, stepId: s.id, impact: 600 + a.bottleneck.share * 100 });
  }
  if (a.flowEfficiency !== null && a.cpWait > 0 && a.flowEfficiency < 0.25) {
    out.push({ level: 'warning', title: 'Liegezeiten dominieren die Durchlaufzeit', text: `Nur ${Math.round(a.flowEfficiency * 100)} % der Durchlaufzeit wird aktiv gearbeitet; ${dur(a.cpWait)} entfallen auf Warten. Weniger Übergaben, feste Bearbeitungsfenster oder Eskalationsregeln verkürzen den Prozess spürbar.`, impact: 550 });
  }
  if (a.handoffs.length >= 3) {
    out.push({ level: 'warning', title: `${a.handoffs.length} Übergaben zwischen Rollen`, text: 'Jede Übergabe erzeugt Wartezeit und Informationsverlust. Prüfe, ob zusammenhängende Schritte von einer Rolle erledigt werden können.', impact: 400 + a.handoffs.length * 10 });
  }
  if (a.mediaBreaks.length) {
    const first = a.mediaBreaks[0];
    out.push({ level: a.mediaBreaks.length >= 3 ? 'warning' : 'tip', title: `${a.mediaBreaks.length} Systembrüche`, text: `Zwischen aufeinanderfolgenden Schritten wechselt das System (z. B. „${name(first.from)}“ → „${name(first.to)}“). Schnittstellen oder ein durchgängiges System vermeiden doppelte Erfassung.`, stepId: first.to, impact: 380 + a.mediaBreaks.length * 10 });
  }
  if (a.valueMix.waste > 0) {
    const steps = p.steps.filter(s => s.value === 'waste');
    out.push({ level: 'warning', title: 'Verschwendung eliminieren', text: `${steps.length === 1 ? `„${name(steps[0].id)}“ ist` : `${steps.length} Schritte sind`} als Verschwendung eingestuft: ${dur(a.valueMix.waste)} pro Durchlauf${a.runs ? `, rund ${money(a.waste.annualCost)} pro Jahr` : ''}. Prüfe, ob diese Schritte entfallen können.`, stepId: steps[0].id, impact: 500 + a.waste.annualCost / 100 });
  }
  for (const s of p.steps.filter(x => x.reworkRate >= 10)) {
    out.push({ level: s.reworkRate >= 25 ? 'critical' : 'warning', title: `Hohe Nacharbeit: ${name(s.id)}`, text: `${s.reworkRate} % der Fälle müssen erneut bearbeitet werden. Klare Eingangskriterien, Checklisten oder Plausibilitätsprüfungen beim Vorgänger senken die Fehlerquote.`, stepId: s.id, impact: 450 + s.reworkRate });
  }
  const quickWins = a.automation.steps.filter(x => byId.get(x.id).assessment.potential === 'high').slice(0, 3);
  if (quickWins.length) {
    out.push({ level: 'tip', title: 'Automatisierung: schnelle Erfolge', text: `${quickWins.map(x => `„${name(x.id)}“`).join(', ')} ${quickWins.length === 1 ? 'hat' : 'haben'} hohes Potenzial. Geschätzte Einsparung: ${dur(quickWins.reduce((t, x) => t + x.saved, 0))} pro Durchlauf${a.runs ? ` bzw. ${money(quickWins.reduce((t, x) => t + x.saved, 0) / 60 * a.rate * a.runs)} pro Jahr` : ''}. Die menschliche Kontrolle bei Ausnahmen beibehalten.`, stepId: quickWins[0].id, impact: 420 });
  }
  const assigned = a.roles.filter(r => r.assigned);
  if (assigned.length >= 2 && a.effort > 0 && assigned[0].minutes / a.effort >= 0.6 && p.steps.length >= 4) {
    out.push({ level: 'tip', title: `Abhängigkeit von „${assigned[0].name}“`, text: `${Math.round(assigned[0].minutes / a.effort * 100)} % des Aufwands liegen bei einer Rolle. Vertretungsregeln und dokumentiertes Wissen reduzieren das Ausfallrisiko.`, impact: 300 });
  }
  const unowned = p.steps.filter(s => !s.owner.trim());
  if (unowned.length) out.push({ level: 'info', title: `${unowned.length} ${unowned.length === 1 ? 'Schritt' : 'Schritte'} ohne Verantwortung`, text: 'Klare Zuständigkeiten sind die Voraussetzung für Übergabe- und Rollenanalyse.', stepId: unowned[0].id, impact: 200 });
  const noOutput = p.steps.filter(s => s.kind !== 'goal' && !hasOutput(s));
  if (noOutput.length && p.steps.length > 2) out.push({ level: 'info', title: `${noOutput.length} ${noOutput.length === 1 ? 'Schritt' : 'Schritte'} ohne Output`, text: 'Benenne, welches Dokument, welche Daten oder welcher Zustand ein Schritt an den nächsten übergibt. So werden Schnittstellen sichtbar.', stepId: noOutput[0].id, impact: 150 });
  const unassessed = p.steps.filter(s => s.kind === 'activity' && s.assessment.potential === 'unchecked');
  if (unassessed.length && unassessed.length < p.steps.length) out.push({ level: 'info', title: 'Potenzial noch nicht vollständig bewertet', text: `${unassessed.length} ${unassessed.length === 1 ? 'Aktivität ist' : 'Aktivitäten sind'} nicht bewertet. Erst mit vollständiger Bewertung ist das Einsparpotenzial belastbar.`, stepId: unassessed[0].id, impact: 100 });
  return out.sort((x, y) => y.impact - x.impact);
}

/* ---------- Formatting shared by views and reports ---------- */

export function formatDuration(minutes, { empty = '–', compact = false } = {}) {
  if (!Number.isFinite(minutes) || minutes <= 0) return minutes === 0 ? '0 Min.' : empty;
  if (compact && minutes >= 60 && minutes < WORKDAY_MINUTES) return `${round(minutes / 60)} Std.`;
  if (minutes < 1) return `${Math.round(minutes * 60)} Sek.`;
  if (minutes < 60) return `${round(minutes)} Min.`;
  if (minutes < WORKDAY_MINUTES) { const h = Math.floor(minutes / 60), m = Math.round(minutes - h * 60); return m ? `${h} Std. ${m} Min.` : `${h} Std.`; }
  const days = minutes / WORKDAY_MINUTES;
  return `${round(days, days < 10 ? 1 : 0)} ${days === 1 ? 'Tag' : 'Tage'}`;
}
const round = (v, digits = 1) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(v);

/** Parse user input like "90", "1,5 h", "2 Tage", "45 min" into minutes. Days are working days of 8 hours. */
export function parseDuration(text) {
  const t = String(text ?? '').trim().toLocaleLowerCase('de').replaceAll(',', '.');
  if (!t) return 0;
  let total = 0, matched = false;
  const re = /(\d+(?:\.\d+)?)\s*(tage?n?|t|d|days?|stunden?|std\.?|h|minuten?|min\.?|m|sek\.?|s)?/g;
  let m;
  while ((m = re.exec(t))) {
    matched = true;
    const v = Number(m[1]), u = m[2] || 'min';
    if (/^(t|d|tag|day)/.test(u)) total += v * WORKDAY_MINUTES;
    else if (/^(h|std|stunde)/.test(u)) total += v * 60;
    else if (/^s/.test(u)) total += v / 60;
    else total += v;
  }
  if (!matched || !Number.isFinite(total)) return NaN;
  return Math.round(total * 100) / 100;
}
