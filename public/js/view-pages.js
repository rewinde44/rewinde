// Resources directory and settings page.
import { S, hrefFor } from './core.js';
import { RESOURCE_KINDS, roleUsage, unlistedRoles } from './domain.js';
import { esc, icon, btn, iconBtn, fmt, RESOURCE_ICON } from './ui.js';
import { MAX_BYTES } from './storage.js';
import { REPOSITORY_URL } from './project.js';

export const APP_VERSION = '1.3.0';
const kindIcon = k => RESOURCE_ICON[k] || 'box';

/** Where an entry is used: linked steps, or for roles the steps they are responsible for. */
export function resourceUsage(id) {
  const r = S.workspace.resources.find(x => x.id === id);
  if (r?.kind === 'role') return roleUsage(S.workspace, r.name);
  const uses = [];
  for (const p of S.workspace.processes) {
    const steps = p.steps.filter(s => s.links.some(l => l.resourceId === id));
    if (steps.length) uses.push({ p, steps });
  }
  return uses;
}

export function resourcesView() {
  const w = S.workspace, q = S.resQuery.trim().toLocaleLowerCase('de');
  const counts = Object.fromEntries(Object.keys(RESOURCE_KINDS).map(k => [k, w.resources.filter(r => r.kind === k).length]));
  const list = w.resources
    .filter(r => S.resKind === 'all' || r.kind === S.resKind)
    .filter(r => !q || [r.name, r.owner, r.description].join(' ').toLocaleLowerCase('de').includes(q))
    .map(r => ({ r, uses: resourceUsage(r.id) }))
    .sort((a, b) => b.uses.length - a.uses.length || a.r.name.localeCompare(b.r.name, 'de'));
  const unused = w.resources.filter(r => !resourceUsage(r.id).length).length;
  const missing = unlistedRoles(w);
  return `<section class="page-head">
      <div><span class="eyebrow">Verzeichnis</span><h1>Rollen, Systeme & Daten</h1><p class="muted">Gemeinsam genutzte Einträge über alle Prozesse hinweg. Rollen werden bei „Verantwortlich“ vorgeschlagen, Systeme, Daten und Hilfsmittel ordnest du den Schritten zu. Änderungen wirken überall.</p></div>
      ${btn('Neuer Eintrag', 'new-resource', { cls: 'primary', ico: 'plus' })}
    </section>
    ${missing.length ? `<div class="banner info">${icon('users')}<span><strong>${missing.length} ${missing.length === 1 ? 'Verantwortliche Rolle' : 'verantwortliche Rollen'}</strong> aus deinen Prozessen ${missing.length === 1 ? 'fehlt' : 'fehlen'} im Verzeichnis: ${missing.slice(0, 4).map(esc).join(', ')}${missing.length > 4 ? ' …' : ''}</span>${btn('Übernehmen', 'import-roles', { cls: 'secondary small', ico: 'plus' })}</div>` : ''}
    <section class="card">
      <header class="card-head">
        <div class="seg" role="group" aria-label="Nach Typ filtern"><button type="button" data-action="res-kind" data-value="all" aria-pressed="${S.resKind === 'all'}">Alle <span class="count">${w.resources.length}</span></button>${Object.entries(RESOURCE_KINDS).map(([k, v]) => `<button type="button" data-action="res-kind" data-value="${k}" aria-pressed="${S.resKind === k}">${icon(kindIcon(k))}${v.split(' / ')[0]} <span class="count">${counts[k]}</span></button>`).join('')}</div>
        <div class="search-input small">${icon('search')}<input id="res-search" type="search" value="${esc(S.resQuery)}" placeholder="Suchen …" aria-label="Einträge durchsuchen"></div>
      </header>
      ${list.length ? `<div class="table-scroll"><table class="grid readonly-grid"><thead><tr><th>Name</th><th>Typ</th><th>Verantwortung</th><th>Verwendet in</th><th><span class="sr-only">Aktionen</span></th></tr></thead><tbody>${list.map(({ r, uses }) => `<tr>
        <td><button type="button" class="res-name" data-action="edit-resource" data-id="${r.id}"><span class="linked-icon">${icon(kindIcon(r.kind))}</span><span><strong>${esc(r.name)}</strong>${r.description ? `<small>${esc(r.description.slice(0, 90))}${r.description.length > 90 ? '…' : ''}</small>` : ''}</span></button></td>
        <td>${esc(RESOURCE_KINDS[r.kind])}</td><td>${esc(r.owner || '–')}</td>
        <td>${uses.length ? `<div class="chips">${uses.slice(0, 3).map(u => `<a class="chip" href="${hrefFor({ view: 'process', id: u.p.id })}" data-tip="${esc(u.steps.map(s => s.title).join(', '))}">${esc(u.p.title)}${u.steps.length ? ` <span class="count">${u.steps.length}</span>` : ''}</a>`).join('')}${uses.length > 3 ? `<span class="chip muted">+${uses.length - 3}</span>` : ''}</div>` : '<span class="muted small">nicht verwendet</span>'}</td>
        <td class="actions">${iconBtn('edit', 'edit-resource', `${r.name} bearbeiten`, `data-id="${r.id}"`)}${iconBtn('trash', 'delete-resource', `${r.name} löschen`, `data-id="${r.id}"`)}</td>
      </tr>`).join('')}</tbody></table></div>` : `<div class="empty-mini">${icon('box')}<span>${w.resources.length ? 'Keine passenden Einträge.' : 'Noch keine Einträge. Lege sie direkt im Schritt unter „Systeme & Daten“ an oder hier über „Neuer Eintrag“.'}</span></div>`}
      ${unused ? `<p class="muted small">${unused} ${unused === 1 ? 'Eintrag wird' : 'Einträge werden'} in keinem Prozess verwendet.</p>` : ''}
    </section>`;
}

