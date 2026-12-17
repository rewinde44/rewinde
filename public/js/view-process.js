// Process page: header, tabs and the interactive backward-chaining canvas with inspector.
import { S, on, mutateProcess, render, navigate, resourceMap, undo } from './core.js';
import { layout, predecessors, successors, goalOf, KINDS, VALUE_CLASSES, POTENTIALS, CHARACTERS, RESOURCE_KINDS, DIRECTIONS, linkDirection, setLinkDirection, addPredecessor, insertBetween, removeStep, connectableSources, uid, ordered } from './domain.js';
import { analyze, insights, formatDuration } from './analysis.js';
import { esc, icon, btn, iconBtn, fmt, toast, $ } from './ui.js';
import { analysisView } from './view-analysis.js';
import { tableView } from './view-table.js';

const NODE = { nodeWidth: 252, nodeHeight: 124, gapX: 40, gapY: 92, padTop: 84, padBottom: 64, padX: 56 };
export const VALUE_COLORS = { value: 'var(--c-value)', support: 'var(--c-support)', waste: 'var(--c-waste)', unrated: 'var(--c-none)' };
export const POTENTIAL_COLORS = { high: 'var(--seq-3)', medium: 'var(--seq-2)', low: 'var(--seq-1)', unchecked: 'var(--c-none)' };
const CAT = ['var(--cat-1)', 'var(--cat-2)', 'var(--cat-3)', 'var(--cat-4)', 'var(--cat-5)', 'var(--cat-6)', 'var(--cat-7)', 'var(--cat-8)'];
const KIND_ICON = { input: 'play', activity: 'flow', goal: 'flag' };
export const stepName = s => s?.title.trim() || 'Unbenannter Schritt';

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

/* ---------- Page ---------- */

export function processView(p) {
  const tab = S.route.tab || 'flow';
  const a = analyze(p, S.workspace.resources);
  const tabs = [['flow', 'Ablauf', 'flow'], ['analysis', 'Analyse', 'chart'], ['table', 'Tabelle', 'table']];
  const critical = insights(p, a).filter(i => i.level === 'critical' || i.level === 'warning').length;
  return `<section class="proc-head">
    <div class="proc-title">
      <span class="eyebrow">${esc(p.category || 'Prozess')}${p.owner ? ` · ${esc(p.owner)}` : ''}</span>
      <h1><button type="button" class="title-edit" data-action="process-settings" data-tip="Prozesseinstellungen öffnen">${esc(p.title)}${icon('edit')}</button></h1>
    </div>
    <div class="proc-actions">
      ${btn('Einstellungen', 'process-settings', { ico: 'sliders', cls: 'ghost hide-sm' })}
      <details class="menu"><summary class="icon-btn" aria-label="Weitere Aktionen" data-tip="Weitere Aktionen">${icon('menu')}</summary><div class="menu-pop">
        <button type="button" data-action="process-settings">${icon('sliders')}Prozesseinstellungen</button>
        <button type="button" data-action="duplicate-process">${icon('copy')}Duplizieren</button>
        <button type="button" data-action="delete-process" class="danger-text">${icon('trash')}Prozess löschen</button>
      </div></details>
      ${btn('Exportieren', 'export', { ico: 'download', cls: 'primary' })}
    </div>
    <nav class="tabs" role="tablist" aria-label="Prozessansichten">${tabs.map(([id, label, ico]) => `<a role="tab" href="${'#/prozess/' + encodeURIComponent(p.id) + (id === 'flow' ? '' : id === 'analysis' ? '/analyse' : '/tabelle')}" aria-selected="${tab === id}" class="tab ${tab === id ? 'active' : ''}">${icon(ico)}${label}${id === 'analysis' && critical ? `<span class="tab-badge" aria-label="${critical} Hinweise">${critical}</span>` : ''}</a>`).join('')}</nav>
  </section>
  ${tab === 'analysis' ? analysisView(p, a) : tab === 'table' ? tableView(p, a) : flowView(p, a)}`;
}

