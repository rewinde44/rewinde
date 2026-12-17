// Step editor: a large dialog with predecessors (left), details (centre) and successors (right).
import { S, on, mutateProcess, render, resourceMap, currentProcess, dispatch } from './core.js';
import { predecessors, successors, KINDS, CHARACTERS, RESOURCE_KINDS, LINKABLE_KINDS, addPredecessor, connectableSources, ordered, roleNames, ensureRole, nameKey, addLink, findOrCreateResource, canonicalRole } from './domain.js';
import { registerCombo, openCombo } from './combo.js';
import { analyze, formatDuration } from './analysis.js';
import { esc, icon, btn, iconBtn, toast, RESOURCE_ICON, $ } from './ui.js';
import { stepName, KIND_ICON, placeBefore, deleteStep, scrollToStep } from './view-process.js';

const field = (label, html, hint = '') => `<label class="field"><span class="field-label">${label}</span>${html}${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
const group = (label, html, hint = '') => `<div class="field" role="group" aria-label="${esc(label)}"><span class="field-label">${label}</span>${html}${hint ? `<small class="hint">${hint}</small>` : ''}</div>`;
const bind = (s, f, kind = 'text') => `data-bind="step" data-id="${s.id}" data-field="${f}" data-kind="${kind}" id="f-${f.replace('.', '-')}"`;
const kindIcon = k => RESOURCE_ICON[k] || 'box';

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

const QUICK_ROLES = 3;
/** One-click choice of the roles used most in this process; the full list stays in the input's suggestions. */
function ownerChips(p, s) {
  const counts = new Map();
  for (const x of p.steps) { const k = nameKey(x.owner); if (k && k !== nameKey(s.owner)) counts.set(k, { name: x.owner.trim(), n: (counts.get(k)?.n || 0) + 1 }); }
  const top = [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'de')).slice(0, QUICK_ROLES);
  const total = roleNames(S.workspace).filter(n => nameKey(n) !== nameKey(s.owner)).length;
  if (!top.length && !total) return '';
  return `<div class="quick-chips owner-chips">${top.length ? '<small class="muted">Häufig im Prozess:</small>' : ''}${top.map(r => `<button type="button" class="chip-btn" data-action="set-step-field" data-id="${s.id}" data-field="owner" data-value="${esc(r.name)}" data-tip="${esc(r.name)}">${icon('users')}<span>${esc(r.name)}</span></button>`).join('')}${total > top.length ? `<button type="button" class="link-btn small" data-action="owner-pick">Alle Rollen (${total})</button>` : ''}</div>`;
}

function detailsTab(p, s) {
  const canBeInput = s.kind !== 'goal' && !predecessors(p, s.id).length;
  return `<div class="field owner-field">
      <label class="field-label" for="f-owner">Verantwortlich</label>
      <input ${bind(s, 'owner', 'text-change')} value="${esc(s.owner)}" maxlength="200" data-combo="role" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off" placeholder="Rolle oder Team suchen oder neu eingeben">
      ${ownerChips(p, s)}
      <small class="hint">Neue Rollen landen automatisch im Verzeichnis „Systeme & Daten“.</small>
    </div>
    ${canBeInput ? group('Art des Schritts', segmented(s, 'kind', { input: KINDS.input, activity: KINDS.activity }, s.kind, 'Art des Schritts'), s.kind === 'input' ? 'Ein Auslöser ist das Ereignis, mit dem der Prozess beginnt.' : 'Hat dieser Schritt keine Voraussetzungen mehr, ist er vermutlich der Auslöser.') : ''}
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

const SECTIONS = [
  { dir: 'input', title: 'Eingehende Daten & Dokumente', ico: 'database', placeholder: 'z. B. Rechnung, Antrag, Kundendaten', empty: 'Was wird für diesen Schritt benötigt?' },
  { dir: 'output', title: 'Ergebnis / erzeugt', ico: 'sparkle', placeholder: 'z. B. Freigabe, Bescheid, Datensatz', empty: 'Was entsteht oder ändert sich?' },
  { dir: 'uses', title: 'Genutzte Systeme & Hilfsmittel', ico: 'software', placeholder: 'z. B. ERP, E-Mail, Scanner', empty: 'Womit wird gearbeitet?' }
];

