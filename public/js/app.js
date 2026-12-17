// Entry point: app shell, event delegation, keyboard shortcuts and start-up.
import { S, setRenderer, render, dispatch, on, applyRoute, parseHash, undo, redo, currentProcess, hrefFor } from './core.js';
import { createBrowserStore, WORKSPACE_KEY, loadPrefs, savePrefs, emptyWorkspace } from './storage.js';
import { parseDuration } from './analysis.js';
import { esc, icon, btn, iconBtn, $, closeModal, modalClosed, initTooltips, toast, download } from './ui.js';
import { homeView } from './view-home.js';
import { processView, processTabs, afterFlowRender, submitQuick, onFlowChange, nodeKeydown, setZoom, canvasPointerDown, canvasPointerMove, canvasPointerUp, shouldSuppressClick, edgeHover } from './view-process.js';
import { comboKeydown, comboInput, comboAfterRender } from './combo.js';
import { stepEditor, closeEditor, setStepField, onEditorChange, trapFocus, addBeforeFromEditor, addResourceFromInput } from './view-step.js';
import { onScenarioInput } from './view-analysis.js';
import { resourcesView, settingsView } from './view-pages.js';
import { submitNewProcess, submitProcessSettings, submitResource, handleImport, preparePrint, openPalette, updatePalette, paletteKey, closeMenus } from './dialogs.js';

/* ---------- Theme ---------- */

