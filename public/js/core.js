// Application state, persistence, history (undo/redo), routing and action registry.
import { validateWorkspace, goalOf } from './domain.js';
import { toast } from './ui.js';

export const S = {
  workspace: null, revision: 0, store: null, prefs: { theme: 'system' },
  route: { view: 'home' },
  selected: null, editing: null, editTab: 'details', quick: null,
  zoom: null, colorBy: 'kind', showCritical: true,
  scenario: { automation: 0.5, waitReduction: 0.25, reworkReduction: 0.5, removeWaste: true },
  homeQuery: '', homeSort: 'updated', resQuery: '', resKind: 'all', pickerQuery: '', pickerDirection: 'input',
  saveState: 'saved', saveError: '', conflict: false, sidebarOpen: false,
  undo: [], redo: []
};

/* ---------- Rendering ---------- */

let renderer = () => {};
export const setRenderer = fn => { renderer = fn; };

/** Re-render while keeping focus, caret position and scroll offsets of marked containers. */
export function render() {
  const active = document.activeElement;
  const focusKey = active && active !== document.body ? (active.id ? '#' + active.id : active.dataset?.focusKey ? `[data-focus-key="${active.dataset.focusKey}"]` : null) : null;
  let selection = null;
  try { if (focusKey && 'selectionStart' in active && active.selectionStart !== null) selection = [active.selectionStart, active.selectionEnd]; } catch { /* not selectable */ }
  const scroll = [...document.querySelectorAll('[data-keep-scroll]')].map(el => [el.dataset.keepScroll, el.scrollTop, el.scrollLeft]);
  renderer();
  for (const [key, top, left] of scroll) {
    const el = document.querySelector(`[data-keep-scroll="${key}"]`);
    if (el) { el.scrollTop = top; el.scrollLeft = left; }
  }
  if (focusKey) {
    const el = document.querySelector(focusKey);
    if (el && el !== document.activeElement) {
      el.focus({ preventScroll: true });
      if (selection) try { el.setSelectionRange(...selection); } catch { /* ignore */ }
    }
  }
}

/* ---------- Persistence ---------- */

let saving = false, queued = false;
export async function persist() {
  if (saving) { queued = true; return; }
  saving = true;
  setSaveState('saving');
  try {
    do {
      queued = false;
      const result = await S.store.save(S.workspace, S.revision);
      S.revision = result.revision;
    } while (queued);
    setSaveState('saved');
  } catch (e) {
    S.conflict = /anderen Tab/.test(e.message);
    setSaveState('error', e.message);
    toast(e.message, { error: true });
    render();
  } finally { saving = false; }
}
function setSaveState(state, error = '') {
  S.saveState = state; S.saveError = error;
  const el = document.getElementById('save-state');
  if (el) {
    el.dataset.state = state;
    el.querySelector('span').textContent = state === 'saving' ? 'Speichert …' : state === 'error' ? 'Nicht gespeichert' : 'Im Browser gespeichert';
    el.dataset.tip = state === 'error' ? error : 'Alle Änderungen werden automatisch und ausschließlich in diesem Browser gespeichert.';
  }
}

/* ---------- Mutations & history ---------- */

const HISTORY = 100;
/**
 * Apply a change to a copy of the workspace, validate it, record history and save.
 * `key` merges rapid consecutive edits of the same field into one undo step.
 */
export function mutate(fn, { label = 'Änderung', key = null, silent = true, rerender = true } = {}) {
  if (S.conflict) { toast('Der Arbeitsbereich wurde in einem anderen Tab geändert. Bitte lade die Seite neu.', { error: true }); return { ok: false }; }
  const before = S.workspace, next = structuredClone(before);
  let value;
  try { value = fn(next); validateWorkspace(next); } catch (e) { toast(e.message, { error: true }); return { ok: false, error: e }; }
  const now = Date.now(), top = S.undo.at(-1);
  if (key && top && top.key === key && now - top.time < 2500) top.time = now;
  else { S.undo.push({ workspace: before, label, key, time: now, route: { ...S.route }, selected: S.selected }); if (S.undo.length > HISTORY) S.undo.shift(); }
  S.redo = [];
  S.workspace = next;
  persist();
  if (rerender) render();
  if (!silent) toast(label);
  return { ok: true, value };
}

