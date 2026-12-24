// What Ship and Analytics may do for a person with a signed token: list their projects, and add one. Nothing else (ADR 0151).
import { Database } from 'bun:sqlite';
import { beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { handle } from '../worker/index.ts';
import { Deletions } from '../worker/person.js';
import { Account } from '../worker/projects.js';
import { CALLERS } from '../worker/service-callers.js';
import { signServiceJwt } from '../worker/service-jwt.js';
import { practiceEnv } from './practice-env.js';
import { sessionCookie } from './session.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;
const KID = '202612241200';
const b64u = (buf) => Buffer.from(buf).toString('base64url');

function objects(Class) {
  const all = new Map();
  return {
    idFromName: (n) => n,
    get(name) {
      if (!all.has(name)) {
        let db = new Database(':memory:');
        const storage = { setAlarm: async () => {}, sql: { exec: (q, ...a) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; } }, deleteAll: async () => { db = new Database(':memory:'); } };
        all.set(name, new Class({ storage }));
      }
      return { fetch: (u, init) => all.get(name).fetch(new Request(u, init)) };
    },
  };
}
const pairs = {};
beforeAll(async () => {
  for (const who of ['ship', 'analytics', 'account', 'stranger']) {
    const p = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
    pairs[who] = { priv: b64u(await crypto.subtle.exportKey('pkcs8', p.privateKey)), pub: b64u(await crypto.subtle.exportKey('raw', p.publicKey)) };
  }
});
// Platform holds public keys for ship, analytics and account. 'stranger' has none.
const makeEnv = () => ({
  PUBLIC_ORIGIN: ORIGIN, LOGIN_ORIGIN: 'https://login.flisk.si', LOGIN_PUBLIC_KEY: 'AAAA', SESSION_SECRET: 'test-only',
  ACCOUNTS: objects(Account), DELETIONS: objects(Deletions), ...practiceEnv(),
  [`FS1_PUB_SHIP_${KID}`]: pairs.ship.pub, [`FS1_PUB_ANALYTICS_${KID}`]: pairs.analytics.pub, [`FS1_PUB_ACCOUNT_${KID}`]: pairs.account.pub,
});
const token = (action, over = {}, now = NOW) => {
  const { iss = 'ship', ...rest } = over;
  return signServiceJwt({ iss, kid: KID, aud: ORIGIN, login: 'ana', githubId: 7, action, why: 'person', ...rest }, pairs[iss === 'ship' || iss === 'analytics' || iss === 'account' ? iss : 'stranger'].priv, now / 1000);
};
const quiet = async (run) => { const spies = ['log', 'warn', 'error'].map((k) => spyOn(console, k).mockImplementation(() => {})); try { return await run(); } finally { for (const s of spies) s.mockRestore(); } };
const send = async (env, method, jwt, { body, path = '/service/projects', now = NOW, headers = {} } = {}) => {
  const res = await quiet(() => handle(new Request(ORIGIN + path, { method, headers: { ...(jwt && { authorization: `Bearer ${jwt}` }), ...headers }, body: body && JSON.stringify(body) }), env, undefined, { now }));
  return { status: res.status, body: await res.json().catch(() => null), res };
};
const mine = async (env, id = 7) => (await (await env.ACCOUNTS.get(`github:${id}`).fetch('https://account/')).json()).projects;
const seed = async (env, id, project) => env.ACCOUNTS.get(`github:${id}`).fetch('https://account/', { method: 'POST', body: JSON.stringify({ project: { id: crypto.randomUUID(), name: 'Shop', site: '', repo: '', links: [{ kind: 'x', url: 'https://x.com/s' }], created: NOW, ...project } }) });

describe('the caller list', () => {
  test('is ship and analytics for the two actions, and learn for practice only', () => {
    expect(CALLERS).toEqual({
      ship: { actions: ['project_list', 'project_add'], why: ['person'] },
      analytics: { actions: ['project_list', 'project_add'], why: ['person'] },
      learn: { actions: ['practice_start', 'practice_end', 'project_list', 'project_add'], why: ['person'], practice: ['practice_end', 'project_list', 'project_add'] },
    });
  });
});

