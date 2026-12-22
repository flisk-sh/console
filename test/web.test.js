import { expect, test } from 'bun:test';
import { toCatalog, toCompare } from '../scripts/sync-content.mjs';
import { accountMenu } from '../web/src/account-menu.js';
import { shipPage, takeLines } from '../web/src/api.js';
import catalog from '../web/src/data/catalog.json';
import compare from '../web/src/data/compare.json';
import { samples } from '../web/src/samples.js';
import { countOn, readWires, SERVICES } from '../web/src/services.js';
import { createFlisk } from '../web/public/sdk.js';

const wires = (ctx) => Object.fromEntries(readWires(ctx).map((s) => [s.id, s.wire]));
const file = (path) => Bun.file(new URL(`../web/public${path}`, import.meta.url)).exists();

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
test('every link to this repository uses the name in package.json', async () => {
  const text = (path) => Bun.file(new URL(`../${path}`, import.meta.url)).text();
  const repo = JSON.parse(await text('package.json')).repository.url.match(/github\.com\/(.+)\.git$/)[1];
  for (const path of ['web/src/App.jsx', 'web/public/llms.txt', 'web/public/.well-known/security.txt', 'SECURITY.md']) {
    const links = [...(await text(path)).matchAll(/github\.com\/(flisk-sh\/[\w.-]+)/g)].map((m) => m[1]);
    expect({ path, links: [...new Set(links)] }).toEqual({ path, links: [repo] });
  }
});
test('every row of the account menu has an icon, and Delete my data only asks', () => {
  const pressed = [];
  const on = Object.fromEntries(['setScheme', 'openAccount', 'switchAccount', 'signOut', 'askDelete'].map((k) => [k, () => pressed.push(k)]));
  const rows = accountMenu({ me: 'ana', scheme: 'dark', ...on }).flatMap((s) => s.items);
  for (const r of rows) expect([r.label, !!r.icon]).toEqual([r.label, true]);
  expect(rows.map((r) => r.label)).toEqual(['Same as my computer', 'Light', 'Dark (now)', 'Flisk Account', 'Switch account', 'Sign out', 'Delete my data…']);
  rows.at(-1).onClick();
  expect(pressed).toEqual(['askDelete']);
  expect(accountMenu({ me: null, scheme: 'light', ...on })).toHaveLength(1); // signed out: only the look
});
