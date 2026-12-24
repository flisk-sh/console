import { Database } from 'bun:sqlite';
import { beforeAll, describe, expect, test } from 'bun:test';
import { findTitle, findTracker, hostedOn } from '../worker/check.js';
import { readSome } from '../worker/read.js';
import { parseRepo, parseSite } from '../worker/hosts.js';
import { safeNext } from '../kit/server/flisk-session.js';
import { handle } from '../worker/index.ts';
import { Account, MAX_PROJECTS } from '../worker/projects.js';
import { plan } from '../kit/server/worker-secrets.ts';
import { practiceEnv } from './practice-env.js';
import { sessionCookie } from './session.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;
const b64u = (b) => Buffer.from(b).toString('base64url');
let keys, publicKey;
beforeAll(async () => {
  keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  publicKey = b64u(await crypto.subtle.exportKey('raw', keys.publicKey));
});
async function token(claims = {}) {
  const payload = b64u(JSON.stringify({ aud: ORIGIN, login: 'ana', id: 7, exp: NOW / 1000 + 60, ...claims }));
  return `${payload}.${b64u(await crypto.subtle.sign('Ed25519', keys.privateKey, Buffer.from(payload)))}`;
}

// The real class over bun's SQLite, so the SQL itself is tested.
function accounts() {
  const all = new Map();
  return {
    idFromName: (n) => n,
    get(name) {
      if (!all.has(name)) {
        let db = new Database(':memory:');
        const sql = { exec: (q, ...a) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; } };
        all.set(name, new Account({ storage: { sql, deleteAll: async () => { db = new Database(':memory:'); } } }));
      }
      return { fetch: (u, init) => all.get(name).fetch(new Request(u, init)) };
    },
  };
}
const service = (body, status = 200) => ({ seen: [], fetch(req) { this.seen.push(req); return Promise.resolve(Response.json(body, { status })); } });
const makeEnv = (extra = {}) => ({
  PUBLIC_ORIGIN: ORIGIN, LOGIN_ORIGIN: 'https://login.flisk.si', LOGIN_PUBLIC_KEY: publicKey, SESSION_SECRET: 'test-only', ACCOUNTS: accounts(), ...practiceEnv(),
  CITABLE: service({ score: 80, grade: 'B', checks: [{ title: 'A', status: 'pass' }, { title: 'Add llms.txt', status: 'fail' }] }),
  LINK_PREVIEW: service({ score: 60, checks: [{ id: 'og:image', points: 0, max: 20 }] }),
  README: service({ score: 90, grade: 'A', groups: [{ checks: [{ title: 'Install', pass: false, max: 3 }] }] }),
  MAIL: service({ score: 84, checks: [{ id: 'mx', status: 'pass', points: 15, max: 15 }, { id: 'tls-rpt', status: 'fail', points: 0, max: 5 }, { id: 'dmarc', status: 'partial', points: 20, max: 30 }] }),
  PINS: service({ score: 85, counts: { mutable: 1, pinned: 6 } }), VERSIONS: service({ score: 25, findings: [{ product: 'nodejs', version: '20', status: 'eol' }, { product: 'go', version: '1.30', status: 'supported' }] }),
  RANKER: service({ error: 'not tracked' }, 404), ...extra,
});
const ctx = { waitUntil() {} };
const call = (path, { env = makeEnv(), deps = {}, ...init } = {}) => handle(new Request(`${ORIGIN}${path}`, init), env, ctx, { now: NOW, ...deps });
const as = async (user = { login: 'ana', id: 7 }) => ({ cookie: await sessionCookie(user, NOW), origin: ORIGIN, 'x-flisk-account': String(user.id) });

describe('what a person can type', () => {
  test('sites', () => {
    expect(parseSite(' Example.com/Shop/?a=1#b ')).toEqual({ url: 'https://example.com/Shop', host: 'example.com', site: 'example.com/Shop' });
    expect(parseSite('http://flisk.si').url).toBe('https://flisk.si/');
    expect(parseSite('münchen.de').host).toBe('xn--mnchen-3ya.de');
  });
  test.each(['', 'localhost', 'https://127.0.0.1', '2130706433', '0x7f.1', '[::1]', 'https://a.com:8080', 'https://u:p@a.com', 'ftp://a.com', 'printer.local', 'db.internal', 'nodots', 'javascript:alert(1)', '169.254.169.254', 'a..com'])('refuses %p', (s) => expect(parseSite(s)).toBeNull());
  test('repositories', () => {
    expect(parseRepo('https://github.com/flisk-sh/flisk-cli.git')).toBe('flisk-sh/flisk-cli');
    expect(parseRepo('flisk-sh/chat/tree/main')).toBe('flisk-sh/chat');
    for (const bad of ['', 'one', 'a/..', '-a/b', 'a b/c', 'https://gitlab.com/a/b']) expect(parseRepo(bad)).toBeNull();
  });
  test('the page to return to stays on this site', () => {
    expect(safeNext('/check?site=a.com')).toBe('/check?site=a.com');
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', '', null, '/a\nb']) expect(safeNext(bad)).toBe('/');
  });
});

