// Analysis tab: KPIs, recommendations, where time goes, value mix, roles, scenario and maturity.
import { S, render } from './core.js';
import { analyze, insights, applyScenario, formatDuration, effortOf, AUTOMATION_FACTOR } from './analysis.js';
import { VALUE_CLASSES, PERIODS } from './domain.js';
import { esc, icon, btn, fmt, $ } from './ui.js';

const LEVEL = { critical: ['alert', 'Kritisch'], warning: ['alert', 'Wichtig'], tip: ['bulb', 'Chance'], info: ['info', 'Hinweis'] };
const name = s => s?.title.trim() || 'Unbenannter Schritt';

function tile(label, value, sub, tip, ico) {
  return `<div class="tile" ${tip ? `data-tip="${esc(tip)}"` : ''}><span class="tile-label">${icon(ico)}${label}</span><strong class="tile-value">${value}</strong>${sub ? `<span class="tile-sub">${sub}</span>` : ''}</div>`;
}

export function analysisView(p, a) {
  const list = insights(p, a);
  const byId = new Map(p.steps.map(s => [s.id, s]));
  const runsText = a.runs ? `${fmt.num(p.frequency.count)} ${PERIODS[p.frequency.period]} · ${fmt.money(p.hourlyRate)}/Std.` : 'Häufigkeit fehlt';
  return `<div class="analysis">
    <section class="tiles">
      ${tile('Durchlaufzeit', a.timesKnown ? formatDuration(a.leadTime) : '–', a.timesKnown ? `davon ${formatDuration(a.cpWait, { empty: '0 Min.' })} Liegezeit` : 'Zeiten erfassen', 'Längster Weg vom Auslöser zum Ergebnis (kritischer Pfad). 1 Tag = 8 Arbeitsstunden.', 'clock')}
      ${tile('Aufwand je Durchlauf', a.timesKnown ? formatDuration(a.effort) : '–', a.reworkMinutes > 0 ? `inkl. ${formatDuration(a.reworkMinutes)} Nacharbeit` : `${a.stepCount} Schritte`, 'Summe aller Bearbeitungszeiten inklusive erwarteter Nacharbeit.', 'person')}
      ${tile('Flusseffizienz', a.flowEfficiency === null ? '–' : fmt.pct(a.flowEfficiency), 'aktive Zeit am kritischen Pfad', 'Anteil der aktiven Bearbeitung an der Durchlaufzeit. Werte unter 25 % sind typisch für Prozesse mit vielen Wartezeiten.', 'zap')}
      ${tile('Prozesskosten / Jahr', a.runs && a.timesKnown ? fmt.money(a.annualCost) : '–', a.runs ? `${fmt.num(a.annualHours)} Std. · ${runsText}` : `<button type="button" class="link-btn" data-action="process-settings">Häufigkeit angeben</button>`, 'Aufwand × Stundensatz × Durchläufe pro Jahr', 'euro')}
      ${tile('Übergaben', a.handoffs.length, `${a.roles.filter(r => r.assigned).length} beteiligte Rollen`, 'Wechsel der Verantwortung zwischen aufeinanderfolgenden Schritten', 'handoff')}
      ${tile('Systembrüche', a.mediaBreaks.length, `${a.systems} Systeme im Einsatz`, 'Übergänge, bei denen die Folgeschritte mit anderen Systemen arbeiten', 'software')}
    </section>

    <div class="analysis-grid">
      <section class="card span-2">
        <header class="card-head"><h2>${icon('sparkle')}Erkenntnisse & Empfehlungen</h2><span class="muted small">Automatisch aus deinen Angaben abgeleitet</span></header>
        ${list.length ? `<ul class="insights">${list.map(i => `<li class="insight lvl-${i.level}"><span class="insight-icon">${icon(LEVEL[i.level][0])}</span><div><span class="insight-level">${LEVEL[i.level][1]}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div>${i.stepId && byId.has(i.stepId) ? btn('Zum Schritt', 'select-step', { cls: 'ghost small', attrs: `data-id="${i.stepId}"`, ico: 'arrowRight' }) : ''}</li>`).join('')}</ul>` : `<div class="empty-mini">${icon('check')}<span>Keine Auffälligkeiten. Der Prozess ist gut dokumentiert.</span></div>`}
      </section>

      <section class="card span-2">
        <header class="card-head"><h2>${icon('clock')}Wo geht die Zeit hin?</h2>${timeLegend()}</header>
        ${timeChart(p, a)}
      </section>

      <section class="card">
        <header class="card-head"><h2>${icon('layers')}Wertbeitrag</h2></header>
        ${valueChart(a)}
      </section>

      <section class="card">
        <header class="card-head"><h2>${icon('users')}Aufwand nach Rolle</h2></header>
        ${rolesChart(a)}
      </section>

      <section class="card span-2 scenario" id="scenario">
        <header class="card-head"><h2>${icon('sliders')}Was wäre, wenn …?</h2><span class="muted small">Szenario-Rechner · verändert keine Daten</span></header>
        <div class="scenario-grid">
          <div class="levers">
            ${lever('automation', 'Automatisierungspotenzial umsetzen', `Hoch ${AUTOMATION_FACTOR.high * 100} %, mittel ${AUTOMATION_FACTOR.medium * 100} %, gering ${AUTOMATION_FACTOR.low * 100} % der Bearbeitungszeit${unrated(p) ? `. <b class="warn-text">${unrated(p)} von ${p.steps.filter(x => x.kind === 'activity').length} Aktivitäten ohne Bewertung – dort wirkt der Hebel nicht.</b>` : ''}`)}
            ${lever('waitReduction', 'Liegezeiten verkürzen', 'Verkürzt die Durchlaufzeit. Warten kostet keine Arbeitszeit, daher keine Kostenwirkung.')}
            ${lever('reworkReduction', 'Nacharbeit senken', 'z. B. durch Checklisten und klare Eingangskriterien')}
            <label class="switch"><input type="checkbox" id="lever-removeWaste" data-lever="removeWaste" ${S.scenario.removeWaste ? 'checked' : ''}><span></span>Verschwendung eliminieren</label>
          </div>
          <div id="scenario-result">${scenarioResult(p, a)}</div>
        </div>
      </section>

      <section class="card span-2">
        <header class="card-head"><h2>${icon('check')}Dokumentationsgrad</h2><span class="maturity-value">${a.maturity.percent} %</span></header>
        <div class="progress" role="progressbar" aria-valuenow="${a.maturity.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Dokumentationsgrad"><span style="width:${a.maturity.percent}%"></span></div>
        ${a.maturity.open.length ? `<p class="muted small">${a.maturity.done} von ${a.maturity.total} Angaben vorhanden. Die nächsten Schritte:</p><ul class="todo">${a.maturity.open.slice(0, 8).map(c => `<li>${c.stepId ? `<button type="button" class="link-btn" data-action="open-editor" data-id="${c.stepId}">${esc(c.label)}</button>` : `<button type="button" class="link-btn" data-action="process-settings">${esc(c.label)}</button>`}</li>`).join('')}</ul>${a.maturity.open.length > 8 ? `<p class="muted small">… und ${a.maturity.open.length - 8} weitere.</p>` : ''}` : `<p class="muted">${icon('check')} Alle Angaben sind vorhanden.</p>`}
      </section>
    </div>
    <p class="footnote">Alle Werte werden lokal in deinem Browser berechnet. Ein Arbeitstag entspricht 8 Stunden. Einsparpotenziale sind Schätzungen auf Basis deiner Bewertung und ersetzen keine Wirtschaftlichkeitsprüfung.</p>
  </div>`;
}