function kpiStrip(p, a) {
  const item = (ico, label, value, tip) => `<div class="kpi-chip" data-tip="${esc(tip)}">${icon(ico)}<span>${label}</span><strong>${value}</strong></div>`;
  return `<div class="kpi-strip">
    ${item('clock', 'Durchlaufzeit', a.timesKnown ? formatDuration(a.leadTime) : '–', 'Längster Weg vom Auslöser zum Ergebnis inklusive Liegezeiten')}
    ${item('person', 'Aufwand', a.timesKnown ? formatDuration(a.effort) : '–', 'Summe aller Bearbeitungszeiten pro Durchlauf inkl. Nacharbeit')}
    ${item('euro', 'Kosten / Jahr', a.runs && a.timesKnown ? fmt.moneyShort(a.annualCost) : '–', a.runs ? 'Aufwand × Stundensatz × Durchläufe pro Jahr' : 'Häufigkeit in den Prozesseinstellungen angeben')}
    ${item('handoff', 'Übergaben', a.handoffs.length, 'Wechsel der Verantwortung zwischen aufeinanderfolgenden Schritten')}
    <a class="kpi-chip link" href="#/prozess/${encodeURIComponent(p.id)}/analyse" data-tip="Wie vollständig der Prozess dokumentiert ist"><span class="ring" style="--p:${a.maturity.percent}"></span><span>Dokumentiert</span><strong>${a.maturity.percent} %</strong></a>
  </div>`;
}

function legend(p) {
  const sw = (color, label) => `<span class="legend-item"><i style="background:${color}"></i>${esc(label)}</span>`;
  let items = '';
  if (S.colorBy === 'kind') items = Object.entries(KINDS).map(([k, v]) => sw(`var(--kind-${k})`, v)).join('');
  if (S.colorBy === 'value') items = ['value', 'support', 'waste', 'unrated'].map(k => sw(VALUE_COLORS[k], VALUE_CLASSES[k])).join('');
  if (S.colorBy === 'potential') items = ['high', 'medium', 'low', 'unchecked'].map(k => sw(POTENTIAL_COLORS[k], POTENTIALS[k])).join('');
  if (S.colorBy === 'owner') { const m = ownerPalette(p); items = [...m].slice(0, 8).map(([o, c]) => sw(c, o)).join('') + (m.size > 8 ? sw('var(--c-none)', 'Weitere') : ''); }
  return `<div class="legend" aria-label="Legende">${items}${S.showCritical ? '<span class="legend-item"><i class="crit-swatch"></i>Kritischer Pfad</span>' : ''}</div>`;
}

function flowView(p, a) {
  const step = S.selected && p.steps.find(s => s.id === S.selected);
  const opts = [['kind', 'Typ'], ['value', 'Wertbeitrag'], ['potential', 'Potenzial'], ['owner', 'Rolle']];
  return `${kpiStrip(p, a)}
  <div class="flow-layout ${step ? 'with-inspector' : ''}">
    <section class="canvas-panel" aria-label="Ablauf">
      <div class="canvas-toolbar">
        <div class="seg" role="group" aria-label="Einfärben nach"><span class="seg-label">Einfärben</span>${opts.map(([id, label]) => `<button type="button" data-action="color-by" data-value="${id}" aria-pressed="${S.colorBy === id}">${label}</button>`).join('')}</div>
        <label class="switch"><input type="checkbox" id="toggle-critical" ${S.showCritical ? 'checked' : ''}><span></span>Kritischer Pfad</label>
        <div class="spacer"></div>
        ${legend(p)}
      </div>
      <div id="canvas" class="canvas" tabindex="-1" data-keep-scroll="canvas" aria-label="Ablauf-Arbeitsfläche. Ziehen zum Verschieben.">${canvasMarkup(p, a)}</div>
      <div class="canvas-controls" role="group" aria-label="Zoom">
        ${iconBtn('minus', 'zoom-out', 'Verkleinern')}<button type="button" class="zoom-label" data-action="zoom-reset" data-tip="Auf 100 % setzen">${Math.round((S.zoom || 1) * 100)} %</button>${iconBtn('plus', 'zoom-in', 'Vergrößern')}${iconBtn('fit', 'zoom-fit', 'Einpassen')}
      </div>
      ${p.steps.length === 1 && !S.quick ? `<div class="canvas-hint">${icon('bulb')}<div><strong>Starte beim Ergebnis.</strong> Klicke auf <b>+</b> über dem Ergebnis und frage: Was muss unmittelbar vorher erfüllt sein?</div></div>` : ''}
    </section>
    ${step ? inspector(p, step, a) : ''}
  </div>`;
}

export function canvasLayout(p) { return layout(p, NODE); }

