import test from 'node:test';
import assert from 'node:assert/strict';
import { demoWorkspace, TEMPLATES } from '../public/js/templates.js';
import { validateWorkspace, normalizeWorkspace, newProcess, addPredecessor, insertBetween, removeStep, connect, disconnect, connectableSources, ordered, layeredLayout, edgePath, duplicateProcess, remapIds, mergeResources, setLinkDirection, linkDirection, emptyWorkspace, goalOf, migrateRoles, roleNames, unlistedRoles, ensureRole, renameOwner, findOrCreateResource, addLink } from '../public/js/domain.js';

const proc = () => demoWorkspace().processes[0];

test('Beispiele und alle Vorlagen sind gültige Arbeitsbereiche', () => {
  assert.doesNotThrow(() => validateWorkspace(demoWorkspace()));
  for (const t of TEMPLATES) { const { process, resources } = t.make(); assert.doesNotThrow(() => validateWorkspace({ schemaVersion: 2, processes: [process], resources })); }
});

test('Rückwärtsverkettung: Vorgänger ergänzen, dazwischen einfügen, entfernen', () => {
  const w = emptyWorkspace(), p = newProcess({ title: 'Angebot', goal: 'Angebot liegt vor' });
  w.processes.push(p);
  const a = addPredecessor(p, goalOf(p).id, 'Preis kalkuliert');
  const b = addPredecessor(p, goalOf(p).id, 'Machbarkeit geprüft');
  const c = addPredecessor(p, a.id, 'Anfrage geht ein');
  assert.equal(predCount(p, goalOf(p).id), 2);
  validateWorkspace(w);
  const mid = insertBetween(p, c.id, a.id, 'Daten erfassen');
  assert.ok(p.edges.some(e => e.from === c.id && e.to === mid.id) && p.edges.some(e => e.from === mid.id && e.to === a.id));
  assert.ok(!p.edges.some(e => e.from === c.id && e.to === a.id));
  removeStep(p, mid.id);
  assert.ok(p.edges.some(e => e.from === c.id && e.to === a.id));
  assert.throws(() => removeStep(p, goalOf(p).id), /nicht entfernt/);
  const order = ordered(p).map(s => s.id);
  for (const e of p.edges) assert.ok(order.indexOf(e.from) < order.indexOf(e.to));
  assert.ok(b);
});
const predCount = (p, id) => p.edges.filter(e => e.to === id).length;

test('Auslöser wird beim Ergänzen eines Vorgängers zur Aktivität', () => {
  const p = newProcess({ title: 'X', goal: 'Y' });
  const t = addPredecessor(p, goalOf(p).id, 'Start'); t.kind = 'input';
  const n = addPredecessor(p, t.id, 'Früher');
  assert.equal(t.kind, 'activity'); assert.equal(n.kind, 'input');
});

test('Kreise, verwaiste Schritte und unzulässige Verbindungen werden abgewiesen', () => {
  let p = proc();
  const [first, second] = ordered(p);
  assert.throws(() => connect(p, goalOf(p).id, first.id), /Nachfolger|Auslöser/);
  p = proc();
  const ids = ordered(p).map(s => s.id);
  assert.throws(() => connect(p, ids[3], ids[1]), /Kreislauf|Auslöser/);
  p = proc();
  const only = p.edges.find(e => p.edges.filter(x => x.from === e.from).length === 1 && p.steps.find(s => s.id === e.from).kind !== 'input');
  assert.throws(() => disconnect(p, only.from, only.to), /Nachfolger/);
  assert.ok(!connectableSources(p, second.id).some(s => s.id === goalOf(p).id));
});

test('Mögliche Vorgänger schließen Nachfolger (Kreise) aus', () => {
  const p = proc(), [input, scan] = ordered(p);
  const sources = connectableSources(p, scan.id).map(s => s.id);
  assert.ok(!sources.includes(input.id), 'bereits verbunden');
  for (const s of p.steps) if (sources.includes(s.id)) { const q = structuredClone(p); assert.doesNotThrow(() => connect(q, s.id, scan.id)); }
});

