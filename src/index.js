// platform.flisk.si. The pages are static files, so this Worker runs only for /api, /auth and /healthz.
import { runChecks } from './check.js';
import { parseRepo, parseSite } from './hosts.js';
import { COOKIE, makeSession, readCookie, readSession, SESSION_SECONDS, setCookie, STATE_COOKIE } from './session.js';
import { canCallShip, ShipError, shipClient } from './ship.js';
import { verifyToken } from './token.js';

export { Account } from './projects.js';

const HEADERS = {
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
};
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...HEADERS, ...headers } });
const fail = (status, error) => json({ error }, status);
const go = (location, cookies = []) => {
  const headers = new Headers({ ...HEADERS, location });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(null, { status: 302, headers });
};

/** Only a path on this site. "//evil.com" and "/\evil.com" are addresses of other sites, so they become "/". */
export const safeNext = (next) => (/^\/(?![/\\])[\x21-\x7e]{0,600}$/.test(next || '') && !next.includes('\\') ? next : '/');

async function check(req, env, ctx, url, deps) {
  const typedSite = url.searchParams.get('site');
  const typedRepo = url.searchParams.get('repo');
  const site = typedSite ? parseSite(typedSite) : null;
  const repo = typedRepo ? parseRepo(typedRepo) : null;
  if (typedSite && !site) return fail(400, 'That does not look like a public website address.');
  if (typedRepo && !repo) return fail(400, 'Write the repository as owner/name.');
  if (!site && !repo) return fail(400, 'Give a site or a repo.');

  const cache = deps.cache ?? globalThis.caches?.default;
  const key = new Request(`${env.PUBLIC_ORIGIN}/api/check?${new URLSearchParams({ site: site?.site ?? '', repo: repo ?? '' })}`);
  const kept = await cache?.match(key);
  if (kept) return kept;

  const ip = req.headers.get('cf-connecting-ip');
  if (env.CHECK_LIMIT && !(await env.CHECK_LIMIT.limit({ key: ip || 'unknown' })).success) return fail(429, 'Too many checks. Wait a minute and try again.');

  const type = { ...HEADERS, 'content-type': 'application/x-ndjson; charset=utf-8' };
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const lines = [];
  const send = async (value) => {
    lines.push(`${JSON.stringify(value)}\n`);
    // The visitor may have left. The checks still finish, so the next visitor gets them from the cache.
    await writer.write(enc.encode(lines.at(-1))).catch(() => {});
  };
  const work = (async () => {
    await send({ check: 'start', site: site?.site ?? null, repo, at: deps.now ?? Date.now() });
    const results = await Promise.all(runChecks({ site, repo }, env, ip, deps).map(async (p) => {
      const result = await p;
      await send(result);
      return result;
    }));
    await writer.close().catch(() => {});
    // A failed check is tried again next time, so only a complete result is kept.
    if (cache && results.every((r) => r.state !== 'unknown')) await cache.put(key, new Response(lines.join(''), { headers: { ...type, 'cache-control': 'public, max-age=300' } }));
  })();
  ctx.waitUntil(work);
  return new Response(readable, { headers: type });
}

async function projects(req, env, user, id, deps) {
  const account = env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`github:${user.id}`));
  const pass = async (res) => json(await res.json(), res.status);
  if (req.method === 'GET' && !id) return pass(await account.fetch('https://account/'));
  if (req.method === 'DELETE' && /^[a-f0-9-]{36}$/.test(id)) return pass(await account.fetch(`https://account/${id}`, { method: 'DELETE' }));
  if (req.method !== 'POST' || id) return fail(405, 'Method not allowed.');

  if (Number(req.headers.get('content-length') || 0) > 4096) return fail(413, 'Too large.');
  const body = await req.json().catch(() => null);
  const site = body?.site ? parseSite(body.site) : null;
  const repo = body?.repo ? parseRepo(body.repo) : null;
  if (body?.site && !site) return fail(400, 'That does not look like a public website address.');
  if (body?.repo && !repo) return fail(400, 'Write the repository as owner/name.');
  if (!site && !repo) return fail(400, 'Give a website or a repository.');
  const name = String(body.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || site?.host || repo.split('/')[1];
  const project = { id: crypto.randomUUID(), name, site: site?.site ?? '', repo: repo ?? '', created: deps.now ?? Date.now() };
  return pass(await account.fetch('https://account/', { method: 'POST', body: JSON.stringify(project) }));
}

// An action in another service needs a sign-in from the last 24 hours: a GitHub name can change owner, and an old session must not
// act for the new one (flisk-sh/connectors ADR 0132).
const FRESH_MS = 24 * 3600_000;