function canvasMarkup(p, a) {
  const L = canvasLayout(p), owners = ownerPalette(p), zoom = S.zoom || 1;
  const { nodeWidth: W, nodeHeight: H } = L;
  const crit = id => S.showCritical && a.critical.has(id);
  const edges = p.edges.map(e => {
    const s = L.pos[e.from], t = L.pos[e.to];
    const x1 = s.x + W / 2, y1 = s.y + H, x2 = t.x + W / 2, y2 = t.y - 6;
    const cls = ['edge', crit(e.from) && crit(e.to) ? 'crit' : '', S.selected && (e.from === S.selected || e.to === S.selected) ? 'sel' : ''].join(' ');
    return `<path class="${cls}" d="M${x1} ${y1} C${x1} ${y1 + 44},${x2} ${y2 - 44},${x2} ${y2}" marker-end="url(#arrow)"/>`;
  }).join('');
  const edgeButtons = p.edges.map(e => {
    const s = L.pos[e.from], t = L.pos[e.to];
    const x = (s.x + t.x) / 2 + W / 2, y = (s.y + H + t.y - 6) / 2;
    return `<button type="button" class="edge-add" style="left:${x - 11}px;top:${y - 11}px" data-action="quick-between" data-from="${e.from}" data-to="${e.to}" aria-label="Schritt zwischen ${esc(stepName(p.steps.find(x => x.id === e.from)))} und ${esc(stepName(p.steps.find(x => x.id === e.to)))} einfügen" data-tip="Schritt dazwischen einfügen">${icon('plus')}</button>`;
  }).join('');
  const nodes = p.steps.map(s => {
    const { x, y } = L.pos[s.id];
    const classes = ['node', 'k-' + s.kind, crit(s.id) ? 'crit' : '', s.id === S.selected ? 'selected' : ''].join(' ');
    const badges = [
      s.minutes ? `<span class="badge" data-tip="Bearbeitungszeit${s.reworkRate ? ` · ${s.reworkRate} % Nacharbeit` : ''}">${icon('clock')}${formatDuration(s.minutes, { compact: true })}</span>` : '',
      s.waitMinutes ? `<span class="badge wait" data-tip="Liegezeit vor diesem Schritt">${icon('hourglass')}${formatDuration(s.waitMinutes, { compact: true })}</span>` : '',
      s.kind === 'activity' && s.assessment.potential === 'high' ? `<span class="badge auto" data-tip="Hohes Automatisierungspotenzial">${icon('zap')}</span>` : '',
      s.kind === 'activity' && s.value === 'waste' ? `<span class="badge waste" data-tip="Als Verschwendung eingestuft">${icon('alert')}</span>` : ''
    ].join('');
    return `<div class="${classes}" style="left:${x}px;top:${y}px;width:${W}px;height:${H}px;--accent:${accentFor(s, owners)}">
      <button type="button" class="node-main" data-action="select-step" data-id="${s.id}" data-focus-key="node-${s.id}" aria-pressed="${s.id === S.selected}" aria-label="${esc(KINDS[s.kind] + ': ' + stepName(s))}">
        <span class="node-top"><span class="node-kind">${icon(KIND_ICON[s.kind])}${KINDS[s.kind]}</span>${a.critical.has(s.id) && S.showCritical ? '<span class="sr-only">Kritischer Pfad</span>' : ''}</span>
        <strong class="node-title ${s.title.trim() ? '' : 'placeholder'}">${esc(stepName(s))}</strong>
        <span class="node-bottom"><span class="node-owner">${s.owner ? icon('person') + esc(s.owner) : '<em>Verantwortung offen</em>'}</span><span class="node-badges">${badges}</span></span>
      </button>
      ${s.kind !== 'input' ? `<button type="button" class="node-add" data-action="quick-before" data-id="${s.id}" aria-label="Vorgänger zu ${esc(stepName(s))} hinzufügen" data-tip="Was muss vorher erfüllt sein?">${icon('plus')}</button>` : ''}
    </div>`;
  }).join('');
  return `<div class="stage-size" style="width:${L.width * zoom}px;height:${L.height * zoom}px"><div class="stage" style="width:${L.width}px;height:${L.height}px;transform:scale(${zoom})" data-width="${L.width}" data-height="${L.height}">
    <svg class="edges" width="${L.width}" height="${L.height}" aria-hidden="true"><defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 10 5 0 10z" class="arrow-head"/></marker></defs>${edges}</svg>
    ${edgeButtons}${nodes}${quickCard(p, L)}
  </div></div>`;
}