/** Suggestions per section: what neighbours produce, consume or use, then what this process already uses. */
function suggestionsFor(p, s, dir) {
  // Skip everything this step already has, in any direction (an own output is no input suggestion).
  const rm = resourceMap(), have = new Set(s.links.map(l => l.resourceId));
  const from = (steps, d) => steps.flatMap(x => x.links.filter(l => l.direction === d).map(l => l.resourceId));
  const ids = dir === 'input' ? from(predecessors(p, s.id), 'output')
    : dir === 'output' ? from(successors(p, s.id), 'input')
    : [...from([...predecessors(p, s.id), ...successors(p, s.id)], 'uses'), ...from(p.steps, 'uses')];
  if (dir !== 'uses') ids.push(...from(p.steps, dir === 'input' ? 'output' : 'input'));
  const out = [];
  for (const id of ids) {
    const r = rm.get(id);
    if (r && LINKABLE_KINDS.includes(r.kind) && !have.has(id) && !out.includes(r)) out.push(r);
  }
  return out.slice(0, 4);
}

function resourcesTab(p, s) {
  const rm = resourceMap();
  return `<p class="muted small res-intro">Beim Tippen erscheinen passende vorhandene Einträge – auch bei anderer Schreibweise oder Tippfehlern. Nur was es noch nicht gibt, wird neu angelegt.</p>
  ${SECTIONS.map(sec => {
    const linked = s.links.filter(l => l.direction === sec.dir).map(l => rm.get(l.resourceId)).filter(Boolean);
    const sugg = suggestionsFor(p, s, sec.dir);
    return `<section class="res-section" aria-label="${esc(sec.title)}">
      <h4>${icon(sec.ico)}${sec.title}${linked.length ? ` <span class="count">${linked.length}</span>` : ''}</h4>
      <div class="token-box">
        ${linked.map(r => `<span class="token" data-kind="${r.kind}"><button type="button" class="token-name" data-action="edit-resource" data-id="${r.id}" data-tip="${esc(RESOURCE_KINDS[r.kind])} · bearbeiten">${icon(kindIcon(r.kind))}${esc(r.name)}</button><button type="button" class="token-x" data-action="unlink-resource" data-id="${r.id}" data-dir="${sec.dir}" aria-label="${esc(r.name)} entfernen">${icon('close')}</button></span>`).join('')}
        <input id="res-add-${sec.dir}" class="token-input" data-res-dir="${sec.dir}" data-combo="res" role="combobox" aria-autocomplete="list" aria-expanded="false" maxlength="200" autocomplete="off" placeholder="${linked.length ? 'Weitere suchen oder anlegen …' : esc(sec.placeholder)}" aria-label="${esc(sec.title)} suchen oder neu anlegen">
      </div>
      ${sugg.length ? `<div class="quick-chips"><small class="muted">${linked.length ? 'Vorschläge:' : sec.empty}</small>${sugg.map(r => `<button type="button" class="chip-btn" data-action="link-resource" data-id="${r.id}" data-dir="${sec.dir}">${icon('plus')}${esc(r.name)}</button>`).join('')}</div>` : ''}
    </section>`;
  }).join('')}`;
}

/* ---------- Actions ---------- */

const proc = () => currentProcess();
const editing = x => x.steps.find(z => z.id === S.editing);

export function closeEditor() {
  if (!S.editing) return;
  const id = S.editing;
  document.activeElement?.blur?.(); // commit a pending field
  S.editing = null;
  render();
  const node = document.querySelector(`.node-main[data-id="${id}"]`);
  if (node) { node.focus({ preventScroll: true }); scrollToStep(id); }
}
on('close-editor', closeEditor);
/** Shows the list of all roles below the field. */
on('owner-pick', () => {
  const input = $('#f-owner');
  if (!input) return;
  input.focus();
  openCombo(input, { all: true });
});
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
  return mutateProcess(p.id, (x, w) => {
    const s = x.steps.find(z => z.id === id);
    if (!s) throw new Error('Schritt nicht gefunden.');
    if (path.startsWith('assessment.')) s.assessment[path.slice(11)] = value;
    else if (path === 'owner') { s.owner = canonicalRole(w, value); ensureRole(w, s.owner); }
    else s[path] = value;
  }, { label: 'Schritt bearbeitet', key });
}

