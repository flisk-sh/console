// "Your app now" on the project page (docs/adr/0018): a line never says more than a service did.
import { expect, test } from 'bun:test';
import { agoOf } from '../src/days.ts';
import { readGlance, saidHere, type Facts } from '../src/Glance.tsx';
import type { ShipApp } from '../src/api.ts';
import { apps } from '../src/app-screens.ts';
import { visitorsPath } from '../src/visitors.ts';

const none = { data: null, error: '' };
const app: ShipApp = { id: 'a', target: 'fleet', deployId: 'd', status: 'live', sleeping: false, domain: 'shop.app.flisk.si' };
const facts = (over: Partial<Facts> = {}): Facts => ({ known: { site: 'shop.dev', repo: 'ada/shop', results: {}, ship: { app } }, canCount: true, visitors: none, keys: none, computers: none, ...over });
const line = (part: string, over?: Partial<Facts>) => readGlance(facts(over)).find((l) => l.part === part);
const computer = (isUnsure: boolean) => ({ id: 'x', provider: 'e2b', cpu: 1, ram: 1, pricePerHour: null, started: '', isUnsure });

test('there is a line for each screen that has something to count, and it opens that screen', () => {
  const parts = readGlance(facts()).map((l) => l.part);
  expect(parts).toEqual(['deploy', 'visitors', 'keys', 'checks', 'computers']);
  for (const p of parts) expect(apps.screens.find((s) => s.part === p)?.picture).toBeString();
});

test('while a service is asked its line says nothing, and one that does not answer says so alone', () => {
  expect(line('keys')?.text).toBeNull();
  const broken = readGlance(facts({ keys: { data: null, error: 'down' }, computers: { data: { computers: [computer(false), computer(true)], hasProvider: true }, error: '' } }));
  expect(broken.map((l) => l.text)).toEqual(['Online', null, 'Did not load', 'Not checked yet', 'Running: 1']);
});

test('a computer that may still cost money is not called stopped', () => {
  const at = (...computers: ReturnType<typeof computer>[]) => line('computers', { computers: { data: { computers, hasProvider: true }, error: '' } })?.text;
  expect([at(), at(computer(true)), at(computer(true), computer(false))]).toEqual(['Nothing is running', 'Maybe running: 1', 'Running: 1']);
});

test('the numbers are what the services said', () => {
  const stats = { visitors: 1323, before: null, series: [], pages: [], channels: [] };
  expect(line('visitors', { visitors: { data: { domain: 'shop.dev', stats }, error: '' } })?.text).toBe('1,323');
  expect(line('visitors', { visitors: { data: { domain: 'shop.dev', stats: null }, error: '' } })?.text).toBe('Not counted yet');
  // The Worker found it under the domain above, which counts other websites too.
  expect(line('visitors', { visitors: { data: { domain: 'dev', stats }, error: '' } })?.about).toBe('All of dev, the last 7 days');
  expect(line('visitors', { canCount: false })?.text).toBe('Not counted yet');
  expect(line('keys', { keys: { data: { keys: [], usage: null }, error: '' } })?.text).toBe('No keys yet');
  const results = { readme: { check: 'readme', state: 'ok', score: 71 }, citable: { check: 'citable', state: 'ok', score: 90 } };
  expect(line('checks', { known: { site: 'shop.dev', repo: 'ada/shop', results } })).toMatchObject({ text: 'To fix: 1', dot: 'warning' });
  expect(line('checks', { known: { site: 'shop.dev', repo: 'ada/shop', results: { citable: results.citable } } })?.text).toBe('Some could not be checked');
  const good = Object.fromEntries(['citable', 'preview', 'mail', 'readme', 'pins', 'versions'].map((check) => [check, { check, state: 'ok', score: 90 }]));
  const all = { ...good, gel: { check: 'gel', state: 'ok', found: true } };
  expect(line('checks', { known: { site: 'shop.dev', repo: 'ada/shop', results: all } })).toMatchObject({ text: 'All good', dot: 'success' });
  expect(line('checks', { known: { site: 'shop.dev', repo: 'ada/shop', results: { ...all, mail: { check: 'mail', state: 'unknown' } } } })?.text).toBe('Some could not be checked');
});