const timeLegend = () => `<div class="legend"><span class="legend-item"><i style="background:var(--cat-1)"></i>Bearbeitung</span><span class="legend-item"><i style="background:var(--cat-2)"></i>Liegezeit</span></div>`;

function timeChart(p, a) {
  const rows = p.steps.map(s => ({ s, work: effortOf(s), wait: s.waitMinutes || 0 })).filter(r => r.work + r.wait > 0).sort((x, y) => (y.work + y.wait) - (x.work + x.wait));
  if (!rows.length) return `<div class="empty-mini">${icon('clock')}<span>Erfasse Bearbeitungs- und Liegezeiten im Schritt unter „Zeit & Wert“ oder in der <a href="#/prozess/${encodeURIComponent(p.id)}/tabelle">Tabelle</a>.</span></div>`;
  const max = Math.max(...rows.map(r => r.work + r.wait));
  const shown = rows.slice(0, 12);
  return `<div class="hbars">${shown.map(({ s, work, wait }) => {
    const tip = `<strong>${esc(name(s))}</strong><br>Bearbeitung: ${formatDuration(work)}${s.reworkRate ? ` (inkl. ${s.reworkRate} % Nacharbeit)` : ''}<br>Liegezeit: ${formatDuration(wait, { empty: '0 Min.' })}${a.critical.has(s.id) ? '<br>Liegt auf dem kritischen Pfad' : ''}`;
    return `<button type="button" class="hbar-row" data-action="open-editor" data-id="${s.id}" data-tip="${esc(tip)}" data-tip-html="true">
      <span class="hbar-label">${esc(name(s))}${a.critical.has(s.id) ? '<em class="crit-tag">kritisch</em>' : ''}</span>
      <span class="hbar-track"><span class="hbar-seg" style="width:${work / max * 100}%;background:var(--cat-1)"></span>${wait ? `<span class="hbar-seg" style="width:${wait / max * 100}%;background:var(--cat-2)"></span>` : ''}<span class="hbar-value">${formatDuration(work + wait)}</span></span>
    </button>`;
  }).join('')}</div>${rows.length > shown.length ? `<p class="muted small">${rows.length - shown.length} weitere Schritte mit geringerem Zeitanteil.</p>` : ''}`;
}