export function settingsView() {
  const bytes = (() => { try { return S.store.bytes(); } catch { return 0; } })();
  const theme = (v, label, ico) => `<button type="button" role="radio" aria-checked="${S.prefs.theme === v}" data-action="set-theme" data-value="${v}">${icon(ico)}${label}</button>`;
  const repo = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(REPOSITORY_URL) ? REPOSITORY_URL : '';
  return `<section class="page-head"><div><span class="eyebrow">Einstellungen</span><h1>Daten & Darstellung</h1></div></section>
    <div class="settings-grid">
      <section class="card">
        <header class="card-head"><h2>${icon('lock')}Deine Daten</h2></header>
        <p>Alle Prozesse werden <strong>ausschließlich in diesem Browser</strong> auf diesem Gerät gespeichert – automatisch bei jeder Änderung. Es gibt keinen Server, kein Konto und keine Synchronisierung.</p>
        <div class="storage-meter"><div class="progress thin"><span style="width:${Math.min(100, bytes / MAX_BYTES * 100)}%"></span></div><small>${fmt.bytes(bytes)} von ${fmt.bytes(MAX_BYTES)} belegt · ${S.workspace.processes.length} Prozesse · ${S.workspace.resources.length} Einträge</small></div>
        <div class="button-row">${btn('Sicherung herunterladen', 'export-workspace', { cls: 'primary', ico: 'download' })}${btn('Sicherung oder Prozess importieren', 'import', { ico: 'upload' })}</div>
        <p class="note">${icon('info')}Browserbereinigung, private Fenster oder ein anderer Browser bzw. eine andere Domain bedeuten einen anderen Speicher. Lade vor solchen Wechseln eine Sicherung herunter.</p>
      </section>
      <section class="card">
        <header class="card-head"><h2>${icon('sun')}Darstellung</h2></header>
        <div class="seg wide" role="radiogroup" aria-label="Farbschema">${theme('system', 'System', 'monitor')}${theme('light', 'Hell', 'sun')}${theme('dark', 'Dunkel', 'moon')}</div>
        <p class="muted small">Die Auswahl wird ebenfalls nur in diesem Browser gespeichert.</p>
        <header class="card-head spaced"><h2>${icon('sparkle')}Beispiele</h2></header>
        <p class="muted">Fiktive, vollständig analysierte Beispielprozesse zum Ausprobieren. Sie werden zu deinen Prozessen hinzugefügt.</p>
        ${btn('Beispielprozesse hinzufügen', 'load-demo', { ico: 'plus' })}
      </section>
      <section class="card">
        <header class="card-head"><h2>${icon('shield')}Datenschutz</h2></header>
        <p>Rewinde ist eine öffentliche Projektpräsentation. Verwende zum Ausprobieren bitte Beispieldaten.</p>
        <div class="button-row">${btn('Datenschutzhinweise', 'privacy', { ico: 'shield' })}${btn('Alle Browserdaten löschen', 'clear-browser', { cls: 'ghost danger-text', ico: 'trash' })}</div>
      </section>
      <section class="card">
        <header class="card-head"><h2>${icon('info')}Über Rewinde</h2></header>
        <p>Version ${APP_VERSION} · Open Source unter MIT-Lizenz.</p>
        <div class="button-row">${btn('Anleitung & Tastenkürzel', 'guide', { ico: 'keyboard' })}${repo ? `<a class="btn secondary" href="${esc(repo)}" target="_blank" rel="noopener noreferrer">${icon('github')}<span>Quellcode auf GitHub</span></a>` : ''}</div>
      </section>
    </div>`;
}
