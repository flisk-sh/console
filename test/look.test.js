// A look at one project's own page, and what is remembered of it (docs/adr/0015).
import { describe, expect, test } from 'bun:test';
import { checkSite, findTracker } from '../worker/check.js';
import { analyticsDomain, isSharedHost, isShipHost, parseSite, tagCounts } from '../worker/hosts.js';
import { handle } from '../worker/index.ts';
import { Account } from '../worker/projects.js';
import { objects, practiceEnv } from './practice-env.js';
import { sessionCookie } from './session.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;
const APP = 'job-tracker-lena.app.flisk.si';
const TAG = `<script defer data-domain="${APP}" src="https://analytics.flisk.si/a.js"></script>`;
const vite = (head = '') => `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>Job tracker</title>\n    ${head}\n    <script type="module" crossorigin src="/assets/index-B1.js"></script>\n  </head>\n  <body><div id="root"></div></body>\n</html>`;
const page = (html) => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
// Ship's answer for an app that is asleep, stopped or waking, to anything but a person opening the page (flisk-sh/ship src/domain.js).
const asleep = () => new Response('This site is not online.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });

const person = (answer) => {
  const env = { PUBLIC_ORIGIN: ORIGIN, LOGIN_ORIGIN: 'https://login.flisk.si', LOGIN_PUBLIC_KEY: 'AAAA', SESSION_SECRET: 'test-only', ACCOUNTS: objects(Account), ...practiceEnv() };
  const me = {
    env, answer, jar: '',
    async send(method, path, body, now = NOW, who = { login: 'lena', id: 7 }) {
      const fetch = async (u) => (String(u).startsWith(`https://${APP}`) ? me.answer() : new Response('', { status: 404 }));
      const cookie = [await sessionCookie(who, now), me.jar].filter(Boolean).join('; ');
      const res = await handle(new Request(ORIGIN + path, { method, headers: { cookie, origin: ORIGIN, 'x-flisk-account': String(who.id) }, body: body && JSON.stringify(body) }), env, { waitUntil() {} }, { now, fetch });
      for (const c of res.headers.getSetCookie()) me.jar = c.split(';')[0];
      return { status: res.status, body: await res.json() };
    },
    add: async (body) => (await me.send('POST', '/api/projects', body)).body.project,
    list: async () => (await me.send('GET', '/api/projects')).body.projects,
  };
  return me;
};

describe('looking at a project', () => {
  test('finds the tag in the page of a React app, and remembers when', async () => {
    const lena = person(() => page(vite(TAG)));
    const p = await lena.add({ site: APP, repo: 'lena/job-tracker' });
    const { status, body } = await lena.send('POST', `/api/projects/${p.id}/look`, undefined, NOW + 5);
    expect(status).toBe(200);
    expect(body).toMatchObject({ at: NOW + 5, results: [{ check: 'site', state: 'ok', analytics: { found: true, domain: APP } }, { check: 'place', closed: true }], project: { id: p.id, tag: NOW + 5 } });
    expect((await lena.list())[0]).toMatchObject({ tag: NOW + 5, updated: NOW });
  });
  test('a sleeping app keeps what was seen; a page without the tag, or with another site\'s, does not', async () => {
    const lena = person(() => page(vite(TAG)));
    const p = await lena.add({ site: APP });
    const look = () => lena.send('POST', `/api/projects/${p.id}/look`);
    await look();
    lena.answer = asleep;
    const slept = await look();
    expect(slept.body.results[0]).toMatchObject({ state: 'bad', rests: true, message: 'The app is asleep or stopped.' });
    expect(slept.body.results[0]).not.toHaveProperty('analytics');
    expect(slept.body.project.tag).toBe(NOW);
    lena.answer = () => page(vite());
    expect((await look()).body.project).not.toHaveProperty('tag');
    lena.answer = () => page(vite(TAG.replace(APP, 'example.com')));
    expect((await look()).body.project).not.toHaveProperty('tag');
    expect((await lena.list())[0]).not.toHaveProperty('tag');
  });
  test('another website forgets the tag, another name does not', async () => {
    const lena = person(() => page(vite(TAG)));
    const p = await lena.add({ site: APP });
    await lena.send('POST', `/api/projects/${p.id}/look`);
    expect((await lena.send('PATCH', `/api/projects/${p.id}`, { name: 'Jobs' })).body.project.tag).toBe(NOW);
    expect((await lena.send('PATCH', `/api/projects/${p.id}`, { site: 'lena.dev' })).body.project).not.toHaveProperty('tag');
    expect((await lena.list())[0]).not.toHaveProperty('tag');
  });
  test('only for the owner, only with POST, and not too often', async () => {
    const lena = person(() => page(vite(TAG)));
    const p = await lena.add({ site: APP });
    expect((await lena.send('POST', `/api/projects/${p.id}/look`, undefined, NOW, { login: 'bob', id: 8 })).status).toBe(404);
    expect((await lena.send('GET', `/api/projects/${p.id}/look`)).status).toBe(405);
    lena.env.CHECK_LIMIT = { limit: async ({ key }) => ({ success: key !== 'person:7' }) };
    expect((await lena.send('POST', `/api/projects/${p.id}/look`)).status).toBe(429);
    expect((await lena.list())[0]).not.toHaveProperty('tag');
  });
  test('practice does not look at real pages', async () => {
    const lena = person(() => { throw new Error('a real page was opened'); });
    await lena.send('POST', '/api/practice');
    const p = await lena.add({ site: APP });
    expect((await lena.send('POST', `/api/projects/${p.id}/look`)).body.needs).toBe('leave-practice');
  });
});

describe('reading the tag', () => {
  test('a tag that is commented out does not count visits', () => {
    expect(findTracker(vite(`<!-- ${TAG} -->`))).toBeNull();
    expect(findTracker(vite(`<!-- old --> ${TAG} <!-- end -->`))).toEqual({ domain: APP });
    expect(findTracker(`<!-- never closed ${TAG}`)).toBeNull();
  });
  test('many opened comments cost no more than their length', () => {
    const start = performance.now();
    findTracker('<!--'.repeat(130_000));
    expect(performance.now() - start).toBeLessThan(500);
  });
  test('many opened scripts cost no more than their length, and the tag after them is found', () => {
    const start = performance.now();
    expect(findTracker(`${'<script '.repeat(500_000)}${TAG}`)).toEqual({ domain: APP });
    expect(performance.now() - start).toBeLessThan(150);
  });
  test('only Ship\'s own words mean asleep, and an error page says nothing about the tag', async () => {
    const seen = (site, res) => checkSite(parseSite(site), { fetch: async () => res() });
    expect(await seen(APP, asleep)).toMatchObject({ state: 'bad', rests: true });
    expect(await seen('jobs.flisk.sh', asleep)).toMatchObject({ rests: true, message: 'The app is asleep or stopped.' });
    expect(await seen('example.com', asleep)).not.toHaveProperty('rests');
    const own404 = await seen(APP, () => new Response('Cannot GET /', { status: 404, headers: { 'content-type': 'text/html' } }));
    expect(own404).toMatchObject({ state: 'bad', message: 'The site answered 404.' });
    expect(own404).not.toHaveProperty('rests');
    expect(own404).not.toHaveProperty('analytics');
  });
  test('Analytics takes a domain and the names under it', () => {
    expect(analyticsDomain('www.Shop.com/en')).toBe('shop.com');
    expect(tagCounts('shop.com', 'www.shop.com')).toBe(true);
    expect(tagCounts('shop.com', 'blog.shop.com/a')).toBe(true);
    expect(tagCounts('blog.shop.com', 'shop.com')).toBe(false);
    expect(tagCounts('hop.com', 'shop.com')).toBe(false);
    expect(tagCounts(null, 'shop.com')).toBe(false);
    expect([isShipHost(APP), isShipHost('app.flisk.si'), isSharedHost('pages.flisk.si/@lena/cv'), isSharedHost(APP)]).toEqual([true, false, true, false]);
  });
});
