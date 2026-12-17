// Autocomplete for names: filters existing entries while typing, flags similar
// spellings and offers to create a new entry only if nothing matches.
// Inputs opt in with data-combo="<source>"; sources are registered by the views.
import { esc, icon } from './ui.js';
import { rankMatches, nameKey } from './domain.js';

const sources = new Map();
let state = null; // { input, options, active, pop }

/**
 * source.items(input) → [{ value, label, sub?, icon? }]
 * source.pick(input, item | null, createValue?) – item null means „create new“.
 * source.create(input, query) → [{ label, data }] create choices (optional, default one).
 */
export function registerCombo(name, source) { sources.set(name, source); }

const popId = 'combo-pop';

function highlight(text, query) {
  const q = query.trim();
  if (!q) return esc(text);
  const i = text.toLocaleLowerCase('de').indexOf(q.toLocaleLowerCase('de'));
  return i < 0 ? esc(text) : `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + q.length))}</mark>${esc(text.slice(i + q.length))}`;
}

function build(input, query = input.value) {
  const src = sources.get(input.dataset.combo);
  if (!src) return null;
  const ranked = rankMatches(query, src.items(input), x => x.label).slice(0, query.trim() ? 8 : 60);
  const exact = ranked.find(r => r.match === 'exact');
  const options = ranked.map(r => ({ type: 'item', item: r.item, match: r.match }));
  const creates = query.trim() && !exact ? (src.create?.(input, query.trim()) || [{ label: `„${query.trim()}“ neu anlegen`, data: null }]) : [];
  // Similar entries are listed first; „create“ follows so it is never the accidental default for a near-duplicate.
  const similar = ranked.some(r => ['prefix', 'similar'].includes(r.match));
  const createOptions = creates.map(c => ({ type: 'create', ...c }));
  const all = [...options, ...createOptions];
  // Enter takes: the exact entry, a likely typo, a single prefix completion – otherwise it creates.
  let active = -1;
  const prefixes = ranked.filter(r => r.match === 'prefix');
  if (exact) active = options.indexOf(options.find(o => o.match === 'exact'));
  else if (ranked[0]?.match === 'similar') active = 0;
  else if (prefixes.length === 1 && nameKey(query).length >= 3 && ranked[0].match === 'prefix') active = 0;
  else if (createOptions.length) active = options.length;
  return { all, active, query, similar, exact: !!exact, empty: !query.trim() };
}

function render() {
  if (!state) return;
  const { input, data } = state;
  let pop = document.getElementById(popId);
  const host = input.closest('dialog') || document.body;
  if (!pop || pop.parentElement !== host) { pop?.remove(); pop = document.createElement('div'); pop.id = popId; pop.className = 'combo-pop'; pop.setAttribute('role', 'listbox'); host.append(pop); }
  if (!data.all.length) { close(); return; }
  const listLabel = data.empty ? 'Alle Einträge' : data.all.some(o => o.type === 'item') ? 'Vorhandene Einträge' : '';
  pop.innerHTML = `${listLabel ? `<div class="combo-label">${listLabel}</div>` : ''}${data.all.map((o, i) => {
    const id = `combo-opt-${i}`, act = i === data.active ? ' active' : '';
    if (o.type === 'create') return `<div class="combo-opt create${act}" role="option" id="${id}" data-index="${i}" aria-selected="${i === data.active}">${icon('plus')}<span>${esc(o.label)}${data.similar && o === data.all.find(x => x.type === 'create') ? '<small>Ähnlicher Eintrag vorhanden – bitte prüfen</small>' : ''}</span></div>`;
    const badge = o.match === 'similar' ? '<em class="combo-badge">ähnlich</em>' : o.match === 'exact' ? '<em class="combo-badge ok">vorhanden</em>' : '';
    return `<div class="combo-opt${act}" role="option" id="${id}" data-index="${i}" aria-selected="${i === data.active}">${icon(o.item.icon || 'box')}<span><b>${highlight(o.item.label, data.query)}</b>${o.item.sub ? `<small>${esc(o.item.sub)}</small>` : ''}</span>${badge}</div>`;
  }).join('')}<div class="combo-foot"><kbd>↑</kbd><kbd>↓</kbd> wählen · <kbd>Enter</kbd> übernehmen · <kbd>Esc</kbd> schließen</div>`;
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', popId);
  if (data.active >= 0) input.setAttribute('aria-activedescendant', `combo-opt-${data.active}`); else input.removeAttribute('aria-activedescendant');
  place(pop, input);
  pop.querySelector('.combo-opt.active')?.scrollIntoView({ block: 'nearest' });
}

