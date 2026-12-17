// Browser-only persistence. One localStorage record per workspace keeps every
// write atomic; Web Locks serialize writes from several tabs of the same origin.
// Nothing is sent over the network.
import { emptyWorkspace, normalizeWorkspace, validateWorkspace } from './domain.js';

// The key is kept from earlier versions so existing browser data stays available.
export const WORKSPACE_KEY = 'rueckgrat:workspace:v1';
export const PREFS_KEY = 'rewinde:prefs';
export const MAX_BYTES = 3 * 1024 * 1024;
export { emptyWorkspace };

const conflict = () => new Error('Der Arbeitsbereich wurde in einem anderen Tab geändert. Lade die Seite neu, bevor du weiterarbeitest. Deine letzte Änderung wurde nicht gespeichert.');
const storageError = e => new Error(e?.name === 'QuotaExceededError'
  ? 'Der Browser-Speicher ist voll. Die Änderung wurde nicht gespeichert. Lade eine Sicherung herunter und schaffe Speicherplatz.'
  : 'Der Browser erlaubt keine dauerhafte Speicherung. Prüfe die Website-Einstellungen. Bereits gespeicherte Daten werden nicht ersetzt.');

export function createBrowserStore(storage, locks) {
  let baseline, damaged = false;
  const readRaw = () => { try { return storage.getItem(WORKSPACE_KEY); } catch (e) { throw storageError(e); } };
  function decode(raw) {
    if (raw === null) return { revision: 0, workspace: emptyWorkspace() };
    try {
      const data = JSON.parse(raw);
      if (!Number.isSafeInteger(data.revision) || data.revision < 1) throw new Error();
      return { revision: data.revision, workspace: normalizeWorkspace(data.workspace) };
    } catch {
      throw new Error('Die Browserdaten sind beschädigt oder haben ein unbekanntes Format. Sie wurden nicht überschrieben. Lade sie zur Wiederherstellung herunter oder importiere eine gültige JSON-Sicherung.');
    }
  }
  function load() {
    baseline = readRaw();
    try { const data = decode(baseline); damaged = false; return data; } catch (e) { damaged = true; throw e; }
  }
  async function save(workspace, revision) {
    validateWorkspace(workspace);
    if (!locks?.request) throw new Error('Dieser Browser unterstützt die sichere Speicherung nicht. Verwende einen aktuellen Browser über HTTPS oder localhost.');
    return locks.request(WORKSPACE_KEY, () => {
      const raw = readRaw();
      if (raw !== baseline || (damaged ? revision !== 0 : decode(raw).revision !== revision)) throw conflict();
      const data = { revision: revision + 1, workspace: structuredClone(workspace) };
      const serialized = JSON.stringify(data);
      if (new TextEncoder().encode(serialized).length > MAX_BYTES) throw new Error('Der Arbeitsbereich überschreitet 3 MB. Exportiere einzelne Prozesse und verkleinere den Arbeitsbereich.');
      try { storage.setItem(WORKSPACE_KEY, serialized); } catch (e) { throw storageError(e); }
      baseline = serialized; damaged = false;
      return data;
    });
  }
  async function clear() {
    if (!locks?.request) throw new Error('Sichere Speicherung ist nicht verfügbar.');
    return locks.request(WORKSPACE_KEY, () => {
      if (readRaw() !== baseline) throw conflict();
      try { storage.removeItem(WORKSPACE_KEY); storage.removeItem(PREFS_KEY); } catch (e) { throw storageError(e); }
      baseline = null; damaged = false;
      return { revision: 0, workspace: emptyWorkspace() };
    });
  }
  const bytes = () => { const raw = readRaw(); return raw ? new TextEncoder().encode(raw).length : 0; };
  return { load, save, clear, raw: readRaw, bytes };
}

export function loadPrefs(storage) {
  try {
    const p = JSON.parse(storage.getItem(PREFS_KEY) || '{}');
    return { theme: ['light', 'dark', 'system'].includes(p.theme) ? p.theme : 'system' };
  } catch { return { theme: 'system' }; }
}
export function savePrefs(storage, prefs) {
  try { storage.setItem(PREFS_KEY, JSON.stringify({ theme: prefs.theme })); } catch { /* preference only */ }
}