describe('reading a page', () => {
  test('finds the analytics tag in any order of attributes', () => {
    expect(findTracker('<script defer data-domain="A.com" src="https://analytics.flisk.si/a.js"></script>')).toEqual({ domain: 'a.com' });
    expect(findTracker("<script src='https://flisk.sh/a.js' data-domain='b.com'>")).toEqual({ domain: 'b.com' });
    expect(findTracker('<script src="https://evil.com/?https://analytics.flisk.si/a.js"></script><p>analytics.flisk.si/a.js')).toBeNull();
  });
  test('title and host', () => {
    expect(findTitle('<title>\n A &amp; B </title>')).toBe('A & B');
    expect(hostedOn(new Headers({ server: 'cloudflare', 'x-vercel-id': '1' }))).toBe('Vercel');
    expect(hostedOn(new Headers())).toBeNull();
  });
  test('stops reading a very large page', async () => {
    let sent = 0;
    const body = new ReadableStream({ pull(c) { sent++; c.enqueue(new Uint8Array(1000).fill(97)); } });
    expect((await readSome(new Response(body), 2500)).length).toBe(2500);
    expect(sent).toBeLessThan(10);
  });
});

describe('/api/check', () => {
  const page = (html, init) => new Response(html, { headers: { 'content-type': 'text/html' }, ...init });
  const lines = async (res) => Object.fromEntries((await res.text()).trim().split('\n').map(JSON.parse).map((l) => [l.check, l]));
  const web = (routes) => async (u) => { const r = routes[String(u)]; if (!r) throw new Error(`unexpected ${u}`); return r(); };

  test('sends one line for each check', async () => {
    const env = makeEnv();
    const got = await lines(await call('/api/check?site=a.com&repo=o/r', {
      env, headers: { 'cf-connecting-ip': '9.9.9.9' },
      deps: { fetch: web({ 'https://a.com/': () => page('<title>Hi</title>'), 'https://raw.githubusercontent.com/o/r/HEAD/.github/workflows/gel.yml': () => new Response('', { status: 404 }) }) },
    }));
    expect(got.site).toMatchObject({ state: 'ok', status: 200, title: 'Hi', analytics: { found: false } });
    expect(got.citable).toMatchObject({ score: 80, fixes: ['Add llms.txt'] });
    expect(got.preview).toMatchObject({ score: 60, fixes: ['og:image'] });
    expect(got.readme).toMatchObject({ score: 90, fixes: ['Install'] });
    expect(got.gel).toEqual({ check: 'gel', state: 'ok', found: false });
    expect(got.mail).toEqual({ check: 'mail', state: 'ok', domain: 'a.com', score: 84, fixes: ['DMARC', 'TLS-RPT'] });
    expect(got.pins).toMatchObject({ score: 85, fixes: ['pin 1 of 7 actions'] });
    expect(got.versions).toMatchObject({ score: 25, fixes: ['nodejs 20'] });
    expect(got.stars).toEqual({ check: 'stars', state: 'ok', found: false });
    expect(env.CITABLE.seen[0].headers.get('cf-connecting-ip')).toBe('9.9.9.9');
  });
  test('nothing to judge is not a bad score, and a half answer is not a score', async () => {
    const fetch = async () => new Response('', { status: 404 });
    const mail = service({ score: 34, checks: [{ id: 'mx', status: 'partial', points: 5, max: 15 }] });
    const got = await lines(await call('/api/check?site=www.shop.a.com&repo=o/r', { env: makeEnv({ MAIL: mail, PINS: service({ score: null, incomplete: false }), VERSIONS: service({ score: null, incomplete: true }), RANKER: service({ stars: 5 }) }), deps: { fetch } }));
    expect(new URL(mail.seen[0].url).searchParams.get('domain')).toBe('shop.a.com');
    expect(got.mail).toEqual({ check: 'mail', state: 'ok', domain: 'shop.a.com', none: true });
    expect(got.pins).toEqual({ check: 'pins', state: 'ok', none: true });
    expect(got.versions.state).toBe('unknown');
    expect(got.stars).toMatchObject({ found: true, stars: 5 });
  });
  test('follows a public redirect and refuses a private one', async () => {
    const to = (l) => () => new Response(null, { status: 301, headers: { location: l } });
    const good = await lines(await call('/api/check?site=a.com', { deps: { fetch: web({ 'https://a.com/': to('https://www.a.com/en'), 'https://www.a.com/en': () => page('x') }) } }));
    expect(good.site).toMatchObject({ state: 'ok', url: 'https://www.a.com/en' });
    const bad = await lines(await call('/api/check?site=a.com', { deps: { fetch: web({ 'https://a.com/': to('http://169.254.169.254/latest') }) } }));
    expect(bad.site.state).toBe('unknown');
  });
  test('says unknown when a service does not answer, and does not keep that result', async () => {
    const cache = { puts: 0, match: async () => undefined, put: async () => { cache.puts++; } };
    const deps = { cache, fetch: web({ 'https://a.com/': () => page('x') }) };
    const got = await lines(await call('/api/check?site=a.com', { env: makeEnv({ CITABLE: service({}, 503) }), deps }));
    expect(got.citable).toMatchObject({ state: 'unknown' });
    expect(got.citable.score).toBeUndefined();
    await Bun.sleep(1);
    expect(cache.puts).toBe(0);
    await lines(await call('/api/check?site=a.com', { deps }));
    await Bun.sleep(1);
    expect(cache.puts).toBe(1);
  });
  test('a site that is down is "bad", with a reason', async () => {
    const got = await lines(await call('/api/check?site=a.com', { deps: { fetch: async () => { throw new Error('dns'); } } }));
    expect(got.site).toEqual({ check: 'site', state: 'bad', message: 'The site could not be reached.' });
  });
  test('refuses bad input and too many checks', async () => {
    expect((await call('/api/check')).status).toBe(400);
    expect((await call('/api/check?site=127.0.0.1')).status).toBe(400);
    expect((await call('/api/check?repo=nope')).status).toBe(400);
    expect((await call('/api/check?site=a.com', { env: makeEnv({ CHECK_LIMIT: { limit: async () => ({ success: false }) } }) })).status).toBe(429);
  });
});

