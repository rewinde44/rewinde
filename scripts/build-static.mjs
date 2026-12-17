// Build the static site for Cloudflare Pages: copies public/ to dist/.
// Only known file types are published; existing unknown files in dist/ abort the build.
import './build-privacy.mjs';
import { mkdir, copyFile, readdir, lstat } from 'node:fs/promises';
import { dirname, join, relative, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'public'), target = join(root, 'dist');
const allowed = new Set(['.html', '.js', '.css', '.svg']);
const specials = new Set(['_headers']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfungen werden nicht veröffentlicht: ' + relative(source, path));
    if (entry.isDirectory()) out.push(...await walk(path));
    else out.push(relative(source, path).split(sep).join('/'));
  }
  return out;
}

export async function publicFiles() {
  const files = await walk(source);
  const unknown = files.filter(f => !allowed.has(extname(f)) && !specials.has(f));
  if (unknown.length) throw new Error('Unbekannte Dateitypen in public/: ' + unknown.join(', '));
  return files.sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = await publicFiles();
  await mkdir(target, { recursive: true });
  const existing = await walk(target).catch(() => []);
  const extra = existing.filter(f => !files.includes(f));
  if (extra.length) throw new Error('dist enthält zusätzliche Dateien (' + extra.join(', ') + '). Bitte einen sauberen Ausgabeordner verwenden; es wurde nichts gelöscht.');
  for (const f of files) {
    await mkdir(dirname(join(target, f)), { recursive: true });
    await copyFile(join(source, f), join(target, f));
  }
  console.log(`Statisches Paket: ${target} · ${files.length} öffentliche Dateien`);
}