/** Fixed to the viewport, below the input (above it if there is no room). */
function place(pop, input) {
  const r = input.getBoundingClientRect();
  const below = window.innerHeight - r.bottom, up = below < 220 && r.top > below;
  pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 260) - 8))}px`;
  pop.style.width = `${Math.min(window.innerWidth - 16, Math.max(r.width, 260))}px`;
  pop.style.maxHeight = `${Math.max(140, Math.min(340, (up ? r.top : below) - 16))}px`;
  pop.style.top = up ? '' : `${r.bottom + 4}px`;
  pop.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : '';
}

/** Opens the list; with all=true every entry is shown regardless of the current text. */
export function openCombo(input, { all = false } = {}) {
  if (!input?.dataset.combo) return;
  const data = build(input, all ? '' : input.value);
  if (!data) return;
  state = { input, data };
  render();
}

export function close() {
  document.getElementById(popId)?.remove();
  if (state?.input) { state.input.setAttribute('aria-expanded', 'false'); state.input.removeAttribute('aria-activedescendant'); }
  state = null;
}
export const comboOpen = () => !!state;

function choose(index) {
  if (!state) return false;
  const { input, data } = state, o = data.all[index];
  const src = sources.get(input.dataset.combo);
  close();
  if (!o) return false;
  if (o.type === 'create') src.pick(input, null, o.data);
  else src.pick(input, o.item);
  return true;
}

/** Keyboard handling for combo inputs. Returns true if the event was handled. */
export function comboKeydown(e) {
  const input = e.target;
  if (!input?.dataset?.combo) return false;
  if (!state || state.input !== input) {
    if (e.key === 'ArrowDown' || (e.key === 'Enter' && input.value.trim())) {
      openCombo(input);
      if (!state) return false; // nothing to show: let the default handling run
      if (e.key === 'ArrowDown') { e.preventDefault(); return true; }
    } else return false;
  }
  const { data } = state, n = data.all.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    data.active = n ? (data.active + (e.key === 'ArrowDown' ? 1 : -1) + n + (data.active < 0 && e.key === 'ArrowUp' ? 1 : 0)) % n : -1;
    render();
    return true;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    if (data.active >= 0) return choose(data.active);
    close();
    return false; // nothing marked: default handling (e.g. create via the input's own Enter)
  }
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return true; }
  if (e.key === 'Tab') close();
  return false;
}

export function comboInput(input) { if (input?.dataset?.combo) { openCombo(input); return true; } return false; }

// Pointer: choose with mousedown so the input keeps focus; close on outside clicks.
document.addEventListener('mousedown', e => {
  const opt = e.target.closest?.('.combo-opt');
  if (opt && state) { e.preventDefault(); choose(Number(opt.dataset.index)); return; }
  if (e.target.closest?.('.combo-pop')) { e.preventDefault(); return; }
  if (state && e.target !== state.input) close();
});
document.addEventListener('focusout', e => { if (state && e.target === state.input) setTimeout(() => { if (state && document.activeElement !== state.input) close(); }, 0); });
window.addEventListener('resize', () => close());
document.addEventListener('scroll', e => { if (state && !e.target.closest?.('.combo-pop')) close(); }, true);
/** After a re-render the input may be replaced: keep nothing dangling. */
export function comboAfterRender() { if (state && !state.input.isConnected) close(); }