describe('sign-in', () => {
  async function start(next = '/services') {
    const res = await call(`/auth/start?next=${encodeURIComponent(next)}`);
    const back = new URL(new URL(res.headers.get('location')).searchParams.get('return'));
    return { back, cookie: res.headers.get('set-cookie').split(';')[0], to: res.headers.get('location') };
  }
  const done = (state, tok, cookie) => call(`/auth/done?s=${state}&flisk_token=${tok}`, { headers: { cookie } });

  test('goes to login and comes back signed in, on the page they left', async () => {
    const { back, cookie, to } = await start('/check?site=a.com');
    expect(to).toStartWith('https://login.flisk.si/start?return=');
    expect(back.origin + back.pathname).toBe(`${ORIGIN}/auth/done`);
    const res = await done(back.searchParams.get('s'), await token(), cookie);
    expect(res.headers.get('location')).toBe('/check?site=a.com');
    const session = res.headers.getSetCookie().find((c) => c.startsWith('__Host-flisk_platform='));
    expect(session).toContain('HttpOnly; Secure; SameSite=Lax');
    expect(await (await call('/api/me', { headers: { cookie: session.split(';')[0] } })).json()).toEqual({ login: 'ana', id: 7 });
  });
  test('refuses another state, audience, key, an old token and no cookie', async () => {
    const { back, cookie } = await start();
    const s = back.searchParams.get('s');
    const good = await token();
    const tries = [['other', good, cookie], [s, good, ''], [s, await token({ aud: 'https://chat.flisk.si' }), cookie], [s, await token({ exp: NOW / 1000 - 1 }), cookie], [s, `${good.split('.')[0]}.${b64u(new Uint8Array(64))}`, cookie], [s, 'x', cookie]];
    for (const t of tries) {
      const res = await done(...t);
      expect(res.headers.get('location')).toBe('/?signin=failed');
      expect(res.headers.getSetCookie().some((c) => c.startsWith('__Host-flisk_platform='))).toBe(false);
    }
  });
  test('switching asks for the account picker, and a plain sign-in does not', async () => {
    const to = async (path) => new URL((await call(path)).headers.get('location')).searchParams;
    expect((await to('/auth/start?switch=1&next=%2F')).get('prompt')).toBe('select_account');
    expect((await to('/auth/start?next=%2F')).has('prompt')).toBe(false);
    expect((await to('/auth/start?switch=1&next=%2F')).get('return')).toStartWith(`${ORIGIN}/auth/done?s=`);
    // The old session stays until the new sign-in is complete.
    expect((await call('/auth/start?switch=1')).headers.getSetCookie().some((c) => c.startsWith('__Host-flisk_platform='))).toBe(false);
  });
  test('a changed or old session is nobody', async () => {
    const { cookie } = await as();
    const me = async (c, now = NOW) => (await (await call('/api/me', { headers: { cookie: c }, deps: { now } })).json()).login;
    expect(await me(cookie)).toBe('ana');
    const [head, claims, sig] = cookie.split('.');
    const other = b64u(JSON.stringify({ ...JSON.parse(Buffer.from(claims, 'base64url')), id: 8 }));
    expect(other).not.toBe(claims);
    expect(await me(`${head}.${other}.${sig}`)).toBeNull();
    expect(await me(cookie, NOW + 30 * 24 * 3600_000 + 1)).toBeNull();
  });
});

