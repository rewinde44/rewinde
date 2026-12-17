// Dialogs and workspace-level actions.
import { S, on, mutate, mutateProcess, navigate, render, currentProcess, hrefFor, undo, dispatch } from './core.js';
import { newProcess, duplicateProcess, remapIds, mergeResources, normalizeWorkspace, uid, RESOURCE_KINDS, PERIODS, goalOf, SCHEMA_VERSION, roleNames, ensureRole, renameOwner, unlistedRoles, nameKey, canonicalRole, LINKABLE_KINDS } from './domain.js';
import { TEMPLATES, demoWorkspace } from './templates.js';
import { documentationFile, documentationMarkup, reportStyles, csvFile, diagramSvg, bpmnFile, processJson, workspaceJson, slug } from './reports.js';
import { privacyContent } from './privacy.js';
import { esc, icon, btn, openModal, closeModal, modalHead, confirmDialog, toast, download, RESOURCE_ICON, $, $$ } from './ui.js';
import { registerCombo } from './combo.js';

const comboAttrs = kind => `data-combo="${kind}" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off"`;
const ownerInput = value => `<input name="owner" maxlength="200" value="${esc(value)}" ${comboAttrs('role')} placeholder="Rolle oder Team suchen oder neu eingeben">`;
import { resourceUsage } from './view-pages.js';

/* ---------- New process ---------- */

let wizardTemplate = 'blank';
on('new-process', () => { wizardTemplate = 'blank'; newProcessDialog(); });
function newProcessDialog() {
  const tpl = TEMPLATES.find(t => t.id === wizardTemplate);
  const preset = tpl ? tpl.make().process : null;
  openModal(`${modalHead('Neuer Prozess', 'Beginne mit dem Ergebnis oder starte mit einer Vorlage.')}
    <form id="new-process-form" class="modal-body" novalidate>
      <div class="template-grid" role="radiogroup" aria-label="Vorlage">
        <button type="button" role="radio" aria-checked="${wizardTemplate === 'blank'}" class="template ${wizardTemplate === 'blank' ? 'active' : ''}" data-action="pick-template" data-value="blank">${icon('target')}<strong>Vom Ergebnis aus</strong><small>Leerer Prozess, du arbeitest dich rückwärts vor</small></button>
        ${TEMPLATES.map(t => `<button type="button" role="radio" aria-checked="${wizardTemplate === t.id}" class="template ${wizardTemplate === t.id ? 'active' : ''}" data-action="pick-template" data-value="${t.id}">${icon(t.icon)}<strong>${esc(t.title)}</strong><small>${esc(t.text)}</small></button>`).join('')}
      </div>
      <div class="form-grid">
        <label class="field span-2"><span class="field-label">Name des Prozesses</span><input name="title" required maxlength="200" value="${esc(preset?.title || '')}" placeholder="z. B. Kundenauftrag abwickeln" autofocus></label>
        ${tpl ? '' : `<label class="field span-2"><span class="field-label">Gewünschtes Ergebnis</span><input name="goal" required maxlength="200" placeholder="z. B. Der Kunde hat die bestellte Ware erhalten"><small class="hint">Formuliere einen überprüfbaren Endzustand. Davon ausgehend fragst du rückwärts nach den Voraussetzungen.</small></label>`}
        <label class="field"><span class="field-label">Bereich</span><input name="category" maxlength="100" value="${esc(preset?.category || '')}" placeholder="z. B. Vertrieb"></label>
        <label class="field"><span class="field-label">Prozessverantwortung</span>${ownerInput(preset?.owner || '')}</label>
      </div>
      ${tpl ? `<p class="note">${icon('info')}Die Vorlage enthält ${preset.steps.length} Schritte${preset.steps.some(s => s.minutes) ? ' mit fiktiven Beispielwerten für Zeiten und Bewertungen' : ''}. Passe sie an deinen Prozess an.</p>` : ''}
      <span class="form-error" role="alert"></span>
    </form>
    <footer class="modal-foot">${btn('Abbrechen', 'close-modal', { cls: 'ghost' })}<button type="submit" form="new-process-form" class="btn primary">${icon('plus')}<span>Prozess anlegen</span></button></footer>`, { size: 'wide' });
}
on('pick-template', el => {
  const form = $('#new-process-form'), title = form?.elements.title.value;
  wizardTemplate = el.dataset.value;
  newProcessDialog();
  if (title && wizardTemplate === 'blank') $('#new-process-form').elements.title.value = title;
});
export function submitNewProcess(form) {
  const f = Object.fromEntries(new FormData(form));
  const title = String(f.title || '').trim(), goal = String(f.goal || '').trim();
  const err = form.querySelector('.form-error');
  if (!title) { err.textContent = 'Bitte gib dem Prozess einen Namen.'; form.elements.title.focus(); return; }
  const tpl = TEMPLATES.find(t => t.id === wizardTemplate);
  if (!tpl && !goal) { err.textContent = 'Bitte beschreibe das gewünschte Ergebnis.'; form.elements.goal.focus(); return; }
  let created;
  const res = mutate(w => {
    if (tpl) {
      const { process, resources } = tpl.make();
      Object.assign(process, { title, category: String(f.category || '').trim() || 'Allgemein', owner: String(f.owner || '').trim() });
      mergeResources(w, [process], resources);
      created = process;
    } else created = newProcess({ title, goal, category: String(f.category || '').trim() || 'Allgemein', owner: String(f.owner || '').trim() });
    created.owner = canonicalRole(w, created.owner);
    w.processes.unshift(created);
    ensureRole(w, created.owner);
  }, { label: 'Prozess angelegt', rerender: false });
  if (!res.ok) return;
  closeModal();
  navigate({ view: 'process', id: created.id });
  toast(tpl ? 'Prozess aus Vorlage angelegt' : 'Prozess angelegt – jetzt rückwärts die Voraussetzungen ergänzen');
}

