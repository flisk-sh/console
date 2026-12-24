// Which step of the setup is done and which one is next (docs/adr/0015).
import { describe, expect, test } from 'bun:test';
import { analyticsNew } from '../src/api.ts';
import { analyticsTag, samples } from '../src/samples.ts';
import { readWires, splitWires } from '../src/services.ts';
import { isTagNews, readSetup, shownBySetup } from '../src/setup.ts';
import { findTracker } from '../worker/check.js';
import { tagCounts } from '../worker/hosts.js';

const HOST = 'job-tracker-lena.app.flisk.si';
const REPO = 'lena/job-tracker';
const AT = 1_800_000_000_000;
const app = (over = {}) => ({ id: 'a', target: 'fleet', deployId: 'd', status: 'live', sleeping: false, domain: HOST, ...over });
const place = (over = {}) => ({ check: 'place', state: 'ok', branch: 'main', ...over });
const site = (over = {}) => ({ check: 'site', state: 'ok', ms: 20, analytics: { found: false }, ...over });
const found = (domain) => site({ analytics: { found: true, domain } });
const checked = (results) => ({ start: { check: 'start', at: AT }, ...results });
const states = (known) => readSetup(known).steps.map((s) => s.state).join(' ');

test('a new project goes step by step to the end, and each step is seen, not pressed', () => {
  const fresh = { site: '', repo: REPO, ship: { app: null }, results: checked({ place: place() }) };
  expect(states(fresh)).toBe('done current later later');
  expect(states({ ...fresh, ship: { app: app({ status: 'running', step: 2, domain: null }) } })).toBe('done current later later');
  const online = { ...fresh, ship: { app: app() } };
  expect(states(online)).toBe('done done current later');
  expect(readSetup(online)).toMatchObject({ offer: HOST, isDone: false, isMeasured: false });
  const saved = { ...online, site: HOST, results: checked({ place: place(), site: site() }) };
  expect(states(saved)).toBe('done done done current');
  expect(readSetup(saved)).toMatchObject({ tag: 'missing', offer: undefined });
  const all = { ...saved, results: checked({ site: found(HOST) }) };
  expect(states(all)).toBe('done done done done');
  expect(readSetup(all)).toMatchObject({ isDone: true, isMeasured: true, current: null });
});

test('there is never more than one current step, and nothing is offered while an earlier answer is on its way', () => {
  expect(states({ site: '', repo: REPO, busy: true, ship: { app: null, loading: true }, results: {} })).toBe('done wait later later');
  expect(states({ site: HOST, repo: REPO, busy: true, ship: { app: null, loading: true }, results: {} })).toBe('done wait done wait');
  expect(states({ site: 'a.com', repo: '', busy: true, results: {} })).toBe('wait wait done wait');
  const many = [undefined, app(), app({ status: 'failed' }), app({ status: 'stopped', domain: null })].flatMap((a) => ['', HOST, 'a.com'].flatMap((s) => ['', REPO].flatMap((r) => [true, false].flatMap((busy) => [{}, checked({ site: site() }), checked({ site: { state: 'bad' } })].map((results) => ({ site: s, repo: r, busy, results, ship: r ? { app: a ?? null } : undefined }))))));
  for (const known of many) expect(readSetup(known).steps.filter((s) => s.state === 'current').length).toBeLessThanOrEqual(1);
});