test('Importe mit fehlenden Ressourcen, doppelten IDs, HTML in IDs und ungültigen Werten werden abgewiesen', () => {
  let w = demoWorkspace(); w.resources = []; assert.throws(() => validateWorkspace(w), /Ressourcenzuordnung/);
  w = demoWorkspace(); w.processes[1].id = w.processes[0].id; assert.throws(() => validateWorkspace(w), /IDs/);
  w = demoWorkspace(); w.resources[0].id = '"><script>'; assert.throws(() => validateWorkspace(w), /IDs/);
  w = demoWorkspace(); w.resources[0].kind = '__proto__'; assert.throws(() => validateWorkspace(w), /Ressourceneintrag/);
  w = demoWorkspace(); w.processes[0].steps[1].minutes = -1; assert.throws(() => validateWorkspace(w), /Bearbeitungszeit/);
  w = demoWorkspace(); w.processes[0].steps[1].reworkRate = 120; assert.throws(() => validateWorkspace(w), /Nacharbeit/);
  w = demoWorkspace(); w.processes[0].steps[1].value = 'x'; assert.throws(() => validateWorkspace(w), /Wertbeitrag/);
  w = demoWorkspace(); w.processes[0].frequency.period = 'century'; assert.throws(() => validateWorkspace(w), /Häufigkeit/);
  w = demoWorkspace(); w.processes[0].steps.push({ ...goalOf(w.processes[0]), id: 'zweites-ziel' }); assert.throws(() => validateWorkspace(w), /genau ein/);
});

test('Arbeitsbereiche aus Version 0.4 (Schema 1) werden verlustfrei übernommen', () => {
  const v1 = { schemaVersion: 1, resources: [{ id: 'r-erp', name: 'ERP', kind: 'software', owner: '', description: '' }], processes: [{
    id: 'p1', title: 'Alt', description: 'Beschreibung', category: 'Finanzen', owner: 'Leitung', status: 'review', updatedAt: '2026-11-06T10:00:00.000Z',
    steps: [
      { id: 's1', title: 'Start', kind: 'input', description: '', owner: 'A', input: '', output: 'Beleg liegt vor', notes: '', minutes: 0, status: 'open', links: [], assessment: { potential: 'unchecked', reason: '', character: 'manual' } },
      { id: 's2', title: 'Prüfen', kind: 'activity', description: 'D', owner: 'B', input: 'Beleg liegt vor', output: '', notes: 'N', minutes: 12, links: [{ resourceId: 'r-erp', direction: 'uses' }], assessment: { potential: 'high', reason: 'Regeln', character: 'rules' } },
      { id: 's3', title: 'Fertig', kind: 'goal', description: '', owner: '', input: '', output: '', notes: '', minutes: 0, links: [], assessment: { potential: 'unchecked', reason: '', character: 'manual' } }
    ], edges: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }] }] };
  const snapshot = JSON.stringify(v1);
  const w = normalizeWorkspace(v1);
  assert.equal(JSON.stringify(v1), snapshot, 'Eingabe bleibt unverändert');
  assert.equal(w.schemaVersion, 2);
  const p = w.processes[0], s2 = p.steps[1];
  assert.equal(p.status, undefined); assert.equal(s2.input, undefined);
  assert.equal(s2.minutes, 12); assert.equal(s2.notes, 'N'); assert.equal(s2.assessment.reason, 'Regeln');
  assert.deepEqual([s2.waitMinutes, s2.reworkRate, s2.value], [0, 0, 'unrated']);
  assert.deepEqual(p.frequency, { count: 0, period: 'month' });
  const beleg = w.resources.find(r => r.name === 'Beleg liegt vor');
  assert.ok(beleg && p.steps[0].links.some(l => l.resourceId === beleg.id && l.direction === 'output') && s2.links.some(l => l.resourceId === beleg.id && l.direction === 'input'));
  assert.equal(w.resources.filter(r => r.name === 'Beleg liegt vor').length, 1);
});

test('Ressourcenverwendung wechselt ohne doppelte Zuordnung', () => {
  let links = [{ resourceId: 'other', direction: 'uses' }];
  links = setLinkDirection(links, 'r1', 'both'); assert.equal(linkDirection(links, 'r1'), 'both');
  links = setLinkDirection(links, 'r1', 'input'); assert.equal(links.length, 2);
  links = setLinkDirection(links, 'r1', 'uses'); assert.equal(linkDirection(links, 'r1'), 'uses');
  assert.throws(() => setLinkDirection(links, 'r1', 'x'), /Ungültige/);
});

