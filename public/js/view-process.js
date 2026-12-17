// Process page: compact header parts for the top bar and the full-size flow canvas.
import { S, on, mutateProcess, render, navigate, undo } from './core.js';
import { layeredLayout, edgePath, edgeMidpoint, ports, predecessors, successors, goalOf, KINDS, VALUE_CLASSES, POTENTIALS, addPredecessor, insertBetween, removeStep, connect, disconnect, ordered } from './domain.js';
import { analyze, insights, formatDuration } from './analysis.js';
import { esc, icon, btn, iconBtn, fmt, toast, $ } from './ui.js';
import { analysisView } from './view-analysis.js';
import { tableView } from './view-table.js';

export const NODE = { nodeWidth: 224, nodeHeight: 72, layerGap: 88, nodeGap: 52, pad: 72 };
export const VALUE_COLORS = { value: 'var(--c-value)', support: 'var(--c-support)', waste: 'var(--c-waste)', unrated: 'var(--c-none)' };
export const POTENTIAL_COLORS = { high: 'var(--seq-3)', medium: 'var(--seq-2)', low: 'var(--seq-1)', unchecked: 'var(--c-none)' };
const CAT = ['var(--cat-1)', 'var(--cat-2)', 'var(--cat-3)', 'var(--cat-4)', 'var(--cat-5)', 'var(--cat-6)', 'var(--cat-7)', 'var(--cat-8)'];
export const KIND_ICON = { input: 'play', activity: 'flow', goal: 'flag' };
export const stepName = s => s?.title.trim() || 'Unbenannter Schritt';
const edgeKey = e => `${e.from}|${e.to}`;

function ownerPalette(p) {
  const owners = [];
  for (const s of ordered(p)) { const o = s.owner.trim(); if (o && !owners.includes(o)) owners.push(o); }
  return new Map(owners.map((o, i) => [o, i < CAT.length ? CAT[i] : 'var(--c-none)']));
}
function accentFor(s, owners) {
  if (S.colorBy === 'value') return s.kind === 'activity' ? VALUE_COLORS[s.value] : 'var(--c-none)';
  if (S.colorBy === 'potential') return s.kind === 'activity' ? POTENTIAL_COLORS[s.assessment.potential] : 'var(--c-none)';
  if (S.colorBy === 'owner') return owners.get(s.owner.trim()) || 'var(--c-none)';
  return `var(--kind-${s.kind})`;
}

/* ---------- Top bar parts ---------- */

const TABS = [['flow', 'Ablauf', 'flow'], ['analysis', 'Analyse', 'chart'], ['table', 'Tabelle', 'table']];

export function processTabs(p) {
  const tab = S.route.tab || 'flow';
  const warnings = insights(p, analyze(p, S.workspace.resources)).filter(i => i.level === 'critical' || i.level === 'warning').length;
  return `<nav class="view-tabs" role="tablist" aria-label="Prozessansichten">${TABS.map(([id, label, ico]) => `<a role="tab" href="#/prozess/${encodeURIComponent(p.id)}${id === 'flow' ? '' : id === 'analysis' ? '/analyse' : '/tabelle'}" aria-selected="${tab === id}" class="${tab === id ? 'active' : ''}">${icon(ico)}<span>${label}</span>${id === 'analysis' && warnings ? `<span class="tab-badge" aria-label="${warnings} Hinweise">${warnings}</span>` : ''}</a>`).join('')}</nav>`;
}

export function processActions() {
  return `<details class="menu"><summary class="icon-btn" aria-label="Prozessaktionen" data-tip="Prozessaktionen">${icon('menu')}</summary><div class="menu-pop right">
      <button type="button" data-action="process-settings">${icon('sliders')}Prozesseinstellungen</button>
      <button type="button" data-action="export">${icon('download')}Exportieren</button>
      <button type="button" data-action="duplicate-process">${icon('copy')}Duplizieren</button>
      <button type="button" data-action="delete-process" class="danger-text">${icon('trash')}Prozess löschen</button>
    </div></details>
    ${btn('Export', 'export', { ico: 'download', cls: 'primary small hide-sm' })}`;
}

/* ---------- Page ---------- */

export function processView(p) {
  const tab = S.route.tab || 'flow';
  const a = analyze(p, S.workspace.resources);
  return tab === 'analysis' ? analysisView(p, a) : tab === 'table' ? tableView(p, a) : flowView(p, a);
}

