import { copyFile, lstat, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));

// Explicit source list: local workspaces, exports and repository history stay private.
export const sourceFiles = [
  '.dockerignore', '.editorconfig', '.gitattributes', '.gitignore', '.node-version',
  'CONTRIBUTING.md', 'Dockerfile', 'LICENSE', 'README.md', 'compose.yaml',
  'package.json', 'server.mjs', 'start-local.cmd',
  'docs/github-veroeffentlichung.md', 'docs/hosting.md',
  'docs/product-roadmap.md', 'docs/verification.md',
  'public/_headers', 'public/datenschutz.html', 'public/favicon.svg',
  'public/index.html', 'public/logo.svg',
  'public/css/app.css', 'public/css/privacy.css',
  'public/js/analysis.js',
  'public/js/app.js',
  'public/js/core.js',
  'public/js/dialogs.js',
  'public/js/domain.js',
  'public/js/privacy.js',
  'public/js/project.js',
  'public/js/reports.js',
  'public/js/storage.js',
  'public/js/templates.js',
  'public/js/ui.js',
  'public/js/view-analysis.js',
  'public/js/view-home.js',
  'public/js/view-pages.js',
  'public/js/view-process.js',
  'public/js/view-step.js',
  'public/js/combo.js',
  'public/js/view-table.js',
  'scripts/build-privacy.mjs', 'scripts/build-static.mjs', 'scripts/prepare-github.mjs',
  'tests/analysis.test.mjs', 'tests/domain.test.mjs', 'tests/github.test.mjs',
  'tests/preview-server.mjs', 'tests/reports.test.mjs', 'tests/server.test.mjs',
  'tests/storage.test.mjs'
];

async function existingFiles(directory, prefix = '') {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isSymbolicLink()) throw new Error('Verknüpfung im Ausgabeordner: ' + name);
    if (entry.isDirectory()) {
      if (!sourceFiles.some(file => file.startsWith(name + '/'))) throw new Error('Zusätzliches Verzeichnis im Ausgabeordner: ' + name);
      result.push(...await existingFiles(join(directory, entry.name), name + '/'));
    }
    else result.push(name);
  }
  return result;
}

export async function prepareGithub(destination = join(projectRoot, 'outputs/github/rewinde'), root = projectRoot) {
  // Check every source and its parent directories before copying anything.
  const checked = new Set();
  for (const name of sourceFiles) {
    const segments = name.split('/');
    for (let i = 1; i <= segments.length; i++) {
      const part = join(root, ...segments.slice(0, i));
      if (checked.has(part)) continue;
      const info = await lstat(part);
      if (info.isSymbolicLink() || (i === segments.length ? !info.isFile() : !info.isDirectory())) {
        throw new Error('Keine reguläre Quelldatei oder Quellverzeichnis: ' + name);
      }
      checked.add(part);
    }
  }
  try {
    const target = await lstat(destination);
    if (!target.isDirectory() || target.isSymbolicLink()) throw new Error('Ausgabe muss ein reguläres Verzeichnis sein.');
    const extra = (await existingFiles(destination)).filter(name => !sourceFiles.includes(name));
    if (extra.length) throw new Error('Zusätzliche Dateien im Ausgabeordner: ' + extra.join(', ') + '. Verwende einen leeren Ordner.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  for (const name of sourceFiles) {
    const target = join(destination, name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(root, name), target);
  }
  return { directory: resolve(destination), files: sourceFiles.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await prepareGithub();
  console.log('GitHub-Quellcodepaket: ' + result.directory + ' · ' + result.files + ' Dateien');
}