describe('online', () => {
  const base = { site: '', repo: REPO, results: checked({ place: place() }) };
  test('Ship: failed, stopped and not answering are not online, and each says so', () => {
    expect(readSetup({ ...base, ship: { app: app({ status: 'failed', domain: null, reason: 'no package.json' }) } })).toMatchObject({ online: 'failed', current: 'online', problem: 'no package.json' });
    expect(readSetup({ ...base, ship: { app: app({ status: 'stopped', domain: null }) } })).toMatchObject({ online: 'stopped', current: 'online' });
    expect(readSetup({ ...base, ship: { app: null, error: 'Ship did not answer. Try again.' } })).toMatchObject({ online: 'unknown', current: 'online' });
  });
  test('asleep is online, and so is a push that is being deployed over a running version', () => {
    expect(readSetup({ ...base, ship: { app: app({ status: 'stopped', sleeping: true }) } })).toMatchObject({ online: 'up', offer: HOST });
    expect(readSetup({ ...base, ship: { app: app({ status: 'running', step: 1 }) } }).online).toBe('up');
  });
  test('an app its owner stopped is not online because of a check from before', () => {
    const known = { ...base, site: HOST, results: checked({ site: site() }), ship: { app: app({ status: 'stopped', domain: null }) } };
    expect(readSetup(known)).toMatchObject({ online: 'stopped', current: 'online' });
    expect(readSetup({ ...known, site: 'lena.dev' }).online).toBe('up');
  });
  test('Pages counts when the page is there, not when only the workflow is', () => {
    const page = { url: 'https://pages.flisk.si/@lena/cv/' };
    const at = (online) => ({ ...base, ship: { app: null }, results: checked({ place: place({ fits: 'pages', page: { ...page, online } }) }) });
    expect(readSetup(at(false))).toMatchObject({ online: 'publishing', current: 'online', fits: 'pages' });
    expect(readSetup(at(true))).toMatchObject({ online: 'up', offer: 'pages.flisk.si/@lena/cv', current: 'site' });
  });
  test('a website that answers needs no repository; one that does not answer does', () => {
    expect(states({ site: 'a.com', repo: '', results: checked({ site: site() }) })).toBe('skipped done done current');
    expect(states({ site: 'a.com', repo: '', results: checked({ site: { state: 'bad', message: 'The site answered 500.' } }) })).toBe('current later done later');
  });
  test('a repository that visitors cannot read is said before the deploy', () => {
    expect(readSetup({ ...base, ship: { app: null }, results: checked({ place: { state: 'ok', closed: true } }) }).isHidden).toBe(true);
  });
});

describe('the Analytics tag', () => {
  const at = (results, over = {}) => ({ site: HOST, repo: REPO, ship: { app: app() }, results: checked(results), ...over });
  test('a tag for another domain, or with none, is not done and says what is wrong', () => {
    expect(readSetup(at({ site: found('example.com') }))).toMatchObject({ tag: 'other', tagFor: 'example.com', current: 'analytics' });
    expect(readSetup(at({ site: found(null) }))).toMatchObject({ tag: 'other', tagFor: null, isDone: false });
  });
  test('a sleeping app is not a page without a tag', () => {
    const rests = { site: { state: 'bad', rests: true } };
    expect(readSetup(at(rests))).toMatchObject({ tag: 'asleep', current: 'analytics' });
    // It was seen before the app fell asleep, so the setup stays done.
    expect(readSetup(at(rests, { tag: AT - 1000 }))).toMatchObject({ tag: 'on', isDone: true });
  });
  test('what was seen last is right', () => {
    expect(readSetup(at({ site: site() }, { tag: AT + 1000 })).tag).toBe('on'); // the check is older than the look
    expect(readSetup(at({ site: site() }, { tag: AT - 1000 })).tag).toBe('missing'); // the tag was taken out
    expect(readSetup({ ...at({}), results: {}, busy: true, tag: AT }).isDone).toBe(true); // the page opens as it was left
  });
  test('the visits are under the domain of the tag, also when that is above the website', () => {
    const known = { site: 'www.blog.lena.dev', repo: REPO, isSaved: true, results: checked({ site: found('lena.dev') }) };
    expect(readSetup(known)).toMatchObject({ isMeasured: true, countedAs: 'lena.dev' });
    expect(readWires(known).find((s) => s.id === 'analytics').wire.action.href).toBe('https://analytics.flisk.si/site/lena.dev');
    // The page was not read now, so the domain of the website is the best answer.
    expect(readSetup({ ...known, tag: AT, results: {} })).toMatchObject({ isMeasured: true, countedAs: 'blog.lena.dev' });
  });
  test('a tag that came or went is looked at once more, so the platform remembers it', () => {
    const news = (results, tag) => isTagNews(readSetup(at(results, { tag })), tag);
    expect(news({ site: found(HOST) })).toBe(true);
    expect(news({ site: found(HOST) }, AT - 1000)).toBe(false);
    // Taken out: without a new look it would be "in the page" again when the app sleeps.
    expect(news({ site: site() }, AT - 1000)).toBe(true);
    expect(news({ site: found('example.com') }, AT - 1000)).toBe(true);
    expect(news({ site: site() }, AT + 1000)).toBe(false); // the check is older than the look
    expect(news({ site: { state: 'bad', rests: true } }, AT - 1000)).toBe(false);
    expect(news({ site: site() })).toBe(false);
  });
  test('an address that many people share cannot be added there', () => {
    expect(readSetup({ site: 'pages.flisk.si/@lena/cv', repo: '', results: checked({ site: site() }) })).toMatchObject({ isDone: true, isMeasured: false });
  });
});