function legend(p) {
  const sw = (color, label) => `<span class="legend-item"><i style="background:${color}"></i>${esc(label)}</span>`;
  let items = '';
  if (S.colorBy === 'kind') items = Object.entries(KINDS).map(([k, v]) => sw(`var(--kind-${k})`, v)).join('');
  if (S.colorBy === 'value') items = ['value', 'support', 'waste', 'unrated'].map(k => sw(VALUE_COLORS[k], VALUE_CLASSES[k])).join('');
  if (S.colorBy === 'potential') items = ['high', 'medium', 'low', 'unchecked'].map(k => sw(POTENTIAL_COLORS[k], POTENTIALS[k])).join('');
  if (S.colorBy === 'owner') { const m = ownerPalette(p); items = [...m].slice(0, 8).map(([o, c]) => sw(c, o)).join('') + (m.size > 8 ? sw('var(--c-none)', 'Weitere') : '') || '<span class="muted">Noch keine Rollen</span>'; }
  return `<div class="legend" aria-label="Legende">${items}${S.showCritical ? '<span class="legend-item"><i class="crit-swatch"></i>Kritischer Pfad</span>' : ''}</div>`;
}

function flowView(p, a) {
  const opts = [['kind', 'Typ'], ['value', 'Wertbeitrag'], ['potential', 'Potenzial'], ['owner', 'Rolle']];
  const manual = p.steps.some(s => s.pos);
  const kpi = (ico, label, value) => `<span class="kpi-mini">${icon(ico)}<span class="sr-only">${label}: </span>${value}</span>`;
  return `<section class="flow" aria-label="Ablauf">
    <div id="canvas" class="canvas" tabindex="-1" data-keep-scroll="canvas" aria-label="Arbeitsfläche. Ziehen verschiebt die Ansicht, Strg + Mausrad zoomt.">${canvasMarkup(p, a)}</div>
    <a class="flow-panel flow-kpis" href="#/prozess/${encodeURIComponent(p.id)}/analyse" data-tip="Zur Analyse">
      ${kpi('clock', 'Durchlaufzeit', a.timesKnown ? formatDuration(a.leadTime, { compact: true }) : '–')}
      ${kpi('person', 'Aufwand', a.timesKnown ? formatDuration(a.effort, { compact: true }) : '–')}
      ${a.runs && a.timesKnown ? kpi('euro', 'Kosten pro Jahr', fmt.moneyShort(a.annualCost) + '/J.') : ''}
      <span class="kpi-mini"><span class="ring" style="--p:${a.maturity.percent}"></span>${a.maturity.percent} %<span class="sr-only"> dokumentiert</span></span>
    </a>
    <div class="flow-panel flow-view">
      <label class="select-mini">${icon('layers')}<span class="sr-only">Einfärben nach</span><select id="color-by" aria-label="Einfärben nach">${opts.map(([id, label]) => `<option value="${id}" ${S.colorBy === id ? 'selected' : ''}>Farbe: ${label}</option>`).join('')}</select></label>
      <label class="switch small"><input type="checkbox" id="toggle-critical" ${S.showCritical ? 'checked' : ''}><span></span>Kritischer Pfad</label>
    </div>
    <div class="flow-panel flow-controls" role="group" aria-label="Ansicht">
      ${iconBtn('fit', 'zoom-fit', 'Alles anzeigen')}${iconBtn('minus', 'zoom-out', 'Verkleinern')}<button type="button" class="zoom-label" data-action="zoom-reset" data-tip="Auf 100 % setzen">${Math.round((S.zoom || 1) * 100)} %</button>${iconBtn('plus', 'zoom-in', 'Vergrößern')}
      <span class="sep"></span>${iconBtn('sparkle', 'tidy-up', manual ? 'Automatisch anordnen' : 'Ist automatisch angeordnet – Schritte lassen sich frei verschieben', manual ? '' : 'disabled')}
    </div>
    <div class="flow-panel flow-legend">${legend(p)}</div>
    ${p.steps.length === 1 && !S.quick ? `<div class="canvas-hint">${icon('bulb')}<div><strong>Starte beim Ergebnis.</strong> Klicke auf <b>+</b> links neben dem Ergebnis und frage: Was muss unmittelbar vorher erfüllt sein?</div></div>` : ''}
  </section>`;
}

/* ---------- Geometry ---------- */

let lastGeometry = null;

