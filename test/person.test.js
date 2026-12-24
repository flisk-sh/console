import { Database } from 'bun:sqlite';
import { beforeAll, describe, expect, spyOn, test } from 'bun:test';
import worker, { handle } from '../worker/index.ts';
import { Deletions } from '../worker/person.js';
import { Account } from '../worker/projects.js';
import { signServiceJwt } from '../worker/service-jwt.js';
import { practiceEnv } from './practice-env.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;
const HOUR = 3600_000;

// The real classes over bun's SQLite, so the SQL itself is tested.
function objects(Class) {
  const all = new Map();
  return {
    all, idFromName: (n) => n,
    get(name) {
      if (!all.has(name)) {
        let db = new Database(':memory:');
        const storage = { alarm: null, sql: { exec: (q, ...a) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; } }, setAlarm: async (at) => { storage.alarm = at; }, deleteAll: async () => { db = new Database(':memory:'); } };
        all.set(name, { object: new Class({ storage }), storage });
      }
      return { fetch: (u, init) => all.get(name).object.fetch(new Request(u, init)) };
    },
  };
}

const KID = '202612221500';
const b64u = (buf) => Buffer.from(buf).toString('base64url');
let pair;
beforeAll(async () => {
  const p = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  pair = { priv: b64u(await crypto.subtle.exportKey('pkcs8', p.privateKey)), pub: b64u(await crypto.subtle.exportKey('raw', p.publicKey)) };
});
const makeEnv = () => ({ PUBLIC_ORIGIN: ORIGIN, LOGIN_ORIGIN: 'https://login.flisk.si', LOGIN_PUBLIC_KEY: 'AAAA', SESSION_SECRET: 'test-only', ACCOUNTS: objects(Account), DELETIONS: objects(Deletions), ...practiceEnv(), [`FS1_PUB_ACCOUNT_${KID}`]: pair.pub });
const token = (action, over = {}, now = NOW) => signServiceJwt({ iss: 'account', kid: KID, aud: ORIGIN, login: 'ana', githubId: 7, action, why: 'person', ...over }, pair.priv, now / 1000);
const quiet = async (run) => { const spies = ['log', 'warn', 'error'].map((k) => spyOn(console, k).mockImplementation(() => {})); try { return await run(); } finally { for (const s of spies) s.mockRestore(); } };
const send = (env, method, jwt, { path = '/person-data', now = NOW } = {}) => quiet(() => handle(new Request(ORIGIN + path, { method, headers: { authorization: `Bearer ${jwt}` } }), env, undefined, { now }));
const store = (env, id) => env.ACCOUNTS.get(`github:${id}`);
const add = (env, id, name) => store(env, id).fetch('https://account/', { method: 'POST', body: JSON.stringify({ project: { id: crypto.randomUUID(), name, site: 'https://a.com/', repo: 'ana/shop', created: NOW } }) });
const count = async (env, id) => (await (await store(env, id).fetch('https://account/')).json()).projects.length;

describe('what account.flisk.si can ask for a person', () => {
  test('a download has the projects of this GitHub id only', async () => {
    const env = makeEnv();
    await add(env, 7, 'Shop');
    await add(env, 8, 'Not hers');
    const res = await send(env, 'GET', await token('person_read'));
    expect(res.status).toBe(200);
    const { service, data } = await res.json();
    expect(service).toBe('platform');
    expect(data.projects).toEqual([{ name: 'Shop', site: 'https://a.com/', repo: 'ana/shop', links: [], created: expect.stringMatching(/^\d{4}-/) }]);
  });
  test('a deletion removes them, says what stays, can be repeated, and leaves others alone', async () => {
    const env = makeEnv();
    await add(env, 7, 'Shop');
    await add(env, 8, 'Not hers');
    const body = await (await send(env, 'DELETE', await token('person_delete'))).json();
    expect(body.status).toBe('completed');
    expect(body.stays[0].until).toBe('2027-02-14');
    expect([await count(env, 7), await count(env, 8)]).toEqual([0, 1]);
    expect((await (await send(env, 'DELETE', await token('person_delete'))).json()).status).toBe('completed');
  });
  test('a token works once', async () => {
    const env = makeEnv(), jwt = await token('person_delete');
    expect((await send(env, 'DELETE', jwt)).status).toBe(200);
    expect((await send(env, 'DELETE', jwt)).status).toBe(401);
  });
  test('the 21st person in an hour is refused, an hour later it works again, and the counter forgets', async () => {
    const env = makeEnv();
    await add(env, 7, 'Shop');
    for (let i = 0; i < 20; i++) expect((await send(env, 'DELETE', await token('person_delete', { githubId: 100 + i }))).status).toBe(200);
    expect((await send(env, 'DELETE', await token('person_delete'))).status).toBe(429);
    const many = async (e, now) => (await quiet(() => handle(new Request(`${ORIGIN}/person-data?check=limit`), e, undefined, { now }))).json();
    expect(await many(env, NOW)).toEqual({ service: 'platform', many: true }); // what GEL asks, to tell the owner
    expect(await many(env, NOW + 3600_001)).toEqual({ service: 'platform', many: false });
    expect(await many(makeEnv(), NOW)).toEqual({ service: 'platform', many: false });
    expect(await count(env, 7)).toBe(1);
    const later = NOW + HOUR + 1000;
    expect((await send(env, 'DELETE', await token('person_delete', {}, later), { now: later })).status).toBe(200);
    const { object, storage } = env.DELETIONS.all.get('all');
    expect(storage.alarm).toBe(later + HOUR);
    await object.alarm();
    expect(storage.sql.exec("SELECT name FROM sqlite_master WHERE type = 'table'").toArray()).toEqual([]);
  });
  test('only the key of account opens it, only for this, and never without a GitHub id', async () => {
    const env = makeEnv();
    await add(env, 7, 'Shop');
    const check = await token('check', { why: 'cleanup' });
    expect((await send(env, 'GET', check, { path: '/fs1/check' })).status).toBe(204);
    expect((await send(env, 'GET', await token('person_read'), { path: '/fs1/check' })).status).toBe(401);
    expect((await quiet(() => handle(new Request(`${ORIGIN}/fs1/check`), env))).status).toBe(401);
    expect((await send(env, 'DELETE', check)).status).toBe(401);
    expect((await send(env, 'DELETE', await token('person_read'))).status).toBe(401);
    expect((await send(env, 'DELETE', await token('person_delete', { iss: 'ship' }))).status).toBe(401);
    expect((await send(env, 'DELETE', await token('person_delete', { githubId: undefined }))).status).toBe(403);
    expect((await send(env, 'GET', await token('person_read'), { path: '/api/projects' })).status).toBe(401);
    expect(await count(env, 7)).toBe(1);
  });
  test('the deployed entry sends these two paths to the same code', async () => {
    const env = makeEnv();
    expect((await quiet(() => worker.fetch(new Request(`${ORIGIN}/person-data`), env))).status).toBe(401);
    expect((await quiet(() => worker.fetch(new Request(`${ORIGIN}/fs1/check`), env))).status).toBe(401);
  });
});
