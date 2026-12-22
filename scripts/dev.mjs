// bun run dev: the platform on http://localhost:8787. It runs the real Worker code with the real public check services.
// Sign-in is a local stand-in for login.flisk.si: it signs you in as "dev" with a key made for this run. Switch account asks which of two.
// Ship is a stand-in too: a "deploy" there takes about 20 seconds and starts nothing. A repository named "broken" fails to build.
// Projects are kept in memory. Run `bunx vite build web --watch` beside it to rebuild the pages as you edit.
import { Database } from 'bun:sqlite';
import { Account } from '../src/projects.js';
import { handle } from '../src/index.js';

const port = Number(process.env.PORT || 8787);
const origin = `http://localhost:${port}`;
const dist = new URL('../dist/', import.meta.url).pathname;
const b64u = (b) => Buffer.from(b).toString('base64url');
const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const policy = (await Bun.file(`${dist}_headers`).text()).match(/Content-Security-Policy: (.*)/)[1];

const objects = new Map();
const ACCOUNTS = {
  idFromName: (n) => n,
  get(name) {
    if (!objects.has(name)) {
      let db = new Database(':memory:');
      const exec = (q, ...a) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; };
      objects.set(name, new Account({ storage: { sql: { exec }, deleteAll: async () => { db = new Database(':memory:'); } } }));
    }
    return { fetch: (u, init) => objects.get(name).fetch(new Request(u, init)) };
  },
};
const live = { fetch: (req) => fetch(req.url, { headers: { 'user-agent': req.headers.get('user-agent') }, signal: req.signal }) };
const apps = new Map();
const SHIP = {
  async fetch(req) {
    const [, , kind, id, act] = new URL(req.url).pathname.split('/');
    const now = Date.now();
    const at = (a) => {
      const step = Math.min(4, Math.floor((now - a.at) / 5000));
      const status = a.stopped ? 'stopped' : !a.at ? null : step < 2 ? 'running' : a.repo.endsWith('/broken') ? 'failed' : step < 4 ? 'running' : 'live';
      return { status, step: Math.min(step, 3), domain: status === 'live' ? `${a.repo.split('/').reverse().join('-').toLowerCase()}.app.flisk.si` : null };
    };
    if (kind === 'deployments') { const a = apps.get(id); return Response.json({ id, ...at(a), reason: at(a).status === 'failed' ? 'npm run build ended with 1' : null }); }
    if (act === 'deploy') { Object.assign(apps.get(id), { at: now, stopped: false }); return Response.json({ id }, { status: 202 }); }
    if (act === 'stop') { apps.get(id).stopped = true; return Response.json({ stopped: true }); }
    if (req.method === 'POST') { const a = { repo: (await req.json()).repo, at: 0, id: crypto.randomUUID().replace(/-/g, '').slice(0, 16) }; apps.set(a.id, a); return Response.json(a, { status: 201 }); }
    return Response.json({ stopAfterMinutes: 30, projects: [...apps.values()].map((a) => ({ id: a.id, repo: a.repo, target: 'fleet', deployId: a.at ? a.id : null, sleeping: false, ...at(a) })) });
  },
};
const caller = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const env = {
  SHIP, FS1_KEY_202612220000: b64u(await crypto.subtle.exportKey('pkcs8', caller.privateKey)),
  PUBLIC_ORIGIN: origin, LOGIN_ORIGIN: `${origin}/dev-login`, LOGIN_PUBLIC_KEY: b64u(await crypto.subtle.exportKey('raw', keys.publicKey)),
  SESSION_SECRET: crypto.randomUUID(), ACCOUNTS, CITABLE: live, LINK_PREVIEW: live, README: live, MAIL: live, PINS: live, VERSIONS: live, RANKER: live,
};

Bun.serve({
  port, hostname: 'localhost', idleTimeout: 60,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/dev-login/start') {
      const second = url.searchParams.get('pick') === '2';
      if (url.searchParams.get('prompt') === 'select_account' && !url.searchParams.has('pick')) {
        const to = (n) => `/dev-login/start?${new URLSearchParams({ return: url.searchParams.get('return'), pick: n })}`.replace(/&/g, '&amp;');
        return new Response(`<!doctype html><title>Pick an account</title><a href="${to(1)}">dev</a> <a href="${to(2)}">dev-two</a>`, { headers: { 'content-type': 'text/html' } });
      }
      const payload = b64u(JSON.stringify({ aud: origin, login: second ? 'dev-two' : 'dev', id: second ? 2 : 1, exp: Date.now() / 1000 + 60 }));
      const back = new URL(url.searchParams.get('return'));
      if (back.origin !== origin) return new Response('no', { status: 400 });
      back.searchParams.set('flisk_token', `${payload}.${b64u(await crypto.subtle.sign('Ed25519', keys.privateKey, Buffer.from(payload)))}`);
      return Response.redirect(back.href);
    }
    if (/^\/(api|auth)\/|^\/healthz$/.test(url.pathname)) return handle(req, env, { waitUntil() {} });
    const file = Bun.file(dist + url.pathname.replace(/\.\./g, '').slice(1));
    return new Response(url.pathname !== '/' && (await file.exists()) ? file : Bun.file(`${dist}index.html`), { headers: { 'content-security-policy': policy } });
  },
});
process.stdout.write(`${origin}\n`);