/** Boxes and connection points in stage coordinates. Manual positions win over the automatic layout. */
export function geometry(p) {
  const L = layeredLayout(p, NODE), W = NODE.nodeWidth, H = NODE.nodeHeight;
  const manual = p.steps.some(s => s.pos);
  const raw = Object.fromEntries(p.steps.map(s => [s.id, manual && s.pos ? { x: s.pos.x, y: s.pos.y } : { x: L.pos[s.id].x, y: L.pos[s.id].y }]));
  let ox = 0, oy = 0, maxX = 0, maxY = 0;
  if (manual) {
    const minX = Math.min(...Object.values(raw).map(b => b.x)), minY = Math.min(...Object.values(raw).map(b => b.y));
    ox = NODE.pad - minX; oy = NODE.pad - minY;
  }
  const box = {};
  for (const [id, b] of Object.entries(raw)) {
    box[id] = { x: b.x + ox, y: b.y + oy, w: W, h: H };
    maxX = Math.max(maxX, box[id].x + W); maxY = Math.max(maxY, box[id].y + H);
  }
  const edges = manual
    ? p.edges.map(e => ({ ...e, points: [ports(box[e.from]).out, ports(box[e.to]).in] }))
    : L.edges;
  const width = manual ? maxX + NODE.pad + 240 : L.width, height = manual ? maxY + NODE.pad + 160 : L.height;
  return { box, edges, width, height, manual, ox, oy, layers: L.layers };
}

/* ---------- Canvas ---------- */

function nodeMarkup(p, s, b, a, owners) {
  const crit = S.showCritical && a.critical.has(s.id);
  const preds = s.kind === 'input' ? [] : predecessors(p, s.id);
  const owner = s.owner ? `<span class="node-owner">${esc(s.owner)}</span>` : s.kind === 'activity' ? '<span class="node-owner"><em>Verantwortung offen</em></span>' : '';
  const meta = [
    s.minutes ? `<span data-tip="Bearbeitungszeit${s.reworkRate ? ` · ${s.reworkRate} % Nacharbeit` : ''}">${icon('clock')}${formatDuration(s.minutes, { compact: true })}</span>` : '',
    s.waitMinutes ? `<span class="wait" data-tip="Liegezeit vor diesem Schritt">${icon('hourglass')}${formatDuration(s.waitMinutes, { compact: true })}</span>` : '',
    s.kind === 'activity' && s.assessment.potential === 'high' ? `<span class="auto" data-tip="Hohes Automatisierungspotenzial">${icon('zap')}</span>` : '',
    s.kind === 'activity' && s.value === 'waste' ? `<span class="waste" data-tip="Als Verschwendung eingestuft">${icon('alert')}</span>` : ''
  ].filter(Boolean).join('');
  const classes = ['node', 'k-' + s.kind, crit ? 'crit' : '', s.id === S.selected ? 'selected' : '', s.kind !== 'input' && !preds.length ? 'open-end' : ''].join(' ');
  return `<div class="${classes}" data-node="${s.id}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;--nc:${accentFor(s, owners)}">
    <button type="button" class="node-main" data-action="select-step" data-id="${s.id}" data-focus-key="node-${s.id}" aria-pressed="${s.id === S.selected}" aria-label="${esc(KINDS[s.kind] + ': ' + stepName(s))}. Enter öffnet die Details.">
      <span class="node-icon" data-tip="${KINDS[s.kind]}">${icon(KIND_ICON[s.kind])}</span>
      <span class="node-text"><strong class="node-title ${s.title.trim() ? '' : 'placeholder'}">${esc(stepName(s))}</strong>${owner}</span>
    </button>
    ${meta ? `<div class="node-meta">${meta}</div>` : ''}
    ${s.kind !== 'input' ? `<span class="port in" aria-hidden="true"></span>` : ''}
    ${s.kind !== 'input' && !preds.length ? `<button type="button" class="node-add" data-action="quick-before" data-id="${s.id}" aria-label="Vorgänger zu ${esc(stepName(s))} hinzufügen" data-tip="Was muss vorher erfüllt sein?">${icon('plus')}</button>` : ''}
    ${s.kind !== 'goal' ? `<span class="port out" data-port="${s.id}" data-tip="Ziehen, um mit einem Nachfolger zu verbinden"></span>` : ''}
    <div class="node-tools" role="group" aria-label="Aktionen für ${esc(stepName(s))}">
      ${iconBtn('edit', 'open-editor', 'Details bearbeiten (Enter)', `data-id="${s.id}"`)}
      ${s.kind !== 'input' ? iconBtn('plus', 'quick-before', 'Vorgänger hinzufügen (N)', `data-id="${s.id}"`) : ''}
      ${s.kind !== 'goal' ? iconBtn('trash', 'delete-step', 'Entfernen (Entf)', `data-id="${s.id}"`) : ''}
    </div>
  </div>`;
}

