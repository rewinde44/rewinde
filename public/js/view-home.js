// Overview: portfolio KPIs, priorities and the process map. Welcome screen when empty.
import { S, hrefFor } from './core.js';
import { analyze, insights, formatDuration } from './analysis.js';
import { esc, icon, btn, fmt } from './ui.js';

export function homeView() {
  const w = S.workspace;
  if (!w.processes.length) return welcome();
  const rows = w.processes.map(p => {
    const a = analyze(p, w.resources);
    const list = insights(p, a);
    return { p, a, issues: list.filter(i => i.level === 'critical' || i.level === 'warning').length, savings: a.automation.annualCost + a.waste.annualCost };
  });
  const totalCost = rows.reduce((t, r) => t + (r.a.runs ? r.a.annualCost : 0), 0);
  const totalSavings = rows.reduce((t, r) => t + (r.a.runs ? r.savings : 0), 0);
  const avgMaturity = Math.round(rows.reduce((t, r) => t + r.a.maturity.percent, 0) / rows.length);
  const steps = w.processes.reduce((t, p) => t + p.steps.length, 0);
  const withFreq = rows.filter(r => r.a.runs).length;
  const q = S.homeQuery.trim().toLocaleLowerCase('de');
  const sorters = {
    updated: (x, y) => new Date(y.p.updatedAt) - new Date(x.p.updatedAt),
    name: (x, y) => x.p.title.localeCompare(y.p.title, 'de'),
    cost: (x, y) => y.a.annualCost - x.a.annualCost,
    savings: (x, y) => y.savings - x.savings,
    maturity: (x, y) => x.a.maturity.percent - y.a.maturity.percent
  };
  const visible = rows.filter(r => !q || [r.p.title, r.p.category, r.p.owner].join(' ').toLocaleLowerCase('de').includes(q)).sort(sorters[S.homeSort] || sorters.updated);
  const ranked = rows.filter(r => r.savings > 0).sort((x, y) => y.savings - x.savings).slice(0, 6);
  const maxSavings = ranked[0]?.savings || 1;
  return `<section class="page-head">
      <div><span class="eyebrow">Übersicht</span><h1>Deine Prozesslandschaft</h1><p class="muted">${w.processes.length} ${w.processes.length === 1 ? 'Prozess' : 'Prozesse'} mit ${steps} Schritten · ${w.resources.length} Systeme, Daten und Ressourcen</p></div>
      ${btn('Neuer Prozess', 'new-process', { cls: 'primary', ico: 'plus' })}
    </section>
    <section class="tiles">
      <div class="tile"><span class="tile-label">${icon('euro')}Prozesskosten / Jahr</span><strong class="tile-value">${withFreq ? fmt.moneyShort(totalCost) : '–'}</strong><span class="tile-sub">${withFreq ? `aus ${withFreq} von ${rows.length} Prozessen mit Häufigkeit` : 'Häufigkeiten angeben'}</span></div>
      <div class="tile accent"><span class="tile-label">${icon('zap')}Einsparpotenzial / Jahr</span><strong class="tile-value">${withFreq ? fmt.moneyShort(totalSavings) : '–'}</strong><span class="tile-sub">Automatisierung & Verschwendung</span></div>
      <div class="tile"><span class="tile-label">${icon('alert')}Offene Hinweise</span><strong class="tile-value">${rows.reduce((t, r) => t + r.issues, 0)}</strong><span class="tile-sub">Engpässe, Nacharbeit, Übergaben</span></div>
      <div class="tile"><span class="tile-label">${icon('check')}Ø Dokumentationsgrad</span><strong class="tile-value">${avgMaturity} %</strong><span class="tile-sub"><span class="progress thin"><span style="width:${avgMaturity}%"></span></span></span></div>
    </section>
    <div class="home-grid">
      <section class="card">
        <header class="card-head"><h2>${icon('flow')}Prozesse</h2>
          <div class="toolbar"><div class="search-input small">${icon('search')}<input id="home-search" type="search" value="${esc(S.homeQuery)}" placeholder="Filtern …" aria-label="Prozesse filtern"></div>
          <label class="select-inline"><span class="sr-only">Sortieren</span><select id="home-sort" aria-label="Sortieren">${Object.entries({ updated: 'Zuletzt bearbeitet', name: 'Name', cost: 'Kosten', savings: 'Potenzial', maturity: 'Dokumentationsgrad' }).map(([k, v]) => `<option value="${k}" ${S.homeSort === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        </header>
        ${visible.length ? `<div class="process-cards">${visible.map(processCard).join('')}</div>` : `<div class="empty-mini">${icon('search')}<span>Keine Treffer für „${esc(S.homeQuery)}“.</span></div>`}
      </section>
      <aside class="card">
        <header class="card-head"><h2>${icon('target')}Wo es sich lohnt</h2></header>
        ${ranked.length ? `<p class="muted small">Geschätztes Einsparpotenzial pro ${withFreq ? 'Jahr' : 'Durchlauf'}</p><div class="hbars compact">${ranked.map(r => `<a class="hbar-row" href="${hrefFor({ view: 'process', id: r.p.id, tab: 'analysis' })}" data-tip="${esc(r.p.title)}: ${r.a.runs ? fmt.money(r.savings) + ' pro Jahr' : 'Häufigkeit fehlt'}"><span class="hbar-label">${esc(r.p.title)}</span><span class="hbar-track"><span class="hbar-seg" style="width:${r.savings / maxSavings * 100}%;background:var(--cat-1)"></span><span class="hbar-value">${fmt.moneyShort(r.savings)}</span></span></a>`).join('')}</div>` : `<div class="empty-mini">${icon('bulb')}<span>Bewerte Wertbeitrag und Automatisierungspotenzial, und gib Häufigkeiten an. Dann zeigt Rewinde, wo sich Verbesserungen am meisten lohnen.</span></div>`}
        <div class="privacy-note">${icon('lock')}<div><strong>Deine Daten bleiben bei dir.</strong><span>Alles wird nur in diesem Browser gespeichert. Sichere regelmäßig über <a href="#/einstellungen">Einstellungen</a>.</span></div></div>
      </aside>
    </div>`;
}

function processCard({ p, a, issues }) {
  return `<a class="process-card" href="${hrefFor({ view: 'process', id: p.id })}">
    <div class="pc-head"><span class="eyebrow">${esc(p.category || 'Prozess')}</span>${issues ? `<span class="pill warn" title="Offene Hinweise">${icon('alert')}${issues}</span>` : ''}</div>
    <h3>${esc(p.title)}</h3>
    <p class="pc-goal">${icon('flag')}${esc(p.steps.find(s => s.kind === 'goal').title)}</p>
    <dl class="pc-stats"><div><dt>Durchlaufzeit</dt><dd>${a.timesKnown ? formatDuration(a.leadTime) : '–'}</dd></div><div><dt>Kosten / Jahr</dt><dd>${a.runs && a.timesKnown ? fmt.moneyShort(a.annualCost) : '–'}</dd></div><div><dt>Schritte</dt><dd>${p.steps.length}</dd></div></dl>
    <div class="pc-foot"><span class="progress thin" title="Dokumentationsgrad ${a.maturity.percent} %"><span style="width:${a.maturity.percent}%"></span></span><small>${a.maturity.percent} % · ${fmt.relative(p.updatedAt)}</small></div>
  </a>`;
}

function welcome() {
  return `<section class="welcome">
    <div class="welcome-hero">
      <img src="/favicon.svg" alt="" width="64" height="64">
      <h1>Prozesse vom Ergebnis her verstehen.</h1>
      <p class="lead">Rewinde hilft dir, Geschäftsprozesse rückwärts zu modellieren, Engpässe sichtbar zu machen und Verbesserungen zu bewerten – direkt im Browser, ohne Konto und ohne dass deine Daten dein Gerät verlassen.</p>
      <div class="welcome-actions">${btn('Ersten Prozess anlegen', 'new-process', { cls: 'primary large', ico: 'plus' })}${btn('Beispiele ansehen', 'load-demo', { cls: 'secondary large', ico: 'sparkle' })}${btn('Sicherung importieren', 'import', { cls: 'ghost large', ico: 'upload' })}</div>
    </div>
    <ol class="how">
      <li><span>1</span><div><h3>Ergebnis festlegen</h3><p>Beschreibe den gewünschten Endzustand, z. B. „Rechnung ist fehlerfrei bezahlt“.</p></div></li>
      <li><span>2</span><div><h3>Rückwärts fragen</h3><p>Was muss unmittelbar vorher erfüllt sein? Wiederhole die Frage bis zum Auslöser.</p></div></li>
      <li><span>3</span><div><h3>Analysieren & verbessern</h3><p>Zeiten, Rollen und Systeme ergänzen – Rewinde zeigt Engpässe, Kosten und Potenziale.</p></div></li>
    </ol>
    <p class="privacy-line">${icon('lock')}Keine Anmeldung, keine Cloud, kein Tracking. Daten bleiben in diesem Browser. <button type="button" class="link-btn" data-action="privacy">Datenschutz</button></p>
  </section>`;
}
