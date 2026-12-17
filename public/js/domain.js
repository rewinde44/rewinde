// Rewinde domain model. Pure functions only: no DOM, no network, no storage.
export const SCHEMA_VERSION = 2;
export const uid = () => globalThis.crypto.randomUUID();

export const KINDS = { input: 'Auslöser', activity: 'Aktivität', goal: 'Ergebnis' };
/**
 * Kinds of shared directory entries. Roles feed the „Verantwortlich“ suggestions
 * (steps keep the role as text, so the analysis of handoffs and dependencies is
 * unchanged); systems, data and tools are linked to steps.
 */
export const RESOURCE_KINDS = { role: 'Rolle / Team', software: 'System / Software', data: 'Daten / Dokument', resource: 'Hilfsmittel / Gerät' };
/** Kinds that are linked to steps (roles are assigned via the owner field). */
export const LINKABLE_KINDS = ['data', 'software', 'resource'];
/**
 * Comparison key for names: case, accents, spaces and punctuation are ignored,
 * so „ERP-System“, „erp system“ and „ERP System“ count as the same entry.
 */
export const nameKey = v => String(v ?? '').toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 3) return Math.max(a.length, b.length);
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Ranks existing names against what the user typed.
 * match: exact (same key), prefix, word (a word starts with the input), contains,
 * similar (likely typo, e.g. „Buchaltung“ for „Buchhaltung“).
 */
export function rankMatches(query, items, label = x => x) {
  const q = nameKey(query);
  const words = String(query).toLocaleLowerCase('de').split(/\s+/).map(nameKey).filter(Boolean);
  const out = [];
  for (const item of items) {
    const text = label(item), k = nameKey(text);
    if (!k) continue;
    let match = null, score = 0;
    if (!q) { match = 'all'; score = 1; }
    else if (k === q) { match = 'exact'; score = 100; }
    else if (k.startsWith(q)) { match = 'prefix'; score = 80 + q.length / k.length * 10; }
    else if (words.length && words.every(w => String(text).toLocaleLowerCase('de').split(/[^\p{L}\p{N}]+/u).some(part => nameKey(part).startsWith(w)))) { match = 'word'; score = 60 + q.length / k.length * 10; }
    else if (k.includes(q)) { match = 'contains'; score = 40 + q.length / k.length * 10; }
    else if (q.length >= 4) {
      const sim = 1 - editDistance(q, k) / Math.max(q.length, k.length);
      if (sim >= 0.75) { match = 'similar'; score = 20 + sim * 10; }
    }
    if (match) out.push({ item, match, score });
  }
  return out.sort((a, b) => b.score - a.score || label(a.item).localeCompare(label(b.item), 'de'));
}

/** Canonical spelling of a role: an existing role with the same key wins. */
export function canonicalRole(w, name) {
  const clean = String(name || '').trim(), key = nameKey(clean);
  if (!key) return clean;
  return roleNames(w).find(n => nameKey(n) === key) || clean;
}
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
 * Layered layout (Sugiyama style) for left-to-right or top-to-bottom drawing.
 * - Triggers start in the first layer, every other step is pulled as close to
 *   its successors as possible; the result always sits in the last layer.
 * - Connections that skip layers get virtual waypoints, so lines run through
 *   their own lanes instead of behind other steps.
 * - Crossings are reduced with barycenter sweeps; steps are then aligned with
 *   their neighbours (weighted isotonic regression) instead of a rigid grid.
 */
