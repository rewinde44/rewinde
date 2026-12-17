// Rewinde domain model. Pure functions only: no DOM, no network, no storage.
export const SCHEMA_VERSION = 2;
export const uid = () => globalThis.crypto.randomUUID();

export const KINDS = { input: 'Auslöser', activity: 'Aktivität', goal: 'Ergebnis' };
export const RESOURCE_KINDS = { software: 'Software / System', data: 'Daten / Dokument', resource: 'Rolle / Hilfsmittel' };
export const DIRECTIONS = { input: 'Input', output: 'Output', both: 'Input & Output', uses: 'Wird genutzt' };
export const VALUE_CLASSES = { unrated: 'Nicht eingestuft', value: 'Wertschöpfend', support: 'Unterstützend', waste: 'Verschwendung' };
export const POTENTIALS = { unchecked: 'Nicht bewertet', low: 'Gering', medium: 'Mittel', high: 'Hoch' };
export const CHARACTERS = { manual: 'Manuelle Tätigkeit', rules: 'Regelbasiert', judgment: 'Fachliches Urteil' };
export const PERIODS = { day: 'pro Arbeitstag', week: 'pro Woche', month: 'pro Monat', year: 'pro Jahr' };

export const LIMITS = { processes: 200, resources: 2000, steps: 150, edges: 600, links: 100, text: 10000, name: 200 };

export const emptyWorkspace = () => ({ schemaVersion: SCHEMA_VERSION, processes: [], resources: [] });

export function newStep(title = '', kind = 'activity') {
  return {
    id: uid(), title, kind, description: '', owner: '', notes: '',
    minutes: 0, waitMinutes: 0, reworkRate: 0, value: 'unrated', links: [],
    assessment: { potential: 'unchecked', reason: '', character: 'manual' }
  };
}

export function newProcess({ title, goal, category = 'Allgemein', owner = '', description = '' }) {
  const g = newStep(goal || 'Ergebnis ist erreicht', 'goal');
  g.owner = owner;
  const now = new Date().toISOString();
  return {
    id: uid(), title, category, owner, description, createdAt: now, updatedAt: now,
    frequency: { count: 0, period: 'month' }, hourlyRate: 60,
    steps: [g], edges: []
  };
}

/* ---------- Graph helpers ---------- */

export const stepById = (p, id) => p.steps.find(s => s.id === id);
export const goalOf = p => p.steps.find(s => s.kind === 'goal');
export const predecessors = (p, id) => p.edges.filter(e => e.to === id).map(e => stepById(p, e.from)).filter(Boolean);
export const successors = (p, id) => p.edges.filter(e => e.from === id).map(e => stepById(p, e.to)).filter(Boolean);
export const hasOutput = s => s.links.some(l => l.direction === 'output');

/** Longest distance (in edges) from each step to the result. */
export function distanceToGoal(p) {
  const d = new Map();
  const visit = (id, guard = new Set()) => {
    if (d.has(id)) return d.get(id);
    if (guard.has(id)) return 0;
    guard.add(id);
    const next = p.edges.filter(e => e.from === id);
    const value = next.length ? 1 + Math.max(...next.map(e => visit(e.to, guard))) : 0;
    guard.delete(id);
    d.set(id, value);
    return value;
  };
  p.steps.forEach(s => visit(s.id));
  return d;
}

/** Steps in a valid execution order: every predecessor comes before its successors. */
export function ordered(p) {
  const d = distanceToGoal(p);
  return [...p.steps].sort((a, b) => d.get(b.id) - d.get(a.id) || p.steps.indexOf(a) - p.steps.indexOf(b));
}

/**
 * Vertical layered layout. Row 0 holds the steps furthest away from the result,
 * the result sits in the last row. Rows are ordered with barycenter sweeps to
 * reduce crossing connections.
 */
export function layout(p, { nodeWidth = 264, nodeHeight = 132, gapX = 40, gapY = 76, padX = 48, padTop = 64, padBottom = 48 } = {}) {
  const d = distanceToGoal(p);
  const max = Math.max(0, ...d.values());
  const rows = Array.from({ length: max + 1 }, (_, i) => p.steps.filter(s => d.get(s.id) === max - i));
  const index = new Map();
  const reindex = () => rows.forEach(r => r.forEach((s, i) => index.set(s.id, i)));
  reindex();
  const bary = (s, neighbours) => {
    const list = neighbours(p, s.id).filter(n => index.has(n.id));
    return list.length ? list.reduce((sum, n) => sum + index.get(n.id), 0) / list.length : index.get(s.id);
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let r = rows.length - 2; r >= 0; r--) { rows[r].sort((a, b) => bary(a, successors) - bary(b, successors)); reindex(); }
    for (let r = 1; r < rows.length; r++) { rows[r].sort((a, b) => bary(a, predecessors) - bary(b, predecessors)); reindex(); }
  }
  const widest = Math.max(1, ...rows.map(r => r.length));
  const width = Math.max(480, widest * (nodeWidth + gapX) - gapX + padX * 2);
  const height = padTop + rows.length * (nodeHeight + gapY) - gapY + padBottom;
  const pos = {};
  rows.forEach((row, r) => {
    const rowWidth = row.length * (nodeWidth + gapX) - gapX;
    row.forEach((s, i) => { pos[s.id] = { x: (width - rowWidth) / 2 + i * (nodeWidth + gapX), y: padTop + r * (nodeHeight + gapY), row: r, col: i }; });
  });
  return { pos, width, height, rows, nodeWidth, nodeHeight };
}

