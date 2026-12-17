// Export formats. Everything is generated locally from the in-memory model.
import { ordered, predecessors, layout, KINDS, VALUE_CLASSES, POTENTIALS, CHARACTERS, PERIODS, RESOURCE_KINDS } from './domain.js';
import { analyze, insights, formatDuration, effortOf } from './analysis.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v || 0);
const pct = v => v === null || !Number.isFinite(v) ? '–' : `${Math.round(v * 100)} %`;
const number = v => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(v || 0);
export const slug = s => (s || 'prozess').toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'prozess';

const names = (s, byId, d) => s.links.filter(l => l.direction === d).map(l => byId.get(l.resourceId)?.name).filter(Boolean);

/* ---------- SVG diagram ---------- */

function wrap(text, max, limit) {
  const lines = [''];
  for (const word of String(text).split(/\s+/)) {
    if ((lines.at(-1) + ' ' + word).trim().length > max && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim();
  }
  const out = lines.slice(0, limit);
  if (lines.length > limit) out[limit - 1] = out[limit - 1].replace(/.{0,2}$/, '…');
  return out;
}

export function diagramSvg(p, resources = [], { standalone = true, highlightCritical = true } = {}) {
  const L = layout(p, { nodeWidth: 240, nodeHeight: 104, gapX: 36, gapY: 56, padTop: 24, padBottom: 24, padX: 24 });
  const a = analyze(p, resources);
  const top = standalone ? 76 : 0;
  const colors = { input: '#0e8a72', activity: '#2f6fed', goal: '#7a4fd8' };
  const edges = p.edges.map(e => {
    const s = L.pos[e.from], t = L.pos[e.to];
    const x1 = s.x + L.nodeWidth / 2, y1 = s.y + L.nodeHeight, x2 = t.x + L.nodeWidth / 2, y2 = t.y - 4;
    const crit = highlightCritical && a.critical.has(e.from) && a.critical.has(e.to);
    return `<path d="M${x1} ${y1} C${x1} ${y1 + 28},${x2} ${y2 - 28},${x2} ${y2}" fill="none" stroke="${crit ? '#e2553f' : '#9aa6b8'}" stroke-width="${crit ? 2.5 : 1.5}" marker-end="url(#${crit ? 'ac' : 'a'})"/>`;
  }).join('');
  const nodes = p.steps.map(s => {
    const { x, y } = L.pos[s.id];
    const crit = highlightCritical && a.critical.has(s.id);
    const lines = wrap(s.title || 'Unbenannter Schritt', 30, 2).map((t, i) => `<text x="${x + 14}" y="${y + 44 + i * 17}" font-size="13" font-weight="600" fill="#1b2433">${esc(t)}</text>`).join('');
    const meta = [s.owner, s.minutes ? formatDuration(s.minutes) : ''].filter(Boolean).join(' · ');
    return `<g><rect x="${x}" y="${y}" width="${L.nodeWidth}" height="${L.nodeHeight}" rx="10" fill="#fff" stroke="${crit ? '#e2553f' : '#d5dbe5'}" stroke-width="${crit ? 2 : 1}"/><rect x="${x}" y="${y}" width="4" height="${L.nodeHeight}" rx="2" fill="${colors[s.kind]}"/><text x="${x + 14}" y="${y + 22}" font-size="10" font-weight="600" fill="${colors[s.kind]}" letter-spacing=".06em">${esc(KINDS[s.kind].toUpperCase())}</text>${lines}<text x="${x + 14}" y="${y + L.nodeHeight - 14}" font-size="11" fill="#5b6678">${esc(wrap(meta, 36, 1)[0] || '')}</text></g>`;
  }).join('');
  const header = standalone ? `<text x="24" y="34" font-size="20" font-weight="700" fill="#1b2433">${esc(wrap(p.title, 60, 1)[0])}</text><text x="24" y="58" font-size="12" fill="#5b6678">Rewinde · Vorgänger gelten gemeinsam (UND)${highlightCritical ? ' · Rot: kritischer Pfad' : ''}</text>` : '';
  const width = L.width, height = L.height + top;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui,-apple-system,'Segoe UI',Arial,sans-serif" role="img" aria-label="Ablaufdiagramm ${esc(p.title)}">${standalone ? '<rect width="100%" height="100%" fill="#f6f7fb"/>' : ''}<defs><marker id="a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 8 4 0 8z" fill="#9aa6b8"/></marker><marker id="ac" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 8 4 0 8z" fill="#e2553f"/></marker></defs>${header}<g transform="translate(0 ${top})">${edges}${nodes}</g></svg>`;
}

/* ---------- HTML report ---------- */

export const reportStyles = `*{box-sizing:border-box}body{font:14px/1.6 system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#1b2433;margin:0;background:#fff}main{max-width:960px;margin:auto;padding:48px 36px}.brand{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#2f6fed;font-weight:700}h1{font-size:30px;line-height:1.2;margin:10px 0 8px}h2{font-size:19px;margin:40px 0 12px;padding-bottom:8px;border-bottom:1px solid #e3e7ee}h3{font-size:15px;margin:0 0 4px}p{white-space:pre-wrap;margin:6px 0 12px}.lead{color:#4a5568;font-size:15px}.meta{display:flex;flex-wrap:wrap;gap:6px 24px;color:#5b6678;font-size:13px}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:24px 0}.kpi{border:1px solid #e3e7ee;border-radius:10px;padding:12px 14px}.kpi small{display:block;color:#5b6678;font-size:12px}.kpi strong{font-size:20px}.insight{border-left:3px solid #9aa6b8;padding:6px 0 6px 14px;margin:10px 0;break-inside:avoid}.insight.critical{border-color:#d03b2a}.insight.warning{border-color:#d98a00}.insight.tip{border-color:#2f6fed}.insight p{margin:2px 0;color:#4a5568}.diagram{overflow:auto;border:1px solid #e3e7ee;border-radius:10px;background:#f6f7fb}.diagram svg{display:block;max-width:100%;height:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #e3e7ee;vertical-align:top}th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#5b6678}td.num{text-align:right;white-space:nowrap}article{padding:18px 0;border-bottom:1px solid #e3e7ee;break-inside:avoid}article small{color:#5b6678}dl{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;margin:10px 0 0}dt{font-size:11px;color:#5b6678;text-transform:uppercase;letter-spacing:.04em}dd{margin:0 0 6px;overflow-wrap:anywhere;white-space:pre-wrap}.crit{color:#d03b2a;font-weight:600}footer{font-size:11px;color:#5b6678;margin-top:36px;border-top:1px solid #e3e7ee;padding-top:12px}@media(max-width:640px){main{padding:24px 16px}.kpis{grid-template-columns:1fr 1fr}dl{grid-template-columns:1fr}}@media print{@page{margin:14mm}main{max-width:none;padding:0}h2{break-after:avoid}.diagram{border:0}}`;

export function documentationMarkup(p, resources) {
  const byId = new Map(resources.map(r => [r.id, r]));
  const a = analyze(p, resources);
  const list = insights(p, a).filter(i => i.level !== 'info');
  const fact = (label, value) => value ? `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>` : '';
  const steps = ordered(p);
  const usedResources = resources.filter(r => p.steps.some(s => s.links.some(l => l.resourceId === r.id)));
  return `<header><span class="brand">Rewinde · Prozessdokumentation</span><h1>${esc(p.title)}</h1>${p.description ? `<p class="lead">${esc(p.description)}</p>` : ''}<div class="meta">${p.category ? `<span>Kategorie: ${esc(p.category)}</span>` : ''}${p.owner ? `<span>Verantwortung: ${esc(p.owner)}</span>` : ''}${a.runs ? `<span>Häufigkeit: ${number(p.frequency.count)} ${esc(PERIODS[p.frequency.period])}</span>` : ''}<span>Stand: ${new Date(p.updatedAt).toLocaleDateString('de-DE')}</span></div></header>
<section class="kpis"><div class="kpi"><small>Durchlaufzeit</small><strong>${formatDuration(a.leadTime)}</strong></div><div class="kpi"><small>Aufwand je Durchlauf</small><strong>${formatDuration(a.effort)}</strong></div><div class="kpi"><small>Flusseffizienz</small><strong>${pct(a.flowEfficiency)}</strong></div><div class="kpi"><small>Prozesskosten pro Jahr</small><strong>${a.runs ? money(a.annualCost) : '–'}</strong></div><div class="kpi"><small>Übergaben</small><strong>${a.handoffs.length}</strong></div><div class="kpi"><small>Systembrüche</small><strong>${a.mediaBreaks.length}</strong></div><div class="kpi"><small>Einsparpotenzial pro Jahr</small><strong>${a.runs ? money(a.automation.annualCost) : formatDuration(a.automation.minutesPerRun) + ' / Lauf'}</strong></div><div class="kpi"><small>Dokumentationsgrad</small><strong>${a.maturity.percent} %</strong></div></section>
${list.length ? `<h2>Erkenntnisse & Empfehlungen</h2>${list.map(i => `<div class="insight ${i.level}"><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div>`).join('')}` : ''}
<h2>Ablauf</h2><div class="diagram">${diagramSvg(p, resources, { standalone: false })}</div>
<h2>Schrittübersicht</h2><table><thead><tr><th>#</th><th>Schritt</th><th>Verantwortung</th><th class="num">Bearbeitung</th><th class="num">Liegezeit</th><th>Wertbeitrag</th><th>Potenzial</th></tr></thead><tbody>${steps.map((s, i) => `<tr><td>${i + 1}</td><td${a.critical.has(s.id) ? ' class="crit"' : ''}>${esc(s.title || 'Unbenannter Schritt')}</td><td>${esc(s.owner || '–')}</td><td class="num">${s.minutes ? formatDuration(s.minutes) : '–'}</td><td class="num">${s.waitMinutes ? formatDuration(s.waitMinutes) : '–'}</td><td>${s.kind === 'activity' ? esc(VALUE_CLASSES[s.value]) : '–'}</td><td>${s.kind === 'activity' ? esc(POTENTIALS[s.assessment.potential]) : '–'}</td></tr>`).join('')}</tbody></table>
<h2>Schritte im Detail</h2>${steps.map((s, i) => `<article class="report-step"><small>Schritt ${String(i + 1).padStart(2, '0')} · ${KINDS[s.kind]}${a.critical.has(s.id) ? ' · kritischer Pfad' : ''}</small><h3>${esc(s.title || 'Unbenannter Schritt')}</h3>${s.description ? `<p>${esc(s.description)}</p>` : ''}<dl>${fact('Verantwortung', s.owner)}${fact('Bearbeitungszeit', s.minutes ? formatDuration(s.minutes) : '')}${fact('Liegezeit davor', s.waitMinutes ? formatDuration(s.waitMinutes) : '')}${fact('Nacharbeitsquote', s.reworkRate ? s.reworkRate + ' %' : '')}${fact('Input', names(s, byId, 'input').join(' · '))}${fact('Output', names(s, byId, 'output').join(' · '))}${fact('Genutzte Systeme & Ressourcen', names(s, byId, 'uses').join(' · '))}${fact('Notwendige Vorgänger (gemeinsam)', predecessors(p, s.id).map(x => x.title).join(' + '))}${s.kind === 'activity' && s.value !== 'unrated' ? fact('Wertbeitrag', VALUE_CLASSES[s.value]) : ''}${s.assessment.potential !== 'unchecked' ? fact('Automatisierungspotenzial', `${POTENTIALS[s.assessment.potential]} · ${CHARACTERS[s.assessment.character]}`) : ''}</dl>${s.assessment.reason ? `<p><strong>Begründung:</strong> ${esc(s.assessment.reason)}</p>` : ''}${s.notes ? `<p><strong>Notizen:</strong> ${esc(s.notes)}</p>` : ''}</article>`).join('')}
${usedResources.length ? `<h2>Systeme, Daten & Ressourcen</h2><table><thead><tr><th>Name</th><th>Typ</th><th>Verantwortung</th><th>Beschreibung</th></tr></thead><tbody>${usedResources.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(RESOURCE_KINDS[r.kind])}</td><td>${esc(r.owner || '–')}</td><td>${esc(r.description || '')}</td></tr>`).join('')}</tbody></table>` : ''}
<footer>Erstellt mit Rewinde. Durchlaufzeit = längster Pfad aus Liegezeit und Bearbeitungszeit inkl. Nacharbeit; ein Arbeitstag entspricht 8 Stunden. Kosten = Aufwand × Stundensatz (${money(p.hourlyRate)}/Std.) × Durchläufe pro Jahr (${number(a.runs)}). Einsparpotenzial ist eine Schätzung (hoch 70 %, mittel 40 %, gering 15 % der Bearbeitungszeit) und ersetzt keine Wirtschaftlichkeitsprüfung.</footer>`;
}

export function documentationFile(p, resources) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(p.title)} · Prozessdokumentation</title><style>${reportStyles}</style></head><body><main>${documentationMarkup(p, resources)}</main></body></html>`;
}

