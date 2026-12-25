import { beforeAll, describe, expect, test } from 'bun:test';
import { decodeJwt, decodeProtectedHeader } from 'jose';
import { handle } from '../worker/index.ts';
import { callersWithKeys, verifyServiceJwt } from '../worker/service-jwt.js';
import { isBuilt, isSameDeploy, readWires } from '../src/services.ts';
import { sessionCookie } from './session.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;
const DAY = 24 * 3600_000;
const KID = '202612220900';
const b64u = (b) => Buffer.from(b).toString('base64url');
let priv, pub;
beforeAll(async () => {
  const p = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  priv = b64u(await crypto.subtle.exportKey('pkcs8', p.privateKey));
  pub = b64u(await crypto.subtle.exportKey('raw', p.publicKey));
});

// Ship, as the platform sees it. Each call is kept with the action its token names.
function fakeShip({ projects = [], deploy = () => Response.json({ id: 'd'.repeat(16) }, { status: 202 }) } = {}) {
  const calls = [];
  return {
    calls,
    async fetch(req) {
      const jwt = req.headers.get('authorization').slice(7);
      const path = new URL(req.url).pathname;
      calls.push({ jwt, does: `${req.method} ${path}`, action: decodeJwt(jwt).scope, body: req.body ? await req.json() : undefined });
      if (path.endsWith('/deploy')) return deploy();
      if (path.endsWith('/stop')) return Response.json({ stopped: true });
      if (path.startsWith('/api/deployments/')) return Response.json({ id: path.split('/')[3], status: 'running', step: 2, reason: null, domain: null, log: 'secret log' });
      if (path.endsWith('/deployments')) return Response.json({ deployments: [{ id: 'c'.repeat(16), status: 'live', startedAt: '2026-12-25T10:00:00Z', pushed: true, commit: 'a1b2c3d4', reason: null, log: 'secret log' }] });
      if (req.method === 'POST') return Response.json({ id: 'a'.repeat(16) }, { status: 201 });
      return Response.json({ projects, stopAfterMinutes: 30 });
    },
  };
}
const app = (over = {}) => ({ id: 'b'.repeat(16), repo: 'Ana/Shop', target: 'fleet', deployId: 'c'.repeat(16), status: 'live', sleeping: false, domain: 'shop-ana.app.flisk.si', shortDomain: null, ...over });
const makeEnv = (SHIP) => ({ PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 'test-only', SHIP, [`FS1_KEY_${KID}`]: priv });
async function call(path, { env, body, signedIn = NOW, headers = {}, anonymous } = {}) {
  const cookie = anonymous ? {} : { cookie: await sessionCookie({ login: 'ana', id: 7 }, signedIn), 'x-flisk-account': '7' };
  const res = await handle(new Request(ORIGIN + path, { method: body ? 'POST' : 'GET', headers: { ...cookie, origin: ORIGIN, ...headers }, body: body && JSON.stringify(body) }), env, { waitUntil() {} }, { now: NOW });
  return { status: res.status, body: await res.json() };
}

