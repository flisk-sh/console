// What `bun run dev` gives the Worker instead of the live bindings. The check services are the real public ones.
// Ship is a stand-in: a "deploy" takes about 20 seconds and starts nothing. A repository named "broken" fails to build.
// Projects are kept in memory, in the real class over SQLite. The key is made for this run.
import { Practice, PracticeDesk } from '../worker/practice.js';
import { Account } from '../worker/projects.js';

const b64u = (b: ArrayBuffer) => Buffer.from(b).toString('base64url');

const objects = new Map<unknown, Promise<{ fetch(req: Request): Promise<Response> }>>();
async function account() {
  const { Database } = await import('bun:sqlite');
  let db = new Database(':memory:');
  const exec = (q: string, ...a: string[]) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; };
  return new Account({ storage: { sql: { exec }, deleteAll: async () => { db = new Database(':memory:'); } } });
}
const ACCOUNTS = {
  idFromName: (n: string) => n,
  get(name: unknown) {
    if (!objects.has(name)) objects.set(name, account());
    return { fetch: async (u: string, init?: RequestInit) => (await objects.get(name))!.fetch(new Request(u, init)) };
  },
};

// Practice and its counter: the real classes over SQLite in memory, with an alarm that is only written down.
function inMemory(Class: new (state: never) => { fetch(req: Request): Promise<Response> }) {
  const all = new Map<unknown, Promise<{ fetch(req: Request): Promise<Response> }>>();
  const make = async () => {
    const { Database } = await import('bun:sqlite');
    let db = new Database(':memory:');
    const exec = (q: string, ...a: string[]) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; };
    return new Class({ storage: { sql: { exec }, setAlarm: async () => {}, deleteAll: async () => { db = new Database(':memory:'); } } } as never);
  };
  return {
    idFromName: (n: string) => n,
    get(name: unknown) {
      if (!all.has(name)) all.set(name, make());
      return { fetch: async (u: string, init?: RequestInit) => (await all.get(name))!.fetch(new Request(u, init)) };
    },
  };
}
const PRACTICE = inMemory(Practice);
const PRACTICE_DESK = inMemory(PracticeDesk);

const live = { fetch: (req: Request) => fetch(req.url, { headers: { 'user-agent': req.headers.get('user-agent') ?? '' }, signal: req.signal }) };

interface App { id: string; repo: string; at: number; stopped?: boolean; practice?: boolean }
const apps = new Map<string, App>();
function stateOf(a: App) {
  const step = Math.min(4, Math.floor((Date.now() - a.at) / 5000));
  const building = step >= 2 && a.repo.endsWith('/broken') ? 'failed' : step < 4 ? 'running' : 'live';
  const status = a.stopped ? 'stopped' : a.at ? building : null;
  // A practice token (the header type says so) gets an address that cannot exist, as Ship's practice target does.
  const host = a.practice ? `${a.id.slice(0, 8)}.practice.invalid` : `${a.repo.split('/').reverse().join('-').toLowerCase()}.app.flisk.si`;
  return { status, step: Math.min(step, 3), domain: status === 'live' ? host : null };
}
const SHIP = {
  async fetch(req: Request) {
    const [, , kind, id = '', act] = new URL(req.url).pathname.split('/');
    const practice = /practice/.test(JSON.parse(Buffer.from(((req.headers.get('authorization') ?? '').split('.')[0] ?? '').replace('Bearer ', ''), 'base64url').toString() || '{}').typ ?? '');
    const app = apps.get(id);
    if (kind === 'deployments' && app) return Response.json({ id, ...stateOf(app), reason: stateOf(app).status === 'failed' ? 'npm run build ended with 1' : null });
    if (act === 'deploy' && app) { app.at = Date.now(); app.stopped = false; return Response.json({ id }, { status: 202 }); }
    if (act === 'stop' && app) { app.stopped = true; return Response.json({ stopped: true }); }
    if (req.method === 'POST') {
      const made: App = { id: crypto.randomUUID().replaceAll('-', '').slice(0, 16), repo: (await req.json() as { repo: string }).repo, at: 0, practice };
      apps.set(made.id, made);
      return Response.json(made, { status: 201 });
    }
    return Response.json({ stopAfterMinutes: 30, projects: [...apps.values()].map((a) => ({ id: a.id, repo: a.repo, target: 'fleet', deployId: a.at ? a.id : null, sleeping: false, ...stateOf(a) })) });
  },
};

export async function devEnv() {
  const caller = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;
  return { ACCOUNTS, PRACTICE, PRACTICE_DESK, SHIP, CITABLE: live, LINK_PREVIEW: live, README: live, MAIL: live, PINS: live, VERSIONS: live, RANKER: live, FS1_KEY_202612220000: b64u(await crypto.subtle.exportKey('pkcs8', caller.privateKey) as ArrayBuffer) };
}