function quickCard(p, L) {
  const q = S.quick;
  if (!q) return '';
  let x, y, question;
  if (q.mode === 'between') {
    const s = L.pos[q.from], t = L.pos[q.to];
    if (!s || !t) return '';
    x = (s.x + t.x) / 2 + L.nodeWidth / 2 - 150; y = (s.y + L.nodeHeight + t.y) / 2 - 30;
    question = `Was passiert zwischen „${esc(stepName(p.steps.find(z => z.id === q.from)))}“ und „${esc(stepName(p.steps.find(z => z.id === q.to)))}“?`;
  } else {
    const t = L.pos[q.target];
    if (!t) return '';
    x = t.x + L.nodeWidth / 2 - 150; y = t.y - 86;
    const target = p.steps.find(z => z.id === q.target);
    question = target.kind === 'goal' && !predecessors(p, target.id).length ? 'Was muss unmittelbar vor dem Ergebnis erfüllt sein?' : `Was muss vor „${esc(stepName(target))}“ erfüllt sein?`;
  }
  return `<div class="quick-card" style="left:${Math.max(8, x)}px;top:${Math.max(4, y)}px" role="dialog" aria-label="Schritt hinzufügen">
    <label for="quick-input">${question}</label>
    <div class="quick-row"><input id="quick-input" autocomplete="off" maxlength="200" placeholder="z. B. Angebot ist freigegeben">${iconBtn('check', 'quick-submit', 'Hinzufügen', '', 'primary-icon')}${iconBtn('close', 'quick-cancel', 'Abbrechen')}</div>
    <small>${q.mode === 'before' ? '<kbd>Enter</kbd> weiter rückwärts · <kbd>Umschalt</kbd>+<kbd>Enter</kbd> paralleler Vorgänger · ' : '<kbd>Enter</kbd> einfügen · '}<kbd>Esc</kbd> schließen</small>
  </div>`;
}

/* ---------- Inspector ---------- */

const field = (label, html, hint = '') => `<label class="field"><span class="field-label">${label}</span>${html}${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
const group = (label, html, hint = '') => `<div class="field" role="group" aria-label="${esc(label)}"><span class="field-label">${label}</span>${html}${hint ? `<small class="hint">${hint}</small>` : ''}</div>`;
const bind = (s, f, kind = 'text') => `data-bind="step" data-id="${s.id}" data-field="${f}" data-kind="${kind}" id="f-${f.replace('.', '-')}"`;

function segmented(s, f, options, current) {
  return `<div class="seg wide" role="radiogroup" aria-label="${esc(f)}">${Object.entries(options).map(([v, label]) => `<button type="button" role="radio" aria-checked="${current === v}" data-action="set-step-field" data-id="${s.id}" data-field="${f}" data-value="${v}">${label}</button>`).join('')}</div>`;
}

function inspector(p, s, a) {
  const tab = S.inspectorTab;
  const tabs = [['details', 'Details'], ['time', 'Zeit & Wert'], ['resources', `Ressourcen${s.links.length ? ` <span class="count">${new Set(s.links.map(l => l.resourceId)).size}</span>` : ''}`], ['links', 'Verbindungen']];
  const index = ordered(p).findIndex(x => x.id === s.id) + 1;
  let body = '';
  if (tab === 'details') body = detailsTab(p, s);
  else if (tab === 'time') body = timeTab(p, s, a);
  else if (tab === 'resources') body = resourcesTab(p, s);
  else body = linksTab(p, s);
  return `<aside class="inspector" aria-label="Schritt bearbeiten">
    <header class="insp-head">
      <span class="insp-kind" style="--accent:var(--kind-${s.kind})">${icon(KIND_ICON[s.kind])}</span>
      <div class="insp-title"><small>Schritt ${index} von ${p.steps.length} · ${KINDS[s.kind]}${a.critical.has(s.id) ? ' · <b class="crit-text">kritischer Pfad</b>' : ''}</small><h2>${esc(stepName(s))}</h2></div>
      ${iconBtn('close', 'close-inspector', 'Panel schließen (Esc)')}
    </header>
    <nav class="insp-tabs" role="tablist" aria-label="Schrittdetails">${tabs.map(([id, label]) => `<button type="button" role="tab" id="itab-${id}" aria-selected="${tab === id}" tabindex="${tab === id ? 0 : -1}" data-action="inspector-tab" data-value="${id}">${label}</button>`).join('')}</nav>
    <div class="insp-body" data-keep-scroll="inspector" role="tabpanel" aria-labelledby="itab-${tab}">${body}</div>
    <footer class="insp-foot">
      ${s.kind !== 'input' ? btn('Vorgänger', 'quick-before', { ico: 'plus', attrs: `data-id="${s.id}"` }) : '<span></span>'}
      ${s.kind !== 'goal' ? btn('Entfernen', 'delete-step', { ico: 'trash', cls: 'ghost danger-text', attrs: `data-id="${s.id}"` }) : ''}
    </footer>
  </aside>`;
}

function ownersDatalist() {
  const owners = new Set();
  for (const p of S.workspace.processes) { if (p.owner.trim()) owners.add(p.owner.trim()); for (const s of p.steps) if (s.owner.trim()) owners.add(s.owner.trim()); }
  return `<datalist id="owners">${[...owners].sort((x, y) => x.localeCompare(y, 'de')).map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
}