/* ---------- CSV ---------- */

export function csvFile(p, resources) {
  const byId = new Map(resources.map(r => [r.id, r]));
  const a = analyze(p, resources);
  const rows = [['Prozess', 'Nr.', 'Schritt', 'Typ', 'Verantwortung', 'Beschreibung', 'Bearbeitungszeit (Min.)', 'Liegezeit (Min.)', 'Nacharbeit (%)', 'Aufwand inkl. Nacharbeit (Min.)', 'Kritischer Pfad', 'Wertbeitrag', 'Automatisierungspotenzial', 'Arbeitscharakter', 'Begründung', 'Vorgänger (UND)', 'Input', 'Output', 'Genutzt', 'Notizen']];
  ordered(p).forEach((s, i) => rows.push([p.title, i + 1, s.title, KINDS[s.kind], s.owner, s.description, s.minutes, s.waitMinutes, s.reworkRate, Math.round(effortOf(s) * 100) / 100, a.critical.has(s.id) ? 'ja' : 'nein', VALUE_CLASSES[s.value], POTENTIALS[s.assessment.potential], CHARACTERS[s.assessment.character], s.assessment.reason, predecessors(p, s.id).map(x => x.title).join(' | '), names(s, byId, 'input').join(' | '), names(s, byId, 'output').join(' | '), names(s, byId, 'uses').join(' | '), s.notes]));
  const cell = x => { let v = String(x ?? ''); if (/^[\s]*[=+@-]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  return '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}

/* ---------- BPMN 2.0 ---------- */

const xml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

export function bpmnFile(p) {
  const order = ordered(p), rank = new Map();
  for (const s of order) rank.set(s.id, Math.max(0, ...predecessors(p, s.id).map(x => rank.get(x.id) + 1)));
  const columns = new Map();
  for (const s of order) { const r = rank.get(s.id); if (!columns.has(r)) columns.set(r, []); columns.get(r).push(s); }
  const COL = 300, ROW = 130, X0 = 60, Y0 = 80;
  const maxRows = Math.max(...[...columns.values()].map(c => c.length));
  const center = new Map();
  for (const [r, list] of columns) list.forEach((s, i) => center.set(s.id, { x: X0 + r * COL + 120, y: Y0 + (i + (maxRows - list.length) / 2) * ROW + 40 }));
  const nid = id => 'Node_' + id.replace(/[^A-Za-z0-9_-]/g, '');
  const ins = id => p.edges.filter(e => e.to === id).length, outs = id => p.edges.filter(e => e.from === id).length;
  const shapes = [], elements = [], flows = [];
  const size = s => s.kind === 'activity' ? { w: 120, h: 80 } : { w: 36, h: 36 };
  const bounds = new Map();
  for (const s of p.steps) {
    const c = center.get(s.id), { w, h } = size(s), id = nid(s.id);
    bounds.set(id, { x: c.x - w / 2, y: c.y - h / 2, w, h });
    const tag = s.kind === 'input' ? 'startEvent' : s.kind === 'goal' ? 'endEvent' : 'userTask';
    elements.push({ id, tag, name: s.title, doc: [s.description, s.owner && 'Verantwortung: ' + s.owner].filter(Boolean).join('\n') });
    if (ins(s.id) > 1) { const g = 'Join_' + id.slice(5); bounds.set(g, { x: c.x - 130, y: c.y - 25, w: 50, h: 50 }); elements.push({ id: g, tag: 'parallelGateway', name: '' }); }
    if (outs(s.id) > 1) { const g = 'Split_' + id.slice(5); bounds.set(g, { x: c.x + 80, y: c.y - 25, w: 50, h: 50 }); elements.push({ id: g, tag: 'parallelGateway', name: '' }); }
  }
  let n = 0;
  const flow = (from, to) => flows.push({ id: 'Flow_' + (++n), from, to });
  for (const s of p.steps) {
    const id = nid(s.id);
    if (ins(s.id) > 1) flow('Join_' + id.slice(5), id);
    if (outs(s.id) > 1) flow(id, 'Split_' + id.slice(5));
  }
  for (const e of p.edges) flow(outs(e.from) > 1 ? 'Split_' + nid(e.from).slice(5) : nid(e.from), ins(e.to) > 1 ? 'Join_' + nid(e.to).slice(5) : nid(e.to));
  const incoming = id => flows.filter(f => f.to === id).map(f => `<bpmn:incoming>${f.id}</bpmn:incoming>`).join('');
  const outgoing = id => flows.filter(f => f.from === id).map(f => `<bpmn:outgoing>${f.id}</bpmn:outgoing>`).join('');
  const processXml = elements.map(el => `<bpmn:${el.tag} id="${el.id}"${el.name ? ` name="${xml(el.name)}"` : ''}>${el.doc ? `<bpmn:documentation>${xml(el.doc)}</bpmn:documentation>` : ''}${incoming(el.id)}${outgoing(el.id)}</bpmn:${el.tag}>`).join('') + flows.map(f => `<bpmn:sequenceFlow id="${f.id}" sourceRef="${f.from}" targetRef="${f.to}"/>`).join('');
  for (const [id, b] of bounds) shapes.push(`<bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"><dc:Bounds x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/></bpmndi:BPMNShape>`);
  const edges = flows.map(f => {
    const a = bounds.get(f.from), b = bounds.get(f.to);
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, bend = Math.max(x1 + 10, x2 - 20);
    // Follow the source row and turn just before the target to avoid crossing other shapes.
    const pts = y1 === y2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [bend, y1], [bend, y2], [x2, y2]];
    return `<bpmndi:BPMNEdge id="${f.id}_di" bpmnElement="${f.id}">${pts.map(([x, y]) => `<di:waypoint x="${x}" y="${y}"/>`).join('')}</bpmndi:BPMNEdge>`;
  }).join('');
  const pid = 'Process_' + p.id.replace(/[^A-Za-z0-9_-]/g, '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_rewinde" targetNamespace="https://rewinde.pages.dev/bpmn" exporter="Rewinde" exporterVersion="1.0">
<bpmn:process id="${pid}" name="${xml(p.title)}" isExecutable="false">${p.description ? `<bpmn:documentation>${xml(p.description)}</bpmn:documentation>` : ''}${processXml}</bpmn:process>
<bpmndi:BPMNDiagram id="Diagram_1"><bpmndi:BPMNPlane id="Plane_1" bpmnElement="${pid}">${shapes.join('')}${edges}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

/* ---------- JSON ---------- */

export function processJson(p, resources) {
  const used = new Set(p.steps.flatMap(s => s.links.map(l => l.resourceId)));
  return JSON.stringify({ format: 'rewinde-process', schemaVersion: 2, exportedAt: new Date().toISOString(), process: p, resources: resources.filter(r => used.has(r.id)) }, null, 2);
}
export function workspaceJson(workspace) {
  return JSON.stringify({ format: 'rewinde-workspace', exportedAt: new Date().toISOString(), workspace }, null, 2);
}