test('in practice nothing is called done, no address is offered, and it does not say "connected"', () => {
  const known = { site: '', repo: REPO, isPractice: true, ship: { app: app({ domain: 'abcd1234.practice.invalid' }) }, results: checked({ place: place(), site: found(HOST) }) };
  for (const over of [{}, { site: HOST }, { tag: AT + 1 }, { ship: { app: null } }]) {
    const setup = readSetup({ ...known, ...over });
    expect(setup.steps.map((s) => s.state)).not.toContain('done');
    expect(setup).toMatchObject({ offer: undefined, isMeasured: false });
    expect(JSON.stringify(setup)).not.toContain('.invalid');
  }
  expect(states(known)).toBe('practised practised practised skipped');
  expect(states({ ...known, ship: { app: null } })).toBe('practised current later skipped');
  expect(readWires(known).find((s) => s.id === 'analytics').wire.action).toBeUndefined();
  // A real workflow whose page is not there does not stop the practice: nothing on GitHub is waited for.
  const page = { url: 'https://pages.flisk.si/@lena/cv/', online: false };
  expect(readSetup({ ...known, ship: { app: null }, results: checked({ place: place({ fits: 'pages', page }) }) })).toMatchObject({ online: 'none', current: 'online' });
  // The list says the same: nothing is online, and there is no address to open.
  const ship = readWires(known).find((s) => s.id === 'ship').wire;
  expect(ship.state).toBe('ready');
  expect(JSON.stringify(ship)).not.toContain('.invalid');
});

test('the tag to copy is one the check finds, and one Analytics counts', () => {
  expect(tagCounts(findTracker(`<head>${analyticsTag(HOST)}</head>`).domain, HOST)).toBe(true);
  expect(analyticsNew(HOST)).toBe(`https://analytics.flisk.si/new?domain=${HOST}`);
  const sample = samples({ site: 'www.lena.dev/en', repo: REPO }).find((s) => s.id === 'analytics');
  expect(sample.code[0].code).toContain('data-domain="lena.dev"');
});

test('Analytics is open: a page without the tag gets "Connect"', () => {
  const wire = (known) => readWires(known).find((s) => s.id === 'analytics').wire;
  expect(wire({ site: 'www.a.com', results: { site: site() } })).toMatchObject({ state: 'todo', action: { label: 'Connect', href: 'https://analytics.flisk.si/new?domain=a.com' } });
  expect(wire({ site: 'a.com', isSaved: true, results: { site: site() } }).action).toEqual({ label: 'Connect', opens: 'analytics' });
  expect(JSON.stringify(readWires({ site: 'a.com' }))).not.toMatch(/invite/i);
});