test('Deploy says where the app is, also when it is not on Ship', () => {
  const at = (known: Facts['known']) => { const l = line('deploy', { known }); return [l?.about, l?.text]; };
  const site = { check: 'site', state: 'ok' };
  const place = { check: 'place', state: 'ok' };
  expect(at({ repo: 'ada/shop', ship: { app } })).toEqual(['shop.app.flisk.si', 'Online']);
  expect(at({ repo: 'ada/shop', ship: { app: null, loading: true } })).toEqual(['Asking Ship', null]);
  expect(at({ repo: 'ada/shop', ship: { app: null }, results: { place } })).toEqual(['Not online yet', 'Not deployed']);
  // GitHub did not answer, so the page of the repository was not seen. The Deploy screen says the same.
  expect(at({ repo: 'ada/shop', ship: { app: null } })).toEqual(['Not online yet', 'Could not check']);
  // The results come one by one: nothing is said before the last one that matters.
  expect(at({ repo: 'ada/shop', site: 'shop.dev', busy: true, results: { place }, ship: { app: null } })).toEqual(['shop.dev', null]);
  // An old app on Ship, and the website somewhere else.
  const old = (status: string) => ({ repo: 'ada/shop', site: 'shop.dev', results: { site }, ship: { app: { ...app, status, domain: null } } });
  expect(at(old('stopped'))).toEqual(['shop.dev', 'Online']);
  expect(at(old('failed'))).toEqual(['shop.dev', 'Failed']);
  expect(at({ repo: 'ada/shop', ship: { app: null, error: 'down' } })).toEqual(['Not online yet', 'Could not check']);
  expect(at({ repo: 'ada/shop', site: 'shop.dev', results: { site }, ship: { app: null } })).toEqual(['shop.dev', 'Online']);
  expect(at({ site: 'shop.dev', results: { site } })).toEqual(['shop.dev', 'Online']);
  expect(at({})).toEqual(['Not online yet', 'Needs a repository']);
});

test('in practice no line shows real data', () => {
  const known = { repo: 'ada/shop', site: 'shop.dev', isPractice: true, results: { site: { check: 'site', state: 'ok' } }, ship: { app: null } };
  expect(readGlance(facts({ known })).map((l) => l.text)).toEqual(['Not deployed', 'Not in practice', 'Not in practice', 'Not checked yet', 'Not in practice']);
});

test('what a line says is not said again below, and what needs fixing stays', () => {
  const said = saidHere({ site: 'shop.dev', repo: 'ada/shop', ship: { app }, results: { readme: { check: 'readme', state: 'ok', score: 71 }, citable: { check: 'citable', state: 'ok', score: 90 } } });
  expect(said).toEqual(expect.arrayContaining(['ship', 'citable', 'inference', 'fleet']));
  for (const id of ['readme', 'analytics', 'pages']) expect(said).not.toContain(id);
});

test('visitors are asked only for a website that can be counted', () => {
  expect(visitorsPath('shop.dev')).toBe('/api/visitors?site=shop.dev');
  for (const site of ['', 'shop.flisk.sh', 'pages.flisk.si/@ada/shop']) expect(visitorsPath(site)).toBe('');
});

test('a time of today is said in minutes and hours, and an older one is a day', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  expect(['2026-12-25T11:48:00Z', '2026-12-25T09:30:00Z', '2026-12-25T12:00:30Z', '2026-12-20T12:00:00Z'].map((t) => agoOf(t, now))).toEqual(['12 minutes ago', '2 hours ago', '0 minutes ago', '20 December']);
});
