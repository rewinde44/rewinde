// Small UI helpers shared by all views.
export { esc } from './reports.js';
import { esc } from './reports.js';

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  flow: 'M6 3h12v5H6zM9 16h6v5H9zM12 8v8M4 12h16',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  table: 'M3 4h18v16H3zM3 10h18M3 15h18M9 10v10',
  box: 'm12 3 8.5 4.5v9L12 21l-8.5-4.5v-9zM3.5 7.5 12 12l8.5-4.5M12 12v9',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  undo: 'M3 7v6h6M3 13a9 9 0 1 0 3-7.7L3 8',
  redo: 'M21 7v6h-6M21 13a9 9 0 1 1-3-7.7L21 8',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  upload: 'M12 21V9M7 14l5-5 5 5M5 3h14',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  right: 'm9 18 6-6-6-6', left: 'm15 18-6-6 6-6', down: 'm6 9 6 6 6-6', up: 'm18 15-6-6-6 6',
  arrowRight: 'M5 12h14M13 5l7 7-7 7',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  hourglass: 'M6 2h12M6 22h12M7 2v4l5 6 5-6V2M7 22v-4l5-6 5 6v4',
  person: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
  play: 'M6 4l14 8-14 8z',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9z',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  bulb: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  monitor: 'M2 3h20v14H2zM8 21h8M12 17v4',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  code: 'm16 18 6-6-6-6M8 6l-6 6 6 6',
  image: 'M3 3h18v18H3zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  database: 'M12 8c5 0 9-1.3 9-3s-4-3-9-3-9 1.3-9 3 4 3 9 3zM21 12c0 1.7-4 3-9 3s-9-1.3-9-3M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5',
  software: 'M2 4h20v13H2zM8 21h8M12 17v4',
  sparkle: 'M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 3v4M21 5h-4',
  fit: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
  euro: 'M18 7a7 7 0 1 0 0 10M4 10h10M4 14h10',
  repeat: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  calendar: 'M3 5h18v16H3zM16 3v4M8 3v4M3 10h18',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3',
  github: 'M9 19c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3.1-.4 6.4-1.5 6.4-7A5.4 5.4 0 0 0 20 4.8 5 5 0 0 0 19.9 1S18.7.6 16 2.5a13.4 13.4 0 0 0-7 0C6.3.6 5.1 1 5.1 1A5 5 0 0 0 5 4.8a5.4 5.4 0 0 0-1.5 3.7c0 5.4 3.3 6.6 6.4 7A3.4 3.4 0 0 0 9 18.1V22',
  keyboard: 'M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10',
  route: 'M6 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 16h5a4 4 0 0 0 0-8h-3',
  layers: 'm12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5',
  target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  menu: 'M3 12h18M3 6h18M3 18h18',
  lock: 'M5 11h14v11H5zM8 11V7a4 4 0 0 1 8 0v4',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  handoff: 'M7 17 2 12l5-5M2 12h13M17 7l5 5-5 5',
  tool: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z'
};

export const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name] || P.file}"/></svg>`;