/* ---------- Editing operations (mutate the given process) ---------- */

export function addPredecessor(p, targetId, title = '') {
  const target = stepById(p, targetId);
  if (!target) throw new Error('Schritt nicht gefunden.');
  if (p.steps.length >= LIMITS.steps) throw new Error(`Ein Prozess kann höchstens ${LIMITS.steps} Schritte enthalten.`);
  const s = newStep(title, target.kind === 'input' ? 'input' : 'activity');
  if (target.kind === 'input') target.kind = 'activity';
  p.steps.push(s);
  p.edges.push({ from: s.id, to: target.id });
  return s;
}

export function insertBetween(p, fromId, toId, title = '') {
  if (!p.edges.some(e => e.from === fromId && e.to === toId)) throw new Error('Verbindung nicht gefunden.');
  if (p.steps.length >= LIMITS.steps) throw new Error(`Ein Prozess kann höchstens ${LIMITS.steps} Schritte enthalten.`);
  const s = newStep(title, 'activity');
  p.steps.push(s);
  p.edges = p.edges.filter(e => !(e.from === fromId && e.to === toId));
  p.edges.push({ from: fromId, to: s.id }, { from: s.id, to: toId });
  return s;
}

export function removeStep(p, id) {
  const s = stepById(p, id);
  if (!s || s.kind === 'goal') throw new Error('Das Ergebnis kann nicht entfernt werden.');
  const before = predecessors(p, id), after = successors(p, id);
  p.steps = p.steps.filter(x => x.id !== id);
  p.edges = p.edges.filter(e => e.from !== id && e.to !== id);
  for (const a of before) for (const b of after) if (!p.edges.some(e => e.from === a.id && e.to === b.id)) p.edges.push({ from: a.id, to: b.id });
}

export function connect(p, fromId, toId) {
  if (p.edges.some(e => e.from === fromId && e.to === toId)) throw new Error('Diese Verbindung besteht bereits.');
  p.edges.push({ from: fromId, to: toId });
  validateProcess(p, null);
}

export function disconnect(p, fromId, toId) {
  p.edges = p.edges.filter(e => !(e.from === fromId && e.to === toId));
  validateProcess(p, null);
}

/** Steps that could become a predecessor of `id` without creating a cycle. */
export function connectableSources(p, id) {
  const reach = new Set();
  const walk = x => { for (const e of p.edges) if (e.from === x && !reach.has(e.to)) { reach.add(e.to); walk(e.to); } };
  walk(id); // successors of id (directly or indirectly) cannot become predecessors
  return p.steps.filter(s => s.id !== id && s.kind !== 'goal' && !reach.has(s.id) && !p.edges.some(e => e.from === s.id && e.to === id));
}

export function duplicateProcess(p) {
  const copy = structuredClone(p), map = new Map();
  copy.id = uid();
  copy.title = (p.title + ' (Kopie)').slice(0, LIMITS.name);
  copy.createdAt = copy.updatedAt = new Date().toISOString();
  copy.steps.forEach(s => { const old = s.id; s.id = uid(); map.set(old, s.id); });
  copy.edges.forEach(e => { e.from = map.get(e.from); e.to = map.get(e.to); });
  return copy;
}

/** Resource ids get new values; used when importing a single process. */
export function remapIds(processes, resources) {
  const map = new Map();
  const res = structuredClone(resources).map(r => { const id = uid(); map.set(r.id, id); return { ...r, id }; });
  const procs = structuredClone(processes).map(p => {
    p.id = uid();
    p.steps.forEach(s => { const id = uid(); map.set(s.id, id); s.id = id; });
    p.steps.forEach(s => s.links.forEach(l => { l.resourceId = map.get(l.resourceId); }));
    p.edges.forEach(e => { e.from = map.get(e.from); e.to = map.get(e.to); });
    return p;
  });
  return { processes: procs, resources: res };
}