export function layeredLayout(p, {
  horizontal = true, nodeWidth = 232, nodeHeight = 76, layerGap = 96, nodeGap = 36, laneGap = 14, pad = 56
} = {}) {
  const order = ordered(p), alongSize = horizontal ? nodeWidth : nodeHeight, crossSize = horizontal ? nodeHeight : nodeWidth;
  const layer = new Map();
  for (const s of order) {
    const preds = predecessors(p, s.id);
    layer.set(s.id, s.kind === 'input' || !preds.length ? 0 : Math.max(...preds.map(x => layer.get(x.id) + 1)));
  }
  for (const s of [...order].reverse()) {
    if (s.kind === 'input' || s.kind === 'goal') continue;
    const next = successors(p, s.id);
    if (next.length) layer.set(s.id, Math.max(layer.get(s.id), Math.min(...next.map(x => layer.get(x.id))) - 1));
  }
  const goal = goalOf(p), last = Math.max(0, ...layer.values());
  if (goal) layer.set(goal.id, last);

  // Virtual graph with waypoints for long connections.
  const nodes = new Map(), layers = Array.from({ length: last + 1 }, () => []);
  const add = (id, l, real) => { const n = { id, layer: l, real, up: [], down: [] }; nodes.set(id, n); layers[l].push(n); return n; };
  for (const s of order) add(s.id, layer.get(s.id), true);
  const chains = p.edges.map(e => {
    const chain = [nodes.get(e.from)];
    for (let l = layer.get(e.from) + 1; l < layer.get(e.to); l++) chain.push(add(`~${e.from}~${e.to}~${l}`, l, false));
    chain.push(nodes.get(e.to));
    for (let i = 1; i < chain.length; i++) { chain[i - 1].down.push(chain[i]); chain[i].up.push(chain[i - 1]); }
    return { from: e.from, to: e.to, chain };
  });

  // Ordering within layers.
  const idx = () => layers.forEach(row => row.forEach((n, i) => { n.i = i; }));
  idx();
  const bary = (n, side) => n[side].length ? n[side].reduce((a, m) => a + m.i, 0) / n[side].length : n.i;
  const crossings = () => {
    let c = 0;
    for (const row of layers) {
      const es = row.flatMap(n => n.down.map(m => [n.i, m.i]));
      for (let a = 0; a < es.length; a++) for (let b = a + 1; b < es.length; b++) if ((es[a][0] - es[b][0]) * (es[a][1] - es[b][1]) < 0) c++;
    }
    return c;
  };
  let best = layers.map(r => [...r]), bestCross = crossings();
  for (let pass = 0; pass < 8 && bestCross > 0; pass++) {
    if (pass % 2 === 0) for (let l = 1; l < layers.length; l++) { layers[l].sort((a, b) => bary(a, 'up') - bary(b, 'up')); idx(); }
    else for (let l = layers.length - 2; l >= 0; l--) { layers[l].sort((a, b) => bary(a, 'down') - bary(b, 'down')); idx(); }
    const c = crossings();
    if (c < bestCross) { bestCross = c; best = layers.map(r => [...r]); }
  }
  best.forEach((row, l) => { layers[l] = row; });
  idx();

  // Cross-axis coordinates: align with neighbours, keep order and spacing.
  const size = n => n.real ? crossSize : 0;
  const gap = (a, b) => size(a) / 2 + size(b) / 2 + (a.real && b.real ? nodeGap : a.real || b.real ? laneGap + 16 : laneGap);
  for (const row of layers) { let c = 0; row.forEach((n, i) => { if (i) c += gap(row[i - 1], n); n.c = c; }); }
  const place = (row, desired) => {
    // Weighted pool-adjacent-violators on centres shifted by the cumulative spacing.
    const offset = [0];
    for (let i = 1; i < row.length; i++) offset.push(offset[i - 1] + gap(row[i - 1], row[i]));
    const blocks = [];
    row.forEach((n, i) => {
      blocks.push({ v: desired[i] - offset[i], w: n.real ? 2 : 1, len: 1 });
      while (blocks.length > 1 && blocks.at(-2).v > blocks.at(-1).v) {
        const b = blocks.pop(), a = blocks.at(-1);
        a.v = (a.v * a.w + b.v * b.w) / (a.w + b.w); a.w += b.w; a.len += b.len;
      }
    });
    let i = 0;
    for (const b of blocks) for (let k = 0; k < b.len; k++, i++) row[i].c = b.v + offset[i];
  };
  const mean = list => list.reduce((a, m) => a + m.c, 0) / list.length;
  for (let pass = 0; pass < 6; pass++) {
    const down = pass % 2 === 0;
    const seq = down ? layers.slice(1) : layers.slice(0, -1).reverse();
    for (const row of seq) place(row, row.map(n => { const nb = down ? n.up : n.down; return nb.length ? mean(nb) : n.c; }));
  }
  for (const row of layers) place(row, row.map(n => { const nb = [...n.up, ...n.down]; return nb.length ? mean(nb) : n.c; }));

  const all = [...nodes.values()];
  const min = Math.min(...all.map(n => n.c - size(n) / 2)), max = Math.max(...all.map(n => n.c + size(n) / 2));
  const cross = n => n.c - min + pad, along = l => pad + l * (alongSize + layerGap);
  const pt = (a, c) => horizontal ? { x: a, y: c } : { x: c, y: a };
  const pos = {};
  for (const n of all) if (n.real) {
    const c = cross(n) - crossSize / 2, a = along(n.layer);
    pos[n.id] = { ...(horizontal ? { x: a, y: c } : { x: c, y: a }), layer: n.layer, order: n.i };
  }
  const edges = chains.map(({ from, to, chain }) => {
    const points = [pt(along(chain[0].layer) + alongSize, cross(chain[0]))];
    for (const n of chain.slice(1, -1)) points.push({ ...pt(along(n.layer), cross(n)), line: true }, pt(along(n.layer) + alongSize, cross(n)));
    points.push(pt(along(chain.at(-1).layer), cross(chain.at(-1))));
    return { from, to, points };
  });
  const alongTotal = pad * 2 + layers.length * (alongSize + layerGap) - layerGap, crossTotal = max - min + pad * 2;
  return {
    pos, edges, horizontal, nodeWidth, nodeHeight,
    layers: layers.map(row => row.filter(n => n.real).map(n => n.id)),
    width: horizontal ? alongTotal : crossTotal, height: horizontal ? crossTotal : alongTotal
  };
}