function canvasMarkup(p, a) {
  const G = geometry(p), owners = ownerPalette(p), zoom = S.zoom || 1;
  lastGeometry = G;
  const crit = id => S.showCritical && a.critical.has(id);
  const edges = G.edges.map(e => {
    const pts = e.points.map((q, i) => i === e.points.length - 1 ? { ...q, x: q.x - 7 } : q), d = edgePath(pts);
    const cls = ['edge', crit(e.from) && crit(e.to) ? 'crit' : '', S.selected && (e.from === S.selected || e.to === S.selected) ? 'sel' : ''].join(' ');
    return `<g data-edge="${edgeKey(e)}"><path class="edge-hit" d="${d}"/><path class="${cls}" d="${d}" marker-end="url(#${cls.includes('crit') ? 'arrow-crit' : cls.includes('sel') ? 'arrow-sel' : 'arrow'})"/></g>`;
  }).join('');
  const tools = G.edges.map(e => {
    const m = edgeMidpoint(e.points), from = stepName(p.steps.find(x => x.id === e.from)), to = stepName(p.steps.find(x => x.id === e.to));
    return `<div class="edge-tools" data-edge-tools="${edgeKey(e)}" style="left:${m.x}px;top:${m.y}px">
      <button type="button" data-action="quick-between" data-from="${e.from}" data-to="${e.to}" aria-label="Schritt zwischen ${esc(from)} und ${esc(to)} einfügen" data-tip="Schritt dazwischen einfügen">${icon('plus')}</button>
      <button type="button" data-action="delete-edge" data-from="${e.from}" data-to="${e.to}" aria-label="Verbindung von ${esc(from)} zu ${esc(to)} lösen" data-tip="Verbindung lösen">${icon('trash')}</button>
    </div>`;
  }).join('');
  const nodes = p.steps.map(s => nodeMarkup(p, s, G.box[s.id], a, owners)).join('');
  const marker = (id, cls) => `<marker id="${id}" markerWidth="10" markerHeight="10" refX="3" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 10 5 0 10z" class="${cls}"/></marker>`;
  return `<div class="stage-size" style="width:${G.width * zoom}px;height:${G.height * zoom}px"><div class="stage" style="width:${G.width}px;height:${G.height}px;transform:scale(${zoom})" data-width="${G.width}" data-height="${G.height}">
    <svg class="edges" width="${G.width}" height="${G.height}" aria-hidden="true"><defs>${marker('arrow', 'arrow-head')}${marker('arrow-crit', 'arrow-head crit')}${marker('arrow-sel', 'arrow-head sel')}</defs>${edges}<path class="edge draft" id="draft-edge" d=""/></svg>
    ${tools}${nodes}${quickCard(p, G)}
  </div></div>`;
}

function quickCard(p, G) {
  const q = S.quick;
  if (!q) return '';
  let x, y, question;
  const CARD = 320;
  if (q.mode === 'between') {
    const e = G.edges.find(z => z.from === q.from && z.to === q.to);
    if (!e) return '';
    const m = edgeMidpoint(e.points);
    x = m.x - CARD / 2; y = m.y + 24;
    question = `Was passiert zwischen „${esc(stepName(p.steps.find(z => z.id === q.from)))}“ und „${esc(stepName(p.steps.find(z => z.id === q.to)))}“?`;
  } else {
    const b = G.box[q.target];
    if (!b) return '';
    x = b.x - CARD - 48; y = b.y + b.h / 2 - 56;
    if (x < 8) { x = Math.max(8, b.x); y = b.y + b.h + 20; }
    const target = p.steps.find(z => z.id === q.target);
    question = target.kind === 'goal' && !predecessors(p, target.id).length ? 'Was muss unmittelbar vor dem Ergebnis erfüllt sein?' : `Was muss vor „${esc(stepName(target))}“ erfüllt sein?`;
  }
  return `<div class="quick-card" style="left:${Math.max(8, x)}px;top:${Math.max(8, y)}px;width:${CARD}px" role="dialog" aria-label="Schritt hinzufügen">
    <label for="quick-input">${question}</label>
    <div class="quick-row"><input id="quick-input" autocomplete="off" maxlength="200" placeholder="z. B. Angebot ist freigegeben">${iconBtn('check', 'quick-submit', 'Hinzufügen', '', 'primary-icon')}${iconBtn('close', 'quick-cancel', 'Abbrechen')}</div>
    <small>${q.mode === 'before' ? '<kbd>Enter</kbd> weiter rückwärts · <kbd>Umschalt</kbd>+<kbd>Enter</kbd> paralleler Vorgänger · ' : '<kbd>Enter</kbd> einfügen · '}<kbd>Esc</kbd> schließen</small>
  </div>`;
}