/** Merge resources into a workspace, reusing entries with identical name and type. */
export function mergeResources(workspace, processes, resources) {
  const map = new Map();
  for (const r of resources) {
    const existing = workspace.resources.find(x => x.kind === r.kind && x.name.trim().toLocaleLowerCase('de') === r.name.trim().toLocaleLowerCase('de'));
    if (existing) map.set(r.id, existing.id);
    else { workspace.resources.push(r); map.set(r.id, r.id); }
  }
  for (const p of processes) for (const s of p.steps) {
    const seen = new Set();
    s.links = s.links.map(l => ({ ...l, resourceId: map.get(l.resourceId) || l.resourceId })).filter(l => {
      const key = l.resourceId + l.direction;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}

/* ---------- Resource link helpers ---------- */

export function linkDirection(links, id) {
  const own = links.filter(l => l.resourceId === id);
  if (own.some(l => l.direction === 'input') && own.some(l => l.direction === 'output')) return 'both';
  return own.find(l => l.direction !== 'uses')?.direction || 'uses';
}

export function setLinkDirection(links, id, direction) {
  if (!Object.hasOwn(DIRECTIONS, direction)) throw new Error('Ungültige Verwendung.');
  return [...links.filter(l => l.resourceId !== id), ...(direction === 'both' ? ['input', 'output'] : [direction]).map(d => ({ resourceId: id, direction: d }))];
}

/* ---------- Migration ---------- */

/** Schema 1 stored free-text inputs/outputs. Convert them into shared data entries without losing content. */
export function migrateResourceFlows(w) {
  let changed = false;
  for (const p of w.processes) for (const s of p.steps) {
    for (const direction of ['input', 'output']) {
      const text = typeof s[direction] === 'string' ? s[direction].trim() : '';
      if (!text) continue;
      let r = w.resources.find(x => x.kind === 'data' && (x.description === text || x.name === text));
      if (!r) {
        r = { id: uid(), name: text.slice(0, LIMITS.name), kind: 'data', owner: String(s.owner || '').slice(0, LIMITS.name), description: text };
        w.resources.push(r);
      }
      if (!s.links.some(l => l.resourceId === r.id && l.direction === direction)) s.links.push({ resourceId: r.id, direction });
      s[direction] = '';
      changed = true;
    }
  }
  return changed;
}

/**
 * Accept any supported workspace (schema 1 or 2), upgrade it to the current
 * schema and validate it. The input is not modified.
 */
export function normalizeWorkspace(input) {
  if (!input || typeof input !== 'object') throw new Error('Die Datei enthält keinen Rewinde-Arbeitsbereich.');
  const w = structuredClone(input);
  if (w.schemaVersion === 1) {
    try {
      if (!Array.isArray(w.processes) || !Array.isArray(w.resources)) throw new Error();
      migrateResourceFlows(w);
      for (const p of w.processes) {
        delete p.status;
        p.createdAt ??= p.updatedAt;
        p.frequency ??= { count: 0, period: 'month' };
        p.hourlyRate ??= 60;
        for (const s of p.steps) {
          delete s.status; delete s.input; delete s.output;
          s.waitMinutes ??= 0; s.reworkRate ??= 0; s.value ??= 'unrated';
        }
      }
      w.schemaVersion = SCHEMA_VERSION;
    } catch { throw new Error('Der Arbeitsbereich aus einer früheren Version ist unvollständig oder beschädigt.'); }
  }
  return validateWorkspace(w);
}

/* ---------- Validation ---------- */

const fail = message => { throw new Error(message); };
const str = (s, n = LIMITS.text) => typeof s === 'string' && s.length <= n;
const num = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const ID = /^[a-zA-Z0-9_-]{1,100}$/;

export function validateProcess(p, resourceIds, seenIds = new Set()) {
  const checkId = id => { if (typeof id !== 'string' || !ID.test(id) || seenIds.has(id)) fail('IDs müssen eindeutig sein und dürfen nur Buchstaben, Zahlen, Bindestriche und Unterstriche enthalten.'); seenIds.add(id); };
  checkId(p.id);
  if (!str(p.title, LIMITS.name) || !p.title.trim() || !str(p.description) || !str(p.owner, LIMITS.name) || !str(p.category, 100)) fail('Ungültige Prozessangaben.');
  if (!str(p.updatedAt, 100) || !Number.isFinite(Date.parse(p.updatedAt)) || (p.createdAt !== undefined && (!str(p.createdAt, 100) || !Number.isFinite(Date.parse(p.createdAt))))) fail('Ungültiges Änderungsdatum.');
  if (!p.frequency || !num(p.frequency.count, 0, 1e6) || !Object.hasOwn(PERIODS, p.frequency.period)) fail('Die Häufigkeit muss zwischen 0 und 1.000.000 liegen.');
  if (!num(p.hourlyRate, 0, 10000)) fail('Der Stundensatz muss zwischen 0 und 10.000 liegen.');
  if (!Array.isArray(p.steps) || !p.steps.length || p.steps.length > LIMITS.steps || !Array.isArray(p.edges) || p.edges.length > LIMITS.edges) fail(`Ein Prozess benötigt 1 bis ${LIMITS.steps} Schritte.`);
  if (p.steps.filter(s => s.kind === 'goal').length !== 1) fail('Jeder Prozess benötigt genau ein Ergebnis.');
  const ids = new Map();
  for (const s of p.steps) {
    checkId(s.id); ids.set(s.id, s);
    if (!Object.hasOwn(KINDS, s.kind) || !str(s.title, LIMITS.name) || !['description', 'owner', 'notes'].every(k => str(s[k])) || s.owner.length > LIMITS.name) fail('Ungültiger Prozessschritt.');
    if (!num(s.minutes, 0, 100000)) fail('Die Bearbeitungszeit muss zwischen 0 und 100.000 Minuten liegen.');
    if (!num(s.waitMinutes, 0, 1000000)) fail('Die Liegezeit muss zwischen 0 und 1.000.000 Minuten liegen.');
    if (!num(s.reworkRate, 0, 100)) fail('Die Nacharbeitsquote muss zwischen 0 und 100 % liegen.');
    if (!Object.hasOwn(VALUE_CLASSES, s.value)) fail('Ungültige Wertbeitrag-Einstufung.');
    if (!Array.isArray(s.links) || s.links.length > LIMITS.links || s.links.some(l => !l || (resourceIds && !resourceIds.has(l.resourceId)) || typeof l.resourceId !== 'string' || !['uses', 'input', 'output'].includes(l.direction)) || new Set(s.links.map(l => l.resourceId + '|' + l.direction)).size !== s.links.length) fail('Ungültige Ressourcenzuordnung.');
    if (!s.assessment || !Object.hasOwn(POTENTIALS, s.assessment.potential) || !str(s.assessment.reason) || !Object.hasOwn(CHARACTERS, s.assessment.character)) fail('Ungültige Potenzialbewertung.');
  }
  const pairs = new Set();
  for (const e of p.edges) {
    if (!e || !ids.has(e.from) || !ids.has(e.to) || e.from === e.to || pairs.has(e.from + ':' + e.to)) fail('Ungültige oder doppelte Verbindung.');
    pairs.add(e.from + ':' + e.to);
    if (ids.get(e.from).kind === 'goal') fail('Das Ergebnis darf keinen Nachfolger haben.');
    if (ids.get(e.to).kind === 'input') fail('Ein Auslöser darf keinen Vorgänger haben.');
  }
  const visiting = new Set(), visited = new Set();
  const visit = id => {
    if (visiting.has(id)) fail('Diese Verbindung würde einen Kreislauf erzeugen.');
    if (visited.has(id)) return;
    visiting.add(id);
    const next = p.edges.filter(e => e.from === id);
    if (!next.length && ids.get(id).kind !== 'goal') fail(`„${ids.get(id).title || 'Unbenannter Schritt'}“ muss zum Ergebnis beitragen und braucht einen Nachfolger.`);
    next.forEach(e => visit(e.to));
    visiting.delete(id); visited.add(id);
  };
  p.steps.forEach(s => visit(s.id));
  return p;
}

export function validateWorkspace(w) {
  if (!w || w.schemaVersion !== SCHEMA_VERSION || !Array.isArray(w.processes) || w.processes.length > LIMITS.processes || !Array.isArray(w.resources) || w.resources.length > LIMITS.resources) fail('Ungültiges Arbeitsbereichsformat.');
  const seen = new Set();
  for (const r of w.resources) {
    if (!r || typeof r.id !== 'string' || !ID.test(r.id) || seen.has(r.id)) fail('IDs müssen eindeutig sein und dürfen nur Buchstaben, Zahlen, Bindestriche und Unterstriche enthalten.');
    seen.add(r.id);
    if (!str(r.name, LIMITS.name) || !r.name.trim() || !Object.hasOwn(RESOURCE_KINDS, r.kind) || !str(r.description) || !str(r.owner, LIMITS.name)) fail('Ungültiger Ressourceneintrag.');
  }
  const resourceIds = new Set(w.resources.map(r => r.id));
  for (const p of w.processes) {
    if (!p || typeof p !== 'object') fail('Ungültige Prozessangaben.');
    validateProcess(p, resourceIds, seen);
  }
  return w;
}
