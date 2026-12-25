import { afterEach, beforeAll, describe, expect, setSystemTime, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../worker/index.ts';
import { Practice, LIMITS, PRACTICE_ID } from '../worker/practice.js';
import { ROUTES, practiceKind } from '../worker/practice-routes.js';
import { callersWithKeys, signServiceJwt, verifyServiceJwt } from '../worker/service-jwt.js';
import { decodeJwt, decodeProtectedHeader } from 'jose';
import { Account } from '../worker/projects.js';
import { Deletions } from '../worker/person.js';
import { objects, practiceEnv } from './practice-env.js';
import { sessionCookie } from './session.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;
const DAY = 24 * 3600_000;
const KID = '202612241200';
const b64u = (buf) => Buffer.from(buf).toString('base64url');
let pair;
beforeAll(async () => {
  const p = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  pair = { priv: b64u(await crypto.subtle.exportKey('pkcs8', p.privateKey)), pub: b64u(await crypto.subtle.exportKey('raw', p.publicKey)) };
});
afterEach(() => setSystemTime());

// Every read of a person's own object is written down, so a test can say that practice never made one.
function makeEnv(extra = {}) {
  const accounts = objects(Account);
  const touched = [];
  const watched = { all: accounts.all, idFromName: accounts.idFromName, get: (name) => { touched.push(name); return accounts.get(name); } };
  // Ship, as the platform sees it: every call is kept with its token.
  const ship = {
    calls: [],
    projects: [],
    async fetch(req) {
      const path = new URL(req.url).pathname;
      this.calls.push({ does: `${req.method} ${path}`, jwt: req.headers.get('authorization').slice(7) });
      if (path.startsWith('/api/deployments/')) return Promise.resolve(Response.json({ id: path.split('/')[3], status: 'running', step: 1, reason: null, domain: null }));
      if (path.endsWith('/deploy')) return Promise.resolve(Response.json({ id: 'd'.repeat(16) }, { status: 202 }));
      if (path.endsWith('/stop')) return Promise.resolve(Response.json({ stopped: true }));
      if (req.method === 'POST') {
        const { repo } = await req.json();
        this.projects.push({ id: 'a'.repeat(16), repo, target: 'practice', deployId: null, status: null, sleeping: false, domain: null });
        return Response.json({ id: 'a'.repeat(16) }, { status: 201 });
      }
      return Response.json({ projects: this.projects, stopAfterMinutes: 0 });
    },
  };
  return {
    PUBLIC_ORIGIN: ORIGIN, LOGIN_ORIGIN: 'https://login.flisk.si', LOGIN_PUBLIC_KEY: 'AAAA', SESSION_SECRET: 'test-only',
    ACCOUNTS: watched, DELETIONS: objects(Deletions), ...practiceEnv(), SHIP: ship, touched,
    [`FS1_PUB_LEARN_${KID}`]: pair.pub, [`FS1_PUB_SHIP_${KID}`]: pair.pub, [`FS1_PUB_ACCOUNT_${KID}`]: pair.pub, [`FS1_KEY_${KID}`]: pair.priv,
    ...extra,
  };
}
const quiet = async (run) => { const spies = ['log', 'warn', 'error'].map((k) => spyOn(console, k).mockImplementation(() => {})); try { return await run(); } finally { for (const s of spies) s.mockRestore(); } };

// A signed-in person who keeps their cookies, as a browser does.
function person(env, who = { login: 'ana', id: 7 }, start = NOW) {
  const jar = {};
  const me = {
    jar, now: start,
    async send(method, path, body) {
      const session = await sessionCookie(who, me.since ?? me.now);
      const cookie = [session, ...Object.entries(jar).map(([k, v]) => `${k}=${v}`)].join('; ');
      const res = await quiet(() => handle(new Request(ORIGIN + path, { method, headers: { cookie, origin: ORIGIN, 'x-flisk-account': String(who.id), 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }), env, undefined, { now: me.now }));
      for (const line of res.headers.getSetCookie?.() ?? []) {
        const [pair_] = line.split(';');
        const [k, ...v] = pair_.split('=');
        if (/Max-Age=0/.test(line)) delete jar[k]; else jar[k] = v.join('=');
      }
      return { status: res.status, body: await res.json().catch(() => null) };
    },
  };
  return me;
}

const learnToken = (action, over = {}, now = NOW) => signServiceJwt({ iss: 'learn', kid: KID, aud: ORIGIN, login: 'flisk-learn', action, why: 'person', ...over }, pair.priv, now / 1000);
const practiceToken = (id, action, over = {}, now = NOW) => learnToken(action, { login: id, mode: 'practice', ...over }, now);
const svc = (env, method, path, jwt, body, now = NOW) => quiet(() => handle(new Request(ORIGIN + path, { method, headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }), env, undefined, { now }));
const startLearn = async (env, now = NOW) => (await (await svc(env, 'POST', '/service/practice', await learnToken('practice_start', {}, now), undefined, now)).json());

describe('a person in practice', () => {
  test('starts, works on projects of its own, and never touches the real object', async () => {
    const env = makeEnv();
    const ana = person(env);
    expect((await ana.send('GET', '/api/practice')).body).toEqual({ active: false });
    const started = await ana.send('POST', '/api/practice');
    expect(started.status).toBe(201);
    expect(started.body.id).toMatch(PRACTICE_ID);
    expect(started.body).toMatchObject({ active: true, created: NOW, expires: NOW + LIMITS.personMs, calls: 0 });
    expect(Object.keys(ana.jar)).toEqual(['__Host-platform_practice']);

    const added = await ana.send('POST', '/api/projects', { site: 'practice-shop.com', name: 'Practice shop' });
    expect(added.status).toBe(201);
    const edited = await ana.send('PATCH', `/api/projects/${added.body.project.id}`, { repo: 'ana/practice-shop' });
    expect(edited.body.project.repo).toBe('ana/practice-shop');
    expect((await ana.send('GET', '/api/projects')).body.projects.map((p) => p.name)).toEqual(['Practice shop']);
    expect((await ana.send('DELETE', `/api/projects/${added.body.project.id}`)).status).toBe(200);
    expect((await ana.send('GET', '/api/projects')).body.projects).toEqual([]);
    // Not one request of the whole practice looked at github:7 or any other real object.
    expect(env.touched).toEqual([]);
    expect([...env.PRACTICE.all.keys()]).toEqual([`practice:${started.body.id}`]);
  });

  test('the real projects stay where they were, and come back after practice', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/projects', { site: 'real.com' });
    await ana.send('POST', '/api/practice');
    expect((await ana.send('GET', '/api/projects')).body.projects).toEqual([]);
    await ana.send('POST', '/api/projects', { site: 'practice.com' });
    expect((await ana.send('DELETE', '/api/practice')).body).toEqual({ active: false });
    expect(ana.jar).toEqual({});
    expect((await ana.send('GET', '/api/projects')).body.projects.map((p) => p.site)).toEqual(['real.com']);
  });

  test('"Reset practice" empties it, keeps the id and the 7 days start again', async () => {
    const env = makeEnv();
    const ana = person(env);
    const { body: s } = await ana.send('POST', '/api/practice');
    await ana.send('POST', '/api/projects', { site: 'a.com' });
    ana.now = NOW + 3 * DAY;
    const reset = await ana.send('POST', '/api/practice/reset');
    expect(reset.body).toMatchObject({ active: true, id: s.id, calls: 0, expires: NOW + 3 * DAY + LIMITS.personMs });
    expect((await ana.send('GET', '/api/projects')).body.projects).toEqual([]);
    expect((await ana.send('POST', '/api/projects', { site: 'b.com' })).status).toBe(201);
  });

  test('starting again while in practice gives the same session', async () => {
    const env = makeEnv();
    const ana = person(env);
    const first = (await ana.send('POST', '/api/practice')).body;
    const second = await ana.send('POST', '/api/practice');
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.id);
  });

  test('a person has to be signed in', async () => {
    const env = makeEnv();
    const res = await handle(new Request(`${ORIGIN}/api/practice`, { method: 'POST', headers: { origin: ORIGIN } }), env, undefined, { now: NOW });
    expect(res.status).toBe(401);
    expect(env.PRACTICE.all.size).toBe(0);
  });

  test('the cookie of one person is not a practice session for another, and is not carried over a switch', async () => {
    const env = makeEnv();
    const ana = person(env, { login: 'ana', id: 7 });
    await ana.send('POST', '/api/practice');
    await ana.send('POST', '/api/projects', { site: 'practice.com' });
    const bob = person(env, { login: 'bob', id: 8 });
    bob.jar = Object.assign(bob.jar, ana.jar);
    // Bob is not in practice: his projects are his own (none), and the practice route says so.
    expect((await bob.send('GET', '/api/projects')).body.projects).toEqual([]);
    expect((await bob.send('GET', '/api/practice')).body).toEqual({ active: false });
    expect(env.touched).toEqual(['github:8']);
  });

  test('a cookie that was changed or made for another secret is not a session', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/practice');
    const [body, mac] = ana.jar['__Host-platform_practice'].split('.');
    ana.jar['__Host-platform_practice'] = `${b64u(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), id: 'practice-aaaaaaaaaaaa' }))}.${mac}`;
    expect((await ana.send('GET', '/api/practice')).body).toEqual({ active: false });
  });
});