function valueChart(a) {
  const total = Object.values(a.valueMix).reduce((x, y) => x + y, 0);
  if (!total) return `<div class="empty-mini">${icon('layers')}<span>Sobald Bearbeitungszeiten erfasst sind, zeigt die Wertanalyse, welcher Anteil dem Kunden nützt.</span></div>`;
  const order = [['value', 'var(--c-value)'], ['support', 'var(--c-support)'], ['waste', 'var(--c-waste)'], ['unrated', 'var(--c-none)']].filter(([k]) => a.valueMix[k] > 0);
  return `<div class="stackbar" role="img" aria-label="${order.map(([k]) => `${VALUE_CLASSES[k]} ${Math.round(a.valueMix[k] / total * 100)} %`).join(', ')}">${order.map(([k, c]) => `<span style="flex:${a.valueMix[k]};background:${c}" data-tip="${esc(VALUE_CLASSES[k])}: ${formatDuration(a.valueMix[k])} (${Math.round(a.valueMix[k] / total * 100)} %)"></span>`).join('')}</div>
    <ul class="value-legend">${order.map(([k, c]) => `<li><i style="background:${c}"></i><span>${VALUE_CLASSES[k]}</span><strong>${Math.round(a.valueMix[k] / total * 100)} %</strong><small>${formatDuration(a.valueMix[k])}</small></li>`).join('')}</ul>
    ${a.valueMix.waste ? `<p class="note">${icon('bulb')}Verschwendung kostet ${a.runs ? `rund <b>${fmt.money(a.waste.annualCost)}</b> pro Jahr` : `<b>${formatDuration(a.valueMix.waste)}</b> pro Durchlauf`}.</p>` : ''}`;
}

function rolesChart(a) {
  const roles = a.roles.filter(r => r.minutes > 0);
  if (!roles.length) return `<div class="empty-mini">${icon('users')}<span>Verantwortliche und Zeiten erfassen, um die Arbeitsverteilung zu sehen.</span></div>`;
  const max = roles[0].minutes;
  return `<div class="hbars compact">${roles.slice(0, 8).map(r => `<div class="hbar-row static" data-tip="${esc(r.name)}: ${formatDuration(r.minutes)} in ${r.steps} ${r.steps === 1 ? 'Schritt' : 'Schritten'}"><span class="hbar-label">${esc(r.name)}</span><span class="hbar-track"><span class="hbar-seg" style="width:${r.minutes / max * 100}%;background:${r.assigned ? 'var(--cat-1)' : 'var(--c-none)'}"></span><span class="hbar-value">${Math.round(r.minutes / a.effort * 100)} %</span></span></div>`).join('')}</div>`;
}

/** Activities whose automation potential has not been assessed yet. */
const unrated = p => p.steps.filter(x => x.kind === 'activity' && x.assessment.potential === 'unchecked').length;