/** Connection points of a node: where connections leave and enter. */
export function ports(box, horizontal = true) {
  const { x, y, w, h } = box;
  return horizontal ? { out: { x: x + w, y: y + h / 2 }, in: { x, y: y + h / 2 } } : { out: { x: x + w / 2, y: y + h }, in: { x: x + w / 2, y } };
}

/** SVG path through the given points: smooth curves, straight runs through waypoint lanes. */
export function edgePath(points, horizontal = true) {
  let d = `M${r(points[0].x)} ${r(points[0].y)}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    d += a.line ? ` L${r(b.x)} ${r(b.y)}` : ` C${curve(a, b, horizontal)}`;
  }
  return d;
}
const r = v => Math.round(v * 10) / 10;
function curve(a, b, horizontal) {
  if (horizontal) {
    const dx = b.x - a.x, k = dx > 40 ? dx / 2 : Math.max(60, Math.abs(dx) / 2 + 40);
    return `${r(a.x + k)} ${r(a.y)},${r(b.x - k)} ${r(b.y)},${r(b.x)} ${r(b.y)}`;
  }
  const dy = b.y - a.y, k = dy > 40 ? dy / 2 : Math.max(60, Math.abs(dy) / 2 + 40);
  return `${r(a.x)} ${r(a.y + k)},${r(b.x)} ${r(b.y - k)},${r(b.x)} ${r(b.y)}`;
}

/** Point halfway along the last part of a connection (for buttons and labels). */
export function edgeMidpoint(points) {
  const a = points.at(-2), b = points.at(-1);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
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
    const existing = workspace.resources.find(x => x.kind === r.kind && nameKey(x.name) === nameKey(r.name));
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

/** Adds one link (resource + direction) if it is not there yet. */
export function addLink(links, resourceId, direction) {
  if (!['input', 'output', 'uses'].includes(direction)) throw new Error('Ungültige Verwendung.');
  return links.some(l => l.resourceId === resourceId && l.direction === direction) ? links : [...links, { resourceId, direction }];
}

/** Finds a linkable entry by name or creates it; new entries get a kind that fits their use. */
export function findOrCreateResource(w, name, direction, kind) {
  const clean = String(name).trim().slice(0, LIMITS.name);
  if (!clean) throw new Error('Bitte einen Namen angeben.');
  const key = nameKey(clean);
  const preferred = kind || (direction === 'uses' ? 'software' : 'data');
  const same = w.resources.filter(r => LINKABLE_KINDS.includes(r.kind) && nameKey(r.name) === key);
  const existing = same.find(r => r.kind === preferred) || same[0];
  if (existing) return { resource: existing, created: false };
  if (w.resources.length >= LIMITS.resources) throw new Error('Das Verzeichnis ist voll.');
  const resource = { id: uid(), name: clean, kind: preferred, owner: '', description: '' };
  w.resources.push(resource);
  return { resource, created: true };
}

/* ---------- Roles ---------- */

/** All role names: entries of kind „Rolle / Team“ plus every owner used in a process, de-duplicated. */
export function roleNames(w) {
  const names = new Map();
  const add = v => { const t = String(v || '').trim(); if (t && !names.has(nameKey(t))) names.set(nameKey(t), t); };
  for (const r of w.resources) if (r.kind === 'role') add(r.name);
  for (const p of w.processes) { add(p.owner); for (const s of p.steps) add(s.owner); }
  return [...names.values()].sort((x, y) => x.localeCompare(y, 'de'));
}

/** Owners that are used in processes but not yet listed as role. */
export function unlistedRoles(w) {
  const listed = new Set(w.resources.filter(r => r.kind === 'role').map(r => nameKey(r.name)));
  return roleNames(w).filter(n => !listed.has(nameKey(n)));
}

/** Adds a role entry for an owner name unless one exists. Returns true if it was added. */
export function ensureRole(w, name) {
  const clean = String(name || '').trim().slice(0, LIMITS.name);
  if (!clean || w.resources.length >= LIMITS.resources) return false;
  if (w.resources.some(r => r.kind === 'role' && nameKey(r.name) === nameKey(clean))) return false;
  w.resources.push({ id: uid(), name: clean, kind: 'role', owner: '', description: '' });
  return true;
}

/** Renames a role everywhere it is used as owner. Returns the number of changed steps and processes. */
export function renameOwner(w, from, to) {
  const key = nameKey(from), next = String(to).trim();
  if (!key || !next || key === nameKey(next) && from.trim() === next) return 0;
  let n = 0;
  for (const p of w.processes) {
    if (nameKey(p.owner) === key) { p.owner = next; n++; }
    for (const s of p.steps) if (nameKey(s.owner) === key) { s.owner = next; n++; }
  }
  return n;
}

/** Steps (per process) in which a role is responsible. */
export function roleUsage(w, name) {
  const key = nameKey(name), uses = [];
  for (const p of w.processes) {
    const steps = p.steps.filter(s => nameKey(s.owner) === key);
    if (steps.length || nameKey(p.owner) === key) uses.push({ p, steps });
  }
  return uses;
}

/**
 * Up to version 1.1 roles and tools shared the kind „resource“. Entries whose
 * name is used as owner somewhere become roles. Idempotent.
 */
export function migrateRoles(w) {
  const owners = new Set();
  for (const p of w.processes || []) { owners.add(nameKey(p.owner)); for (const s of p.steps || []) owners.add(nameKey(s.owner)); }
  owners.delete('');
  let changed = false;
  for (const r of w.resources || []) if (r && r.kind === 'resource' && owners.has(nameKey(r.name))) { r.kind = 'role'; changed = true; }
  return changed;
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
  if (Array.isArray(w.processes) && Array.isArray(w.resources)) migrateRoles(w);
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
    if (s.pos !== undefined && (!s.pos || !num(s.pos.x, -1e5, 1e5) || !num(s.pos.y, -1e5, 1e5) || Object.keys(s.pos).length !== 2)) fail('Ungültige Position eines Schritts.');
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