function detailsTab(p, s) {
  const kinds = s.kind === 'goal' ? null : { input: KINDS.input, activity: KINDS.activity };
  const canBeInput = !predecessors(p, s.id).length;
  return `${field('Bezeichnung', `<input ${bind(s, 'title')} value="${esc(s.title)}" maxlength="200" placeholder="Was geschieht oder ist erfüllt?">`)}
    ${kinds && canBeInput ? group('Art des Schritts', segmented(s, 'kind', kinds, s.kind), s.kind === 'input' ? 'Ein Auslöser ist das Ereignis, mit dem der Prozess beginnt.' : 'Hat dieser Schritt keine Voraussetzungen mehr, ist er vermutlich der Auslöser.') : ''}
    ${field('Verantwortlich', `<input ${bind(s, 'owner')} value="${esc(s.owner)}" maxlength="200" list="owners" placeholder="Rolle, Person oder Team">${ownersDatalist()}`)}
    ${field('Beschreibung', `<textarea ${bind(s, 'description')} rows="4" maxlength="10000" placeholder="Was wird getan, und woran erkennt man, dass es erledigt ist?">${esc(s.description)}</textarea>`)}
    ${field('Notizen & offene Fragen', `<textarea ${bind(s, 'notes')} rows="3" maxlength="10000" placeholder="Sonderfälle, Probleme, Ideen">${esc(s.notes)}</textarea>`)}`;
}