describe('where a session ends, and its limits', () => {
  test('the alarm is set for the end, renewed by use, and never past 30 days from the start', async () => {
    const env = makeEnv();
    const ana = person(env);
    const { body: s } = await ana.send('POST', '/api/practice');
    const object = () => env.PRACTICE.all.get(`practice:${s.id}`);
    expect(object().storage.alarm).toBe(NOW + 7 * DAY);
    ana.now = NOW + 5 * DAY;
    await ana.send('GET', '/api/projects');
    expect(object().storage.alarm).toBe(NOW + 12 * DAY);
    for (const day of [11, 17, 23, 29]) { ana.now = NOW + day * DAY; await ana.send('GET', '/api/projects'); }
    expect(object().storage.alarm).toBe(NOW + 30 * DAY);
    ana.now = NOW + 29.5 * DAY;
    const last = await ana.send('GET', '/api/practice');
    expect(last.body.expires).toBe(NOW + 30 * DAY);
  });

  test('the alarm deletes the session when it is due, and does nothing when it is not', async () => {
    const env = makeEnv();
    const ana = person(env);
    const { body: s } = await ana.send('POST', '/api/practice');
    await ana.send('POST', '/api/projects', { site: 'a.com' });
    const { object } = env.PRACTICE.all.get(`practice:${s.id}`);
    setSystemTime(new Date(NOW + DAY));
    await object.alarm();
    expect((await ana.send('GET', '/api/practice')).body.active).toBe(true);
    setSystemTime(new Date(NOW + 8 * DAY));
    await object.alarm();
    expect(object.exists()).toBe(false);
  });

  test('a session past its end answers "ended" even before the alarm ran, and its cookie is cleared', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/practice');
    ana.now = NOW + 8 * DAY;
    const res = await ana.send('GET', '/api/practice');
    expect(res.body).toEqual({ active: false });
    expect(ana.jar).toEqual({});
  });

  test('a session that does not exist is refused, and a probe leaves nothing behind', async () => {
    const env = makeEnv();
    const object = env.PRACTICE.get('practice:practice-0123456789ab');
    const res = await object.fetch('https://practice/_status');
    expect(res.status).toBe(404);
    expect((await object.fetch('https://practice/_status', { method: 'POST' })).status).toBe(404);
    // Still free to be started: a probe made no table.
    expect((await object.fetch('https://practice/_start', { method: 'POST', body: JSON.stringify({ id: 'practice-0123456789ab', person: 7, by: 'person', now: NOW }) })).status).toBe(201);
  });

  test('a session may make 600 calls, then answers 429; looking at its status costs none; reset starts again', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/practice');
    for (let i = 0; i < 5; i++) await ana.send('GET', '/api/practice');
    for (let i = 0; i < LIMITS.calls; i++) expect((await ana.send('GET', '/api/projects')).status).toBe(200);
    const over = await ana.send('GET', '/api/projects');
    expect(over.status).toBe(429);
    expect(over.body.error).toContain('600');
    expect((await ana.send('GET', '/api/practice')).body.callsLeft).toBe(0);
    await ana.send('POST', '/api/practice/reset');
    expect((await ana.send('GET', '/api/projects')).status).toBe(200);
  });

  test('a person may start 5 sessions a day, and 5 more the next day; resetting is not a start', async () => {
    const env = makeEnv();
    const ana = person(env);
    for (let i = 0; i < 5; i++) {
      expect((await ana.send('POST', '/api/practice')).status).toBe(201);
      await ana.send('DELETE', '/api/practice');
    }
    const sixth = await ana.send('POST', '/api/practice');
    expect(sixth.status).toBe(429);
    expect(sixth.body.error).toContain('5 practice sessions a day');
    // Someone else has their own count.
    expect((await person(env, { login: 'bob', id: 8 }).send('POST', '/api/practice')).status).toBe(201);
    ana.now = NOW + DAY;
    expect((await ana.send('POST', '/api/practice')).status).toBe(201);
    for (let i = 0; i < 10; i++) expect((await ana.send('POST', '/api/practice/reset')).status).toBe(200);
  });

  test('a failed start gives the count back', async () => {
    const env = makeEnv();
    env.PRACTICE = { idFromName: (n) => n, get: () => ({ fetch: async () => new Response('x', { status: 500 }) }) };
    const ana = person(env);
    for (let i = 0; i < 7; i++) expect((await ana.send('POST', '/api/practice')).status).toBe(502);
  });
});