const media = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = S.prefs.theme === 'dark' || (S.prefs.theme === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f141c' : '#f5f6fa');
}
media.addEventListener('change', applyTheme);
function setTheme(theme) { S.prefs.theme = theme; savePrefs(localStorage, S.prefs); applyTheme(); render(); }
on('set-theme', el => setTheme(el.dataset.value));
document.addEventListener('rewinde:toggle-theme', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
on('toggle-theme', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

/* ---------- Shell ---------- */

function sidebar() {
  const r = S.route, processes = [...S.workspace.processes].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  const link = (href, ico, label, active, extra = '') => `<a class="nav-item ${active ? 'active' : ''}" href="${href}" ${active ? 'aria-current="page"' : ''}>${icon(ico)}<span>${label}</span>${extra}</a>`;
  return `<aside class="sidebar ${S.sidebarOpen ? 'open' : ''}" aria-label="Navigation">
    <a class="brand" href="#/" aria-label="Rewinde – Übersicht"><img src="/favicon.svg" alt="" width="28" height="28"><span>rewinde</span></a>
    <button type="button" class="search-trigger" data-action="search">${icon('search')}<span>Suchen …</span><kbd>Strg K</kbd></button>
    <nav class="nav">
      ${link('#/', 'home', 'Übersicht', r.view === 'home')}
      ${link('#/ressourcen', 'box', 'Systeme & Daten', r.view === 'resources', `<span class="nav-count">${S.workspace.resources.length}</span>`)}
      ${link('#/einstellungen', 'settings', 'Einstellungen', r.view === 'settings')}
    </nav>
    <div class="nav-section"><span>Prozesse</span><button type="button" class="icon-btn small" data-action="new-process" aria-label="Neuer Prozess" data-tip="Neuer Prozess">${icon('plus')}</button></div>
    <nav class="nav process-nav" data-keep-scroll="sidebar">${processes.map(p => processRow(p, r.view === 'process' && r.id === p.id)).join('') || '<p class="nav-empty">Noch keine Prozesse</p>'}</nav>
    <div class="sidebar-foot">
      <div class="local-badge" data-tip="Keine Cloud, kein Konto, kein Tracking">${icon('lock')}<span>Daten bleiben im Browser</span></div>
      <div class="foot-links"><button type="button" class="link-btn" data-action="guide">Anleitung</button><button type="button" class="link-btn" data-action="privacy">Datenschutz</button></div>
    </div>
  </aside>`;
}

/** One process in the sidebar: link plus its actions, revealed on hover or keyboard focus. */
function processRow(p, active) {
  const a = (ico, action, label, cls = '') => `<button type="button" class="proc-act ${cls}" data-action="${action}" data-id="${p.id}" aria-label="${esc(label)}: ${esc(p.title)}" data-tip="${esc(label)}">${icon(ico)}</button>`;
  return `<div class="proc-row ${active ? 'active' : ''}">
    <a class="nav-item sub ${active ? 'active' : ''}" href="${hrefFor({ view: 'process', id: p.id })}" title="${esc(p.title)}" ${active ? 'aria-current="page"' : ''}><span class="nav-dot"></span><span>${esc(p.title)}</span></a>
    <div class="proc-actions">${a('sliders', 'process-settings', 'Prozesseinstellungen')}${a('copy', 'duplicate-process', 'Duplizieren')}${a('download', 'export', 'Exportieren')}${a('trash', 'delete-process', 'Löschen', 'danger')}</div>
  </div>`;
}

function crumbs() {
  const r = S.route;
  if (r.view === 'process') { const p = currentProcess(); return `<a href="#/">Übersicht</a>${icon('right')}<button type="button" class="crumb-title" data-action="process-settings" data-tip="Prozesseinstellungen" aria-current="page"><span>${esc(p.title)}</span>${icon('edit')}</button>`; }
  if (r.view === 'resources') return `<a href="#/">Übersicht</a>${icon('right')}<span aria-current="page">Systeme & Daten</span>`;
  if (r.view === 'settings') return `<a href="#/">Übersicht</a>${icon('right')}<span aria-current="page">Einstellungen</span>`;
  return '<span aria-current="page">Übersicht</span>';
}

function topbar() {
  const dark = document.documentElement.dataset.theme === 'dark', p = S.route.view === 'process' ? currentProcess() : null;
  return `<header class="topbar ${p ? 'has-tabs' : ''}">
    ${iconBtn('menu', 'toggle-sidebar', 'Navigation öffnen', '', 'only-mobile')}
    <nav class="crumbs" aria-label="Brotkrumen">${crumbs()}</nav>
    ${p ? processTabs(p) : ''}
    <div class="topbar-actions">
      <span id="save-state" class="save-state" data-state="${S.saveState}" data-tip="${esc(S.saveState === 'error' ? S.saveError : 'Alle Änderungen werden automatisch und ausschließlich in diesem Browser gespeichert.')}">${icon('check')}<span>${S.saveState === 'saving' ? 'Speichert …' : S.saveState === 'error' ? 'Nicht gespeichert' : 'Im Browser gespeichert'}</span></span>
      ${iconBtn('undo', 'undo', S.undo.length ? `Rückgängig: ${S.undo.at(-1).label} (Strg+Z)` : 'Rückgängig (Strg+Z)', S.undo.length ? '' : 'disabled')}
      ${iconBtn('redo', 'redo', S.redo.length ? `Wiederholen: ${S.redo.at(-1).label} (Strg+Y)` : 'Wiederholen (Strg+Y)', S.redo.length ? '' : 'disabled')}
      ${iconBtn('search', 'search', 'Suchen (Strg+K)', '', 'only-mobile')}
      ${iconBtn(dark ? 'sun' : 'moon', 'toggle-theme', dark ? 'Helles Design' : 'Dunkles Design')}
      ${iconBtn('help', 'guide', 'Anleitung', '', 'hide-sm')}
    </div>
  </header>`;
}

let shellKey = '';
/** While the step editor stays open on the same page, only its content is refreshed: no re-built backdrop, no replayed animation. */
function refreshEditorOnly(p, key) {
  const current = document.getElementById('editor');
  if (!current || !p || !S.editing || key !== shellKey) return false;
  const tmp = document.createElement('div');
  tmp.innerHTML = stepEditor();
  const fresh = tmp.querySelector('#editor');
  if (!fresh) return false;
  current.setAttribute('style', fresh.getAttribute('style') || '');
  current.replaceChildren(...fresh.childNodes);
  return true;
}

function renderShell() {
  const r = S.route;
  document.body.dataset.view = r.view;
  const p = r.view === 'process' ? currentProcess() : null;
  const key = `${r.view}|${r.id || ''}|${r.tab || ''}|${S.conflict}`;
  if (refreshEditorOnly(p, key)) return;
  const wasOpen = !!document.getElementById('editor');
  shellKey = key;
  const page = p ? processView(p) : r.view === 'resources' ? resourcesView() : r.view === 'settings' ? settingsView() : homeView();
  document.title = p ? `${p.title} · Rewinde` : r.view === 'resources' ? 'Systeme & Daten · Rewinde' : r.view === 'settings' ? 'Einstellungen · Rewinde' : 'Rewinde · Prozessanalyse';
  $('#app').innerHTML = `${sidebar()}<div class="scrim" data-action="toggle-sidebar"></div><div class="main-col">${topbar()}${S.conflict ? `<div class="banner error" role="alert">${icon('alert')}<span>Der Arbeitsbereich wurde in einem anderen Tab geändert. Weitere Änderungen werden hier nicht gespeichert.</span>${btn('Neu laden', 'reload', { cls: 'secondary small' })}</div>` : ''}<main id="main" tabindex="-1" class="view-${r.view} ${p ? 'tab-' + (r.tab || 'flow') : ''}">${page}</main></div>${p && S.editing ? stepEditor() : ''}`;
  const editorOpen = !!document.getElementById('editor');
  if (editorOpen && wasOpen) document.querySelectorAll('#editor, .editor-backdrop').forEach(el => el.classList.add('steady'));
  for (const el of document.querySelectorAll('#app > .sidebar, #app > .main-col')) el.inert = editorOpen;
  document.body.classList.toggle('editor-open', editorOpen);
  if (p && (r.tab || 'flow') === 'flow') afterFlowRender(p);
}
setRenderer(() => { renderShell(); comboAfterRender(); });

on('toggle-sidebar', () => { S.sidebarOpen = !S.sidebarOpen; render(); });
on('undo', () => undo());
on('redo', () => redo());
on('reload', () => location.reload());
on('close-modal', () => closeModal());
on('close-modal-link', el => { closeModal(); location.hash = el.getAttribute('href'); });
on('download-raw', () => { try { download('rewinde-browserdaten-wiederherstellung.json', S.store.raw() || '', 'application/json'); } catch (e) { toast(e.message, { error: true }); } });

/* ---------- Field binding ---------- */

const timers = new Map();
function commitField(el) {
  clearTimeout(timers.get(el.id)); timers.delete(el.id);
  const { id, field, kind } = el.dataset;
  let value = el.value;
  if (kind === 'duration') {
    value = parseDuration(el.value);
    if (!Number.isFinite(value) || value < 0 || value > (field === 'minutes' ? 100000 : 1000000)) { el.setAttribute('aria-invalid', 'true'); toast('Bitte eine Dauer wie „15 Min.“, „2 Std.“ oder „1 Tag“ eingeben.', { error: true }); return; }
  } else if (kind === 'number') {
    value = el.value === '' ? 0 : Number(el.value);
    if (!Number.isFinite(value) || value < 0 || value > 100) { el.setAttribute('aria-invalid', 'true'); toast('Bitte einen Wert zwischen 0 und 100 eingeben.', { error: true }); return; }
  } else if (kind === 'text-change' || kind === 'text') value = el.value;
  el.removeAttribute('aria-invalid');
  const p = currentProcess(), s = p?.steps.find(x => x.id === id);
  if (!s) return;
  const current = field.startsWith('assessment.') ? s.assessment[field.slice(11)] : s[field];
  if (current === value) return;
  setStepField(id, field, value, { key: `${id}:${field}` });
}

document.addEventListener('input', e => {
  const el = e.target;
  if (comboInput(el)) return;
  if (el.dataset.bind === 'step' && el.dataset.kind === 'text') {
    clearTimeout(timers.get(el.id));
    timers.set(el.id, setTimeout(() => commitField(el), 350));
    return;
  }
  if (el.dataset.lever) { onScenarioInput(el, false); return; }
  if (el.id === 'quick-input') return;
  if (el.id === 'home-search') { S.homeQuery = el.value; render(); return; }
  if (el.id === 'res-search') { S.resQuery = el.value; render(); return; }
  if (el.id === 'palette-input') updatePalette(el.value);
});

document.addEventListener('change', e => {
  const el = e.target;
  // Commit after the browser has moved focus (Tab), so the re-render keeps focus on the next field.
  if (el.dataset.bind === 'step') { setTimeout(() => commitField(el), 0); return; }
  if (el.dataset.lever) { onScenarioInput(el, true); return; }
  if (onFlowChange(el) || onEditorChange(el)) return;
  if (el.id === 'home-sort') { S.homeSort = el.value; render(); return; }
  if (el.id === 'import-file' && el.files[0]) handleImport(el.files[0]);
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'new-process-form') submitNewProcess(form);
  else if (form.id === 'process-settings-form') submitProcessSettings(form);
  else if (form.id === 'resource-form') submitResource(form);
});

/* ---------- Clicks ---------- */

document.addEventListener('click', e => {
  if (shouldSuppressClick() && e.target.closest('#canvas')) { e.preventDefault(); e.stopPropagation(); return; }
  if (!e.target.closest('details.menu')) closeMenus();
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  if (el.tagName === 'A' && el.dataset.action !== 'close-modal-link') return;
  e.preventDefault();
  if (el.closest('details.menu')) closeMenus();
  dispatch(el.dataset.action, el, e);
});

// Clicking the dialog backdrop closes it.
$('#modal').addEventListener('click', e => {
  if (e.target !== e.currentTarget) return;
  const r = e.currentTarget.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal();
});
$('#modal').addEventListener('close', () => modalClosed());

/* ---------- Keyboard ---------- */

document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
  const typing = e.target.matches('input, textarea, select, [contenteditable]');
  if (mod && key === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.target.id === 'palette-input') { paletteKey(e); return; }
  if (comboKeydown(e)) return;
  if (e.target.id === 'quick-input') {
    if (e.key === 'Enter') { e.preventDefault(); submitQuick(e.shiftKey); }
    if (e.key === 'Escape') { e.preventDefault(); S.quick = null; render(); }
    return;
  }
  if (S.editing && !$('#modal').open && trapFocus(e)) return;
  if (e.target.id === 'editor-add-before' && e.key === 'Enter') { e.preventDefault(); addBeforeFromEditor(); return; }
  if (e.target.dataset?.resDir && e.key === 'Enter') { e.preventDefault(); addResourceFromInput(e.target); return; }
  if (S.editing && e.key === 'Escape' && !$('#modal').open) { e.preventDefault(); closeEditor(); return; }
  if (mod && key === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && key === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (e.target.dataset?.bind === 'step' && e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); return; }
  if ($('#modal').open) return;
  if (!typing && nodeKeydown(e)) return;
  if (e.target.matches('.insp-tabs [role="tab"]') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const tabs = [...document.querySelectorAll('.insp-tabs [role="tab"]')], i = tabs.indexOf(e.target);
    tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].click();
    return;
  }
  if (e.key === 'Escape') {
    if (S.quick) { S.quick = null; render(); return; }
    if (S.selected) { S.selected = null; render(); return; }
    if (S.sidebarOpen) { S.sidebarOpen = false; render(); }
  }
});

