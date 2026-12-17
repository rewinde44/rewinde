// Step editor: a large dialog with predecessors (left), details (centre) and successors (right).
import { S, on, mutateProcess, render, resourceMap, currentProcess } from './core.js';
import { predecessors, successors, KINDS, CHARACTERS, RESOURCE_KINDS, DIRECTIONS, linkDirection, setLinkDirection, addPredecessor, connectableSources, uid, ordered } from './domain.js';
import { analyze, formatDuration } from './analysis.js';
import { esc, icon, btn, iconBtn, $ } from './ui.js';
import { stepName, KIND_ICON, placeBefore, deleteStep, scrollToStep } from './view-process.js';

const field = (label, html, hint = '') => `<label class="field"><span class="field-label">${label}</span>${html}${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
const group = (label, html, hint = '') => `<div class="field" role="group" aria-label="${esc(label)}"><span class="field-label">${label}</span>${html}${hint ? `<small class="hint">${hint}</small>` : ''}</div>`;
const bind = (s, f, kind = 'text') => `data-bind="step" data-id="${s.id}" data-field="${f}" data-kind="${kind}" id="f-${f.replace('.', '-')}"`;
const kindIcon = k => k === 'software' ? 'software' : k === 'data' ? 'database' : 'person';

function segmented(s, f, options, current, label) {
  return `<div class="seg wide" role="radiogroup" aria-label="${esc(label)}">${Object.entries(options).map(([v, text]) => `<button type="button" role="radio" aria-checked="${current === v}" data-action="set-step-field" data-id="${s.id}" data-field="${f}" data-value="${v}">${text}</button>`).join('')}</div>`;
}

export function stepEditor() {
  const p = currentProcess(), s = p?.steps.find(x => x.id === S.editing);
  if (!s) return '';
  const a = analyze(p, S.workspace.resources);
  const order = ordered(p), index = order.findIndex(x => x.id === s.id);
  const prev = order[index - 1], next = order[index + 1];
  const tab = S.editTab;
  const linked = new Set(s.links.map(l => l.resourceId)).size;
  const tabs = [['details', 'Allgemein', 'edit'], ['time', 'Zeit & Bewertung', 'clock'], ['resources', `Systeme & Daten${linked ? ` <span class="count">${linked}</span>` : ''}`, 'box']];
  const body = tab === 'time' ? timeTab(p, s, a) : tab === 'resources' ? resourcesTab(p, s) : detailsTab(p, s);
  return `<div class="editor-backdrop" data-action="close-editor"></div>
  <section id="editor" class="editor" role="dialog" aria-modal="true" aria-labelledby="editor-heading" tabindex="-1" style="--nc:var(--kind-${s.kind})">
    <header class="editor-head">
      <span class="editor-kind">${icon(KIND_ICON[s.kind])}</span>
      <div class="editor-title">
        <small id="editor-heading">${KINDS[s.kind]} · Schritt ${index + 1} von ${order.length}${a.critical.has(s.id) ? ' · <b class="crit-text">kritischer Pfad</b>' : ''}</small>
        <input ${bind(s, 'title')} class="title-input" value="${esc(s.title)}" maxlength="200" placeholder="Was geschieht oder ist erfüllt?" aria-label="Bezeichnung des Schritts">
      </div>
      <div class="editor-nav">
        ${iconBtn('left', 'open-editor', prev ? `Vorheriger Schritt: ${stepName(prev)}` : 'Kein vorheriger Schritt', prev ? `data-id="${prev.id}"` : 'disabled')}
        ${iconBtn('right', 'open-editor', next ? `Nächster Schritt: ${stepName(next)}` : 'Kein nächster Schritt', next ? `data-id="${next.id}"` : 'disabled')}
        <span class="sep"></span>
        ${iconBtn('close', 'close-editor', 'Schließen (Esc)')}
      </div>
    </header>
    <div class="editor-body">
      ${beforePanel(p, s)}
      <div class="editor-main">
        <nav class="editor-tabs" role="tablist" aria-label="Schrittdetails">${tabs.map(([id, label, ico]) => `<button type="button" role="tab" id="etab-${id}" aria-selected="${tab === id}" tabindex="${tab === id ? 0 : -1}" data-action="editor-tab" data-value="${id}">${icon(ico)}${label}</button>`).join('')}</nav>
        <div class="editor-content" data-keep-scroll="editor" role="tabpanel" aria-labelledby="etab-${tab}">${body}</div>
      </div>
      ${afterPanel(p, s)}
    </div>
    <footer class="editor-foot">
      ${s.kind !== 'goal' ? btn('Schritt entfernen', 'delete-step', { ico: 'trash', cls: 'ghost danger-text', attrs: `data-id="${s.id}"` }) : '<span></span>'}
      <span class="muted small hide-sm">${icon('check')}Änderungen werden automatisch gespeichert</span>
      ${btn('Fertig', 'close-editor', { cls: 'primary' })}
    </footer>
  </section>`;
}

/* ---------- Side panels ---------- */

const resourceChips = (s, direction) => {
  const rm = resourceMap();
  const list = s.links.filter(l => l.direction === direction).map(l => rm.get(l.resourceId)).filter(Boolean);
  return list.length ? `<div class="chip-list">${list.map(r => `<span class="chip">${icon(kindIcon(r.kind))}${esc(r.name)}</span>`).join('')}</div>` : '';
};
const stepCard = (x, removable, target) => `<div class="step-card" style="--nc:var(--kind-${x.kind})">
    <button type="button" class="step-card-main" data-action="open-editor" data-id="${x.id}" data-tip="Diesen Schritt öffnen"><span class="step-card-icon">${icon(KIND_ICON[x.kind])}</span><span><strong>${esc(stepName(x))}</strong>${x.owner ? `<small>${esc(x.owner)}</small>` : ''}</span></button>
    ${removable ? iconBtn('close', 'unlink-step', 'Verbindung lösen', `data-from="${x.id}" data-to="${target}"`) : ''}
  </div>`;

function beforePanel(p, s) {
  const before = predecessors(p, s.id);
  const sources = connectableSources(p, s.id);
  if (s.kind === 'input') return `<aside class="editor-side before" aria-label="Vorher">
      <h3>${icon('left')}Vorher</h3>
      <p class="side-note">${icon('play')}Mit diesem Auslöser beginnt der Prozess. Er hat keine Vorgänger.</p>
      ${resourceChips(s, 'input') ? `<h4>Eingehende Daten</h4>${resourceChips(s, 'input')}` : ''}
    </aside>`;
  return `<aside class="editor-side before" aria-label="Vorher">
    <h3>${icon('left')}Vorher <span class="muted">muss erfüllt sein</span></h3>
    ${before.length > 1 ? '<p class="side-note small">Alle Vorgänger müssen gemeinsam erfüllt sein (UND).</p>' : ''}
    <div class="step-cards">${before.map(x => stepCard(x, true, s.id)).join('') || '<p class="side-empty">Noch keine Vorgänger. Was muss erfüllt sein, damit dieser Schritt beginnen kann?</p>'}</div>
    <div class="side-add">
      <input id="editor-add-before" maxlength="200" autocomplete="off" placeholder="Neuer Vorgänger …" aria-label="Neuen Vorgänger anlegen">
      ${iconBtn('plus', 'editor-add-before', 'Vorgänger anlegen (Enter)', '', 'primary-icon')}
    </div>
    ${sources.length ? `<select id="editor-link-step" aria-label="Bestehenden Schritt als Vorgänger verbinden"><option value="">Bestehenden Schritt verbinden …</option>${sources.map(x => `<option value="${x.id}">${esc(stepName(x))}</option>`).join('')}</select>` : ''}
    ${resourceChips(s, 'input') ? `<h4>Eingehende Daten</h4>${resourceChips(s, 'input')}` : ''}
  </aside>`;
}

function afterPanel(p, s) {
  const after = successors(p, s.id);
  return `<aside class="editor-side after" aria-label="Danach">
    <h3>Danach${icon('right')}</h3>
    ${s.kind === 'goal' ? `<p class="side-note">${icon('flag')}Das ist das Ergebnis des Prozesses. Alle Schritte führen hierhin.</p>` : `<div class="step-cards">${after.map(x => stepCard(x, after.length > 1, '')).join('')}</div>`}
    ${resourceChips(s, 'output') ? `<h4>Erzeugt</h4>${resourceChips(s, 'output')}` : ''}
    ${resourceChips(s, 'uses') ? `<h4>Nutzt</h4>${resourceChips(s, 'uses')}` : ''}
  </aside>`;
}

/* ---------- Tabs ---------- */

function ownersDatalist() {
  const owners = new Set();
  for (const p of S.workspace.processes) { if (p.owner.trim()) owners.add(p.owner.trim()); for (const s of p.steps) if (s.owner.trim()) owners.add(s.owner.trim()); }
  return `<datalist id="owners">${[...owners].sort((x, y) => x.localeCompare(y, 'de')).map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
}