export const btn = (label, action, { cls = 'secondary', ico = '', attrs = '', title = '' } = {}) =>
  `<button type="button" class="btn ${cls}" data-action="${action}" ${title ? `title="${esc(title)}"` : ''} ${attrs}>${ico ? icon(ico) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
/** Suggestion list for a text input (list="id"). */
export const datalist = (id, values) => `<datalist id="${id}">${values.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
/** Icon per directory entry kind. */
export const RESOURCE_ICON = { role: 'users', software: 'software', data: 'database', resource: 'tool' };

export const iconBtn = (ico, action, label, attrs = '', cls = '') =>
  `<button type="button" class="icon-btn ${cls}" data-action="${action}" aria-label="${esc(label)}" data-tip="${esc(label)}" ${attrs}>${icon(ico)}</button>`;

const nf = (digits = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits });
export const fmt = {
  num: (v, d = 0) => nf(d).format(v || 0),
  money: v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v || 0),
  moneyShort: v => Math.abs(v) >= 1e6 ? `${nf(1).format(v / 1e6)} Mio. €` : Math.abs(v) >= 1e4 ? `${nf(0).format(v / 1e3)} Tsd. €` : fmt.money(v),
  pct: v => v === null || v === undefined || !Number.isFinite(v) ? '–' : `${Math.round(v * 100)} %`,
  date: s => new Date(s).toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' }),
  relative(s) {
    const diff = (Date.now() - new Date(s)) / 1000;
    if (diff < 60) return 'gerade eben';
    if (diff < 3600) return `vor ${Math.floor(diff / 60)} Min.`;
    if (diff < 86400) return `vor ${Math.floor(diff / 3600)} Std.`;
    if (diff < 86400 * 7) { const d = Math.floor(diff / 86400); return d === 1 ? 'gestern' : `vor ${d} Tagen`; }
    return fmt.date(s);
  },
  bytes: b => b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${nf(1).format(b / 1024)} KB` : `${nf(1).format(b / 1024 / 1024)} MB`
};

/* ---------- Toasts ---------- */

let toastId = 0;
export function toast(message, { error = false, action = null, actionLabel = 'Rückgängig', duration } = {}) {
  const host = $('#toasts');
  const id = 'toast-' + (++toastId);
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.id = id;
  el.setAttribute('role', error ? 'alert' : 'status');
  el.innerHTML = `${icon(error ? 'alert' : 'check')}<span>${esc(message)}</span>${action ? `<button type="button" class="toast-action">${esc(actionLabel)}</button>` : ''}<button type="button" class="toast-close" aria-label="Meldung schließen">${icon('close')}</button>`;
  const remove = () => { el.classList.add('leaving'); setTimeout(() => el.remove(), 200); };
  el.querySelector('.toast-close').addEventListener('click', remove);
  if (action) el.querySelector('.toast-action').addEventListener('click', () => { remove(); action(); });
  host.append(el);
  while (host.children.length > 2) host.firstElementChild.remove();
  setTimeout(remove, duration ?? (error ? 8000 : action ? 6000 : 3200));
}

/* ---------- Modal dialog ---------- */

let lastFocus = null, onClose = null;
export function openModal(html, { size = '', close } = {}) {
  const m = $('#modal');
  if (!m.open) lastFocus = document.activeElement;
  m.className = size;
  m.innerHTML = html;
  onClose = close || null;
  if (!m.open) m.showModal();
  requestAnimationFrame(() => (m.querySelector('[autofocus]') || m.querySelector('input,select,textarea,button:not(.icon-btn)'))?.focus());
  return m;
}
export function closeModal() {
  const m = $('#modal');
  if (m.open) m.close();
}
export function modalClosed() {
  const cb = onClose; onClose = null; cb?.();
  if (lastFocus?.isConnected) lastFocus.focus?.();
  lastFocus = null;
}
export const modalHead = (title, sub = '') => `<header class="modal-head"><div><h2 id="modal-title">${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${iconBtn('close', 'close-modal', 'Schließen')}</header>`;

export function confirmDialog({ title, text, confirm = 'Bestätigen', danger = false }) {
  return new Promise(resolve => {
    let result = false;
    openModal(`${modalHead(esc(title))}<div class="modal-body"><p>${text}</p></div><footer class="modal-foot">${btn('Abbrechen', 'close-modal', { cls: 'ghost' })}<button type="button" class="btn ${danger ? 'danger' : 'primary'}" id="confirm-ok" autofocus>${esc(confirm)}</button></footer>`, { size: 'small', close: () => resolve(result) });
    $('#confirm-ok').addEventListener('click', () => { result = true; closeModal(); });
  });
}

/* ---------- Tooltip ---------- */

export function initTooltips() {
  const tip = $('#tooltip');
  let current = null;
  const show = el => {
    const text = el.dataset.tip;
    if (!text) return;
    current = el;
    tip.innerHTML = el.dataset.tipHtml === 'true' ? text : esc(text);
    tip.hidden = false;
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2, y = r.top - t.height - 8;
    if (y < 8) y = r.bottom + 8;
    x = Math.max(8, Math.min(innerWidth - t.width - 8, x));
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
  const hide = () => { current = null; tip.hidden = true; };
  document.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el && el !== current) show(el); else if (!el && current) hide(); });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el && e.target.matches(':focus-visible')) show(el); else hide(); });
  document.addEventListener('pointerdown', hide);
  document.addEventListener('scroll', hide, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
}

export function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