describe('/api/projects', () => {
  const post = async (env, body, headers) => call('/api/projects', { env, method: 'POST', headers: headers ?? await as(), body: JSON.stringify(body) });
  const list = async (env, user) => (await (await call('/api/projects', { env, headers: await as(user) })).json()).projects;

  test('add, list, remove, and only for the owner', async () => {
    const env = makeEnv();
    const res = await post(env, { site: 'https://a.com/', repo: 'github.com/o/r' });
    expect(res.status).toBe(201);
    const { project } = await res.json();
    expect(project).toMatchObject({ name: 'a.com', site: 'a.com', repo: 'o/r' });
    expect(await list(env, { login: 'bob', id: 8 })).toEqual([]);
    await call(`/api/projects/${project.id}`, { env, method: 'DELETE', headers: await as({ login: 'bob', id: 8 }) });
    expect(await list(env)).toHaveLength(1);
    expect((await post(env, { site: 'a.com', repo: 'o/r' })).status).toBe(200); // the same one, not a second
    await call(`/api/projects/${project.id}`, { env, method: 'DELETE', headers: await as() });
    expect(await list(env)).toEqual([]);
  });
  test('needs a session and our own origin', async () => {
    const env = makeEnv();
    const { cookie } = await as();
    expect((await post(env, { site: 'a.com' }, { origin: ORIGIN })).status).toBe(401);
    expect((await post(env, { site: 'a.com' }, { cookie })).status).toBe(403);
    expect((await post(env, { site: 'a.com' }, { cookie, origin: 'https://pages.flisk.si' })).status).toBe(403);
  });
  test('a tab opened before a switch cannot see or change anything of the new account', async () => {
    const env = makeEnv();
    const bob = await as({ login: 'bob', id: 8 });
    await post(env, { site: 'bobs.com' }, bob);
    const old = { ...bob, 'x-flisk-account': '7' }; // the page of ana, the cookie of bob
    for (const [method, path] of [['GET', '/api/projects'], ['POST', '/api/projects'], ['DELETE', '/api/me'], ['GET', '/api/ship?repo=o/r'], ['POST', '/api/ship/deploy']]) {
      const res = await call(path, { env, method, headers: old, ...(method === 'POST' && { body: JSON.stringify({ site: 'a.com', repo: 'o/r' }) }) });
      expect([path, res.status]).toEqual([path, 409]);
      expect(await res.json()).toEqual({ error: 'You switched to bob in another tab. Reload this page to go on.', needs: 'reload' });
    }
    // A page from before this rule sends no account: it may look, and must reload to change something.
    const silent = { cookie: bob.cookie, origin: bob.origin };
    expect((await call('/api/me', { env, method: 'DELETE', headers: silent })).status).toBe(409);
    expect(await list(env, { login: 'bob', id: 8 })).toHaveLength(1);
  });
  test('refuses bad input and more than the limit', async () => {
    const env = makeEnv();
    for (const bad of [{}, { site: 'localhost' }, { repo: 'x' }]) expect((await post(env, bad)).status).toBe(400);
    for (let i = 0; i < MAX_PROJECTS; i++) await post(env, { site: `a${i}.com` });
    expect((await post(env, { site: 'one-more.com' })).status).toBe(409);
  });
  test('deleting my data removes everything, and I can start again', async () => {
    const env = makeEnv();
    await post(env, { site: 'a.com' });
    expect((await call('/api/me', { env, method: 'DELETE', headers: await as() })).status).toBe(200);
    expect(await list(env)).toEqual([]);
    expect((await post(env, { site: 'b.com' })).status).toBe(201);
  });
});

test('other paths, and the secret plan', async () => {
  expect((await call('/healthz')).status).toBe(200);
  expect((await call('/api/nope', { headers: await as() })).status).toBe(404);
  expect(plan(['SESSION_SECRET'])).toEqual([]);
  expect(plan([], () => 'r')).toEqual([['SESSION_SECRET', 'r']]);
});