describe('calls to Ship', () => {
  test('each one is a token Ship accepts: for this person, one action, 60 seconds', async () => {
    const ship = fakeShip({ projects: [app()] });
    expect((await call('/api/ship/deploy', { env: makeEnv(ship), body: { repo: 'ana/shop' } })).status).toBe(202);
    expect(ship.calls.map((c) => c.action)).toEqual(['project_list', 'project_deploy']);
    const { jwt } = ship.calls[1];
    expect(decodeProtectedHeader(jwt)).toEqual({ alg: 'EdDSA', typ: 'flisk-service+jwt', kid: KID });
    const callers = callersWithKeys({ platform: { actions: ['project_deploy'], why: ['person'] } }, { [`FS1_PUB_PLATFORM_${KID}`]: pub });
    expect(await verifyServiceJwt(jwt, { callers, aud: 'https://ship.flisk.si', action: 'project_deploy', now: NOW / 1000 })).toMatchObject({ iss: 'platform', login: 'ana', githubId: 7, why: 'person' });
  });
  test('a repository Ship does not know yet is added first', async () => {
    const ship = fakeShip();
    expect((await call('/api/ship/deploy', { env: makeEnv(ship), body: { repo: 'ana/shop' } })).body).toEqual({ deployId: 'd'.repeat(16) });
    expect(ship.calls.map((c) => c.does)).toEqual(['GET /api/projects', 'POST /api/projects', `POST /api/projects/${'a'.repeat(16)}/deploy`]);
    expect(ship.calls[1].body).toEqual({ repo: 'ana/shop' });
  });
  test('the app of a repository, whatever the capitals, and the Fleet one first', async () => {
    const env = makeEnv(fakeShip({ projects: [app({ repo: 'ana/other' }), app({ id: 'e'.repeat(16), target: 'sevalla' }), app({ shortDomain: 'shop.flisk.sh' })] }));
    expect((await call('/api/ship?repo=ana/shop', { env })).body.app).toMatchObject({ id: 'b'.repeat(16), domain: 'shop.flisk.sh', address: 'shop-ana.app.flisk.si', status: 'live' });
    expect((await call('/api/ship?repo=ana/none', { env })).body).toEqual({ app: null });
  });
  test('Ship writes addresses with https, and the platform keeps the host', async () => {
    // As flisk-sh/ship answers: domainOf() in src/domain.js and shortDomainOf() in src/short-name.js.
    const at = async (over) => (await call('/api/ship?repo=ana/shop', { env: makeEnv(fakeShip({ projects: [app(over)] })) })).body.app.domain;
    expect(await at({ domain: 'https://shop-ana.app.flisk.si' })).toBe('shop-ana.app.flisk.si');
    expect(await at({ domain: 'https://shop-ana.app.flisk.si', shortDomain: 'https://shop.flisk.sh' })).toBe('shop.flisk.sh');
    expect(await at({ domain: null })).toBeNull();
  });
  test('Ship says if it keeps the app as finished files, which never sleep', async () => {
    const at = async (over) => (await call('/api/ship?repo=ana/shop', { env: makeEnv(fakeShip({ projects: [app(over)] })) })).body.app.isStatic;
    expect(await at({ static: true })).toBe(true);
    expect(await at({})).toBe(false);
  });
  test('reading a deploy gives its step, not its log', async () => {
    const { body } = await call(`/api/ship/deployments/${'c'.repeat(16)}`, { env: makeEnv(fakeShip()) });
    expect(body).toEqual({ id: 'c'.repeat(16), status: 'running', step: 2, reason: null, domain: null });
  });
  test('its log comes only when it is asked for, and nothing else with it', async () => {
    const ship = fakeShip();
    expect((await call(`/api/ship/deployments/${'c'.repeat(16)}?log=1`, { env: makeEnv(ship) })).body).toEqual({ log: 'secret log' });
    expect(ship.calls).toMatchObject([{ action: 'deployment_read' }]);
    expect((await call(`/api/ship/deployments/${'c'.repeat(16)}?log=1`, { env: makeEnv(ship), anonymous: true })).status).toBe(401);
  });
  test('the last deploys of the app of that repository, without a log', async () => {
    const ship = fakeShip({ projects: [app()] });
    const list = (repo) => call(`/api/ship/deployments?repo=${repo}`, { env: makeEnv(ship) });
    expect((await list('ana/shop')).body).toEqual({ deployments: [{ id: 'c'.repeat(16), status: 'live', startedAt: '2026-12-25T10:00:00Z', isPush: true, isVisit: false, commit: 'a1b2c3d4', reason: null }] });
    expect(ship.calls.map((c) => [c.does, c.action]).at(-1)).toEqual([`GET /api/projects/${'b'.repeat(16)}/deployments`, 'deployment_list']);
    expect((await list('ana/none')).body).toEqual({ deployments: [] });
    expect((await list('')).status).toBe(400);
  });
  test('stop acts on the app of that repository only', async () => {
    const ship = fakeShip({ projects: [app()] });
    expect((await call('/api/ship/stop', { env: makeEnv(ship), body: { repo: 'ana/shop' } })).body).toEqual({ stopped: true });
    expect(ship.calls.at(-1).does).toBe(`POST /api/projects/${'b'.repeat(16)}/stop`);
    expect((await call('/api/ship/stop', { env: makeEnv(ship), body: { repo: 'ana/none' } })).status).toBe(404);
  });
});

