import test from 'node:test';
import assert from 'node:assert/strict';
import { newProcess, addPredecessor, goalOf } from '../public/js/domain.js';
import { analyze, insights, applyScenario, parseDuration, formatDuration, maturityOf, runsPerYear } from '../public/js/analysis.js';
import { demoWorkspace } from '../public/js/templates.js';

function sample() {
  // Auslöser → A (10 min, 60 wait) → {B (20 min), C (5 min, 300 wait, 20 % Nacharbeit)} → Ergebnis
  const p = newProcess({ title: 'Test', goal: 'Fertig' });
  const g = goalOf(p);
  const b = addPredecessor(p, g.id, 'B'), c = addPredecessor(p, g.id, 'C');
  const a = addPredecessor(p, b.id, 'A');
  p.edges.push({ from: a.id, to: c.id });
  const t = addPredecessor(p, a.id, 'Start'); t.kind = 'input';
  Object.assign(a, { minutes: 10, waitMinutes: 60, owner: 'X', value: 'support' });
  Object.assign(b, { minutes: 20, owner: 'Y', value: 'value' });
  Object.assign(c, { minutes: 5, waitMinutes: 300, reworkRate: 20, owner: 'X', value: 'waste' });
  a.assessment.potential = 'high'; b.assessment.potential = 'low';
  p.frequency = { count: 10, period: 'month' }; p.hourlyRate = 60;
  return { p, a, b, c, g, t };
}

test('Durchlaufzeit folgt dem längsten Pfad inklusive Liegezeit und Nacharbeit', () => {
  const { p, a, c, g, t } = sample(), r = analyze(p, []);
  assert.equal(r.leadTime, 10 + 60 + 5 * 1.2 + 300);
  assert.deepEqual(r.criticalPath, [t.id, a.id, c.id, g.id]);
  assert.equal(r.effort, 10 + 20 + 6);
  assert.ok(Math.abs(r.flowEfficiency - 16 / 376) < 1e-9);
  assert.equal(r.bottleneck.id, c.id);
});

test('Kosten, Übergaben, Wertbeitrag und Einsparpotenzial', () => {
  const { p } = sample(), r = analyze(p, []);
  assert.equal(runsPerYear(p), 120);
  assert.equal(r.costPerRun, 36 / 60 * 60);
  assert.equal(r.annualCost, 36 * 120);
  assert.equal(r.handoffs.length, 1, 'X → Y; Kanten zum Ergebnis zählen nicht');
  assert.deepEqual(r.valueMix, { value: 20, support: 10, waste: 6, unrated: 0 });
  assert.ok(Math.abs(r.automation.minutesPerRun - (10 * 0.7 + 20 * 0.15)) < 1e-9);
});

test('Empfehlungen erkennen Engpass, Liegezeiten, Verschwendung und Nacharbeit', () => {
  const { p } = sample(), titles = insights(p, analyze(p, [])).map(i => i.title).join(' | ');
  assert.match(titles, /Engpass: C/); assert.match(titles, /Liegezeiten/); assert.match(titles, /Verschwendung/); assert.match(titles, /Hohe Nacharbeit: C/);
});

test('Neuer Prozess erhält einen Einstieg in die Rückwärtsverkettung', () => {
  const p = newProcess({ title: 'Neu', goal: 'Ziel' }), list = insights(p, analyze(p, []));
  assert.equal(list.length, 1); assert.match(list[0].title, /rückwärts/);
});

test('Szenario verbessert Kennzahlen, ohne den Prozess zu verändern', () => {
  const { p } = sample(), snapshot = JSON.stringify(p);
  const before = analyze(p, []), after = analyze(applyScenario(p, { automation: 1, waitReduction: 0.5, removeWaste: true, reworkReduction: 1 }), []);
  assert.equal(JSON.stringify(p), snapshot);
  assert.ok(after.leadTime < before.leadTime && after.effort < before.effort && after.annualCost < before.annualCost);
});

test('Systembrüche werden aus zugeordneter Software abgeleitet', () => {
  const w = demoWorkspace(), r = analyze(w.processes[0], w.resources);
  assert.ok(r.mediaBreaks.length >= 1 && r.systems >= 3);
});

test('Dauern werden verständlich gelesen und geschrieben (1 Tag = 8 Std.)', () => {
  assert.deepEqual(['90', '1,5 h', '2 Tage', '1 Std. 30 Min.', '45 min', '30 Sek.', ''].map(parseDuration), [90, 90, 960, 90, 45, 0.5, 0]);
  assert.ok(Number.isNaN(parseDuration('bald')));
  assert.equal(formatDuration(90), '1 Std. 30 Min.');
  assert.equal(formatDuration(960), '2 Tage');
  assert.equal(parseDuration(formatDuration(1200)), 1200);
  assert.equal(formatDuration(90, { compact: true }), '1,5 Std.');
});

test('Dokumentationsgrad listet offene Angaben mit Bezug zum Schritt', () => {
  const p = newProcess({ title: 'Neu', goal: 'Ziel' }); addPredecessor(p, goalOf(p).id, 'Etwas tun');
  const m = maturityOf(p);
  assert.ok(m.percent < 50 && m.open.some(c => c.stepId && /Bearbeitungszeit/.test(c.label)));
  const d = demoWorkspace().processes[0];
  assert.equal(maturityOf(d).percent, 100);
});

test('Szenario: Automatisierung und Nacharbeit senken Kosten, Liegezeiten nur die Durchlaufzeit', () => {
  const w = demoWorkspace(), p = w.processes[0];
  const a = analyze(p, w.resources);
  const run = lev => analyze(applyScenario(p, lev), w.resources);
  assert.ok(a.annualCost - run({ automation: 1 }).annualCost > 0);
  assert.ok(a.annualCost - run({ reworkReduction: 1 }).annualCost > 0);
  const wait = run({ waitReduction: 1 });
  assert.equal(Math.round(wait.annualCost), Math.round(a.annualCost));
  assert.ok(wait.leadTime < a.leadTime);
  // Without assessed potential the automation lever has nothing to act on.
  const q = structuredClone(p);
  for (const s of q.steps) s.assessment.potential = 'unchecked';
  assert.equal(Math.round(analyze(applyScenario(q, { automation: 1 }), w.resources).annualCost), Math.round(analyze(q, w.resources).annualCost));
});