describe('every route, in practice', () => {
  test('the table covers every /api route that index.ts names, and the kit-owned ones', () => {
    const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8');
    // The paths that code compares or lists, so a route added there without a decision here fails this test.
    const named = new Set([...source.matchAll(/'(\/api\/[a-z/-]+)'/g)].map((m) => m[1].replace(/\/$/, '')));
    named.delete('/api/check'); // open, no session: practice is not involved
    named.delete('/api/projects/'); // the prefix of /api/projects/:id
    const table = new Set(ROUTES.map(([, p]) => p.replace(/\/:id$/, '')));
    for (const path of named) expect([path, table.has(path)]).toEqual([path, true]);
  });

  test('a route not in the table is refused', () => {
    for (const [m, p] of [['GET', '/api/anything'], ['POST', '/api/ship/other'], ['PUT', '/api/projects'], ['GET', '/api/projects/a/b'], ['DELETE', '/api/practice/reset'], ['POST', '/api/me']]) expect(practiceKind(m, p)).toBe('refused');
  });

  test('each route of the table answers as its row says, and none reaches Ship or a real object', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/practice');
    const id = crypto.randomUUID();
    for (const [method, pattern, kind] of ROUTES) {
      const path = pattern.replace(':id', id);
      // /api/practice must not end the session for the routes after it.
      if (path === '/api/practice' && method === 'DELETE') continue;
      const query = kind === 'ship' && method === 'GET' && (path === '/api/ship' || path === '/api/ship/deployments') ? '?repo=a/b' : '';
      const res = await ana.send(method, path + query, method === 'GET' || method === 'DELETE' ? undefined : { site: 'x.com', repo: 'a/b', name: 'n' });
      if (kind === 'refused') {
        expect([method, path, res.status, res.body.needs]).toEqual([method, path, 403, 'leave-practice']);
        expect(res.body.error).toContain('Not in practice');
      } else {
        expect([method, path, res.status < 400 || res.status === 404 || res.status === 409]).toEqual([method, path, true]);
        expect(res.status).not.toBe(403);
      }
    }
    // The four Ship rows reached Ship, each with a practice token for this session and nothing else.
    expect(env.SHIP.calls.length).toBeGreaterThanOrEqual(4);
    for (const c of env.SHIP.calls) expect(decodeProtectedHeader(c.jwt).typ).toBe('flisk-service-practice+jwt');
    expect(env.touched).toEqual([]);
    expect(env.DELETIONS.all.size).toBe(0);
  });

  test('/api/ship in practice sends Ship a practice token for the session: no GitHub id, no name of the person', async () => {
    const env = makeEnv();
    const ana = person(env);
    const { body: s } = await ana.send('POST', '/api/practice');
    const done = await ana.send('POST', '/api/ship/deploy', { repo: 'ana/salon' });
    expect(done).toMatchObject({ status: 202, body: { deployId: 'd'.repeat(16) } });
    expect((await ana.send('GET', '/api/ship?repo=ana/salon')).status).toBe(200);
    expect((await ana.send('GET', `/api/ship/deployments/${'d'.repeat(16)}`)).body).toMatchObject({ status: 'running', step: 1 });
    expect((await ana.send('POST', '/api/ship/stop', { repo: 'ana/salon' })).status).toBe(200);
    expect(env.SHIP.calls.map((c) => c.does).slice(0, 3)).toEqual(['GET /api/projects', 'POST /api/projects', `POST /api/projects/${'a'.repeat(16)}/deploy`]);
    const callers = callersWithKeys({ platform: { actions: ['project_list', 'project_create', 'project_deploy', 'project_stop', 'deployment_read'], why: ['person'], practice: ['project_list', 'project_create', 'project_deploy', 'project_stop', 'deployment_read'] } }, { [`FS1_PUB_PLATFORM_${KID}`]: pair.pub });
    for (const { jwt } of env.SHIP.calls) {
      const claims = decodeJwt(jwt);
      expect(claims).toMatchObject({ iss: 'platform', sub: s.id, mode: 'practice' });
      expect(claims).not.toHaveProperty('sub_id');
      expect(JSON.stringify(claims)).not.toContain('ana');
      const ok = await verifyServiceJwt(jwt, { callers, aud: 'https://ship.flisk.si', action: claims.scope, now: NOW / 1000 });
      expect(ok).toMatchObject({ mode: 'practice', owner: `practice:${s.id}` });
    }
  });

  test('a call to Ship needs a live session, counts like any call, and needs no fresh sign-in', async () => {
    const env = makeEnv();
    const ana = person(env, { login: 'ana', id: 7 });
    // Signed in more than 24 hours ago: Ship's real deploy would ask to sign in again; a practice one is not real.
    ana.since = NOW - 3 * DAY;
    await ana.send('POST', '/api/practice');
    expect((await ana.send('POST', '/api/ship/deploy', { repo: 'ana/salon' })).status).toBe(202);
    for (let i = 1; i < LIMITS.calls; i++) expect((await ana.send('GET', '/api/ship?repo=ana/salon')).status).toBe(200);
    expect((await ana.send('GET', '/api/ship?repo=ana/salon')).status).toBe(429);
    ana.now = NOW + 8 * DAY;
    const ended = await ana.send('POST', '/api/ship/deploy', { repo: 'ana/salon' });
    expect(ended).toMatchObject({ status: 410, body: { needs: 'practice-ended' } });
    expect(ana.jar).toEqual({});
  });

  test('a page that still says "practice" after it was left in another tab starts and stops nothing real', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/practice');
    expect((await ana.send('POST', '/api/ship/deploy', { repo: 'ana/salon', isPractice: true })).status).toBe(202);
    await ana.send('DELETE', '/api/practice');
    const before = env.SHIP.calls.length;
    for (const act of ['deploy', 'stop']) expect(await ana.send('POST', `/api/ship/${act}`, { repo: 'ana/salon', isPractice: true })).toMatchObject({ status: 409, body: { error: expect.stringContaining('Practice has ended') } });
    expect(env.SHIP.calls.length).toBe(before);
    expect((await ana.send('POST', '/api/ship/deploy', { repo: 'ana/salon', isPractice: false })).status).toBe(202);
  });

  test('outside practice, /api/ship still sends the person\'s own token', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('GET', '/api/ship?repo=ana/salon');
    const claims = decodeJwt(env.SHIP.calls[0].jwt);
    expect(claims).toMatchObject({ sub: 'ana', sub_id: { sub: '7' } });
    expect(claims).not.toHaveProperty('mode');
    expect(decodeProtectedHeader(env.SHIP.calls[0].jwt).typ).toBe('flisk-service+jwt');
  });

  test('"delete my data" cannot be pressed in practice', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/projects', { site: 'real.com' });
    await ana.send('POST', '/api/practice');
    expect((await ana.send('DELETE', '/api/me')).status).toBe(403);
    await ana.send('DELETE', '/api/practice');
    expect((await ana.send('GET', '/api/projects')).body.projects).toHaveLength(1);
  });
});