async function ship(req, env, user, url, deps) {
  const reading = req.method === 'GET';
  const what = url.pathname.slice('/api/ship'.length);
  const now = deps.now ?? Date.now();
  if (!canCallShip(env)) return fail(503, 'Deploying from here is not set up yet. Open Ship to deploy.');
  const client = shipClient(env, user.login, now);
  try {
    if (reading && what.startsWith('/deployments/')) return json(await client.deployment(what.slice('/deployments/'.length)));
    if (!(reading && what === '') && !(req.method === 'POST' && (what === '/deploy' || what === '/stop'))) return fail(405, 'Method not allowed.');
    const repo = parseRepo(reading ? url.searchParams.get('repo') : (await req.json().catch(() => null))?.repo);
    if (!repo) return fail(400, 'Write the repository as owner/name.');
    if (reading) return json({ app: await client.find(repo) });
    if (now - user.since > FRESH_MS) return json({ error: 'Sign in again first. For your safety, this needs a sign-in from the last 24 hours.', needs: 'signin' }, 401);
    return what === '/deploy' ? json(await client.deploy(repo), 202) : json(await client.stop(repo));
  } catch (e) {
    if (e instanceof ShipError) return json({ error: e.message, needs: e.needs }, e.status);
    throw e;
  }
}

export async function handle(req, env, ctx, deps = {}) {
  const url = new URL(req.url);
  const path = url.pathname;
  const reading = req.method === 'GET' || req.method === 'HEAD';

  if (path === '/healthz') return json({ ok: true });

  if (path === '/auth/start' && reading) {
    const state = crypto.randomUUID();
    const back = `${env.PUBLIC_ORIGIN}/auth/done?s=${state}`;
    const next = encodeURIComponent(safeNext(url.searchParams.get('next')));
    // Switch account: GitHub's own picker (flisk-sh/connectors ADR 0133). The session changes only when that sign-in is complete.
    const pick = url.searchParams.get('switch') === '1' ? '&prompt=select_account' : '';
    return go(`${env.LOGIN_ORIGIN}/start?return=${encodeURIComponent(back)}${pick}`, [setCookie(STATE_COOKIE, `${state}.${next}`, 600)]);
  }
  if (path === '/auth/done' && reading) {
    const clear = setCookie(STATE_COOKIE, '', 0);
    const [state, next = ''] = (readCookie(req, STATE_COOKIE) || '').split(/\.(.*)/s);
    const user = state && state === url.searchParams.get('s') ? await verifyToken(url.searchParams.get('flisk_token'), env.LOGIN_PUBLIC_KEY, env.PUBLIC_ORIGIN, deps.now) : null;
    if (!user || !env.SESSION_SECRET) return go('/?signin=failed', [clear]);
    let to = '/';
    try { to = safeNext(decodeURIComponent(next)); } catch { /* a broken cookie goes to the start page */ }
    return go(to, [clear, setCookie(COOKIE, await makeSession(env.SESSION_SECRET, user, deps.now), SESSION_SECONDS)]);
  }

  // Everything that changes something must come from a page of this site.
  if (!reading && req.headers.get('origin') !== env.PUBLIC_ORIGIN) return fail(403, 'This request did not come from platform.flisk.si.');

  if (path === '/auth/logout' && req.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': setCookie(COOKIE, '', 0) });
  if (path === '/api/check' && reading) return check(req, env, ctx, url, deps);

  if (path === '/api/me' || path === '/api/projects' || path.startsWith('/api/projects/') || path === '/api/ship' || path.startsWith('/api/ship/')) {
    const user = await readSession(env.SESSION_SECRET, req, deps.now);
    if (path === '/api/me' && reading) return json({ login: user?.login ?? null, id: user?.id ?? null });
    if (!user) return fail(401, 'Sign in first.');
    // The page says which account it was opened with. A tab from before a switch must not show or change the new account's things.
    const opened = req.headers.get('x-flisk-account');
    if (opened !== String(user.id) && (opened || !reading)) {
      return json({ error: opened ? `You switched to ${user.login} in another tab. Reload this page to go on.` : 'This page is out of date. Reload it to go on.', needs: 'reload' }, 409);
    }
    if (path === '/api/me') {
      if (req.method !== 'DELETE') return fail(405, 'Method not allowed.');
      await env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`github:${user.id}`)).fetch('https://account/', { method: 'DELETE' });
      return json({ ok: true }, 200, { 'set-cookie': setCookie(COOKIE, '', 0) });
    }
    if (path.startsWith('/api/ship')) return ship(req, env, user, url, deps);
    return projects(req, env, user, path.slice('/api/projects/'.length), deps);
  }
  return fail(404, 'Not found.');
}

export default {
  async fetch(req, env, ctx) {
    try {
      return await handle(req, env, ctx);
    } catch (e) {
      console.error('unhandled', e?.stack || e);
      return fail(500, 'Something broke on our side. Try again.');
    }
  },
};