test('a project shows what needs attention first, and not what the setup asks for already', () => {
  const wires = readWires({ site: HOST, repo: REPO, ship: { app: app() }, results: { site: site(), readme: { state: 'ok', score: 40, fixes: ['Install'] }, gel: { state: 'ok', found: true } } });
  const ids = (list) => list.map((w) => w.id);
  const { todo, on, more } = splitWires(wires, ['analytics']);
  expect(ids(todo)).toEqual(['readme']);
  expect(ids(on)).toEqual(['ship', 'gel']);
  expect([...ids(todo), ...ids(on), ...ids(more)]).not.toContain('analytics');
  expect(ids(splitWires(wires).todo)).toContain('analytics');
  expect(todo.length + on.length + more.length).toBe(wires.length - 1);
});
test('a sleeping app gets no score for its error page', () => {
  const wires = Object.fromEntries(readWires({ site: HOST, results: { site: { state: 'bad', rests: true }, citable: { state: 'ok', score: 5 }, preview: { state: 'ok', score: 3 } } }).map((s) => [s.id, s.wire]));
  expect([wires.citable.state, wires.preview.state]).toEqual(['unknown', 'unknown']);
  expect(wires.citable.score).toBeUndefined();
});

describe('the setup and the list below it say the same', () => {
  const wire = (known, id = 'analytics') => readWires(known).find((s) => s.id === id).wire;
  test('a tag that was seen after the last check is in both', () => {
    // "Check again" found it, then the page was opened again: the check of 5 minutes ago still says "no tag".
    const known = { site: HOST, repo: REPO, isSaved: true, tag: AT + 1000, ship: { app: app() }, results: checked({ site: site() }) };
    expect(readSetup(known).isMeasured).toBe(true);
    expect(wire(known).state).toBe('on');
    expect(wire({ ...known, tag: AT - 1000 })).toMatchObject({ state: 'todo', action: { opens: 'analytics' } });
  });
  test('a website that refuses the check can still be connected from the list', () => {
    const known = { site: 'a.com', repo: '', isSaved: true, results: checked({ site: { state: 'bad', message: 'The site answered 403.' } }) };
    expect(readSetup(known).current).toBe('repo');
    expect(shownBySetup(readSetup(known), true)).not.toContain('analytics');
    expect(wire(known).action).toEqual({ label: 'Connect', opens: 'analytics' });
  });
  test('the step at work is not in the list too', () => {
    const fresh = { site: '', repo: REPO, ship: { app: null }, results: checked({ place: place() }) };
    expect(shownBySetup(readSetup(fresh), false)).toEqual(['ship', 'analytics']);
    expect(shownBySetup(readSetup({ ...fresh, site: HOST, ship: { app: app() }, results: checked({ site: site() }) }), true)).toEqual(['analytics']);
  });
});

test('a new version over one that is online is told, and the setup does not go back', () => {
  const known = { site: HOST, repo: REPO, ship: { app: app({ status: 'running', step: 2 }) }, results: checked({ site: site() }) };
  expect(states(known)).toBe('done done done current');
  expect(readSetup(known).steps[1].text).toBe(`On Ship: ${HOST}. New version: building…`);
  expect(splitWires(readWires(known)).on.map((w) => w.id)).toContain('ship');
});

test('an app with a short name: the long address is offered, because Analytics refuses the short one', () => {
  const ship = { app: app({ domain: 'jobs.flisk.sh', address: HOST }) };
  expect(readSetup({ site: '', repo: REPO, ship, results: checked({ place: place() }) }).offer).toBe(HOST);
  // Saved by hand: no step that can never end, and no button to a form that refuses it.
  const known = { site: 'jobs.flisk.sh', repo: REPO, isSaved: true, ship, results: checked({ site: site() }) };
  expect(readSetup(known)).toMatchObject({ isDone: true, isMeasured: false });
  expect(readWires(known).find((s) => s.id === 'analytics').wire.action).toBeUndefined();
  expect(readSetup({ ...known, results: checked({ site: found('jobs.flisk.sh') }) }).isMeasured).toBe(true);
});
