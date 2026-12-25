import { expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDesign, checkPlace, PAGES_FILE, publishedAt, readDesign } from '../worker/repo-files.js';
import { folderProblem, newDesignUrl, newPageUrl, pageAddress, pagesWorkflow, slugOf, slugProblem, takeDownUrl, whereItGoes } from '../src/places.ts';
import { readWires } from '../src/services.ts';

const REFS = '001e# service=git-upload-pack\n0000015b1234 HEAD\0multi_ack symref=HEAD:refs/heads/trunk object-format=sha1\n';
/** A public repository o/r with these files. Everything else is a 404. */
const repo = (files, { refs = 200, page = 404 } = {}) => ({
  fetch: async (u) => {
    if (u.startsWith('https://github.com/')) return new Response(refs === 200 ? REFS : '', { status: refs });
    if (u.startsWith('https://pages.flisk.si/')) return new Response('', { status: page });
    const path = u.replace('https://raw.githubusercontent.com/o/r/HEAD/', '');
    return path in files ? new Response(files[path]) : new Response('', { status: 404 });
  },
});
const place = (files, options) => checkPlace('o/r', repo(files, options));
const start = JSON.stringify({ scripts: { start: 'node .' } });

test('an app with a server fits Ship, files without one fit Pages, and else nothing is recommended', async () => {
  expect(await place({ 'package.json': start, 'docs/index.md': 'x' })).toEqual({ check: 'place', state: 'ok', branch: 'trunk', folder: 'docs', fits: 'ship', why: 'It has a start script' });
  expect(await place({ Dockerfile: 'FROM x', 'index.html': '' })).toMatchObject({ fits: 'ship', folder: '.' });
  expect(await place({ 'package.json': '{"scripts":{"test":"x"}}', 'site/index.html': '' })).toMatchObject({ fits: 'pages', folder: 'site', why: 'It has site/index.html and no server' });
  // Next.js has a server and no page file, so Pages has nothing to show. A page that is there already stays.
  expect(await place({ Dockerfile: 'FROM x' })).toMatchObject({ fits: 'ship', noPage: true });
  expect((await place({ Dockerfile: 'FROM x', 'index.html': '' })).noPage).toBeUndefined();
  expect((await place({ Dockerfile: 'FROM x', [PAGES_FILE]: 'slug: r' })).noPage).toBeUndefined();
  // A new Vite app: its index.html loads /src/main.tsx, which only a build turns into a page.
  const vite = JSON.stringify({ scripts: { dev: 'vite', build: 'tsc -b && vite build', preview: 'vite preview' } });
  const app = '<div id="root"></div><script type="module" src="/src/main.tsx"></script>';
  expect(await place({ 'package.json': vite, 'index.html': app })).toMatchObject({ fits: 'ship', why: 'It has to be built first' });
  expect(await place({ 'package.json': vite, 'index.html': '<script type="module" src="/src/main.js"></script>' })).toMatchObject({ fits: 'ship', needsBuild: true });
  // Plain JavaScript in src/ runs as it is when the build is for something else.
  expect(await place({ 'package.json': '{"scripts":{"build":"tailwindcss -o out.css"}}', 'index.html': '<script src="src/app.js"></script>' })).toMatchObject({ fits: 'pages' });
  // A page that works as it is stays on Pages, also when a build makes its CSS.
  expect(await place({ 'package.json': vite, 'index.html': '<link rel="stylesheet" href="out.css"><script src="app.js"></script>' })).toMatchObject({ fits: 'pages' });
  // So does a project that already publishes there.
  expect(await place({ 'package.json': vite, 'index.html': app, '.github/workflows/flisk-pages.yml': '  slug: my-app' }, { page: 200 })).toMatchObject({ fits: 'pages' });
  // A build for something else does not move a docs page.
  expect(await place({ 'package.json': vite, 'docs/index.html': '' })).toMatchObject({ fits: 'pages', folder: 'docs' });
  const none = await place({ 'package.json': 'not json' });
  expect(none).toEqual({ check: 'place', state: 'ok', branch: 'trunk', folder: '.' });
});
test('a private repository is only told apart, and a silent GitHub is unknown', async () => {
  expect(await place({ 'index.html': '' }, { refs: 401 })).toEqual({ check: 'place', state: 'ok', closed: true });
  expect((await place({}, { refs: 500 })).state).toBe('unknown');
  expect((await checkDesign('o/r', { fetch: async () => { throw new Error('dns'); } })).state).toBe('unknown');
});
test('the workflow made here is found again, with its address', async () => {
  const files = { '.github/workflows/flisk-pages.yml': pagesWorkflow('docs', 'my-docs') };
  expect((await place(files, { page: 200 })).page).toEqual({ url: 'https://pages.flisk.si/@o/my-docs/', online: true });
  expect((await place(files)).page.online).toBe(false);
  expect(publishedAt('slug: ../../evil', 'o/r')).toBeNull();
  expect(publishedAt(pagesWorkflow('.', 'a'), 'Big-Org/r')).toBe(pageAddress('Big-Org/r', 'a'));
});
test('names and folders that would break the workflow are refused', () => {
  expect(slugOf('o/My.Repo_')).toBe('my-repo');
  expect(slugOf('o/___')).toBe('page');
  expect(slugOf(`o/${'a'.repeat(62)}-b`)).toBe('a'.repeat(62));
  for (const good of ['.', 'docs', 'web/site.v2']) expect(folderProblem(good)).toBe('');
  for (const bad of ['', '..', '../x', 'a/../b', '/etc', 'a b', 'a"\nrun: x', '.github', 'a/']) expect(folderProblem(bad)).not.toBe('');
  for (const bad of ['', 'A', '-a', 'a b', 'a\nb']) expect(slugProblem(bad)).not.toBe('');
});
test('the workflow is valid, pins its actions and copies only what a page can have', async () => {
  const flow = Bun.YAML.parse(pagesWorkflow('docs', 'x'));
  const { steps, permissions } = flow.jobs.page;
  expect(permissions).toEqual({ contents: 'read', 'id-token': 'write' });
  for (const s of steps.filter((x) => x.uses)) expect(s.uses).toMatch(/@[0-9a-f]{40}$/);
  expect(steps.at(-1).with).toEqual({ path: '.flisk-page', command: 'publish', slug: 'x' });

  const dir = mkdtempSync(join(tmpdir(), 'page-'));
  for (const f of ['index.html', 'a b.css', 'LICENSE', '.hidden.html', '.github/x.md', 'img/.secret/y.svg', 'img/z.svg', 'server.ts']) await Bun.write(join(dir, f), 'x');
  Bun.spawnSync(['git', 'init', '-q'], { cwd: dir });
  Bun.spawnSync(['git', 'add', '-A', '-f'], { cwd: dir });
  writeFileSync(join(dir, 'untracked.html'), 'x');
  const run = Bun.spawnSync(['bash', '-eo', 'pipefail', '-c', steps[1].run], { cwd: dir, env: { ...process.env, GITHUB_WORKSPACE: dir } });
  expect(run.exitCode).toBe(0);
  expect(readdirSync(join(dir, '.flisk-page'), { recursive: true }).sort()).toEqual(['a b.css', 'img', 'img/z.svg', 'index.html']);
});
test('the links open GitHub on the default branch, with the file in them', () => {
  const u = new URL(newPageUrl('o/r', { check: 'place', branch: 'trunk', folder: 'docs' }));
  expect(u.pathname).toBe('/o/r/new/trunk');
  expect(u.searchParams.get('value')).toBe(pagesWorkflow('docs', 'r'));
  expect(u.href.length).toBeLessThan(8000);
  expect(readDesign(new URL(newDesignUrl('o/r')).searchParams.get('value')).themes.map((t) => t.colors.length)).toEqual([3, 3]);
  expect(new URL(takeDownUrl('https://pages.flisk.si/@o/r/')).searchParams.get('title')).toBe('Remove @o/r');
});