/* ---------- Canvas: pan, drag, connect, hover, wheel zoom ---------- */

document.addEventListener('pointerdown', e => { canvasPointerDown(e); });
document.addEventListener('pointermove', e => { canvasPointerMove(e); });
document.addEventListener('pointerup', e => { canvasPointerUp(e); });
document.addEventListener('pointercancel', e => { canvasPointerUp(e); });
document.addEventListener('pointerover', edgeHover);
document.addEventListener('focusin', edgeHover);
document.addEventListener('wheel', e => {
  if (!(e.ctrlKey || e.metaKey) || !e.target.closest('#canvas')) return;
  e.preventDefault();
  setZoom((S.zoom || 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY });
}, { passive: false });

/* ---------- Start ---------- */

window.addEventListener('hashchange', () => applyRoute(parseHash()));
window.addEventListener('beforeprint', preparePrint);
window.addEventListener('storage', e => {
  if (e.key === WORKSPACE_KEY || e.key === null) { S.conflict = true; render(); }
});
window.addEventListener('beforeunload', e => { if (S.saveState === 'saving') { e.preventDefault(); e.returnValue = ''; } });

S.prefs = loadPrefs(localStorage);
applyTheme();
initTooltips();
try {
  S.store = createBrowserStore(localStorage, navigator.locks);
  const data = S.store.load();
  S.workspace = data.workspace; S.revision = data.revision;
  S.route = { view: 'home' };
  applyRoute(parseHash());
} catch (e) {
  S.workspace = emptyWorkspace();
  $('#app').innerHTML = `<div class="load-error"><img src="/favicon.svg" alt="" width="56" height="56"><h1>Browserdaten nicht lesbar</h1><p>${esc(e.message)}</p><div class="button-row">${btn('Browserdaten herunterladen', 'download-raw', { ico: 'download' })}${btn('Sicherung importieren', 'import', { cls: 'primary', ico: 'upload' })}${btn('Neu laden', 'reload', { cls: 'ghost' })}</div><p class="muted small">Beim Import wird der vorhandene Browserstand erst nach deiner Bestätigung ersetzt.</p></div>`;
  // Import after a load error: the store is in "damaged" mode and accepts revision 0.
  S.revision = 0;
}

