import { expect, test } from 'bun:test';
import { toCatalog, toCompare } from '../scripts/sync-content.mjs';
import { checkUrl } from '../src/api.ts';
import { summary } from '../src/Connections.tsx';
import { readTarget } from '../src/target.ts';
import { shipPage, takeLines } from '../src/api.ts';
import catalog from '../src/data/catalog.json';
import notWires from '../src/data/not-wires.json';
import compare from '../src/data/compare.json';
import { samples } from '../src/samples.ts';
import { OTHERS, STARTS, startOf } from '../src/starts.ts';
import { countOn, readWires, SERVICES } from '../src/services.ts';
import { createFlisk } from '../public/sdk.js';

const wires = (ctx) => Object.fromEntries(readWires(ctx).map((s) => [s.id, s.wire]));
const file = (path) => Bun.file(new URL(`../public${path}`, import.meta.url)).exists();

test('nothing is "connected" before a check has seen it', () => {
  for (const ctx of [{}, { site: 'a.com', repo: 'o/r', busy: true }, { site: 'a.com', repo: 'o/r' }]) expect(countOn(readWires(ctx))).toBe(0);
});
test('a wire says what the check saw', () => {
  const results = {
    site: { state: 'ok', analytics: { found: true, domain: 'b.com' } }, citable: { state: 'ok', score: 40, fixes: ['a', 'b', 'c'] },
    preview: { state: 'unknown', message: 'Not now' }, readme: { state: 'ok', score: 95, fixes: [] }, gel: { state: 'ok', found: false },
  };
  const w = wires({ site: 'a.com/x', repo: 'o/r', results });
  expect(w.analytics).toMatchObject({ state: 'on', text: 'The tag counts for b.com' });
  expect(w.citable).toMatchObject({ state: 'todo', score: 40, text: 'Fix first: a, b' });
  expect(w.preview).toMatchObject({ state: 'unknown', text: 'Not now' });
  expect(w.preview.score).toBeUndefined();
  expect(w.readme.state).toBe('on');
  expect(w.gel.state).toBe('todo');
  expect(w.ship.action.href).toBe('https://ship.flisk.si/?repo=o%2Fr');
});
test('a link to Ship names the account used here, only when there is one', () => {
  expect(shipPage('o/r', 'ana')).toBe('https://ship.flisk.si/?repo=o%2Fr#account=ana');
  expect(shipPage('o/r')).toBe('https://ship.flisk.si/?repo=o%2Fr');
});
test('every Flisk product is a wire, or says why not (docs/adr/0007)', () => {
  const wired = SERVICES.map((s) => s.host);
  const hosts = new Set(catalog.flatMap((g) => g.items).map((i) => new URL(i.url).host).filter((h) => h.endsWith('.flisk.si')));
  expect([...hosts].filter((h) => !wired.includes(h) && !notWires[h])).toEqual([]);
  expect(wired.filter((h) => notWires[h])).toEqual([]);
});
test('the four newer checks say what they saw', () => {
  const w = wires({ site: 'shop.a.com', repo: 'o/r', results: {
    mail: { state: 'ok', none: true, domain: 'shop.a.com' }, pins: { state: 'ok', score: 60, fixes: ['pin 2 of 5 actions'] },
    versions: { state: 'ok', score: 100, fixes: [] }, stars: { state: 'ok', found: true, stars: 1234 },
  } });
  expect(w.mail).toMatchObject({ state: 'ready', text: 'No email on shop.a.com' });
  expect(w.pins).toMatchObject({ state: 'todo', score: 60, text: 'Fix first: pin 2 of 5 actions' });
  expect(w.versions).toMatchObject({ state: 'on', text: 'Every version is still supported' });
  expect(w.stars).toMatchObject({ state: 'on', text: '1,234 stars on Ranker' });
  expect(wires({ repo: 'o/r', results: { stars: { state: 'ok', found: false } } }).stars).toMatchObject({ state: 'ready', action: { label: 'Add it' } });
});
test('a site that is down does not say anything about its analytics', () => {
  expect(wires({ site: 'a.com', results: { site: { state: 'bad' } } }).analytics.state).toBe('unknown');
});
test('every icon exists, and every link is https', async () => {
  for (const s of SERVICES) expect(await file(s.icon)).toBe(true);
  for (const i of catalog.flatMap((g) => g.items)) { expect(await file(`/icons/${i.icon}.svg`)).toBe(true); expect(i.url).toStartWith('https://'); }
});
test('the samples use only calls the SDK has, and carry the project', () => {
  const flisk = createFlisk();
  const text = JSON.stringify(samples({ site: 'shop.com', repo: 'o/r' }));
  const calls = [...text.matchAll(/flisk\.((?:ai|check|pods)\.\w+)/g)].map((m) => m[1]);
  expect(new Set(calls).size).toBeGreaterThanOrEqual(6);
  for (const c of calls) { const [a, b] = c.split('.'); expect(typeof flisk[a][b]).toBe('function'); }
  expect(text).toContain('site=shop.com&repo=o/r');
  expect(text).not.toContain('example.com');
  expect(JSON.stringify(samples({ site: '', repo: 'o/r' }))).toContain('check?repo=o/r');
});
test('every way to start is complete, and the text for agents has the same commands', async () => {
  const llms = await Bun.file(new URL('../public/llms.txt', import.meta.url)).text();
  expect(STARTS.map((s) => s.id)).toEqual(['react', 'next', 'api']);
  for (const s of STARTS) {
    expect(s.create).toContain('cd my-app');
    expect(s.push).toEndWith('--push');
    expect(llms).toContain(s.create.split('\n')[0]);
  }
  for (const repo of EXAMPLES) expect(llms).toContain(`https://github.com/${repo}`);
  expect(startOf('next').id).toBe('next');
  expect(startOf('nothing').id).toBe('react');
  expect(startOf(null).id).toBe('react');
});
test('Analytics is open to everyone, so nothing a visitor or an agent reads says otherwise', async () => {
  for (const path of ['index.html', 'public/llms.txt', 'README.md', 'src/pages/Home.tsx', 'src/pages/Start.tsx', 'src/services.ts', 'src/samples.ts']) {
    expect(await Bun.file(new URL(`../${path}`, import.meta.url)).text(), path).not.toMatch(/invit/i);
  }
});
test('lines that arrive in pieces', () => {
  expect(takeLines('{"a":1}\n{"b"')).toEqual({ items: [{ a: 1 }], rest: '{"b"' });
  expect(takeLines('')).toEqual({ items: [], rest: '' });
});
test('sync reads the two sources', () => {
  expect(toCompare('// x\nglobalThis.FLISK_COMPARE = {"rows": []}\n')).toEqual({ rows: [] });
  const yaml = 'sections:\n  - id: a\n    title: A\n    text: t\n    items:\n      - {name: N, url: "https://n.si", icon: i, text: x, status: active, added: 2026-11-13}\n      - {name: Bad, url: "javascript:1"}\n';
  expect(toCatalog(yaml)[0].items).toEqual([{ name: 'N', url: 'https://n.si', icon: 'i', text: 'x', status: 'active' }]);
  expect(compare.rows.length).toBeGreaterThan(10);
});
const EXAMPLES = [...STARTS.flatMap((s) => s.example ?? []), ...OTHERS.map((o) => o.repo)];
test('every link to this repository uses the name in package.json', async () => {
  const text = (path) => Bun.file(new URL(`../${path}`, import.meta.url)).text();
  const repo = JSON.parse(await text('package.json')).repository.url.match(/github\.com\/(.+)\.git$/)[1];
  for (const path of ['portal.config.tsx', 'public/llms.txt', 'public/.well-known/security.txt', 'SECURITY.md']) {
    const links = [...(await text(path)).matchAll(/github\.com\/(flisk-sh\/[\w.-]+)/g)].map((m) => m[1]);
    expect({ path, links: [...new Set(links)].filter((l) => !EXAMPLES.includes(l)) }).toEqual({ path, links: [repo] });
  }
});
test('what a person types becomes a site or a repository', () => {
  expect(readTarget(' https://Example.com/ ')).toEqual({ site: 'example.com', repo: '' });
  expect(readTarget('owner/repo')).toEqual({ site: '', repo: 'owner/repo' });
  expect(readTarget('https://github.com/owner/repo')).toEqual({ site: '', repo: 'owner/repo' });
  expect(readTarget('example.com', 'repo').error).toContain('owner/repo');
  expect(readTarget('').error).toContain('example.com');
  expect(readTarget('localhost').error).toContain('public');
  expect(checkUrl({ site: 'a.com', repo: 'o/r' })).toBe('/check?site=a.com&repo=o%2Fr');
});
test('the line under the title says what is known, and no more', () => {
  const t = { site: 'a.com', repo: '' };
  expect(summary({ ...t, results: {}, busy: true })).toBe('Checking…');
  const results = { site: { check: 'site', state: 'ok', ms: 90, host: 'Vercel', analytics: { found: true } } };
  expect(summary({ ...t, results })).toBe(`Answered in 90 ms, from Vercel. 1 of ${SERVICES.length} connected.`);
  expect(summary({ ...t, results: { site: { check: 'site', state: 'bad', message: 'The site could not be reached.' } } })).toStartWith('The site could not be reached. 0 of');
});