describe('what never reaches Ship', () => {
  test('a signed-out visitor, another site, an old sign-in, a bad name', async () => {
    const ship = fakeShip({ projects: [app()] });
    const env = makeEnv(ship);
    const body = { repo: 'ana/shop' };
    expect((await call('/api/ship/deploy', { env, body, anonymous: true })).status).toBe(401);
    expect((await call('/api/ship/deploy', { env, body, headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect((await call('/api/ship/deploy', { env, body, signedIn: NOW - DAY - 1000 })).body.needs).toBe('signin');
    expect((await call('/api/ship/stop', { env, body, signedIn: NOW - DAY - 1000 })).status).toBe(401);
    expect((await call('/api/ship/deploy', { env, body: { repo: '../x' } })).status).toBe(400);
    expect((await call('/api/ship/deployments/..%2Fprojects', { env })).status).toBe(404);
    expect((await call('/api/ship/secrets', { env })).status).toBe(405);
    expect(ship.calls).toEqual([]);
  });
  test('an old sign-in may still look', async () => {
    expect((await call('/api/ship?repo=ana/shop', { env: makeEnv(fakeShip()), signedIn: NOW - 2 * DAY })).status).toBe(200);
  });
  test('without a key the platform says so and sends nothing', async () => {
    const ship = fakeShip();
    expect((await call('/api/ship?repo=ana/shop', { env: { ...makeEnv(ship), [`FS1_KEY_${KID}`]: undefined } })).status).toBe(503);
    expect(ship.calls).toEqual([]);
  });
});

test('what Ship refuses is passed on in its own words, and a refused key is not "sign in again"', async () => {
  const answer = async (status, body) => call('/api/ship/deploy', { env: makeEnv(fakeShip({ projects: [app()], deploy: () => Response.json(body, { status }) })), body: { repo: 'ana/shop' } });
  expect(await answer(409, { error: 'connect a free provider first', needs: 'provider' })).toEqual({ status: 409, body: { error: 'connect a free provider first', needs: 'provider' } });
  expect((await answer(401, { error: 'x' })).status).toBe(502);
  expect((await call('/api/ship?repo=a/b', { env: makeEnv({ fetch: async () => { throw new Error('down'); } }) })).status).toBe(502);
});

test('a provider that is missing stays the answer when Ship has saved the repository meanwhile, until there is a new deploy', () => {
  // Ship saves the project before it refuses the first deploy: no app before, and then one with deployId null.
  expect(isSameDeploy(undefined, null)).toBe(true);
  expect(isSameDeploy(undefined, 'd1')).toBe(false);
  expect(isSameDeploy('d1', 'd1')).toBe(true);
  expect(isSameDeploy('d1', 'd2')).toBe(false);
});
test('an app is finished files when Ship says so, and before it is online when it has to be built first', () => {
  const vite = { needsBuild: true };
  expect(isBuilt(null, vite)).toBe(true);
  expect(isBuilt(null, {})).toBe(false);
  expect(isBuilt(null)).toBe(false);
  expect(isBuilt({ status: 'failed', isStatic: false }, vite)).toBe(true);
  // Online, what Ship runs is right, whatever the repository looks like.
  expect(isBuilt({ status: 'live', isStatic: false }, vite)).toBe(false);
  expect(isBuilt({ status: 'live', isStatic: true }, {})).toBe(true);
});
test('the Deploy line says where the app is', () => {
  const line = (ship) => readWires({ repo: 'ana/shop', ship }).find((s) => s.id === 'ship').wire;
  const at = (over) => line({ app: app(over) });
  expect(line(undefined).action.href).toBe('https://ship.flisk.si/?repo=ana%2Fshop');
  expect(line({ error: 'Ship did not answer.' })).toMatchObject({ state: 'unknown', action: { href: 'https://ship.flisk.si/?repo=ana%2Fshop' } });
  expect(line({ app: null })).toMatchObject({ state: 'ready', action: { opens: 'ship' } });
  expect(at()).toMatchObject({ state: 'on', page: { href: 'https://shop-ana.app.flisk.si' } });
  expect(at({ status: 'stopped', sleeping: true }).state).toBe('on');
  expect(at({ status: 'stopped' }).state).toBe('ready');
  expect(at({ status: 'running', step: 2 })).toMatchObject({ state: 'wait', text: 'Building…' });
  expect(at({ status: 'failed', reason: 'no package.json' })).toMatchObject({ state: 'todo', word: 'Failed', text: 'no package.json' });
});
