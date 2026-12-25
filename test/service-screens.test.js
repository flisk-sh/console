import { beforeAll, describe, expect, test } from 'bun:test';
import { decodeJwt } from 'jose';
import { compare } from '../src/pages/Visitors.tsx';
import { nextName } from '../src/pages/Keys.tsx';
import { handle } from '../worker/index.ts';
import { callersWithKeys, verifyServiceJwt } from '../worker/service-jwt.js';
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

/** A service that answers from a table: { 'GET /path': answer }. An answer is a body, a Response maker, or missing (404). */
function fake(table) {
  const calls = [];
  return {
    calls,
    async fetch(req) {
      const url = new URL(req.url);
      const jwt = req.headers.get('authorization').slice(7);
      calls.push({ jwt, does: `${req.method} ${url.pathname}${url.search}`, action: decodeJwt(jwt).scope, body: req.body ? await req.json() : undefined });
      const a = table[`${req.method} ${url.pathname}`];
      return typeof a === 'function' ? a(url) : a ? Response.json(a) : Response.json({ error: 'not here' }, { status: 404 });
    },
  };
}
const makeEnv = (over) => ({ PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 'test-only', [`FS1_KEY_${KID}`]: priv, ...over });
async function call(method, path, env, { body, signedIn = NOW, anonymous, origin = ORIGIN } = {}) {
  const who = anonymous ? {} : { cookie: await sessionCookie({ login: 'ana', id: 7 }, signedIn), 'x-flisk-account': '7' };
  const res = await handle(new Request(ORIGIN + path, { method, headers: { ...who, origin }, body: body && JSON.stringify(body) }), env, { waitUntil() {} }, { now: NOW });
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const usage = { totals: { requests: 5, input: 1, output: 1 }, daily: [{ date: '2027-01-14', requests: 5, input: 1, output: 1 }] };
const aKey = { id: 'a1b2c3', name: 'Shop', prefix: 'fi-ab', last4: 'wxyz', created: '2027-01-01T00:00:00Z', lastUsed: null };
const inference = (over = {}) => fake({ 'GET /api/keys': [{ ...aKey, hash: 'never shown' }], 'GET /api/usage': usage, 'POST /api/keys': () => Response.json({ id: 'd4', name: 'Shop 2', key: 'fi-secret' }, { status: 201 }), 'DELETE /api/keys/a1b2c3': { ok: true }, ...over });

describe('AI and keys', () => {
  test('shows the keys and the usage, and nothing else that Inference says', async () => {
    const INFERENCE = inference();
    expect((await call('GET', '/api/keys', makeEnv({ INFERENCE }))).body).toEqual({ keys: [aKey], usage: { requests: 5, daily: [{ date: '2027-01-14', requests: 5 }] } });
    // the keys and the usage are asked for at the same time, so either call can arrive first
    const { jwt } = INFERENCE.calls.find((c) => c.action === 'key_list');
    const callers = callersWithKeys({ platform: { actions: ['key_list'], why: ['person'] } }, { [`FS1_PUB_PLATFORM_${KID}`]: pub });
    expect(await verifyServiceJwt(jwt, { callers, aud: 'https://inference.flisk.si', action: 'key_list', now: NOW / 1000 })).toMatchObject({ login: 'ana', githubId: 7, why: 'person' });
  });
  test('without the numbers the keys are still there', async () => {
    const INFERENCE = inference({ 'GET /api/usage': () => new Response('x', { status: 500 }) });
    expect((await call('GET', '/api/keys', makeEnv({ INFERENCE }))).body).toEqual({ keys: [aKey], usage: null });
  });
  test('a new key goes to the person once and is not cached', async () => {
    const INFERENCE = inference();
    const made = await call('POST', '/api/keys', makeEnv({ INFERENCE }), { body: { name: ' Shop 2 ' } });
    expect(made).toMatchObject({ status: 201, body: { id: 'd4', name: 'Shop 2', key: 'fi-secret' } });
    expect(made.headers.get('cache-control')).toBe('no-store');
    expect(INFERENCE.calls).toMatchObject([{ action: 'key_create', body: { name: 'Shop 2' } }]);
  });
  test('revoking names one key', async () => {
    const INFERENCE = inference();
    expect((await call('DELETE', '/api/keys/a1b2c3', makeEnv({ INFERENCE }))).body).toEqual({ removed: true });
    expect(INFERENCE.calls).toMatchObject([{ does: 'DELETE /api/keys/a1b2c3', action: 'key_revoke' }]);
  });
  test('what Inference refuses comes in its own words, and a refused key of ours is not "sign in again"', async () => {
    const at = (status, error) => call('POST', '/api/keys', makeEnv({ INFERENCE: inference({ 'POST /api/keys': () => Response.json({ error }, { status }) }) }), { body: { name: 'x' } });
    expect(await at(400, 'limit of 10 active keys')).toMatchObject({ status: 400, body: { error: 'limit of 10 active keys' } });
    expect((await at(401, 'service token refused')).status).toBe(502);
  });
  test('a key is named after the project, with a number when the name is taken', () => {
    expect(nextName('Shop', [])).toBe('Shop');
    expect(nextName('Shop', ['Shop', 'Shop 2'])).toBe('Shop 3');
    expect(nextName('x'.repeat(80), ['x'.repeat(36)]).length).toBeLessThanOrEqual(40);
  });
});

describe('Visitors', () => {
  const numbers = { current: { visitors: 9, pageviews: 20 }, previous: { visitors: 4 }, series: [{ t: '2027-01-14 00:00:00', v: 9, pv: 20 }], panels: { pages: [{ k: '/', v: 9 }], channels: [{ k: 'Direct', v: 9 }] } };
  const stats = { visitors: 9, before: 4, series: [{ day: '2027-01-14', visitors: 9 }], pages: [{ name: '/', visitors: 9 }], channels: [{ name: 'Direct', visitors: 9 }] };
  const only = (domain) => (url) => (url.searchParams.get('site') === domain ? Response.json(numbers) : Response.json({ error: 'site not found' }, { status: 404 }));
  test('asks for one website and one week, as Analytics allows', async () => {
    const ANALYTICS = fake({ 'GET /api/stats': numbers });
    expect((await call('GET', '/api/visitors?site=www.ana.dev/shop', makeEnv({ ANALYTICS }))).body).toEqual({ domain: 'ana.dev', stats });
    expect(ANALYTICS.calls.map((c) => c.does)).toEqual(['GET /api/stats?site=ana.dev&range=7d&parts=pages%2Cchannels']);
  });
  test('a subdomain is counted under the domain above it, when the person has that one', async () => {
    const sites = (...all) => ({ 'GET /api/sites': { sites: all.map((domain) => ({ domain })) } });
    const at = async (t) => (await call('GET', '/api/visitors?site=shop.ana.dev', makeEnv({ ANALYTICS: fake(t) }))).body;
    expect(await at({ 'GET /api/stats': only('ana.dev'), ...sites('other.dev', 'ana.dev') })).toEqual({ domain: 'ana.dev', stats });
    expect(await at(sites('other.dev', 'notana.dev'))).toEqual({ domain: 'shop.ana.dev', stats: null });
  });
  test('a bad address asks nothing', async () => {
    const ANALYTICS = fake({});
    for (const q of ['', '?site=localhost', '?site=']) expect((await call('GET', `/api/visitors${q}`, makeEnv({ ANALYTICS }))).status).toBe(400);
    expect(ANALYTICS.calls).toEqual([]);
  });
  test('the week is compared in words', () => {
    expect([compare(9, 4), compare(4, 9), compare(4, 4), compare(4, null)]).toEqual(['5 more than in the 7 days before', '5 fewer than in the 7 days before', 'As many as in the 7 days before', '']);
  });
});

describe('Computers', () => {
  const pod = (id, status) => ({ id, provider: 'e2b', cpu: 1, ram: 2, started: '2027-01-14T00:00:00Z', status });
  const fleet = (over = {}) => fake({ 'GET /v1/pods': { pods: [pod('e2b-1', 'running'), pod('e2b-2', 'likely-stopped'), pod('e2b-3', 'stopped'), pod('e2b-4', 'gone')] }, 'GET /v1/connections': { connections: { e2b: { hint: '…x' } } }, 'DELETE /v1/pods/e2b-1': { stopped: true }, ...over });
  test('shows what may be running, without the provider keys', async () => {
    const { body } = await call('GET', '/api/computers', makeEnv({ FLEET: fleet() }));
    expect(body.computers.map((c) => [c.id, c.isUnsure, c.pricePerHour])).toEqual([['e2b-1', false, null], ['e2b-2', true, null]]);
    expect(body.hasProvider).toBe(true);
    expect(JSON.stringify(body)).not.toContain('…x');
  });
  test('stops one, and passes on why it could not', async () => {
    const FLEET = fleet();
    expect((await call('DELETE', '/api/computers/e2b-1', makeEnv({ FLEET }))).body).toEqual({ stopped: true });
    expect(FLEET.calls).toMatchObject([{ does: 'DELETE /v1/pods/e2b-1', action: 'pod_stop' }]);
    expect(await call('DELETE', '/api/computers/e2b-1', makeEnv({ FLEET: fleet({ 'DELETE /v1/pods/e2b-1': () => Response.json({ error: 'e2b: no' }, { status: 502 }) }) }))).toMatchObject({ status: 502, body: { error: 'e2b: no' } });
  });
});

test('nothing is sent for a visitor, another site, an old sign-in, a wrong id or method, or without a key', async () => {
  const all = { INFERENCE: fake({}), ANALYTICS: fake({}), FLEET: fake({}) };
  const env = makeEnv(all);
  expect((await call('GET', '/api/keys', env, { anonymous: true })).status).toBe(401);
  expect((await call('POST', '/api/keys', env, { body: { name: 'x' }, origin: 'https://evil.example' })).status).toBe(403);
  for (const [m, p, body] of [['POST', '/api/keys', { name: 'x' }], ['DELETE', '/api/keys/a1'], ['DELETE', '/api/computers/e2b-1']]) expect((await call(m, p, env, { body, signedIn: NOW - DAY - 1000 })).body.needs).toBe('signin');
  for (const [m, p] of [['DELETE', '/api/keys/..%2Fusage'], ['DELETE', '/api/computers/..%2F..'], ['DELETE', '/api/keys/%zz'], ['DELETE', '/api/computers'], ['POST', '/api/computers'], ['POST', '/api/visitors'], ['GET', '/api/keys/a1'], ['PUT', '/api/keys']]) expect([m, p, (await call(m, p, env)).status >= 400]).toEqual([m, p, true]);
  for (const name of ['', 'x'.repeat(41), 7]) expect((await call('POST', '/api/keys', env, { body: { name } })).status).toBe(400);
  for (const p of ['/api/keys', '/api/visitors?site=ana.dev', '/api/computers']) expect((await call('GET', p, { ...env, [`FS1_KEY_${KID}`]: undefined })).status).toBe(503);
  expect(Object.values(all).flatMap((s) => s.calls)).toEqual([]);
});
