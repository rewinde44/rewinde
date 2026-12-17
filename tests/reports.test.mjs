import test from 'node:test';
import assert from 'node:assert/strict';
import { demoWorkspace } from '../public/js/templates.js';
import { documentationFile, documentationMarkup, csvFile, bpmnFile, diagramSvg, processJson, workspaceJson, slug } from '../public/js/reports.js';
import { normalizeWorkspace } from '../public/js/domain.js';

test('HTML-Bericht enthält Kennzahlen, Empfehlungen, Diagramm und alle Schritte', () => {
  const w = demoWorkspace(), p = w.processes[0], html = documentationMarkup(p, w.resources);
  for (const text of ['Durchlaufzeit', 'Erkenntnisse', 'Engpass', '<svg', 'Schritte im Detail', 'ERP-System']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/class="report-step"/g) || []).length, p.steps.length);
  assert.doesNotMatch(html, /<button|data-action/);
});

test('Eigenständiger Bericht maskiert Eingaben und lädt keine externen Inhalte', () => {
  const w = demoWorkspace(), p = w.processes[0];
  p.title = '<script>alert(1)</script>'; p.steps[1].description = '<img src=x onerror=alert(1)>'; p.steps[1].title = '"><svg onload=alert(1)>';
  const file = documentationFile(p, w.resources);
  assert.match(file, /&lt;script&gt;/); assert.match(file, /default-src 'none'/);
  assert.doesNotMatch(file, /<script|<img|<iframe|<link|<[^>]*\sonload=|https?:\/\/(?!www\.w3\.org)/);
});

test('CSV schützt vor Formel-Injektion und enthält Analysewerte', () => {
  const w = demoWorkspace(), p = w.processes[0]; p.steps[1].title = '=HYPERLINK("x")';
  const csv = csvFile(p, w.resources);
  assert.ok(csv.startsWith('\ufeff')); assert.match(csv, /"'=HYPERLINK/); assert.match(csv, /Kritischer Pfad/);
});

test('BPMN 2.0: Aufgaben, Ereignisse, parallele Gateways und Diagrammdaten', () => {
  const p = demoWorkspace().processes[0], xml = bpmnFile(p);
  assert.match(xml, /<bpmn:startEvent/); assert.match(xml, /<bpmn:endEvent/); assert.match(xml, /<bpmn:parallelGateway/);
  assert.equal((xml.match(/<bpmn:userTask /g) || []).length, p.steps.filter(s => s.kind === 'activity').length);
  const flows = [...xml.matchAll(/<bpmn:sequenceFlow id="([^"]+)" sourceRef="([^"]+)" targetRef="([^"]+)"/g)];
  const ids = new Set([...xml.matchAll(/<bpmn:(?:userTask|startEvent|endEvent|parallelGateway) id="([^"]+)"/g)].map(m => m[1]));
  for (const [, , from, to] of flows) assert.ok(ids.has(from) && ids.has(to));
  for (const id of ids) assert.match(xml, new RegExp(`bpmnElement="${id}"`));
  p.title = 'A & B <C>'; assert.match(bpmnFile(p), /name="A &amp; B &lt;C&gt;"/);
});

test('SVG-Diagramm ist eigenständig und maskiert Titel', () => {
  const w = demoWorkspace(), p = w.processes[1]; p.title = '<b>x</b>';
  const svg = diagramSvg(p, w.resources);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/); assert.match(svg, /&lt;b&gt;/); assert.doesNotMatch(svg, /<script|href=/);
});

test('JSON-Exporte lassen sich wieder einlesen', () => {
  const w = demoWorkspace();
  assert.deepEqual(normalizeWorkspace(JSON.parse(workspaceJson(w)).workspace), w);
  const one = JSON.parse(processJson(w.processes[0], w.resources));
  assert.equal(one.format, 'rewinde-process');
  assert.doesNotThrow(() => normalizeWorkspace({ schemaVersion: 2, processes: [one.process], resources: one.resources }));
  assert.equal(slug('Rechnungseingang & Zahlung (Ä)'), 'rechnungseingang-zahlung-ae');
});