function detailsTab(p, s) {
  const canBeInput = s.kind !== 'goal' && !predecessors(p, s.id).length;
  return `<div class="form-grid">
    ${field('Verantwortlich', `<input ${bind(s, 'owner')} value="${esc(s.owner)}" maxlength="200" list="owners" placeholder="Rolle, Person oder Team">${ownersDatalist()}`)}
    ${canBeInput ? group('Art des Schritts', segmented(s, 'kind', { input: KINDS.input, activity: KINDS.activity }, s.kind, 'Art des Schritts'), s.kind === 'input' ? 'Ein Auslöser ist das Ereignis, mit dem der Prozess beginnt.' : 'Hat dieser Schritt keine Voraussetzungen mehr, ist er vermutlich der Auslöser.') : '<div></div>'}
  </div>
  ${field('Beschreibung', `<textarea ${bind(s, 'description')} rows="6" maxlength="10000" placeholder="Was wird getan, und woran erkennt man, dass es erledigt ist?">${esc(s.description)}</textarea>`)}
  ${field('Notizen & offene Fragen', `<textarea ${bind(s, 'notes')} rows="4" maxlength="10000" placeholder="Sonderfälle, Probleme, Ideen">${esc(s.notes)}</textarea>`)}`;
}

function timeTab(p, s, a) {
  const dur = (f, label, hint) => field(label, `<input ${bind(s, f, 'duration')} value="${s[f] ? esc(formatDuration(s[f])) : ''}" placeholder="z. B. 2 Std." inputmode="text">`, hint);
  const share = a.leadTime ? Math.round(((s.waitMinutes || 0) + s.minutes * (1 + s.reworkRate / 100)) / a.leadTime * 100) : 0;
  return `<div class="form-grid three">
      ${dur('minutes', 'Bearbeitungszeit', 'Aktive Arbeitszeit pro Durchlauf')}
      ${dur('waitMinutes', 'Liegezeit davor', 'Warten, bevor der Schritt beginnt')}
      ${field('Nacharbeitsquote', `<div class="input-suffix"><input type="number" ${bind(s, 'reworkRate', 'number')} value="${s.reworkRate || ''}" min="0" max="100" step="1" placeholder="0"><span>%</span></div>`, 'Anteil der Fälle mit erneuter Bearbeitung')}
    </div>
    ${a.critical.has(s.id) && share ? `<p class="note crit-note">${icon('route')}Liegt auf dem kritischen Pfad und bestimmt ${share} % der Durchlaufzeit.</p>` : ''}
    ${s.kind === 'activity' ? `<div class="form-grid">
      <div>${group(`Wertbeitrag <span data-tip="Lean-Einstufung: Wertschöpfend = der Kunde würde dafür zahlen. Unterstützend = notwendig, aber ohne direkten Kundennutzen. Verschwendung = kann entfallen.">${icon('info')}</span>`, segmented(s, 'value', { value: 'Wertschöpfend', support: 'Unterstützend', waste: 'Verschwendung' }, s.value, 'Wertbeitrag'))}</div>
      <div>${group('Automatisierungspotenzial', segmented(s, 'assessment.potential', { low: 'Gering', medium: 'Mittel', high: 'Hoch' }, s.assessment.potential, 'Automatisierungspotenzial'))}</div>
    </div>
    ${field('Arbeitscharakter', `<select ${bind(s, 'assessment.character', 'select')}>${Object.entries(CHARACTERS).map(([k, v]) => `<option value="${k}" ${s.assessment.character === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}
    ${field('Begründung & menschliche Kontrolle', `<textarea ${bind(s, 'assessment.reason')} rows="3" maxlength="10000" placeholder="Was lässt sich vereinfachen? Wo bleibt eine menschliche Entscheidung nötig?">${esc(s.assessment.reason)}</textarea>`)}` : `<p class="note">${icon('info')}${s.kind === 'goal' ? 'Das Ergebnis beschreibt den Zielzustand. Wertbeitrag und Potenzial bewertest du bei den Aktivitäten.' : 'Ein Auslöser ist ein Ereignis. Wertbeitrag und Potenzial bewertest du bei den Aktivitäten.'}</p>`}`;
}

function resourcesTab(p, s) {
  const rm = resourceMap();
  const ids = [...new Set(s.links.map(l => l.resourceId))];
  const q = S.pickerQuery.trim().toLocaleLowerCase('de');
  const matches = q ? S.workspace.resources.filter(r => !ids.includes(r.id) && (r.name + ' ' + r.owner).toLocaleLowerCase('de').includes(q)).slice(0, 8) : [];
  const exact = S.workspace.resources.some(r => r.name.trim().toLocaleLowerCase('de') === q);
  const suggestions = !q ? S.workspace.resources.filter(r => !ids.includes(r.id) && p.steps.some(x => x.links.some(l => l.resourceId === r.id))).slice(0, 6) : [];
  const row = r => `<button type="button" class="pick-row" data-action="link-resource" data-id="${r.id}">${icon(kindIcon(r.kind))}<span><strong>${esc(r.name)}</strong><small>${esc(RESOURCE_KINDS[r.kind])}</small></span>${icon('plus')}</button>`;
  return `<div class="form-grid res-grid">
    <div>
      <div class="section-title">Zugeordnet</div>
      <div class="linked-list">${ids.map(id => {
        const r = rm.get(id);
        return `<div class="linked-row"><span class="linked-icon">${icon(kindIcon(r.kind))}</span><button type="button" class="linked-name" data-action="edit-resource" data-id="${r.id}" data-tip="Eintrag bearbeiten"><strong>${esc(r.name)}</strong><small>${esc(RESOURCE_KINDS[r.kind])}</small></button>
          <select aria-label="Verwendung von ${esc(r.name)}" data-action-change="link-direction" data-id="${r.id}" data-step="${s.id}" id="dir-${r.id}">${Object.entries(DIRECTIONS).map(([k, v]) => `<option value="${k}" ${linkDirection(s.links, r.id) === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          ${iconBtn('close', 'unlink-resource', `${r.name} entfernen`, `data-id="${r.id}"`)}</div>`;
      }).join('') || `<div class="empty-mini">${icon('box')}<span>Welche Daten gehen ein, was entsteht, welche Systeme werden genutzt?</span></div>`}</div>
    </div>
    <div class="picker">
      <div class="picker-head"><span class="field-label">Hinzufügen als</span><div class="seg" role="radiogroup" aria-label="Verwendung">${Object.entries(DIRECTIONS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${S.pickerDirection === k}" data-action="picker-direction" data-value="${k}">${v}</button>`).join('')}</div></div>
      <div class="search-input">${icon('search')}<input id="picker-search" value="${esc(S.pickerQuery)}" placeholder="Suchen oder neu anlegen …" autocomplete="off" aria-label="Systeme und Daten suchen oder neu anlegen"></div>
      <div class="pick-list">${matches.map(row).join('')}${q && !exact ? `<div class="pick-create"><span>„${esc(S.pickerQuery.trim())}“ neu anlegen als</span>${Object.entries(RESOURCE_KINDS).map(([k, v]) => `<button type="button" class="chip-btn" data-action="create-resource" data-kind="${k}">${icon(kindIcon(k))}${v.split(' / ')[0]}</button>`).join('')}</div>` : ''}${!q && suggestions.length ? `<small class="muted">In diesem Prozess verwendet:</small>${suggestions.map(row).join('')}` : ''}</div>
    </div>
  </div>`;
}

/* ---------- Actions ---------- */

const proc = () => currentProcess();
const editing = x => x.steps.find(z => z.id === S.editing);

export function closeEditor() {
  if (!S.editing) return;
  const id = S.editing;
  document.activeElement?.blur?.(); // commit a pending field
  S.editing = null; S.pickerQuery = '';
  render();
  const node = document.querySelector(`.node-main[data-id="${id}"]`);
  if (node) { node.focus({ preventScroll: true }); scrollToStep(id); }
}
on('close-editor', closeEditor);
on('editor-tab', el => { S.editTab = el.dataset.value; render(); $('#etab-' + el.dataset.value)?.focus(); });

export function addBeforeFromEditor() {
  const input = $('#editor-add-before'), p = proc();
  const title = input?.value.trim();
  if (!title) { input?.focus(); return; }
  const res = mutateProcess(p.id, x => { const n = addPredecessor(x, S.editing, title); placeBefore(x, n, S.editing); return n; }, { label: 'Vorgänger hinzugefügt', rerender: false });
  if (!res.ok) return;
  render();
  const i = $('#editor-add-before'); if (i) { i.value = ''; i.focus(); }
}
on('editor-add-before', addBeforeFromEditor);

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

on('link-resource', el => {
  mutateProcess(proc().id, x => { const s = editing(x); s.links = setLinkDirection(s.links, el.dataset.id, S.pickerDirection); }, { label: 'Zuordnung hinzugefügt' });
  S.pickerQuery = ''; render(); $('#picker-search')?.focus();
});
on('create-resource', el => {
  const name = S.pickerQuery.trim().slice(0, 200);
  if (!name) return;
  const id = uid();
  mutateProcess(proc().id, (x, w) => {
    w.resources.push({ id, name, kind: el.dataset.kind, owner: '', description: '' });
    const s = editing(x);
    s.links = setLinkDirection(s.links, id, S.pickerDirection);
  }, { label: `„${name}“ angelegt`, rerender: false });
  S.pickerQuery = ''; render(); $('#picker-search')?.focus();
});
on('unlink-resource', el => {
  mutateProcess(proc().id, x => { const s = editing(x); s.links = s.links.filter(l => l.resourceId !== el.dataset.id); }, { label: 'Zuordnung entfernt' });
});
on('picker-direction', el => { S.pickerDirection = el.dataset.value; render(); });
on('unlink-step', el => {
  mutateProcess(proc().id, x => { x.edges = x.edges.filter(e => !(e.from === el.dataset.from && e.to === (el.dataset.to || S.editing))); }, { label: 'Verbindung gelöst' });
});

export function onEditorChange(el) {
  if (el.dataset.actionChange === 'link-direction') {
    mutateProcess(proc().id, x => { const s = x.steps.find(z => z.id === el.dataset.step); s.links = setLinkDirection(s.links, el.dataset.id, el.value); }, { label: 'Verwendung geändert' });
    return true;
  }
  if (el.id === 'editor-link-step' && el.value) {
    mutateProcess(proc().id, x => { x.edges.push({ from: el.value, to: S.editing }); }, { label: 'Vorgänger verbunden' });
    return true;
  }
  return false;
}

/** Keep keyboard focus inside the dialog. */
export function trapFocus(e) {
  const dlg = $('#editor');
  if (!dlg || e.key !== 'Tab') return false;
  const items = [...dlg.querySelectorAll('button:not([disabled]), input, select, textarea, [tabindex="0"]')].filter(x => x.offsetParent !== null);
  if (!items.length) return false;
  const first = items[0], last = items.at(-1);
  if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) { e.preventDefault(); last.focus(); return true; }
  if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); return true; }
  if (!dlg.contains(document.activeElement)) { e.preventDefault(); first.focus(); return true; }
  return false;
}

export { deleteStep };