describe('project_list', () => {
  test.each(['ship', 'analytics'])('%s gets the id, name, site, repo and links of this person, and nothing else', async (iss) => {
    const env = makeEnv();
    await seed(env, 7, { site: 'shop.com', repo: 'ana/shop' });
    await seed(env, 8, { name: 'Bobs', site: 'bobs.com', repo: '' });
    const { status, body, res } = await send(env, 'GET', await token('project_list', { iss }));
    expect(status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body.projects).toEqual([{ id: expect.any(String), name: 'Shop', site: 'shop.com', repo: 'ana/shop', links: [{ kind: 'x', url: 'https://x.com/s' }] }]);
  });
  test('is found by the GitHub id, and a token without one is refused', async () => {
    const env = makeEnv();
    await seed(env, 7, { site: 'shop.com' });
    expect((await send(env, 'GET', await token('project_list', { githubId: null }))).status).toBe(401);
    // The same name with another id is another person.
    expect((await send(env, 'GET', await token('project_list', { githubId: 99 }))).body.projects).toEqual([]);
  });
  test.each([
    ['no token', undefined],
    ['a caller that is not on the list', () => token('project_list', { iss: 'account' })],
    ['a caller with no key here', () => token('project_list', { iss: 'stranger' })],
    ['another action', () => token('project_add')],
    ['an action that does not exist', () => token('project_delete')],
    ['another reason', () => token('project_list', { why: 'cleanup' })],
    ['an old token', () => token('project_list', {}, NOW - 120_000)],
    ['another service as audience', () => token('project_list', { aud: 'https://ship.flisk.si' })],
  ])('refuses %s', async (_, make) => {
    const env = makeEnv();
    await seed(env, 7, { site: 'shop.com' });
    const { status, body } = await send(env, 'GET', make ? await make() : undefined);
    expect([status, body]).toEqual([401, { error: 'This token is not accepted here.' }]);
  });
  test('is not answered to a browser page', async () => {
    const env = makeEnv();
    expect((await send(env, 'GET', await token('project_list'), { headers: { origin: 'https://evil.example' } })).status).toBe(401);
    expect((await send(env, 'GET', undefined, { headers: { cookie: await sessionCookie({ login: 'ana', id: 7 }, NOW), origin: ORIGIN } })).status).toBe(401);
  });
});

describe('project_add', () => {
  test('adds a site, or a repository, and makes the name itself', async () => {
    const env = makeEnv();
    const first = await send(env, 'POST', await token('project_add'), { body: { repo: 'https://github.com/ana/shop' } });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ added: true, project: { id: expect.any(String), name: 'shop', site: '', repo: 'ana/shop', links: [] } });
    const second = await send(env, 'POST', await token('project_add', { iss: 'analytics' }), { body: { site: 'https://Shop.com/', name: 'Ignored', links: [{ kind: 'x', url: 'https://x.com/z' }] } });
    expect(second.body.project).toMatchObject({ name: 'shop.com', site: 'shop.com', links: [] });
    expect((await mine(env)).map((p) => p.name).sort()).toEqual(['shop', 'shop.com']);
  });
  test('adds nothing it has already, and edits nothing', async () => {
    const env = makeEnv();
    await seed(env, 7, { name: 'Mine', site: 'shop.com', repo: '' });
    const before = await mine(env);
    for (const body of [{ site: 'shop.com' }, { site: 'SHOP.com', repo: 'ana/shop' }, { site: 'shop.com', repo: 'ana/other' }]) {
      const res = await send(env, 'POST', await token('project_add'), { body });
      expect([res.status, res.body.added, res.body.project.name]).toEqual([200, false, 'Mine']);
    }
    expect(await mine(env)).toEqual(before);
  });
  test('refuses bad input, and a token used for another action', async () => {
    const env = makeEnv();
    const post = async (body, action = 'project_add') => (await send(env, 'POST', await token(action), { body })).status;
    expect(await post({})).toBe(400);
    expect(await post({ site: 'localhost' })).toBe(400);
    expect(await post({ repo: 'x' })).toBe(400);
    expect(await post(null)).toBe(400);
    expect(await post({ site: 'a.com' }, 'project_list')).toBe(401);
    expect((await send(env, 'POST', await token('project_add', { githubId: null }), { body: { site: 'a.com' } })).status).toBe(401);
    expect(await mine(env)).toEqual([]);
  });
  test('stops at 50 projects', async () => {
    const env = makeEnv();
    for (let i = 0; i < 50; i++) await seed(env, 7, { site: `a${i}.com` });
    expect((await send(env, 'POST', await token('project_add'), { body: { site: 'one-more.com' } })).status).toBe(409);
  });
});

describe('what no service can do', () => {
  test('edit, delete or reach the pages of a person', async () => {
    const env = makeEnv();
    await seed(env, 7, { site: 'shop.com' });
    const [project] = await mine(env);
    for (const method of ['PATCH', 'PUT', 'DELETE']) {
      expect([method, (await send(env, method, await token('project_add'), { body: { site: 'x.com' } })).status]).toEqual([method, 405]);
    }
    for (const [method, path] of [['GET', '/api/projects'], ['PATCH', `/api/projects/${project.id}`], ['DELETE', `/api/projects/${project.id}`], ['DELETE', '/api/me']]) {
      const res = await send(env, method, await token('project_list'), { path, headers: { origin: ORIGIN } });
      expect([path, res.status === 401 || res.status === 403]).toEqual([path, true]);
    }
    expect(await mine(env)).toHaveLength(1);
  });
  test('/fs1/check tests the keys of ship and analytics too', async () => {
    const env = makeEnv();
    for (const iss of ['ship', 'analytics', 'account']) expect((await send(env, 'GET', await token('check', { iss, why: 'cleanup' }), { path: '/fs1/check' })).status).toBe(204);
    expect((await send(env, 'GET', await token('check', { iss: 'stranger', why: 'cleanup' }), { path: '/fs1/check' })).status).toBe(401);
  });
});