test('Duplizieren und Import vergeben neue IDs; gleichnamige Ressourcen werden zusammengeführt', () => {
  const w = demoWorkspace(), p = w.processes[0];
  const copy = duplicateProcess(p);
  w.processes.push(copy);
  assert.doesNotThrow(() => validateWorkspace(w));
  const used = w.resources.filter(r => p.steps.some(s => s.links.some(l => l.resourceId === r.id)));
  const { processes, resources } = remapIds([p], used);
  const before = w.resources.length;
  mergeResources(w, processes, resources);
  w.processes.push(processes[0]);
  assert.equal(w.resources.length, before, 'keine doppelten Einträge');
  assert.doesNotThrow(() => validateWorkspace(w));
});

test('Layout: von links nach rechts, Ergebnis zuletzt, keine Überlappung', () => {
  for (const p of demoWorkspace().processes) {
    const L = layeredLayout(p, { nodeWidth: 200, nodeHeight: 70, layerGap: 80, nodeGap: 30 });
    for (const e of p.edges) assert.ok(L.pos[e.to].x >= L.pos[e.from].x + 200 + 80, 'Verbindungen laufen nach rechts');
    const goal = goalOf(p), last = Math.max(...Object.values(L.pos).map(q => q.layer));
    assert.equal(L.pos[goal.id].layer, last);
    for (const s of p.steps.filter(x => x.kind === 'input')) assert.equal(L.pos[s.id].layer, 0);
    const ids = Object.keys(L.pos);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = L.pos[ids[i]], b = L.pos[ids[j]];
      assert.ok(Math.abs(a.x - b.x) >= 200 || Math.abs(a.y - b.y) >= 70 + 30 - 0.01, 'Schritte überlappen nicht');
    }
    for (const q of Object.values(L.pos)) assert.ok(q.x >= 0 && q.y >= 0 && q.x + 200 <= L.width && q.y + 70 <= L.height);
  }
});

test('Layout: lange Verbindungen erhalten eigene Bahnen und laufen nicht durch Schritte', () => {
  const p = newProcess({ title: 'X', goal: 'Ziel' });
  const a = addPredecessor(p, goalOf(p).id, 'A');
  const b = addPredecessor(p, a.id, 'B');
  const c = addPredecessor(p, b.id, 'C');
  connect(p, c.id, goalOf(p).id); // überspringt zwei Spalten
  const W = 200, H = 70, L = layeredLayout(p, { nodeWidth: W, nodeHeight: H });
  const long = L.edges.find(e => e.from === c.id && e.to === goalOf(p).id);
  assert.ok(long.points.length > 2, 'Wegpunkte vorhanden');
  for (const pt of long.points.slice(1, -1)) for (const s of [a, b]) {
    const q = L.pos[s.id];
    assert.ok(!(pt.x >= q.x && pt.x <= q.x + W && pt.y >= q.y && pt.y <= q.y + H), 'Bahn liegt außerhalb der Schritte');
  }
  assert.match(edgePath(long.points), /^M[\d.]+ [\d.]+ C.* L/);
  const vertical = layeredLayout(p, { horizontal: false });
  assert.ok(vertical.pos[goalOf(p).id].y > vertical.pos[c.id].y);
});

test('Frei platzierte Schritte: Positionen werden geprüft und beim Duplizieren übernommen', () => {
  const w = demoWorkspace(), p = w.processes[0];
  p.steps[0].pos = { x: 120, y: -40 };
  assert.doesNotThrow(() => validateWorkspace(w));
  w.processes.push(duplicateProcess(p));
  assert.deepEqual(w.processes.at(-1).steps[0].pos, { x: 120, y: -40 });
  p.steps[0].pos = { x: 'links', y: 0 }; assert.throws(() => validateWorkspace(w), /Position/);
  p.steps[0].pos = { x: 1, y: 2, z: 3 }; assert.throws(() => validateWorkspace(w), /Position/);
});

