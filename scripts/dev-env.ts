// What `bun run dev` gives the Worker instead of the live bindings. The check services are the real public ones.
// Ship is a stand-in: a "deploy" takes about 20 seconds and starts nothing. A repository named "broken" fails to build, one named "sleepy"
// falls asleep a minute after a deploy, one named "flaky" fails its second deploy, one named "first" is refused once because no
// provider is connected, and one named "my-app", the name on /start, is kept as finished files, as Ship keeps a Vite app.
// Its apps answer on their address here, in this process only: without the Analytics tag after the first deploy, with it after the second.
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

interface App { id: string; repo: string; at: number; stopped?: boolean; practice?: boolean; deploys?: number; refused?: boolean; old?: boolean }
const apps = new Map<string, App>();
function stateOf(a: App) {
  const step = Math.min(4, Math.floor((Date.now() - a.at) / 5000));
  const isBad = a.repo.endsWith('/broken') || (a.repo.endsWith('/flaky') && (a.deploys ?? 0) > 1);
  const building = step >= 2 && isBad ? 'failed' : step < 4 ? 'running' : 'live';
  const status = a.stopped ? 'stopped' : a.at ? building : null;
  // A practice token (the header type says so) gets an address that cannot exist, as Ship's practice target does.
  const host = a.practice ? `${a.id.slice(0, 8)}.practice.invalid` : hostOf(a);
  const sleeping = status === 'live' && a.repo.endsWith('/sleepy') && Date.now() - a.at > 80_000;
  // As in Ship, the address stays while a new version is deployed over one that is live (flisk-sh/ship src/overview.js).
  const isLinked = status === 'live' || (status === 'running' && a.old);
  return { status: sleeping ? 'stopped' : status, sleeping, static: Boolean(isLinked) && a.repo.endsWith('/my-app'), step: Math.min(step, 3), domain: !isLinked ? null : a.practice ? host : `https://${host}` };
}
function hostOf(a: App) { return `${a.repo.split('/').reverse().join('-').toLowerCase()}.app.flisk.si`; }

const outside = globalThis.fetch;
globalThis.fetch = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
  const { hostname } = new URL(input instanceof Request ? input.url : input);
  if (!hostname.endsWith('.app.flisk.si')) return outside(input, init);
  const app = [...apps.values()].find((a) => !a.practice && hostOf(a) === hostname);
  const state = app && stateOf(app);
  const isOld = app?.old && (state?.status === 'running' || state?.status === 'failed');
  if (state?.status !== 'live' && !isOld) return new Response('This site is not online.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const tag = (app?.deploys ?? 0) - (isOld ? 1 : 0) > 1 ? `<script defer data-domain="${hostname}" src="https://analytics.flisk.si/a.js"></script>` : '';
  return new Response(`<!doctype html><html lang="en"><head><title>${app?.repo}</title>${tag}</head><body><div id="root"></div></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}, { preconnect: outside.preconnect }) as typeof fetch;

const SHIP = {
  async fetch(req: Request) {
    const [, , kind, id = '', act] = new URL(req.url).pathname.split('/');
    const practice = /practice/.test(JSON.parse(Buffer.from(((req.headers.get('authorization') ?? '').split('.')[0] ?? '').replace('Bearer ', ''), 'base64url').toString() || '{}').typ ?? '');
    const app = apps.get(id);
    if (kind === 'deployments' && app) return Response.json({ id, ...stateOf(app), reason: stateOf(app).status === 'failed' ? 'npm run build ended with 1' : null });
    if (act === 'deploy' && app?.repo.endsWith('/first') && !app.practice && !app.refused) { app.refused = true; return Response.json({ error: 'connect a free provider first; your app runs there', needs: 'provider' }, { status: 409 }); }
    if (act === 'deploy' && app) { app.old = stateOf(app).status === 'live' || (app.old && stateOf(app).status === 'failed'); app.at = Date.now(); app.stopped = false; app.deploys = (app.deploys ?? 0) + 1; return Response.json({ id }, { status: 202 }); }
    if (act === 'stop' && app) { app.stopped = true; return Response.json({ stopped: true }); }
    if (req.method === 'POST') {
      const made: App = { id: crypto.randomUUID().replaceAll('-', '').slice(0, 16), repo: (await req.json() as { repo: string }).repo, at: 0, practice };
      apps.set(made.id, made);
      return Response.json(made, { status: 201 });
    }
    return Response.json({ stopAfterMinutes: 30, projects: [...apps.values()].filter((a) => Boolean(a.practice) === practice).map((a) => ({ id: a.id, repo: a.repo, target: 'fleet', deployId: a.at ? a.id : null, ...stateOf(a) })) });
  },
};

export async function devEnv() {
  const caller = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;
  return { ACCOUNTS, PRACTICE, PRACTICE_DESK, SHIP, CITABLE: live, LINK_PREVIEW: live, README: live, MAIL: live, PINS: live, VERSIONS: live, RANKER: live, FS1_KEY_202612220000: b64u(await crypto.subtle.exportKey('pkcs8', caller.privateKey) as ArrayBuffer) };
}