describe('Learn, with no person', () => {
  test('starts a 24 hour session, works inside it with practice tokens, and ends it', async () => {
    const env = makeEnv();
    const made = await startLearn(env);
    expect(made.id).toMatch(PRACTICE_ID);
    expect(made).toMatchObject({ expires: NOW + DAY, calls: 0 });
    const add = await svc(env, 'POST', '/service/projects', await practiceToken(made.id, 'project_add'), { site: 'lab.com' });
    expect(add.status).toBe(201);
    const list = await (await svc(env, 'GET', '/service/projects', await practiceToken(made.id, 'project_list'))).json();
    expect(list.projects.map((p) => p.site)).toEqual(['lab.com']);
    expect((await svc(env, 'DELETE', '/service/practice', await practiceToken(made.id, 'practice_end'))).status).toBe(200);
    expect((await svc(env, 'GET', '/service/projects', await practiceToken(made.id, 'project_list'))).status).toBe(401);
    expect(env.touched).toEqual([]);
  });

  test('its session is never renewed, and it ends after 24 hours', async () => {
    const env = makeEnv();
    const made = await startLearn(env);
    await svc(env, 'GET', '/service/projects', await practiceToken(made.id, 'project_list', {}, NOW + 3600_000), undefined, NOW + 3600_000);
    expect(env.PRACTICE.all.get(`practice:${made.id}`).storage.alarm).toBe(NOW + DAY);
    const late = NOW + DAY + 1000;
    expect((await svc(env, 'GET', '/service/projects', await practiceToken(made.id, 'project_list', {}, late), undefined, late)).status).toBe(401);
  });

  test('an unknown or made-up practice id is refused and makes nothing', async () => {
    const env = makeEnv();
    const res = await svc(env, 'GET', '/service/projects', await practiceToken('practice-0123456789ab', 'project_list'));
    expect(res.status).toBe(401);
    const add = await svc(env, 'POST', '/service/projects', await practiceToken('practice-0123456789ab', 'project_add'), { site: 'a.com' });
    expect(add.status).toBe(401);
    expect(await (await env.PRACTICE.get('practice:practice-0123456789ab').fetch('https://practice/_status')).status).toBe(404);
  });

  test('starting needs the login flisk-learn and no GitHub id, and works once for a token', async () => {
    const env = makeEnv();
    expect((await svc(env, 'POST', '/service/practice', await learnToken('practice_start', { login: 'ana' }))).status).toBe(401);
    expect((await svc(env, 'POST', '/service/practice', await learnToken('practice_start', { githubId: 7 }))).status).toBe(401);
    const jwt = await learnToken('practice_start');
    expect((await svc(env, 'POST', '/service/practice', jwt)).status).toBe(201);
    expect((await svc(env, 'POST', '/service/practice', jwt)).status).toBe(401);
  });

  test('an ordinary token of Learn cannot list or add a person\'s projects, nor end a session', async () => {
    const env = makeEnv();
    await person(env).send('POST', '/api/projects', { site: 'real.com' });
    env.touched.length = 0;
    for (const action of ['project_list', 'project_add']) {
      const res = await svc(env, action === 'project_list' ? 'GET' : 'POST', '/service/projects', await learnToken(action, { githubId: 7, login: 'ana' }), { site: 'x.com' });
      expect(res.status).toBe(401);
    }
    expect(env.touched).toEqual([]);
    expect((await svc(env, 'DELETE', '/service/practice', await learnToken('practice_end'))).status).toBe(401);
  });

  test('Ship and Analytics cannot use a practice token: their lists have no practice entry', async () => {
    const env = makeEnv();
    const made = await startLearn(env);
    const token = await signServiceJwt({ iss: 'ship', kid: KID, aud: ORIGIN, login: made.id, action: 'project_list', why: 'person', mode: 'practice' }, pair.priv, NOW / 1000);
    expect((await svc(env, 'GET', '/service/projects', token)).status).toBe(401);
  });

  test('a practice token for a person\'s real login is not a practice token', async () => {
    await expect(practiceToken('ana', 'project_list')).rejects.toMatchObject({ reason: 'mode' });
  });

  test('Learn may start 100 sessions a day', async () => {
    const env = makeEnv();
    for (let i = 0; i < LIMITS.learnPerDay; i++) expect((await svc(env, 'POST', '/service/practice', await learnToken('practice_start'))).status).toBe(201);
    expect((await svc(env, 'POST', '/service/practice', await learnToken('practice_start'))).status).toBe(429);
    expect((await svc(env, 'POST', '/service/practice', await learnToken('practice_start', {}, NOW + DAY), undefined, NOW + DAY)).status).toBe(201);
  });

  test('a session of Learn is not reachable from a person\'s cookie', async () => {
    const env = makeEnv();
    const made = await startLearn(env);
    const res = await env.PRACTICE.get(`practice:${made.id}`).fetch('https://practice/_status', { headers: { 'x-person': '7', 'x-now': String(NOW) } });
    expect(res.status).toBe(404);
  });
});