test('Rollen: Beispiele legen alle Verantwortlichen als Rolle an, ohne Dubletten', () => {
  const w = demoWorkspace();
  const roles = w.resources.filter(r => r.kind === 'role').map(r => r.name.toLocaleLowerCase('de'));
  assert.equal(new Set(roles).size, roles.length);
  assert.deepEqual(unlistedRoles(w), []);
  assert.ok(roleNames(w).includes('Buchhaltung'));
});

test('Rollen: alte Einträge „Rolle / Hilfsmittel“ werden zu Rollen, wenn sie als Verantwortung genutzt werden', () => {
  const w = demoWorkspace();
  w.resources = w.resources.filter(r => r.kind !== 'role');
  w.resources.push({ id: 'old-role', name: 'buchhaltung ', kind: 'resource', owner: '', description: '' }, { id: 'old-tool', name: 'Scanner', kind: 'resource', owner: '', description: '' });
  const n = normalizeWorkspace(w);
  assert.equal(n.resources.find(r => r.id === 'old-role').kind, 'role');
  assert.equal(n.resources.find(r => r.id === 'old-tool').kind, 'resource');
  assert.equal(migrateRoles(n), false, 'idempotent');
});

test('Rollen: Umbenennen wirkt auf alle Schritte, Analysegrundlage bleibt der Text', () => {
  const w = demoWorkspace();
  const before = w.processes.flatMap(p => p.steps).filter(s => s.owner === 'Buchhaltung').length;
  assert.ok(before > 0);
  assert.equal(renameOwner(w, 'Buchhaltung', 'Kreditorenbuchhaltung'), before);
  assert.equal(w.processes.flatMap(p => p.steps).filter(s => s.owner === 'Kreditorenbuchhaltung').length, before);
  assert.equal(ensureRole(w, 'kreditorenbuchhaltung'), true);
  assert.equal(ensureRole(w, 'Kreditorenbuchhaltung'), false);
});

test('Systeme & Daten: Eingabe per Name verknüpft Vorhandenes oder legt passend an', () => {
  const w = demoWorkspace(), erp = w.resources.find(r => r.name === 'ERP-System');
  assert.equal(findOrCreateResource(w, ' erp-system', 'uses').resource.id, erp.id);
  const created = findOrCreateResource(w, 'Lieferschein', 'input');
  assert.equal(created.created, true);
  assert.equal(created.resource.kind, 'data');
  assert.equal(findOrCreateResource(w, 'Scanner', 'uses').resource.kind, 'software');
  const links = addLink(addLink([], erp.id, 'uses'), erp.id, 'uses');
  assert.equal(links.length, 1);
  assert.equal(addLink(links, erp.id, 'input').length, 2);
  assert.doesNotThrow(() => validateWorkspace(w));
});

test('Namensabgleich: Schreibweisen gelten als gleich, Tippfehler werden als ähnlich erkannt', async () => {
  const { nameKey, rankMatches, canonicalRole } = await import('../public/js/domain.js');
  assert.equal(nameKey('ERP-System'), nameKey(' erp system '));
  assert.equal(nameKey('Straße'), nameKey('strasse'));
  const items = ['ERP-System', 'Buchhaltung', 'Leitung Buchhaltung', 'Rechnung', 'Eingangsrechnung'];
  const m = q => rankMatches(q, items).map(x => `${x.item}:${x.match}`);
  assert.deepEqual(m('erp system'), ['ERP-System:exact']);
  assert.equal(m('Buchaltung')[0], 'Buchhaltung:similar');
  assert.deepEqual(m('rech'), ['Rechnung:prefix', 'Eingangsrechnung:contains']);
  assert.deepEqual(m('lei buch'), ['Leitung Buchhaltung:word']);
  assert.deepEqual(m('xyz'), []);
  const w = demoWorkspace();
  assert.equal(canonicalRole(w, 'buchhaltung'), 'Buchhaltung');
  assert.equal(canonicalRole(w, 'Controlling'), 'Controlling');
  const before = w.resources.length;
  findOrCreateResource(w, 'erp system', 'uses', 'resource');
  assert.equal(w.resources.length, before, 'keine Dublette trotz anderer Schreibweise und Art');
});
