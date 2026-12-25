// The menu of a chosen app (docs/adr/0017): every item has a screen, and the address says which app and which screen.
import { expect, test } from 'bun:test';
import { findScreen } from '../kit/config.ts';
import portal from '../portal.config.tsx';
import { apps } from '../src/app-screens.ts';
import { aboutApp } from '../src/pages/Chat.tsx';
import { pastOf, stateOf } from '../src/deploy-state.ts';

test('every screen of an app opens at its address, and only for signed-in people', () => {
  for (const item of apps.menu('ab12')) {
    const found = findScreen(portal.screens, item.to ?? '');
    expect(found?.params).toEqual({ id: 'ab12' });
    expect(found?.screen.needsSignIn).toBe(true);
  }
  expect(new Set(apps.screens.map((s) => findScreen(portal.screens, apps.path('x', s.part))?.screen.path)).size).toBe(apps.screens.length);
});

test('every screen has an address without an app, for the shared bar, where the person chooses one', () => {
  for (const { part } of apps.screens) if (part) expect(findScreen(portal.screens, `/${part}`)?.screen.needsSignIn).toBe(true);
});

test('a visitor sees the screens in the menu before choosing an app', () => {
  const words = { label: 'Your project', placeholder: 'Choose a project' };
  for (const none of [null, []]) expect(apps.live(none, '/', words).first?.[0]?.items.map((i) => i.to)).toEqual(['/chat', '/deploy', '/keys', '/visitors', '/checks', '/computers']);
});

test('the app and the screen are read from the address, so changing the app keeps the screen', () => {
  expect(apps.read('/p/ab12')).toEqual({ id: 'ab12', part: '' });
  expect(apps.read('/p/ab12/deploy')).toEqual({ id: 'ab12', part: 'deploy' });
  expect(apps.read('/p/ab12/deploy/')).toEqual({ id: 'ab12', part: 'deploy' });
  for (const other of ['/', '/start', '/p', '/p/', '/p/ab12/deploy/7']) expect(apps.read(other)).toBeNull();
  expect(apps.path('cd34', apps.read('/p/ab12/deploy')?.part)).toBe('/p/cd34/deploy');
});

test('the Deploy screen says only what is known', () => {
  const app = { id: 'a', target: 'fleet', deployId: 'd', sleeping: false, domain: 'a.app.flisk.si', status: 'live' };
  const page = { url: 'https://pages.flisk.si/@a/b/', online: true };
  const word = (over: object, more: object = {}) => stateOf({ app: { ...app, ...over }, ...more }).word;
  expect(word({})).toBe('Online');
  expect(word({ status: 'running' })).toBe('Deploying');
  expect(word({ status: 'stopped', sleeping: true })).toBe('Asleep');
  expect(word({ status: 'stopped', domain: null })).toBe('Stopped');
  expect(stateOf({ app: null }).word).toBe('Not deployed');
  expect(stateOf({ app: null, isUnknown: true }).word).toBe('Could not check');
  expect(stateOf({ app: null, page: { ...page, online: false } }).word).toBe('Not online yet');
  expect(stateOf({ app: null, page, isUnknown: true })).toMatchObject({ word: 'Online', address: 'pages.flisk.si/@a/b/' });
});

test('an earlier deploy says what became of it, what started it and which commit it was', () => {
  const app = { deployId: 'last', status: 'live', sleeping: false };
  const past = (over: object, of: object = {}, isPractice = false) => pastOf({ id: 'old', status: 'replaced', isPush: false, isVisit: false, commit: null, reason: null, ...over }, { ...app, ...of }, isPractice);
  expect(['live', 'failed', 'running', 'replaced', 'stopped'].map((status) => past({ status }).word)).toEqual(['Online', 'Failed', 'Deploying', 'Replaced', 'Stopped']);
  expect(past({ isPush: true, commit: 'a1b2c3d4e5' }).about).toBe('After a push · Commit a1b2c3d');
  expect(past({ isVisit: true }).about).toBe('After a visit');
  // Nobody knows what started it, so nothing is said.
  expect(past({ status: 'failed', reason: 'no package.json' }).about).toBe('no package.json');
  // The list and the card above it say the same about the last one.
  const last = { id: 'last', status: 'live' };
  expect(past(last, { status: 'stopped' }).word).toBe('Stopped');
  expect(past(last, { status: 'stopped', sleeping: true }).word).toBe('Asleep');
  expect(past({ ...last, status: 'live' }, {}, true)).toMatchObject({ dot: 'neutral', word: 'Practised' });
});

test('a new version that failed leaves the address of the one before it', () => {
  const app = { id: 'a', target: 'fleet', deployId: 'd', sleeping: false, domain: 'a.app.flisk.si', status: 'failed' };
  expect(stateOf({ app })).toMatchObject({ word: 'Failed', address: 'a.app.flisk.si' });
  expect(stateOf({ app: { ...app, domain: null }, answers: 'a.app.flisk.si' }).address).toBe('a.app.flisk.si');
  expect(stateOf({ app: { ...app, domain: null } }).address).toBeUndefined();
});

test('practice never has an address and is never online, also when the repository has a real page', () => {
  const app = { id: 'a', target: 'practice', deployId: 'd', sleeping: false, domain: 'a.practice.invalid', status: 'live' };
  const page = { url: 'https://pages.flisk.si/@a/b/', online: true };
  expect(stateOf({ app, page, isPractice: true })).toEqual({ dot: 'neutral', word: 'Practised' });
  expect(stateOf({ app: null, page, isPractice: true })).toEqual({ dot: 'neutral', word: 'Not deployed' });
});

test('Chat is told what the app is, and nothing it does not know', () => {
  const all = aboutApp({ name: 'Shop', site: 'shop.dev', repo: 'ada/shop' });
  expect(all.context).toBe('The person works on their own app "Shop". Its website: https://shop.dev. Its code: https://github.com/ada/shop.');
  expect(all.suggestions).toHaveLength(3);
  expect(all.repo).toBe('ada/shop');
  const bare = aboutApp({ name: 'Shop', site: '', repo: '' });
  expect(bare.context).toBe('The person works on their own app "Shop".');
  expect(bare.suggestions).toEqual(['What should I build next?']);
  expect('repo' in bare).toBe(false);
});

test('only Flisk Chat may be framed, and the platform by nobody', async () => {
  const csp = /Content-Security-Policy: (.*)/.exec(await Bun.file('public/_headers').text())?.[1] ?? '';
  expect(csp).toContain('frame-src https://chat.flisk.si;');
  expect(csp).toContain("frame-ancestors 'none'");
});

test('the header of all Flisk sites is on the page, and the policy lets it run', async () => {
  expect(await Bun.file('index.html').text()).toContain('<script src="https://flisk.si/assets/bar.js" defer></script>');
  expect(await Bun.file('public/_headers').text()).toMatch(/script-src [^;]*https:\/\/flisk\.si[ ;]/);
});