function timeTab(p, s, a) {
  const dur = (f, label, hint) => field(label, `<input ${bind(s, f, 'duration')} value="${s[f] ? esc(formatDuration(s[f])) : ''}" placeholder="z. B. 2 Std." inputmode="text">`, hint);
  const share = a.leadTime ? Math.round(((s.waitMinutes || 0) + s.minutes * (1 + s.reworkRate / 100)) / a.leadTime * 100) : 0;
  return `<div class="field-grid">
      ${dur('minutes', 'Bearbeitungszeit', 'Aktive Arbeitszeit pro Durchlauf')}
      ${dur('waitMinutes', 'Liegezeit davor', 'Warten, bevor der Schritt beginnt')}
    </div>
    ${field('Nacharbeitsquote', `<div class="input-suffix"><input type="number" ${bind(s, 'reworkRate', 'number')} value="${s.reworkRate || ''}" min="0" max="100" step="1" placeholder="0"><span>%</span></div>`, 'Anteil der Fälle, die erneut bearbeitet werden müssen')}
    ${a.critical.has(s.id) && share ? `<p class="note crit-note">${icon('route')}Liegt auf dem kritischen Pfad und bestimmt ${share} % der Durchlaufzeit.</p>` : ''}
    ${s.kind === 'activity' ? `<div class="section-title">Wertbeitrag <span data-tip="Lean-Einstufung: Wertschöpfend = der Kunde würde dafür zahlen. Unterstützend = notwendig, aber ohne direkten Kundennutzen. Verschwendung = kann entfallen.">${icon('info')}</span></div>
    ${segmented(s, 'value', { value: 'Wertschöpfend', support: 'Unterstützend', waste: 'Verschwendung' }, s.value)}
    <div class="section-title">Automatisierungspotenzial</div>
    ${segmented(s, 'assessment.potential', { low: 'Gering', medium: 'Mittel', high: 'Hoch' }, s.assessment.potential)}
    ${field('Arbeitscharakter', `<select ${bind(s, 'assessment.character', 'select')}>${Object.entries(CHARACTERS).map(([k, v]) => `<option value="${k}" ${s.assessment.character === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}
    ${field('Begründung & menschliche Kontrolle', `<textarea ${bind(s, 'assessment.reason')} rows="3" maxlength="10000" placeholder="Was lässt sich vereinfachen? Wo bleibt eine menschliche Entscheidung nötig?">${esc(s.assessment.reason)}</textarea>`)}` : `<p class="note">${icon('info')}${s.kind === 'goal' ? 'Das Ergebnis beschreibt den Zielzustand. Zeiten erfasst du bei den Schritten davor.' : 'Ein Auslöser ist ein Ereignis. Wertbeitrag und Potenzial bewertest du bei den Aktivitäten.'}</p>`}`;
}

function resourcesTab(p, s) {
  const rm = resourceMap();
  const ids = [...new Set(s.links.map(l => l.resourceId))];
  const kindIcon = k => k === 'software' ? 'software' : k === 'data' ? 'database' : 'person';
  const q = S.pickerQuery.trim().toLocaleLowerCase('de');
  const matches = q ? S.workspace.resources.filter(r => !ids.includes(r.id) && (r.name + ' ' + r.owner).toLocaleLowerCase('de').includes(q)).slice(0, 8) : [];
  const exact = S.workspace.resources.some(r => r.name.trim().toLocaleLowerCase('de') === q);
  const suggestions = !q ? S.workspace.resources.filter(r => !ids.includes(r.id) && p.steps.some(x => x.links.some(l => l.resourceId === r.id))).slice(0, 6) : [];
  const row = r => `<button type="button" class="pick-row" data-action="link-resource" data-id="${r.id}">${icon(kindIcon(r.kind))}<span><strong>${esc(r.name)}</strong><small>${esc(RESOURCE_KINDS[r.kind])}</small></span>${icon('plus')}</button>`;
  return `<p class="muted small">Welche Daten gehen ein, was entsteht, welche Systeme und Rollen werden genutzt?</p>
    <div class="linked-list">${ids.map(id => {
      const r = rm.get(id);
      return `<div class="linked-row"><span class="linked-icon">${icon(kindIcon(r.kind))}</span><button type="button" class="linked-name" data-action="edit-resource" data-id="${r.id}" data-tip="Eintrag bearbeiten"><strong>${esc(r.name)}</strong><small>${esc(RESOURCE_KINDS[r.kind])}</small></button>
        <select aria-label="Verwendung von ${esc(r.name)}" data-action-change="link-direction" data-id="${r.id}" data-step="${s.id}" id="dir-${r.id}">${Object.entries(DIRECTIONS).map(([k, v]) => `<option value="${k}" ${linkDirection(s.links, r.id) === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${iconBtn('close', 'unlink-resource', `${r.name} entfernen`, `data-id="${r.id}"`)}</div>`;
    }).join('') || `<div class="empty-mini">${icon('box')}<span>Noch nichts zugeordnet.</span></div>`}</div>
    <div class="picker">
      <div class="picker-head"><span class="field-label">Hinzufügen als</span><div class="seg" role="radiogroup" aria-label="Verwendung">${Object.entries(DIRECTIONS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${S.pickerDirection === k}" data-action="picker-direction" data-value="${k}">${v}</button>`).join('')}</div></div>
      <div class="search-input">${icon('search')}<input id="picker-search" value="${esc(S.pickerQuery)}" placeholder="Suchen oder neu anlegen …" autocomplete="off" aria-label="Ressourcen suchen oder neu anlegen"></div>
      <div class="pick-list">${matches.map(row).join('')}${q && !exact ? `<div class="pick-create"><span>„${esc(S.pickerQuery.trim())}“ neu anlegen als</span>${Object.entries(RESOURCE_KINDS).map(([k, v]) => `<button type="button" class="chip-btn" data-action="create-resource" data-kind="${k}">${icon(kindIcon(k))}${v.split(' / ')[0]}</button>`).join('')}</div>` : ''}${!q && suggestions.length ? `<small class="muted">In diesem Prozess verwendet:</small>${suggestions.map(row).join('')}` : ''}</div>
    </div>`;
}

function linksTab(p, s) {
  const before = predecessors(p, s.id), after = successors(p, s.id), sources = connectableSources(p, s.id).filter(x => x.kind !== 'goal');
  const item = (x, removable) => `<div class="linked-row"><button type="button" class="linked-name" data-action="select-step" data-id="${x.id}"><span class="dot" style="background:var(--kind-${x.kind})"></span><strong>${esc(stepName(x))}</strong></button>${removable ? iconBtn('close', 'unlink-step', 'Verbindung lösen', `data-from="${x.id}" data-to="${s.id}"`) : ''}</div>`;
  return `${s.kind !== 'input' ? `<div class="section-title">Notwendige Vorgänger <span data-tip="Alle Vorgänger müssen gemeinsam erfüllt sein (UND).">${icon('info')}</span></div>
    <div class="linked-list">${before.map(x => item(x, true)).join('') || '<p class="muted small">Noch keine Vorgänger.</p>'}</div>
    ${sources.length ? `<label class="field"><span class="field-label">Bestehenden Schritt als Vorgänger verbinden</span><select data-action-change="link-step" data-id="${s.id}" id="link-step-select"><option value="">Schritt auswählen …</option>${sources.map(x => `<option value="${x.id}">${esc(stepName(x))}</option>`).join('')}</select></label>` : ''}
    ${btn('Neuen Vorgänger anlegen', 'quick-before', { ico: 'plus', attrs: `data-id="${s.id}"`, cls: 'secondary full' })}` : ''}
    ${s.kind !== 'goal' ? `<div class="section-title">Nachfolger</div><div class="linked-list">${after.map(x => item(x, false)).join('')}</div>` : ''}`;
}

/* ---------- Canvas helpers ---------- */

export function fitZoom(p) {
  const canvas = $('#canvas');
  if (!canvas) return 1;
  const L = canvasLayout(p);
  return Math.max(0.4, Math.min(1, (canvas.clientWidth - 24) / L.width, Math.max(0.8, (canvas.clientHeight - 24) / L.height)));
}
export function afterFlowRender(p, { center } = {}) {
  const canvas = $('#canvas');
  if (!canvas) return;
  if (S.zoom === null) {
    S.zoom = fitZoom(p);
    const stage = canvas.querySelector('.stage'), size = canvas.querySelector('.stage-size');
    stage.style.transform = `scale(${S.zoom})`;
    size.style.width = stage.dataset.width * S.zoom + 'px';
    size.style.height = stage.dataset.height * S.zoom + 'px';
    const label = document.querySelector('.zoom-label'); if (label) label.textContent = Math.round(S.zoom * 100) + ' %';
    canvas.scrollTop = canvas.scrollHeight;
    canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
  }
  if (center) scrollToStep(center);
  const quick = canvas.querySelector('.quick-card');
  if (quick) ensureVisible(canvas, quick);
}
function ensureVisible(canvas, el) {
  const c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (r.top < c.top + 8) canvas.scrollTop -= c.top + 8 - r.top;
  else if (r.bottom > c.bottom - 8) canvas.scrollTop += r.bottom - c.bottom + 8;
  if (r.left < c.left + 8) canvas.scrollLeft -= c.left + 8 - r.left;
  else if (r.right > c.right - 8) canvas.scrollLeft += r.right - c.right + 8;
}
export function scrollToStep(id) {
  const canvas = $('#canvas'), node = canvas?.querySelector(`[data-id="${id}"].node-main`)?.parentElement;
  if (node) ensureVisible(canvas, node);
}
export function setZoom(p, value) {
  S.zoom = Math.max(0.3, Math.min(1.6, value));
  render();
}

/* ---------- Actions ---------- */

const proc = () => S.workspace.processes.find(p => p.id === S.route.id);

on('select-step', el => {
  const id = el.dataset.id;
  if (S.selected === id && !S.quick) return;
  S.selected = id; S.quick = null; S.pickerQuery = '';
  if (S.route.tab !== 'flow') { navigate({ ...S.route, tab: 'flow' }); }
  render();
  requestAnimationFrame(() => scrollToStep(id));
});
on('close-inspector', () => { S.selected = null; render(); });
on('inspector-tab', el => { S.inspectorTab = el.dataset.value; render(); $('#itab-' + el.dataset.value)?.focus(); });
on('color-by', el => { S.colorBy = el.dataset.value; render(); });
on('quick-before', el => { S.quick = { mode: 'before', target: el.dataset.id }; if (S.route.tab !== 'flow') navigate({ ...S.route, tab: 'flow' }); render(); focusQuick(); });
on('quick-between', el => { S.quick = { mode: 'between', from: el.dataset.from, to: el.dataset.to }; render(); focusQuick(); });
on('quick-cancel', () => { S.quick = null; render(); });
on('quick-submit', () => submitQuick(false));
on('zoom-in', () => setZoom(proc(), (S.zoom || 1) + 0.1));
on('zoom-out', () => setZoom(proc(), (S.zoom || 1) - 0.1));
on('zoom-reset', () => setZoom(proc(), 1));
on('zoom-fit', () => { S.zoom = null; render(); });

function focusQuick() { const i = $('#quick-input'); if (i) { i.focus({ preventScroll: true }); afterFlowRender(proc()); } }

export function submitQuick(parallel) {
  const input = $('#quick-input'), q = S.quick, p = proc();
  if (!input || !q || !p) return;
  const title = input.value.trim();
  if (!title) { input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
  const res = mutateProcess(p.id, x => q.mode === 'between' ? insertBetween(x, q.from, q.to, title) : addPredecessor(x, q.target, title), { label: 'Schritt hinzugefügt', rerender: false });
  if (!res.ok) return;
  const created = res.value;
  if (q.mode === 'between') S.quick = null;
  else S.quick = parallel ? { mode: 'before', target: q.target } : { mode: 'before', target: created.id };
  S.selected = S.quick ? S.selected : created.id;
  render();
  const i = $('#quick-input');
  if (i) { i.value = ''; i.focus({ preventScroll: true }); afterFlowRender(proc()); }
  else afterFlowRender(proc(), { center: created.id });
}

on('set-step-field', el => setStepField(el.dataset.id, el.dataset.field, el.dataset.value));
export function setStepField(id, path, value, { key } = {}) {
  const p = proc();
  return mutateProcess(p.id, x => {
    const s = x.steps.find(z => z.id === id);
    if (!s) throw new Error('Schritt nicht gefunden.');
    if (path.startsWith('assessment.')) s.assessment[path.slice(11)] = value;
    else s[path] = value;
  }, { label: 'Schritt bearbeitet', key });
}

on('delete-step', el => deleteStep(el.dataset.id));
export function deleteStep(id) {
  const p = proc(), s = p.steps.find(x => x.id === id);
  if (!s || s.kind === 'goal') return;
  const res = mutateProcess(p.id, x => removeStep(x, id), { label: `„${stepName(s)}“ entfernt`, rerender: false });
  if (!res.ok) return;
  if (S.selected === id) S.selected = null;
  S.quick = null;
  render();
  toast(`„${stepName(s)}“ entfernt. Vorgänger und Nachfolger wurden direkt verbunden.`, { action: undo });
}

on('link-resource', el => {
  const p = proc();
  mutateProcess(p.id, x => { const s = x.steps.find(z => z.id === S.selected); s.links = setLinkDirection(s.links, el.dataset.id, S.pickerDirection); }, { label: 'Ressource zugeordnet' });
  S.pickerQuery = ''; render(); $('#picker-search')?.focus();
});
on('create-resource', el => {
  const p = proc(), name = S.pickerQuery.trim().slice(0, 200);
  if (!name) return;
  const id = uid();
  mutateProcess(p.id, (x, w) => {
    w.resources.push({ id, name, kind: el.dataset.kind, owner: '', description: '' });
    const s = x.steps.find(z => z.id === S.selected);
    s.links = setLinkDirection(s.links, id, S.pickerDirection);
  }, { label: `„${name}“ angelegt`, rerender: false });
  S.pickerQuery = ''; render(); $('#picker-search')?.focus();
});
on('unlink-resource', el => {
  const p = proc();
  mutateProcess(p.id, x => { const s = x.steps.find(z => z.id === S.selected); s.links = s.links.filter(l => l.resourceId !== el.dataset.id); }, { label: 'Zuordnung entfernt' });
});
on('picker-direction', el => { S.pickerDirection = el.dataset.value; render(); });
on('unlink-step', el => {
  const p = proc();
  mutateProcess(p.id, x => { x.edges = x.edges.filter(e => !(e.from === el.dataset.from && e.to === el.dataset.to)); }, { label: 'Verbindung gelöst' });
});

export function onFlowChange(el) {
  const p = proc();
  if (el.dataset.actionChange === 'link-direction') {
    mutateProcess(p.id, x => { const s = x.steps.find(z => z.id === el.dataset.step); s.links = setLinkDirection(s.links, el.dataset.id, el.value); }, { label: 'Verwendung geändert' });
    return true;
  }
  if (el.dataset.actionChange === 'link-step' && el.value) {
    mutateProcess(p.id, x => { x.edges.push({ from: el.value, to: el.dataset.id }); }, { label: 'Vorgänger verbunden' });
    return true;
  }
  if (el.id === 'toggle-critical') { S.showCritical = el.checked; render(); return true; }
  return false;
}

/** Keyboard navigation between nodes: arrows follow the process structure. */
export function nodeKeydown(e) {
  const btnEl = e.target.closest('.node-main');
  if (!btnEl) return false;
  const p = proc(), id = btnEl.dataset.id, L = canvasLayout(p);
  let target = null;
  if (e.key === 'ArrowUp') target = predecessors(p, id)[0];
  else if (e.key === 'ArrowDown') target = successors(p, id)[0];
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const row = L.rows[L.pos[id].row], i = row.findIndex(s => s.id === id);
    target = row[i + (e.key === 'ArrowLeft' ? -1 : 1)];
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && p.steps.find(s => s.id === id).kind !== 'goal') { e.preventDefault(); deleteStep(id); return true; }
  else if (e.key === '+' || e.key.toLowerCase() === 'n') { e.preventDefault(); if (p.steps.find(s => s.id === id).kind !== 'input') { S.quick = { mode: 'before', target: id }; render(); focusQuick(); } return true; }
  else return false;
  e.preventDefault();
  if (target) { const el = document.querySelector(`.node-main[data-id="${target.id}"]`); el?.focus(); scrollToStep(target.id); }
  return true;
}

export { goalOf, VALUE_CLASSES };
