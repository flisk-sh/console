// bun run dev: the console on http://localhost:8787. It runs the real Worker code with the real public check services.
// Sign-in is a local stand-in for login.flisk.si: it signs you in as "dev" with a key made for this run.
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
const env = {
  PUBLIC_ORIGIN: origin, LOGIN_ORIGIN: `${origin}/dev-login`, LOGIN_PUBLIC_KEY: b64u(await crypto.subtle.exportKey('raw', keys.publicKey)),
  SESSION_SECRET: crypto.randomUUID(), ACCOUNTS, CITABLE: live, LINK_PREVIEW: live, README: live,
};

Bun.serve({
  port, hostname: 'localhost', idleTimeout: 60,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/dev-login/start') {
      const payload = b64u(JSON.stringify({ aud: origin, login: 'dev', id: 1, exp: Date.now() / 1000 + 60 }));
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