/* ---------- View helpers ---------- */

export function fitZoom() {
  const canvas = $('#canvas');
  if (!canvas || !lastGeometry) return 1;
  return Math.max(0.35, Math.min(1, (canvas.clientWidth - 32) / lastGeometry.width, (canvas.clientHeight - 32) / lastGeometry.height));
}
function applyZoom(canvas) {
  const stage = canvas.querySelector('.stage'), size = canvas.querySelector('.stage-size');
  stage.style.transform = `scale(${S.zoom})`;
  size.style.width = stage.dataset.width * S.zoom + 'px';
  size.style.height = stage.dataset.height * S.zoom + 'px';
  const label = document.querySelector('.zoom-label'); if (label) label.textContent = Math.round(S.zoom * 100) + ' %';
}
export function afterFlowRender(p, { center } = {}) {
  const canvas = $('#canvas');
  if (!canvas) return;
  if (S.zoom === null) {
    const fit = fitZoom();
    S.zoom = Math.max(0.8, fit);
    applyZoom(canvas);
    if (fit < 0.8) { canvas.scrollLeft = 0; canvas.scrollTop = (canvas.scrollHeight - canvas.clientHeight) / 2; }
  }
  if (center) scrollToStep(center);
  const quick = canvas.querySelector('.quick-card');
  if (quick) ensureVisible(canvas, quick);
}
function ensureVisible(canvas, el, centre = false) {
  const c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (centre) { canvas.scrollLeft += r.left + r.width / 2 - (c.left + c.width / 2); canvas.scrollTop += r.top + r.height / 2 - (c.top + c.height / 2); return; }
  const m = 16;
  if (r.top < c.top + m) canvas.scrollTop -= c.top + m - r.top;
  else if (r.bottom > c.bottom - m) canvas.scrollTop += r.bottom - c.bottom + m;
  if (r.left < c.left + m) canvas.scrollLeft -= c.left + m - r.left;
  else if (r.right > c.right - m) canvas.scrollLeft += r.right - c.right + m;
}
export function scrollToStep(id, centre = false) {
  const canvas = $('#canvas'), node = canvas?.querySelector(`[data-node="${id}"]`);
  if (node) ensureVisible(canvas, node, centre);
}
/** Zoom, keeping the point under the cursor (or the centre) in place. */
export function setZoom(value, at) {
  const canvas = $('#canvas');
  const old = S.zoom || 1, next = Math.max(0.3, Math.min(1.6, value));
  if (!canvas) { S.zoom = next; render(); return; }
  const rect = canvas.getBoundingClientRect();
  const cx = at ? at.x - rect.left : rect.width / 2, cy = at ? at.y - rect.top : rect.height / 2;
  const sx = (canvas.scrollLeft + cx) / old, sy = (canvas.scrollTop + cy) / old;
  S.zoom = next;
  applyZoom(canvas);
  canvas.scrollLeft = sx * next - cx; canvas.scrollTop = sy * next - cy;
}

/* ---------- Placement of new steps in manually arranged processes ---------- */

