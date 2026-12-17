// Table tab: fast data entry for all steps of a process.
import { ordered, KINDS, VALUE_CLASSES, POTENTIALS } from './domain.js';
import { formatDuration, effortOf } from './analysis.js';
import { esc, icon } from './ui.js';

const opt = (map, current) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === current ? 'selected' : ''}>${v}</option>`).join('');

export function tableView(p, a) {
  const steps = ordered(p);
  const cell = (s, f, attrs = '') => `data-bind="step" data-id="${s.id}" data-field="${f}" id="t-${s.id}-${f.replace('.', '-')}" ${attrs}`;
  const totals = steps.reduce((t, s) => ({ minutes: t.minutes + s.minutes, wait: t.wait + s.waitMinutes, effort: t.effort + effortOf(s) }), { minutes: 0, wait: 0, effort: 0 });
  return `<section class="card table-card">
    <header class="card-head"><h2>${icon('table')}Alle Schritte</h2><span class="muted small">Änderungen werden beim Verlassen eines Feldes gespeichert. Zeiten z. B. als „15“, „2 Std.“ oder „1 Tag“.</span></header>
    <div class="table-scroll" data-keep-scroll="table">
    <table class="grid">
      <thead><tr><th class="num">#</th><th>Schritt</th><th>Verantwortlich</th><th class="num">Bearbeitung</th><th class="num">Liegezeit</th><th class="num">Nacharbeit</th><th>Wertbeitrag</th><th>Potenzial</th><th><span class="sr-only">Öffnen</span></th></tr></thead>
      <tbody>${steps.map((s, i) => `<tr class="${a.critical.has(s.id) ? 'crit-row' : ''}">
        <td class="num"><span class="row-index" style="--accent:var(--kind-${s.kind})" title="${KINDS[s.kind]}">${i + 1}</span></td>
        <td><input class="cell wide" ${cell(s, 'title', 'data-kind="text-change"')} value="${esc(s.title)}" maxlength="200" aria-label="Bezeichnung Schritt ${i + 1}" placeholder="Unbenannter Schritt"></td>
        <td><input class="cell" ${cell(s, 'owner', 'data-kind="text-change" list="owners-table"')} value="${esc(s.owner)}" maxlength="200" aria-label="Verantwortung Schritt ${i + 1}" placeholder="–"></td>
        <td class="num"><input class="cell num" ${cell(s, 'minutes', 'data-kind="duration"')} value="${s.minutes ? esc(formatDuration(s.minutes)) : ''}" aria-label="Bearbeitungszeit Schritt ${i + 1}" placeholder="–"></td>
        <td class="num"><input class="cell num" ${cell(s, 'waitMinutes', 'data-kind="duration"')} value="${s.waitMinutes ? esc(formatDuration(s.waitMinutes)) : ''}" aria-label="Liegezeit Schritt ${i + 1}" placeholder="–"></td>
        <td class="num">${s.kind === 'activity' ? `<div class="input-suffix small"><input class="cell num" type="number" min="0" max="100" ${cell(s, 'reworkRate', 'data-kind="number"')} value="${s.reworkRate || ''}" aria-label="Nacharbeit Schritt ${i + 1} in Prozent" placeholder="0"><span>%</span></div>` : '<span class="muted">–</span>'}</td>
        <td>${s.kind === 'activity' ? `<select class="cell" ${cell(s, 'value', 'data-kind="select"')} aria-label="Wertbeitrag Schritt ${i + 1}">${opt(VALUE_CLASSES, s.value)}</select>` : '<span class="muted">–</span>'}</td>
        <td>${s.kind === 'activity' ? `<select class="cell" ${cell(s, 'assessment.potential', 'data-kind="select"')} aria-label="Potenzial Schritt ${i + 1}">${opt(POTENTIALS, s.assessment.potential)}</select>` : '<span class="muted">–</span>'}</td>
        <td><button type="button" class="icon-btn" data-action="select-step" data-id="${s.id}" aria-label="${esc(s.title || 'Schritt')} im Ablauf öffnen" data-tip="Im Ablauf öffnen">${icon('arrowRight')}</button></td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td></td><td colspan="2"><strong>Summe</strong> <span class="muted small">· Aufwand inkl. Nacharbeit ${formatDuration(totals.effort, { empty: '0 Min.' })}</span></td><td class="num"><strong>${formatDuration(totals.minutes, { empty: '–' })}</strong></td><td class="num"><strong>${formatDuration(totals.wait, { empty: '–' })}</strong></td><td colspan="4"></td></tr></tfoot>
    </table></div>
    <datalist id="owners-table">${[...new Set(steps.map(s => s.owner.trim()).filter(Boolean))].map(o => `<option value="${esc(o)}">`).join('')}</datalist>
    <p class="muted small legend-note"><span class="crit-swatch inline"></span> Hervorgehobene Zeilen liegen auf dem kritischen Pfad.</p>
  </section>`;
}