describe('delete my data and download', () => {
  const accountToken = (action, over = {}) => signServiceJwt({ iss: 'account', kid: KID, aud: ORIGIN, login: 'ana', githubId: 7, action, why: 'person', ...over }, pair.priv, NOW / 1000);
  const ask = (env, method, jwt) => svc(env, method, '/person-data', jwt);

  test('a download has no practice data', async () => {
    const env = makeEnv();
    const ana = person(env);
    await ana.send('POST', '/api/projects', { site: 'real.com' });
    await ana.send('POST', '/api/practice');
    await ana.send('POST', '/api/projects', { site: 'practice.com' });
    const body = await (await ask(env, 'GET', await accountToken('person_read'))).json();
    expect(body.data.projects.map((p) => p.site)).toEqual(['real.com']);
    expect(JSON.stringify(body)).not.toContain('practice');
  });

  test('a deletion from account ends the sessions the person started and leaves everyone else\'s', async () => {
    const env = makeEnv();
    const ana = person(env);
    const bob = person(env, { login: 'bob', id: 8 });
    const a = (await ana.send('POST', '/api/practice')).body;
    await ana.send('DELETE', '/api/practice');
    const a2 = (await ana.send('POST', '/api/practice')).body;
    const b = (await bob.send('POST', '/api/practice')).body;
    const learn = await startLearn(env);
    expect((await (await ask(env, 'DELETE', await accountToken('person_delete'))).json()).status).toBe('completed');
    for (const id of [a.id, a2.id]) expect(env.PRACTICE.all.get(`practice:${id}`).object.exists()).toBe(false);
    expect(env.PRACTICE.all.get(`practice:${b.id}`).object.exists()).toBe(true);
    expect(env.PRACTICE.all.get(`practice:${learn.id}`).object.exists()).toBe(true);
    // And again: nothing is left to do, and nothing breaks.
    expect((await (await ask(env, 'DELETE', await accountToken('person_delete'))).json()).status).toBe('completed');
  });

  test('"delete my data" in the page ends them too', async () => {
    const env = makeEnv();
    const ana = person(env);
    const s = (await ana.send('POST', '/api/practice')).body;
    await ana.send('DELETE', '/api/practice');
    const s2 = (await ana.send('POST', '/api/practice')).body;
    for (const k of Object.keys(ana.jar)) delete ana.jar[k]; // the person left practice in this browser
    expect((await ana.send('DELETE', '/api/me')).status).toBe(200);
    for (const id of [s.id, s2.id]) expect(env.PRACTICE.all.get(`practice:${id}`).object.exists()).toBe(false);
  });
});

describe('the class', () => {
  test('is a project store: the same rules as a person\'s', () => {
    expect(Object.getPrototypeOf(Practice)).toBe(Account);
  });
});