/** Savings per lever, applied one after another so the parts add up to the total. */
function contributions(p, a) {
  const sc = S.scenario, order = [
    ['removeWaste', 'Verschwendung eliminieren', { removeWaste: sc.removeWaste }],
    ['automation', 'Automatisierung', { automation: sc.automation }],
    ['reworkReduction', 'Nacharbeit senken', { reworkReduction: sc.reworkReduction }],
    ['waitReduction', 'Liegezeiten verkürzen', { waitReduction: sc.waitReduction }]
  ];
  let levers = {}, prev = a;
  return order.map(([key, label, part]) => {
    levers = { ...levers, ...part };
    const next = analyze(applyScenario(p, levers), S.workspace.resources);
    const item = { key, label, cost: prev.annualCost - next.annualCost, lead: prev.leadTime - next.leadTime };
    prev = next;
    return item;
  });
}

function lever(key, label, hint) {
  const v = Math.round(S.scenario[key] * 100);
  return `<label class="lever"><span class="lever-head"><span>${label}</span><output id="out-${key}">${v} %</output></span><input type="range" min="0" max="100" step="5" value="${v}" data-lever="${key}" id="lever-${key}"><small>${hint}</small></label>`;
}

export function scenarioResult(p, a) {
  const b = analyze(applyScenario(p, S.scenario), S.workspace.resources);
  const row = (label, before, after, format, better = 'lower') => {
    const diff = before ? (after - before) / before : 0;
    const good = better === 'lower' ? diff < -0.005 : diff > 0.005;
    return `<div class="compare-row"><span class="compare-label">${label}</span><span class="compare-before">${format(before)}</span>${icon('arrowRight')}<strong class="compare-after">${format(after)}</strong><span class="delta ${good ? 'good' : Math.abs(diff) < 0.005 ? 'flat' : 'bad'}">${Math.abs(diff) < 0.005 ? '±0 %' : `${diff > 0 ? '+' : '−'}${Math.round(Math.abs(diff) * 100)} %`}</span></div>`;
  };
  if (!a.timesKnown) return `<div class="empty-mini">${icon('sliders')}<span>Für das Szenario werden Bearbeitungs- und Liegezeiten benötigt.</span></div>`;
  const savedCost = a.annualCost - b.annualCost, savedHours = a.annualHours - b.annualHours;
  return `<div class="compare">
    ${row('Durchlaufzeit', a.leadTime, b.leadTime, v => formatDuration(v, { empty: '0 Min.' }))}
    ${row('Aufwand je Durchlauf', a.effort, b.effort, v => formatDuration(v, { empty: '0 Min.' }))}
    ${row('Flusseffizienz', a.flowEfficiency || 0, b.flowEfficiency || 0, fmt.pct, 'higher')}
    ${a.runs ? row('Kosten pro Jahr', a.annualCost, b.annualCost, fmt.money) : ''}
  </div>
  ${a.runs ? `<div class="savings"><span>Mögliche Entlastung</span><strong>${fmt.money(savedCost)}</strong><small>bzw. ${fmt.num(savedHours)} Arbeitsstunden pro Jahr${savedHours >= 1600 ? ` (≈ ${fmt.num(savedHours / 1600, 1)} Vollzeitstellen)` : ''}</small>
    <ul class="savings-parts">${contributions(p, a).map(c => `<li><span>${c.label}</span><b>${c.key === 'waitReduction' ? (c.lead > 0.5 ? `−${formatDuration(c.lead)} Durchlaufzeit` : '–') : fmt.money(c.cost)}</b></li>`).join('')}</ul></div>` : `<p class="note">${icon('info')}Mit einer <button type="button" class="link-btn" data-action="process-settings">Häufigkeit</button> berechnet Rewinde die jährliche Entlastung.</p>`}`;
}

export function onScenarioInput(el, final) {
  const key = el.dataset.lever;
  if (!key) return false;
  S.scenario[key] = el.type === 'checkbox' ? el.checked : Number(el.value) / 100;
  const out = $('#out-' + key);
  if (out) out.textContent = Math.round(S.scenario[key] * 100) + ' %';
  const p = S.workspace.processes.find(x => x.id === S.route.id);
  const target = $('#scenario-result');
  if (target) target.innerHTML = scenarioResult(p, analyze(p, S.workspace.resources));
  if (final && el.type === 'checkbox') render();
  return true;
}