function place(p, step, anchor) {
  if (!p.steps.some(s => s.pos && s !== step)) return;
  const W = NODE.nodeWidth, H = NODE.nodeHeight, pos = { ...anchor };
  const free = q => p.steps.every(s => s === step || !s.pos || Math.abs(s.pos.x - q.x) > W + 16 || Math.abs(s.pos.y - q.y) > H + 16);
  for (let i = 0; i < 40 && !free(pos); i++) pos.y += H + NODE.nodeGap;
  step.pos = { x: Math.round(pos.x), y: Math.round(pos.y) };
}
export function placeBefore(p, step, targetId) {
  const t = p.steps.find(s => s.id === targetId);
  if (t?.pos) place(p, step, { x: t.pos.x - NODE.nodeWidth - NODE.layerGap, y: t.pos.y });
}
function placeBetween(p, step, fromId, toId) {
  const f = p.steps.find(s => s.id === fromId), t = p.steps.find(s => s.id === toId);
  if (!f?.pos || !t?.pos) return;
  const x = (f.pos.x + t.pos.x) / 2, y = (f.pos.y + t.pos.y) / 2;
  // Make room: shift everything right of the gap when it is too narrow.
  if (t.pos.x - f.pos.x < 2 * NODE.nodeWidth + NODE.layerGap) {
    const shift = NODE.nodeWidth + NODE.layerGap;
    for (const s of p.steps) if (s.pos && s !== step && s.pos.x >= t.pos.x) s.pos.x += shift;
    step.pos = { x: Math.round(f.pos.x + NODE.nodeWidth + NODE.layerGap), y: Math.round(y) };
    return;
  }
  place(p, step, { x, y });
}

/* ---------- Actions ---------- */

const proc = () => S.workspace.processes.find(p => p.id === S.route.id);

on('select-step', el => {
  const id = el.dataset.id;
  if (S.route.tab !== 'flow') { S.selected = id; S.quick = null; navigate({ ...S.route, tab: 'flow' }); requestAnimationFrame(() => scrollToStep(id, true)); return; }
  if (S.selected === id && !S.quick) { openEditor(id); return; }
  S.selected = id; S.quick = null;
  render();
  requestAnimationFrame(() => scrollToStep(id));
});
on('open-editor', el => openEditor(el.dataset.id));
on('quick-before', el => { S.quick = { mode: 'before', target: el.dataset.id }; S.selected = el.dataset.id; if (S.route.tab !== 'flow') navigate({ ...S.route, tab: 'flow' }); render(); focusQuick(); });
on('quick-between', el => { S.quick = { mode: 'between', from: el.dataset.from, to: el.dataset.to }; render(); focusQuick(); });
on('quick-cancel', () => { S.quick = null; render(); });
on('quick-submit', () => submitQuick(false));
on('zoom-in', () => setZoom((S.zoom || 1) * 1.15));
on('zoom-out', () => setZoom((S.zoom || 1) / 1.15));
on('zoom-reset', () => setZoom(1));
on('zoom-fit', () => {
  const canvas = $('#canvas');
  if (!canvas) return;
  S.zoom = fitZoom(); applyZoom(canvas);
  canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2; canvas.scrollTop = (canvas.scrollHeight - canvas.clientHeight) / 2;
});
on('tidy-up', () => {
  const p = proc();
  mutateProcess(p.id, x => { for (const s of x.steps) delete s.pos; }, { label: 'Automatisch angeordnet' });
  S.zoom = null; render();
  toast('Der Ablauf wurde automatisch angeordnet.', { action: undo });
});
on('delete-edge', el => {
  const p = proc(), { from, to } = el.dataset;
  const res = mutateProcess(p.id, x => disconnect(x, from, to), { label: 'Verbindung gelöst' });
  if (res.ok) toast('Verbindung gelöst.', { action: undo });
});

export function openEditor(id) {
  S.editing = id; S.selected = id; S.quick = null; S.pickerQuery = '';
  render();
  requestAnimationFrame(() => { const t = $('#f-title'); (t && !t.value ? t : $('#editor'))?.focus(); });
}

function focusQuick() { const i = $('#quick-input'); if (i) { i.focus({ preventScroll: true }); afterFlowRender(proc()); } }