on('link-resource', el => {
  const dir = el.dataset.dir || 'uses';
  mutateProcess(proc().id, x => { const s = editing(x); s.links = addLink(s.links, el.dataset.id, dir); }, { label: 'Zuordnung hinzugefügt' });
  $('#res-add-' + dir)?.focus();
});
/** Enter in a section input: link an existing entry by name or create it. */
export function addResourceFromInput(input, kind) {
  const name = input.value.trim(), dir = input.dataset.resDir;
  if (!name) return;
  let created = null;
  const res = mutateProcess(proc().id, (x, w) => {
    const r = findOrCreateResource(w, name, dir, kind);
    if (r.created) created = r.resource;
    const s = editing(x);
    s.links = addLink(s.links, r.resource.id, dir);
  }, { label: `„${name}“ zugeordnet`, rerender: false });
  if (!res.ok) return;
  render();
  const next = $('#res-add-' + dir);
  if (next) { next.value = ''; next.focus(); }
  if (created) toast(`„${created.name}“ als ${RESOURCE_KINDS[created.kind]} angelegt`, { action: () => dispatch('edit-resource', { dataset: { id: created.id } }), actionLabel: 'Typ ändern' });
}
on('unlink-resource', el => {
  const dir = el.dataset.dir;
  mutateProcess(proc().id, x => { const s = editing(x); s.links = s.links.filter(l => !(l.resourceId === el.dataset.id && (!dir || l.direction === dir))); }, { label: 'Zuordnung entfernt' });
});
on('unlink-step', el => {
  mutateProcess(proc().id, x => { x.edges = x.edges.filter(e => !(e.from === el.dataset.from && e.to === (el.dataset.to || S.editing))); }, { label: 'Verbindung gelöst' });
});

export function onEditorChange(el) {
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

/* ---------- Autocomplete sources ---------- */

const ROLE_ITEMS = () => roleNames(S.workspace).map(n => ({ value: n, label: n, icon: 'users' }));
registerCombo('role', {
  items: ROLE_ITEMS,
  create: (input, q) => [{ label: `„${q}“ als neue Rolle übernehmen`, data: null }],
  pick(input, item) {
    input.value = item ? item.label : input.value.trim();
    // Step fields commit on change; dialog fields just keep the value.
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
});

registerCombo('res', {
  items(input) {
    const p = proc(), s = p?.steps.find(x => x.id === S.editing), dir = input.dataset.resDir;
    const have = new Set((s?.links || []).filter(l => l.direction === dir).map(l => l.resourceId));
    // Fitting kinds first: data for inputs/outputs, systems and tools for „uses“.
    const fits = r => dir === 'uses' ? r.kind !== 'data' : r.kind === 'data';
    return S.workspace.resources
      .filter(r => LINKABLE_KINDS.includes(r.kind) && !have.has(r.id))
      .sort((a, b) => fits(b) - fits(a))
      .map(r => ({ value: r.id, label: r.name, sub: RESOURCE_KINDS[r.kind], icon: kindIcon(r.kind) }));
  },
  create(input, q) {
    return input.dataset.resDir === 'uses'
      ? [{ label: `„${q}“ als System / Software anlegen`, data: 'software' }, { label: `„${q}“ als Hilfsmittel / Gerät anlegen`, data: 'resource' }]
      : [{ label: `„${q}“ als Daten / Dokument anlegen`, data: 'data' }];
  },
  pick(input, item, kind) {
    if (item) {
      const dir = input.dataset.resDir;
      mutateProcess(proc().id, x => { const s = editing(x); s.links = addLink(s.links, item.value, dir); }, { label: `„${item.label}“ zugeordnet`, rerender: false });
      render();
      const next = $('#res-add-' + dir); if (next) { next.value = ''; next.focus(); }
    } else addResourceFromInput(input, kind || undefined);
  }
});