/** Change one process and mark it as updated. */
export function mutateProcess(id, fn, opts) {
  return mutate(w => {
    const p = w.processes.find(x => x.id === id);
    if (!p) throw new Error('Prozess nicht gefunden.');
    const value = fn(p, w);
    p.updatedAt = new Date().toISOString();
    return value;
  }, opts);
}

function travel(from, to, verb) {
  const entry = from.pop();
  if (!entry) { toast(verb === 'undo' ? 'Nichts zum Rückgängigmachen.' : 'Nichts zum Wiederholen.'); return; }
  to.push({ ...entry, workspace: S.workspace, time: 0 });
  S.workspace = entry.workspace;
  if (S.selected && !currentProcess()?.steps.some(s => s.id === S.selected)) S.selected = null;
  if (S.editing && !currentProcess()?.steps.some(s => s.id === S.editing)) S.editing = null;
  S.quick = null;
  persist();
  render();
  toast(`${verb === 'undo' ? 'Rückgängig' : 'Wiederholt'}: ${entry.label}`);
}
export const undo = () => travel(S.undo, S.redo, 'undo');
export const redo = () => travel(S.redo, S.undo, 'redo');

/* ---------- Lookup ---------- */

export const currentProcess = () => S.route.view === 'process' ? S.workspace.processes.find(p => p.id === S.route.id) : null;
export const resourceMap = () => new Map(S.workspace.resources.map(r => [r.id, r]));

/* ---------- Routing ---------- */

const TABS = { ablauf: 'flow', analyse: 'analysis', tabelle: 'table' };
const TAB_SLUG = { flow: 'ablauf', analysis: 'analyse', table: 'tabelle' };

export function parseHash(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'prozess' && parts[1]) return { view: 'process', id: parts[1], tab: TABS[parts[2]] || 'flow' };
  if (parts[0] === 'ressourcen') return { view: 'resources' };
  if (parts[0] === 'einstellungen') return { view: 'settings' };
  return { view: 'home' };
}
export function hrefFor(route) {
  if (route.view === 'process') return `#/prozess/${encodeURIComponent(route.id)}${route.tab && route.tab !== 'flow' ? '/' + TAB_SLUG[route.tab] : ''}`;
  if (route.view === 'resources') return '#/ressourcen';
  if (route.view === 'settings') return '#/einstellungen';
  return '#/';
}
export function navigate(route, { replace = false } = {}) {
  const href = hrefFor(route);
  if (location.hash === href || (href === '#/' && !location.hash)) { applyRoute(route); return; }
  if (replace) { history.replaceState(null, '', href); applyRoute(route); }
  else location.hash = href;
}
export function applyRoute(route = parseHash()) {
  const prev = S.route;
  if (route.view === 'process' && !S.workspace.processes.some(p => p.id === route.id)) route = { view: 'home' };
  if (route.view === 'process' && prev.id !== route.id) {
    S.selected = null; S.quick = null; S.zoom = null; S.editing = null; S.editTab = 'details';
    const p = S.workspace.processes.find(x => x.id === route.id);
    if (p.steps.length === 1) S.quick = { mode: 'before', target: goalOf(p).id };
  }
  if (route.view !== 'process') S.editing = null;
  S.route = route;
  S.sidebarOpen = false;
  render();
  (document.getElementById('quick-input') || document.getElementById('main'))?.focus({ preventScroll: true });
  if (prev.view !== route.view || prev.id !== route.id) window.scrollTo(0, 0);
}

/* ---------- Actions ---------- */

const actions = new Map();
export const on = (name, fn) => actions.set(name, fn);
export const dispatch = (name, el, event) => { const fn = actions.get(name); if (fn) { fn(el, event); return true; } return false; };