export function submitQuick(parallel) {
  const input = $('#quick-input'), q = S.quick, p = proc();
  if (!input || !q || !p) return;
  const title = input.value.trim();
  if (!title) { input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
  const res = mutateProcess(p.id, x => {
    if (q.mode === 'between') { const s = insertBetween(x, q.from, q.to, title); placeBetween(x, s, q.from, q.to); return s; }
    const s = addPredecessor(x, q.target, title); placeBefore(x, s, q.target); return s;
  }, { label: 'Schritt hinzugefügt', rerender: false });
  if (!res.ok) return;
  const created = res.value;
  if (q.mode === 'between') S.quick = null;
  else S.quick = parallel ? { mode: 'before', target: q.target } : { mode: 'before', target: created.id };
  S.selected = created.id;
  render();
  const i = $('#quick-input');
  if (i) { i.value = ''; i.focus({ preventScroll: true }); afterFlowRender(proc()); }
  else afterFlowRender(proc(), { center: created.id });
}

export function deleteStep(id) {
  const p = proc(), s = p.steps.find(x => x.id === id);
  if (!s || s.kind === 'goal') return;
  const res = mutateProcess(p.id, x => removeStep(x, id), { label: `„${stepName(s)}“ entfernt`, rerender: false });
  if (!res.ok) return;
  if (S.selected === id) S.selected = null;
  if (S.editing === id) S.editing = null;
  S.quick = null;
  render();
  toast(`„${stepName(s)}“ entfernt. Vorgänger und Nachfolger wurden direkt verbunden.`, { action: undo });
}
on('delete-step', el => deleteStep(el.dataset.id));

export function onFlowChange(el) {
  if (el.id === 'toggle-critical') { S.showCritical = el.checked; render(); return true; }
  if (el.id === 'color-by') { S.colorBy = el.value; render(); return true; }
  return false;
}

/* ---------- Pointer interaction: pan, drag steps, draw connections, hover connections ---------- */

let gesture = null, suppressClick = false;
const stagePoint = (canvas, e) => {
  const r = canvas.querySelector('.stage').getBoundingClientRect(), z = S.zoom || 1;
  return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
};

export function canvasPointerDown(e) {
  const canvas = e.target.closest('#canvas');
  if (!canvas || e.button !== 0 || e.target.closest('.quick-card, .node-tools, .node-add, .edge-tools')) return false;
  const port = e.target.closest('.port.out');
  if (port) {
    gesture = { type: 'connect', canvas, from: port.dataset.port, start: stagePoint(canvas, e) };
    canvas.classList.add('connecting');
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    return true;
  }
  const node = e.target.closest('.node-main');
  if (node && lastGeometry) {
    const id = node.dataset.id, b = lastGeometry.box[id];
    gesture = { type: 'drag', canvas, id, el: node.parentElement, x: e.clientX, y: e.clientY, bx: b.x, by: b.y, moved: false };
    return true;
  }
  if (e.target.closest('button, input, select, a')) return false;
  gesture = { type: 'pan', canvas, x: e.clientX, y: e.clientY, left: canvas.scrollLeft, top: canvas.scrollTop, moved: false };
  canvas.setPointerCapture(e.pointerId);
  return true;
}

function livePaths(id) {
  const G = lastGeometry;
  for (const e of G.edges) {
    if (e.from !== id && e.to !== id) continue;
    const a = ports(G.box[e.from]).out, b = ports(G.box[e.to]).in, d = edgePath([a, { ...b, x: b.x - 7 }]);
    document.querySelectorAll(`[data-edge="${CSS.escape(edgeKey(e))}"] path`).forEach(path => path.setAttribute('d', d));
    const tools = document.querySelector(`[data-edge-tools="${CSS.escape(edgeKey(e))}"]`);
    if (tools) { tools.style.left = (a.x + b.x) / 2 + 'px'; tools.style.top = (a.y + b.y) / 2 + 'px'; }
  }
}

export function canvasPointerMove(e) {
  if (!gesture) return false;
  const g = gesture;
  if (g.type === 'pan') {
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) { g.moved = true; g.canvas.classList.add('panning'); }
    g.canvas.scrollLeft = g.left - dx; g.canvas.scrollTop = g.top - dy;
  } else if (g.type === 'drag') {
    const z = S.zoom || 1, dx = (e.clientX - g.x) / z, dy = (e.clientY - g.y) / z;
    if (!g.moved && Math.abs(dx) + Math.abs(dy) < 5 / z) return true;
    if (!g.moved) { g.moved = true; g.el.classList.add('dragging'); g.canvas.classList.add('dragging-node'); }
    const b = lastGeometry.box[g.id];
    b.x = g.bx + dx; b.y = g.by + dy;
    g.el.style.left = b.x + 'px'; g.el.style.top = b.y + 'px';
    livePaths(g.id);
  } else if (g.type === 'connect') {
    const pt = stagePoint(g.canvas, e), a = ports(lastGeometry.box[g.from]).out;
    $('#draft-edge')?.setAttribute('d', edgePath([a, pt]));
    document.querySelectorAll('.node.drop-target').forEach(n => n.classList.remove('drop-target'));
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.node');
    if (over && over.dataset.node !== g.from) over.classList.add('drop-target');
  }
  return true;
}