const tokens = {
  name: 'Shop', color: { themes: [{ id: 'light', name: 'Light' }, { id: 'dark' }], tokens: [
    { name: 'ink', value: { light: '#111', dark: '#eee' } }, { name: 'action', value: { light: '{ink}', dark: 'rgba(1, 2, 3, .5)' } }, { name: 'plain', value: '#0f0' },
    { name: 'evil', value: '#fff"/><script>' }, { name: 'link', value: 'url(https://x.y)' }, { name: 'loop', value: '{loop}' }, null,
  ] }, type: { families: { sans: '"Flisk Sans", system-ui', mono: '"JetBrains Mono"' } },
};
test('a design system is read, and only real colours pass', async () => {
  const got = await checkDesign('o/r', repo({ 'docs/design/tokens.json': JSON.stringify(tokens), 'docs/design/README.md': '# x' }));
  expect(got).toMatchObject({ found: true, rules: true, name: 'Shop', fonts: ['Flisk Sans', 'JetBrains Mono'] });
  expect(got.themes).toEqual([
    { name: 'Light', colors: [{ name: 'ink', value: '#111' }, { name: 'action', value: '#111' }, { name: 'plain', value: '#0f0' }] },
    { name: 'dark', colors: [{ name: 'ink', value: '#eee' }, { name: 'action', value: 'rgba(1, 2, 3, .5)' }, { name: 'plain', value: '#0f0' }] },
  ]);
  expect(await checkDesign('o/r', repo({}))).toEqual({ check: 'design', state: 'ok', found: false });
  expect(await checkDesign('o/r', repo({ 'docs/design/tokens.json': '{' }))).toMatchObject({ found: true, rules: false, broken: true });
  expect(readDesign('{"color":{"brand":{"$value":"#f00"}}}').themes).toEqual([]);
});
test('the setup says which place fits and why, and offers a choice only when there is one', () => {
  expect(whereItGoes({ fits: 'ship', why: 'It has to be built first', needsBuild: true })).toBe('It has to be built first, so Ship fits: it builds your app and gives it an address.');
  expect(whereItGoes({ fits: 'ship', why: 'It has a start script' })).toStartWith('It has a start script, so Ship fits');
  expect(whereItGoes({ fits: 'pages', why: 'It has index.html and no server' })).toStartWith('It has index.html and no server, so Pages fits');
  for (const unclear of [undefined, {}, { closed: true }]) expect(whereItGoes(unclear)).toContain('You choose');
});
test('the Pages line says what was seen', () => {
  const pages = (result, ship) => readWires({ repo: 'o/r', results: { place: { state: 'ok', branch: 'main', ...result } }, ship }).find((s) => s.id === 'pages').wire;
  expect(pages({})).toMatchObject({ state: 'ready', action: { label: 'Publish' } });
  expect(pages({}).action.href).toStartWith('https://github.com/o/r/new/main?');
  expect(pages({}, { app: null }).action).toEqual({ label: 'Publish', opens: 'pages' });
  // An app that has to be built first is never sent to Pages, and a visitor reads which place fits.
  expect(pages({ fits: 'ship', why: 'It has to be built first', needsBuild: true })).toEqual({ state: 'ready', text: 'Not for this project. It has to be built first, and Ship does that', action: undefined });
  // A saved project can still choose a folder of its own.
  expect(pages({ fits: 'ship', noPage: true })).toMatchObject({ text: 'Not for this project. It has a server and no page file, such as index.html', action: undefined });
  expect(pages({ fits: 'ship', noPage: true }, { app: null }).action).toEqual({ label: 'Publish', opens: 'pages' });
  expect(pages({ fits: 'pages', why: 'It has index.html and no server' }).text).toStartWith('Fits this project. It has index.html');
  const ship = readWires({ repo: 'o/r', results: { place: { state: 'ok', fits: 'ship', why: 'It has to be built first' } } }).find((s) => s.id === 'ship').wire;
  expect(ship.text).toBe('Fits this project. It has to be built first');
  expect(pages({ closed: true }).state).toBe('unknown');
  const url = 'https://pages.flisk.si/@o/r/';
  expect(pages({ page: { url, online: true } })).toMatchObject({ state: 'on', text: 'pages.flisk.si/@o/r/', page: { href: url } });
  expect(pages({ page: { url, online: false } }).state).toBe('todo');
});
