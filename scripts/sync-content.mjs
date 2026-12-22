// Brings in what other repositories own, so nothing is copied by hand (docs/adr/0001-one-console-for-developers.md):
//   web/src/data/catalog.json, web/public/icons/*.svg   the products and their icons   flisk-sh/flisk.si
//   web/src/data/compare.json                           names in other clouds          flisk-sh/learn docs/handbook/compare.js
// Run: bun scripts/sync-content.mjs <flisk.si checkout> <learn checkout>
// It reads the committed files at HOME_REF and LEARN_REF (default origin/main), never the working tree.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

/** Pure: the part of flisk.si's catalog the platform shows. */
export function toCatalog(yaml) {
  return Bun.YAML.parse(yaml).sections.map(({ id, title, text, items }) => ({
    id, title, text,
    items: items.filter((i) => i.url?.startsWith('https://')).map(({ name, url, icon, text: about, status }) => ({ name, url, icon, text: about, status })),
  })).filter((s) => s.items.length);
}
/** Pure: the JSON inside learn's compare.js. It is parsed, never run. */
export const toCompare = (js) => JSON.parse(js.slice(js.indexOf('{', js.indexOf('FLISK_COMPARE'))));

if (import.meta.main) {
  const [home, learn] = process.argv.slice(2);
  if (!home || !learn) throw new Error('usage: bun scripts/sync-content.mjs <flisk.si checkout> <learn checkout>');
  const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const homeRef = process.env.HOME_REF || 'origin/main';
  const learnRef = process.env.LEARN_REF || 'origin/main';
  const out = (path) => new URL(`../web/${path}`, import.meta.url);
  const save = (path, value) => writeFileSync(out(path), `${JSON.stringify(value, null, 1)}\n`);

  const catalog = toCatalog(git(home, 'show', `${homeRef}:_data/catalog.yml`));
  save('src/data/catalog.json', catalog);
  save('src/data/compare.json', toCompare(git(learn, 'show', `${learnRef}:docs/handbook/compare.js`)));
  rmSync(out('public/icons'), { recursive: true, force: true });
  mkdirSync(out('public/icons'), { recursive: true });
  const icons = git(home, 'ls-tree', '-r', '--name-only', homeRef, 'assets/icons/').split('\n').filter((f) => f.endsWith('.svg'));
  for (const f of icons) writeFileSync(out(`public/icons/${f.split('/').pop()}`), git(home, 'show', `${homeRef}:${f}`));
  process.stdout.write(`${catalog.length} groups, ${icons.length} icons\n`);
}