export function canvasPointerUp(e) {
  if (!gesture) return false;
  const g = gesture; gesture = null;
  g.canvas.classList.remove('panning', 'connecting', 'dragging-node');
  if (e.type === 'pointercancel') {
    $('#draft-edge')?.setAttribute('d', '');
    if (g.type === 'drag' && g.moved) render();
    return true;
  }
  if (g.type === 'pan') {
    if (!g.moved && (S.selected || S.quick)) { S.selected = null; S.quick = null; render(); }
  } else if (g.type === 'drag' && g.moved) {
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
    const p = proc(), G = lastGeometry, snap = v => Math.round(v / 8) * 8;
    mutateProcess(p.id, x => {
      if (!G.manual) for (const s of x.steps) s.pos = { x: snap(G.box[s.id].x), y: snap(G.box[s.id].y) };
      const s = x.steps.find(z => z.id === g.id);
      s.pos = { x: snap(G.box[g.id].x - G.ox), y: snap(G.box[g.id].y - G.oy) };
    }, { label: 'Schritt verschoben', rerender: false });
    S.selected = g.id;
    const before = { left: g.canvas.scrollLeft, top: g.canvas.scrollTop, ox: G.ox, oy: G.oy };
    render();
    // Keep the view still when the canvas origin moved.
    const after = lastGeometry, z = S.zoom || 1;
    const canvas = $('#canvas');
    if (canvas && after.manual) { canvas.scrollLeft = before.left + (after.ox - before.ox) * z; canvas.scrollTop = before.top + (after.oy - before.oy) * z; }
  } else if (g.type === 'connect') {
    $('#draft-edge')?.setAttribute('d', '');
    document.querySelectorAll('.node.drop-target').forEach(n => n.classList.remove('drop-target'));
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.node');
    const to = over?.dataset.node;
    if (to && to !== g.from) {
      const p = proc();
      const res = mutateProcess(p.id, x => connect(x, g.from, to), { label: 'Verbindung erstellt' });
      if (res.ok) toast('Verbindung erstellt.', { action: undo });
    }
  }
  return true;
}
export const shouldSuppressClick = () => suppressClick;

/** Show the tools of a connection while it (or its tools) is hovered. */
export function edgeHover(e) {
  const g = e.target.closest?.('[data-edge], [data-edge-tools]');
  const key = g ? g.dataset.edge || g.dataset.edgeTools : null;
  document.querySelectorAll('.edge-tools.show').forEach(t => { if (t.dataset.edgeTools !== key) t.classList.remove('show'); });
  document.querySelectorAll('[data-edge].hover').forEach(t => { if (t.dataset.edge !== key) t.classList.remove('hover'); });
  if (!key) return;
  document.querySelector(`[data-edge-tools="${CSS.escape(key)}"]`)?.classList.add('show');
  document.querySelector(`[data-edge="${CSS.escape(key)}"]`)?.classList.add('hover');
}

/** Keyboard navigation between steps: ←/→ follow the process, ↑/↓ move within a column. */
export function nodeKeydown(e) {
  const btnEl = e.target.closest('.node-main');
  if (!btnEl) return false;
  const p = proc(), id = btnEl.dataset.id, s = p.steps.find(x => x.id === id);
  let target = null;
  if (e.key === 'ArrowLeft') target = predecessors(p, id)[0];
  else if (e.key === 'ArrowRight') target = successors(p, id)[0];
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const G = lastGeometry, col = p.steps.filter(x => Math.abs(G.box[x.id].x - G.box[id].x) < NODE.nodeWidth / 2).sort((a, b) => G.box[a.id].y - G.box[b.id].y);
    const i = col.findIndex(x => x.id === id);
    target = col[i + (e.key === 'ArrowUp' ? -1 : 1)];
  } else if (e.key === 'Delete' || e.key === 'Backspace') { if (s.kind !== 'goal') { e.preventDefault(); deleteStep(id); } return true; }
  else if (e.key === '+' || e.key.toLowerCase() === 'n') { e.preventDefault(); if (s.kind !== 'input') { S.quick = { mode: 'before', target: id }; S.selected = id; render(); focusQuick(); } return true; }
  else if (e.key === 'Enter') { e.preventDefault(); openEditor(id); return true; }
  else return false;
  e.preventDefault();
  if (target) { S.selected = target.id; render(); document.querySelector(`.node-main[data-id="${target.id}"]`)?.focus(); scrollToStep(target.id); }
  return true;
}

export { goalOf, VALUE_CLASSES };