/* ---------- Process settings ---------- */

/** The process an action refers to: the one named by data-id (sidebar) or the open one. */
const targetProcess = el => (el?.dataset?.id && S.workspace.processes.find(x => x.id === el.dataset.id)) || currentProcess();
let exportTarget = null;
const exportProcess = () => S.workspace.processes.find(x => x.id === exportTarget) || currentProcess();

on('process-settings', el => {
  const p = targetProcess(el);
  if (!p) return;
  const goal = goalOf(p);
  openModal(`${modalHead('Prozesseinstellungen')}
    <form id="process-settings-form" class="modal-body" data-id="${p.id}" novalidate>
      <div class="form-grid">
        <label class="field span-2"><span class="field-label">Name</span><input name="title" required maxlength="200" value="${esc(p.title)}"></label>
        <label class="field span-2"><span class="field-label">Ergebnis</span><input name="goal" maxlength="200" value="${esc(goal.title)}"></label>
        <label class="field"><span class="field-label">Bereich</span><input name="category" maxlength="100" value="${esc(p.category)}"></label>
        <label class="field"><span class="field-label">Prozessverantwortung</span>${ownerInput(p.owner)}</label>
        <label class="field span-2"><span class="field-label">Zweck & Abgrenzung</span><textarea name="description" rows="3" maxlength="10000" placeholder="Wofür gibt es den Prozess? Wo beginnt und endet er?">${esc(p.description)}</textarea></label>
      </div>
      <div class="section-title">${icon('euro')}Grundlage für Kosten und Potenziale</div>
      <div class="form-grid three">
        <label class="field"><span class="field-label">Durchläufe</span><input name="count" type="number" min="0" max="1000000" step="1" value="${p.frequency.count || ''}" placeholder="z. B. 50"></label>
        <label class="field"><span class="field-label">Zeitraum</span><select name="period">${Object.entries(PERIODS).map(([k, v]) => `<option value="${k}" ${p.frequency.period === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="field"><span class="field-label">Stundensatz (€)</span><input name="hourlyRate" type="number" min="0" max="10000" step="1" value="${p.hourlyRate}"></label>
      </div>
      <small class="hint">Ein Arbeitsjahr wird mit 220 Arbeitstagen, 52 Wochen bzw. 12 Monaten gerechnet. Der Stundensatz sollte Vollkosten je Arbeitsstunde abbilden.</small>
      <span class="form-error" role="alert"></span>
    </form>
    <footer class="modal-foot">${btn('Abbrechen', 'close-modal', { cls: 'ghost' })}<button type="submit" form="process-settings-form" class="btn primary">${icon('check')}<span>Übernehmen</span></button></footer>`, { size: 'wide' });
});
export function submitProcessSettings(form) {
  const p = targetProcess(form), f = Object.fromEntries(new FormData(form));
  if (!p) return;
  const title = String(f.title).trim();
  if (!title) { form.querySelector('.form-error').textContent = 'Der Name darf nicht leer sein.'; return; }
  const count = Number(f.count || 0), rate = Number(f.hourlyRate || 0);
  if (!Number.isFinite(count) || count < 0 || !Number.isFinite(rate) || rate < 0) { form.querySelector('.form-error').textContent = 'Bitte gültige Zahlen angeben.'; return; }
  const res = mutateProcess(p.id, (x, w) => {
    const owner = canonicalRole(w, f.owner);
    ensureRole(w, owner);
    Object.assign(x, { title, category: String(f.category).trim() || 'Allgemein', owner, description: String(f.description).trim(), hourlyRate: rate, frequency: { count, period: f.period } });
    const g = goalOf(x); if (String(f.goal).trim()) g.title = String(f.goal).trim();
  }, { label: 'Prozesseinstellungen geändert', rerender: false });
  if (res.ok) { closeModal(); render(); toast('Einstellungen übernommen'); }
}

on('duplicate-process', el => {
  const p = targetProcess(el); let copy;
  if (!p) return;
  closeMenus();
  const res = mutate(w => { copy = duplicateProcess(p); w.processes.unshift(copy); }, { label: 'Prozess dupliziert', rerender: false });
  if (res.ok) { navigate({ view: 'process', id: copy.id }); toast('Prozess dupliziert'); }
});
on('delete-process', async el => {
  const p = targetProcess(el);
  if (!p) return;
  closeMenus();
  const wasOpen = S.route.view === 'process' && S.route.id === p.id;
  if (!await confirmDialog({ title: 'Prozess löschen?', text: `„${esc(p.title)}“ wird mit allen ${p.steps.length} Schritten gelöscht. Gemeinsame Ressourcen bleiben erhalten. Du kannst das direkt danach rückgängig machen.`, confirm: 'Prozess löschen', danger: true })) return;
  const res = mutate(w => { w.processes = w.processes.filter(x => x.id !== p.id); }, { label: `„${p.title}“ gelöscht`, rerender: false });
  if (res.ok) { if (wasOpen) navigate({ view: 'home' }); else render(); toast(`„${p.title}“ gelöscht`, { action: undo }); }
});
export const closeMenus = () => $$('details.menu[open]').forEach(d => d.removeAttribute('open'));

/* ---------- Export ---------- */

on('export', el => {
  const p = targetProcess(el);
  if (!p) return;
  exportTarget = p.id;
  const option = (action, ico, title, text, tag = '') => `<button type="button" class="export-option" data-action="${action}">${icon(ico)}<span><strong>${title}${tag ? ` <em class="pill">${tag}</em>` : ''}</strong><small>${text}</small></span>${icon('download')}</button>`;
  openModal(`${modalHead('Exportieren', esc(p.title))}<div class="modal-body export-list">
    <div class="section-title">Weitergeben</div>
    ${option('export-report', 'file', 'Bericht (HTML)', 'Dokumentation mit Kennzahlen, Empfehlungen, Diagramm und allen Schritten.', 'Empfohlen')}
    ${option('export-print', 'print', 'Drucken / PDF', 'Bericht über die Druckfunktion des Browsers als PDF speichern.')}
    ${option('export-svg', 'image', 'Ablaufdiagramm (SVG)', 'Skalierbare Grafik für Präsentationen und Dokumente.')}
    <div class="section-title">Weiterverarbeiten</div>
    ${option('export-bpmn', 'code', 'BPMN 2.0 (.bpmn)', 'Für Camunda, Signavio, bpmn.io und andere Modellierungswerkzeuge.')}
    ${option('export-csv', 'table', 'Tabelle (CSV)', 'Alle Schritte mit Zeiten und Bewertungen für Excel oder Numbers.')}
    ${option('export-json', 'database', 'Rewinde-Prozessdatei (JSON)', 'Zum Teilen mit anderen Rewinde-Nutzern oder als Sicherung.')}
    <p class="muted small">${icon('lock')} Exporte entstehen lokal in deinem Browser und sind unverschlüsselt.</p>
  </div>`);
});
const exportDone = () => { closeModal(); toast('Export wurde heruntergeladen'); };
on('export-report', () => { const p = exportProcess(); download(`${slug(p.title)}-bericht.html`, documentationFile(p, S.workspace.resources), 'text/html;charset=utf-8'); exportDone(); });
on('export-svg', () => { const p = exportProcess(); download(`${slug(p.title)}.svg`, diagramSvg(p, S.workspace.resources), 'image/svg+xml'); exportDone(); });
on('export-bpmn', () => { const p = exportProcess(); download(`${slug(p.title)}.bpmn`, bpmnFile(p), 'application/xml'); exportDone(); });
on('export-csv', () => { const p = exportProcess(); download(`${slug(p.title)}.csv`, csvFile(p, S.workspace.resources), 'text/csv;charset=utf-8'); exportDone(); });
on('export-json', () => { const p = exportProcess(); download(`${slug(p.title)}.rewinde.json`, processJson(p, S.workspace.resources), 'application/json'); exportDone(); });
let printTarget = null;
on('export-print', () => { printTarget = exportProcess()?.id || null; closeModal(); preparePrint(); requestAnimationFrame(() => window.print()); });
window.addEventListener('afterprint', () => { printTarget = null; });
/** Fills the print area: the process chosen in the export dialog, else the open one (Ctrl+P). */
export function preparePrint() {
  const p = S.workspace.processes.find(x => x.id === printTarget) || currentProcess();
  $('#print-root').innerHTML = p ? `<style>${reportStyles}</style><main>${documentationMarkup(p, S.workspace.resources)}</main>` : '';
}
on('export-workspace', () => { download(`rewinde-sicherung-${new Date().toISOString().slice(0, 10)}.json`, workspaceJson(S.workspace), 'application/json'); toast('Sicherung wurde heruntergeladen'); });

/* ---------- Import ---------- */

on('import', () => $('#import-file').click());
export async function handleImport(file) {
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('Die Datei darf höchstens 10 MB groß sein.');
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('Die Datei ist keine gültige JSON-Datei.'); }
    if (data?.format === 'rewinde-process' || data?.format === 'rueckgrat-process') {
      const w = normalizeWorkspace({ schemaVersion: data.schemaVersion || 1, processes: [data.process], resources: data.resources || [] });
      const ok = await confirmDialog({ title: 'Prozess importieren', text: `„${esc(w.processes[0].title)}“ wird als zusätzlicher Prozess übernommen. Vorhandene Daten bleiben erhalten; gleichnamige Ressourcen werden zusammengeführt.`, confirm: 'Prozess übernehmen' });
      if (!ok) return;
      const { processes, resources } = remapIds(w.processes, w.resources);
      processes[0].updatedAt = new Date().toISOString();
      const res = mutate(x => { mergeResources(x, processes, resources); x.processes.unshift(processes[0]); }, { label: 'Prozess importiert', rerender: false });
      if (res.ok) { navigate({ view: 'process', id: processes[0].id }); toast('Prozess importiert'); }
    } else {
      const w = normalizeWorkspace(data?.workspace || data);
      const replace = S.workspace.processes.length > 0;
      const ok = await confirmDialog({ title: replace ? 'Arbeitsbereich ersetzen?' : 'Sicherung importieren', text: `Die Datei enthält <strong>${w.processes.length} Prozesse</strong> und <strong>${w.resources.length} Einträge</strong>.${replace ? ' Sie <strong>ersetzt</strong> den aktuellen Arbeitsbereich in diesem Browser. Direkt danach kannst du das noch rückgängig machen; lade zur Sicherheit vorher eine Sicherung herunter.' : ''}`, confirm: replace ? 'Arbeitsbereich ersetzen' : 'Importieren', danger: replace });
      if (!ok) return;
      const res = mutate(x => { x.processes = w.processes; x.resources = w.resources; x.schemaVersion = SCHEMA_VERSION; }, { label: 'Sicherung importiert', rerender: false });
      if (res.ok) { navigate({ view: 'home' }); toast('Sicherung importiert', { action: undo }); }
    }
  } catch (e) { toast('Import nicht möglich: ' + e.message, { error: true }); }
  finally { $('#import-file').value = ''; }
}

/* ---------- Demo, clear, theme ---------- */

on('load-demo', () => {
  const demo = demoWorkspace();
  const res = mutate(w => { mergeResources(w, demo.processes, demo.resources); w.processes.unshift(...demo.processes); }, { label: 'Beispielprozesse hinzugefügt', rerender: false });
  if (res.ok) { navigate({ view: 'home' }); render(); toast('Drei fiktive Beispielprozesse hinzugefügt'); }
});
on('clear-browser', async () => {
  if (!await confirmDialog({ title: 'Alle Browserdaten löschen?', text: 'Alle Prozesse, Ressourcen und Einstellungen von Rewinde werden aus diesem Browser entfernt. Das kann nicht rückgängig gemacht werden. Lade vorher eine Sicherung herunter.', confirm: 'Endgültig löschen', danger: true })) return;
  try {
    const data = await S.store.clear();
    S.workspace = data.workspace; S.revision = data.revision; S.undo = []; S.redo = []; S.conflict = false;
    navigate({ view: 'home' }); render(); toast('Browserdaten gelöscht');
  } catch (e) { toast(e.message, { error: true }); }
});

/* ---------- Resources ---------- */

const KIND_HINT = {
  role: 'Rollen werden bei „Verantwortlich“ vorgeschlagen. Eine Umbenennung gilt für alle Schritte.',
  software: 'Anwendungen und IT-Systeme, mit denen gearbeitet wird. Wechsel zwischen Systemen werden als Medienbrüche ausgewertet.',
  data: 'Informationen, Dokumente oder Datensätze, die in einen Schritt eingehen oder dort entstehen.',
  resource: 'Arbeitsmittel, Geräte oder Räume, die ein Schritt braucht.'
};
function resourceDialog(r, preset = {}) {
  const isNew = !r;
  r ||= { id: '', name: '', kind: preset.kind || 'data', owner: '', description: '' };
  const uses = isNew ? [] : resourceUsage(r.id);
  const count = uses.reduce((t, u) => t + u.steps.length, 0);
  openModal(`${modalHead(isNew ? 'Neuer Eintrag' : 'Eintrag bearbeiten', isNew ? '' : r.kind === 'role' ? `Verantwortlich für ${count} Schritte` : `Verwendet in ${count} Schritten · Änderungen gelten überall`)}
    <form id="resource-form" class="modal-body" data-id="${r.id}" novalidate>
      <div class="field"><span class="field-label">Typ</span><div class="kind-pick" role="radiogroup" aria-label="Typ">${Object.entries(RESOURCE_KINDS).map(([k, v]) => `<label class="kind-opt"><input type="radio" name="kind" value="${k}" ${r.kind === k ? 'checked' : ''}><span>${icon(RESOURCE_ICON[k])}<strong>${v}</strong><small>${KIND_HINT[k]}</small></span></label>`).join('')}</div></div>
      <div class="form-grid">
        <label class="field span-2"><span class="field-label">Name</span><input name="name" required maxlength="200" value="${esc(r.name)}" ${comboAttrs('entry')} data-exclude="${r.id}" autofocus></label>
        <label class="field span-2"><span class="field-label">Ansprechpartner / Verantwortung <small class="muted">optional</small></span><input name="owner" maxlength="200" value="${esc(r.owner)}" ${comboAttrs('role')}></label>
        <label class="field span-2"><span class="field-label">Beschreibung <small class="muted">optional</small></span><textarea name="description" rows="3" maxlength="10000" placeholder="Aufgaben, Inhalt oder Datenstruktur">${esc(r.description)}</textarea></label>
      </div>
      ${uses.length ? `<div class="section-title">${r.kind === 'role' ? 'Verantwortlich in' : 'Verwendung'}</div><ul class="usage">${uses.map(u => `<li><a href="${hrefFor({ view: 'process', id: u.p.id })}" data-action="close-modal-link">${esc(u.p.title)}</a><small>${u.steps.length ? u.steps.map(s => esc(s.title || 'Unbenannt')).join(', ') : 'Prozessverantwortung'}</small></li>`).join('')}</ul>` : ''}
      <span class="form-error" role="alert"></span>
    </form>
    <footer class="modal-foot">${isNew ? '' : btn('Löschen', 'delete-resource', { cls: 'ghost danger-text', ico: 'trash', attrs: `data-id="${r.id}"` })}<span class="spacer"></span>${btn('Abbrechen', 'close-modal', { cls: 'ghost' })}<button type="submit" form="resource-form" class="btn primary">${icon('check')}<span>Speichern</span></button></footer>`, { size: 'wide' });
}
on('new-resource', () => resourceDialog(null, { kind: S.resKind !== 'all' ? S.resKind : 'data' }));
on('edit-resource', el => { const r = S.workspace.resources.find(x => x.id === el.dataset.id); if (r) resourceDialog(r); });
export function submitResource(form) {
  const f = Object.fromEntries(new FormData(form)), name = String(f.name).trim();
  if (!name) { form.querySelector('.form-error').textContent = 'Bitte einen Namen angeben.'; return; }
  if (!Object.hasOwn(RESOURCE_KINDS, f.kind)) { form.querySelector('.form-error').textContent = 'Bitte einen Typ wählen.'; return; }
  const data = { name, kind: f.kind, owner: String(f.owner).trim(), description: String(f.description).trim() };
  const id = form.dataset.id;
  // Same name (ignoring case, spaces and punctuation) within roles, or within systems/data/tools, is a duplicate.
  const group = k => k === 'role' ? 'role' : LINKABLE_KINDS.includes(k) ? 'linkable' : k;
  const dup = S.workspace.resources.find(r => r.id !== id && group(r.kind) === group(data.kind) && nameKey(r.name) === nameKey(name));
  if (dup) { form.querySelector('.form-error').innerHTML = `„${esc(dup.name)}“ gibt es bereits (${esc(RESOURCE_KINDS[dup.kind])}). <button type="button" class="link-btn" data-action="edit-resource" data-id="${dup.id}">Vorhandenen Eintrag öffnen</button>`; return; }
  let renamed = 0;
  const res = mutate(w => {
    if (id) {
      const r = w.resources.find(x => x.id === id);
      if (r.kind === 'role' && data.kind === 'role' && r.name !== name) renamed = renameOwner(w, r.name, name);
      Object.assign(r, data);
    } else w.resources.push({ id: uid(), ...data });
  }, { label: id ? 'Eintrag geändert' : 'Eintrag angelegt', rerender: false });
  if (res.ok) { closeModal(); render(); toast(renamed ? `Rolle umbenannt – in ${renamed} ${renamed === 1 ? 'Zuordnung' : 'Zuordnungen'} übernommen` : id ? 'Eintrag gespeichert' : 'Eintrag angelegt'); }
}
on('delete-resource', async el => {
  const r = S.workspace.resources.find(x => x.id === el.dataset.id);
  if (!r) return;
  const count = resourceUsage(r.id).reduce((t, u) => t + u.steps.length, 0);
  const text = r.kind === 'role'
    ? `„${esc(r.name)}“ wird aus dem Verzeichnis entfernt.${count ? ` In ${count} Schritten bleibt die Rolle als Verantwortung eingetragen.` : ''}`
    : `„${esc(r.name)}“ wird aus dem Verzeichnis${count ? ` und aus ${count} Schritten` : ''} entfernt.`;
  if (!await confirmDialog({ title: 'Eintrag löschen?', text, confirm: 'Löschen', danger: true })) return;
  const res = mutate(w => {
    w.resources = w.resources.filter(x => x.id !== r.id);
    for (const p of w.processes) for (const s of p.steps) s.links = s.links.filter(l => l.resourceId !== r.id);
  }, { label: `„${r.name}“ gelöscht` });
  if (res.ok) toast(`„${r.name}“ gelöscht`, { action: undo });
});
registerCombo('entry', {
  items: input => S.workspace.resources.filter(r => r.id !== input.dataset.exclude).map(r => ({ value: r.id, label: r.name, sub: RESOURCE_KINDS[r.kind], icon: RESOURCE_ICON[r.kind] })),
  create: (input, q) => [{ label: `„${q}“ als neuen Eintrag verwenden`, data: null }],
  pick(input, item) {
    if (!item) { input.value = input.value.trim(); return; }
    const r = S.workspace.resources.find(x => x.id === item.value);
    if (r) { resourceDialog(r); toast(`„${r.name}“ ist bereits vorhanden – Eintrag geöffnet`); }
  }
});

on('import-roles', () => {
  let added = 0;
  const res = mutate(w => { for (const name of unlistedRoles(w)) if (ensureRole(w, name)) added++; }, { label: 'Rollen übernommen' });
  if (res.ok) toast(`${added} ${added === 1 ? 'Rolle' : 'Rollen'} ins Verzeichnis übernommen`);
});
on('res-kind', el => { S.resKind = el.dataset.value; render(); });

/* ---------- Guide & privacy ---------- */

on('guide', () => openModal(`${modalHead('So funktioniert Rewinde')}<div class="modal-body guide">
  <p class="lead">Rewinde modelliert Prozesse durch <strong>Rückwärtsverkettung</strong>: Du beginnst beim Ergebnis und fragst Schritt für Schritt, was unmittelbar vorher erfüllt sein muss. So entstehen nur Schritte, die wirklich zum Ergebnis beitragen.</p>
  <ol class="how compact">
    <li><span>1</span><div><h3>Ergebnis definieren</h3><p>Ein überprüfbarer Endzustand: „Rechnung ist fehlerfrei bezahlt“.</p></div></li>
    <li><span>2</span><div><h3>Voraussetzungen ergänzen</h3><p>Klicke auf <b>+</b> links neben einem Schritt (oder in seiner Werkzeugleiste). Mehrere Vorgänger müssen <b>gemeinsam</b> erfüllt sein und können parallel laufen. Fährst du über eine Verbindung, kannst du einen Schritt dazwischen einfügen oder sie lösen.</p></div></li>
    <li><span>3</span><div><h3>Bis zum Auslöser</h3><p>Wiederhole die Frage, bis du beim auslösenden Ereignis bist, z. B. „Rechnung geht ein“.</p></div></li>
    <li><span>4</span><div><h3>Anreichern</h3><p>Klicke einen Schritt zweimal an (oder <kbd>Enter</kbd>), um alle Details im großen Fenster zu bearbeiten – oder fülle schnell die Tabelle aus. Schritte lassen sich frei verschieben; vom Punkt rechts an einem Schritt ziehst du neue Verbindungen.</p></div></li>
    <li><span>5</span><div><h3>Analysieren</h3><p>Im Reiter „Analyse“ siehst du kritischen Pfad, Engpässe, Kosten, Übergaben, Wertbeitrag und kannst Verbesserungen im Szenario durchrechnen.</p></div></li>
  </ol>
  <div class="section-title">${icon('keyboard')}Tastenkürzel</div>
  <dl class="shortcuts">
    <div><dt><kbd>Strg</kbd> <kbd>K</kbd></dt><dd>Suche & Befehle</dd></div>
    <div><dt><kbd>Strg</kbd> <kbd>Z</kbd> / <kbd>Strg</kbd> <kbd>Y</kbd></dt><dd>Rückgängig / Wiederholen</dd></div>
    <div><dt><kbd>N</kbd> oder <kbd>+</kbd></dt><dd>Vorgänger zum fokussierten Schritt</dd></div>
    <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Zum Vorgänger / Nachfolger</dd></div>
    <div><dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Innerhalb einer Spalte wechseln</dd></div>
    <div><dt><kbd>Enter</kbd></dt><dd>Details des Schritts öffnen</dd></div>
    <div><dt><kbd>Strg</kbd> + Mausrad</dt><dd>Zoomen</dd></div>
    <div><dt><kbd>Entf</kbd></dt><dd>Fokussierten Schritt entfernen</dd></div>
    <div><dt><kbd>Esc</kbd></dt><dd>Fenster oder Eingabe schließen</dd></div>
  </dl>
</div>`, { size: 'wide' }));

on('privacy', () => openModal(`${modalHead('Datenschutzhinweise')}<div class="modal-body privacy-copy">${privacyContent}<div class="button-row"><a class="btn secondary" href="/datenschutz.html" target="_blank" rel="noopener noreferrer">${icon('external')}<span>Als eigene Seite öffnen</span></a></div></div>`, { size: 'wide' }));

/* ---------- Search & command palette ---------- */

let paletteIndex = 0;
on('search', () => openPalette());
export function openPalette() {
  paletteIndex = 0;
  openModal(`<div class="palette"><div class="search-input large">${icon('search')}<input id="palette-input" placeholder="Prozess, Schritt, Ressource oder Befehl …" autocomplete="off" aria-label="Suchen" aria-controls="palette-results" autofocus><kbd>Esc</kbd></div><div id="palette-results" class="palette-results" role="listbox"></div></div>`, { size: 'palette' });
  updatePalette('');
}
const COMMANDS = [
  { title: 'Neuer Prozess', sub: 'Befehl', ico: 'plus', run: () => { wizardTemplate = 'blank'; newProcessDialog(); } },
  { title: 'Übersicht', sub: 'Gehe zu', ico: 'home', run: () => { closeModal(); navigate({ view: 'home' }); } },
  { title: 'Systeme, Daten & Ressourcen', sub: 'Gehe zu', ico: 'box', run: () => { closeModal(); navigate({ view: 'resources' }); } },
  { title: 'Einstellungen', sub: 'Gehe zu', ico: 'settings', run: () => { closeModal(); navigate({ view: 'settings' }); } },
  { title: 'Sicherung herunterladen', sub: 'Befehl', ico: 'download', run: () => { closeModal(); download(`rewinde-sicherung-${new Date().toISOString().slice(0, 10)}.json`, workspaceJson(S.workspace), 'application/json'); } },
  { title: 'Hell/Dunkel umschalten', sub: 'Befehl', ico: 'moon', run: () => { closeModal(); document.dispatchEvent(new CustomEvent('rewinde:toggle-theme')); } },
  { title: 'Anleitung & Tastenkürzel', sub: 'Hilfe', ico: 'help', run: () => dispatch('guide') }
];
let paletteItems = [];
export function updatePalette(query) {
  const q = query.trim().toLocaleLowerCase('de'), items = [];
  const match = t => !q || t.toLocaleLowerCase('de').includes(q);
  for (const p of S.workspace.processes) {
    if (match(p.title + ' ' + p.category)) items.push({ title: p.title, sub: 'Prozess · ' + p.category, ico: 'flow', run: () => { closeModal(); navigate({ view: 'process', id: p.id }); } });
    if (q) for (const s of p.steps) if (match(s.title + ' ' + s.owner)) items.push({ title: s.title || 'Unbenannter Schritt', sub: 'Schritt · ' + p.title, ico: 'arrowRight', run: () => { closeModal(); navigate({ view: 'process', id: p.id }); S.selected = s.id; S.editing = s.id; render(); } });
  }
  if (q) for (const r of S.workspace.resources) if (match(r.name)) items.push({ title: r.name, sub: RESOURCE_KINDS[r.kind], ico: RESOURCE_ICON[r.kind] || 'box', run: () => resourceDialog(r) });
  items.push(...COMMANDS.filter(c => match(c.title)));
  paletteItems = items.slice(0, 30);
  paletteIndex = Math.min(paletteIndex, Math.max(0, paletteItems.length - 1));
  const el = $('#palette-results');
  if (!el) return;
  el.innerHTML = paletteItems.map((it, i) => `<button type="button" role="option" class="palette-item ${i === paletteIndex ? 'active' : ''}" aria-selected="${i === paletteIndex}" data-action="palette-run" data-index="${i}">${icon(it.ico)}<span><strong>${esc(it.title)}</strong><small>${esc(it.sub)}</small></span></button>`).join('') || `<p class="muted palette-empty">Keine Treffer für „${esc(query)}“.</p>`;
}
on('palette-run', el => paletteItems[Number(el.dataset.index)]?.run());
export function paletteKey(e) {
  if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'Enter') { paletteItems[paletteIndex]?.run(); return; }
  paletteIndex = (paletteIndex + (e.key === 'ArrowDown' ? 1 : -1) + paletteItems.length) % Math.max(1, paletteItems.length);
  updatePalette($('#palette-input').value);
  $('#palette-results .active')?.scrollIntoView({ block: 'nearest' });
}

