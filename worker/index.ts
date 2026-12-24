// platform.flisk.si. The kit does sign-in and the checks around the API; this adds the live check, the projects and Ship.
// The pages are static files, so this Worker runs only for /api, /auth, /healthz, and /person-data and /fs1/check for account.flisk.si.
import { createWorker, fail, HEADERS, json, type ApiCall, type Ctx, type Deps, type OpenCall, type PortalEnv } from '../kit/server/portal.ts';
import { sendTrace } from '../kit/server/trace.js';
import { runChecks } from './check.js';
import { parseRepo, parseSite } from './hosts.js';
import { personRoutes } from './person.js';
import { canCallShip, ShipError, shipClient } from './ship.js';

export { Deletions } from './person.js';
export { Account } from './projects.js';

interface Service { fetch(req: Request): Promise<Response> }
interface Objects { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response> } }
export interface Env extends PortalEnv {
  ACCOUNTS: Objects; DELETIONS: Objects;
  CITABLE: Service; LINK_PREVIEW: Service; README: Service; MAIL: Service; PINS: Service; VERSIONS: Service; RANKER: Service; SHIP?: Service;
  CHECK_LIMIT?: { limit(of: { key: string }): Promise<{ success: boolean }> };
}

async function check({ req, env, ctx, url, now, deps }: OpenCall<Env>) {
  const typedSite = url.searchParams.get('site');
  const typedRepo = url.searchParams.get('repo');
  const site = typedSite ? parseSite(typedSite) : null;
  const repo = typedRepo ? parseRepo(typedRepo) : null;
  if (typedSite && !site) return fail(400, 'That does not look like a public website address.');
  if (typedRepo && !repo) return fail(400, 'Write the repository as owner/name.');
  if (!site && !repo) return fail(400, 'Give a site or a repo.');

  const cache = deps.cache ?? (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const key = new Request(`${env.PUBLIC_ORIGIN}/api/check?${new URLSearchParams({ site: site?.site ?? '', repo: repo ?? '' })}`);
  const kept = await cache?.match(key);
  if (kept) return kept;

  const ip = req.headers.get('cf-connecting-ip');
  if (env.CHECK_LIMIT && !(await env.CHECK_LIMIT.limit({ key: ip || 'unknown' })).success) return fail(429, 'Too many checks. Wait a minute and try again.');

  const type = { ...HEADERS, 'content-type': 'application/x-ndjson; charset=utf-8' };
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const lines: string[] = [];
  const send = async (value: unknown) => {
    const line = `${JSON.stringify(value)}\n`;
    lines.push(line);
    // The visitor may have left. The checks still finish, so the next visitor gets them from the cache.
    await writer.write(enc.encode(line)).catch(() => {});
  };
  const work = (async () => {
    await send({ check: 'start', site: site?.site ?? null, repo, at: now });
    const results = await Promise.all(runChecks({ site, repo }, env, ip, deps).map(async (p) => {
      const result = await p;
      await send(result);
      return result;
    }));
    await writer.close().catch(() => {});
    // The answer is a 200 even when a Flisk service did not answer, so it is reported here: which service, never which site or repository. `site` and `gel` ask other servers, not ours.
    for (const r of results) if (r.state === 'unknown' && r.check !== 'site' && r.check !== 'gel') sendTrace(env, ctx, { route: '/api/check', kind: 'unexpected', why: `${r.check}: could not be checked` });
    // A failed check is tried again next time, so only a complete result is kept.
    if (cache && results.every((r) => r.state !== 'unknown')) await cache.put(key, new Response(lines.join(''), { headers: { ...type, 'cache-control': 'public, max-age=300' } }));
  })();
  ctx.waitUntil(work);
  return new Response(readable, { headers: type });
}

const accountOf = (env: Env, user: { id: number }) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`github:${user.id}`));

async function projects({ req, env, user, now, url }: ApiCall<Env>) {
  const id = url.pathname.slice('/api/projects/'.length);
  const account = accountOf(env, user);
  const pass = async (res: Response) => json(await res.json(), res.status);
  if (req.method === 'GET' && !id) return pass(await account.fetch('https://account/'));
  if (req.method === 'DELETE' && /^[a-f0-9-]{36}$/.test(id)) return pass(await account.fetch(`https://account/${id}`, { method: 'DELETE' }));
  if (req.method !== 'POST' || id) return fail(405, 'Method not allowed.');

  if (Number(req.headers.get('content-length') || 0) > 4096) return fail(413, 'Too large.');
  const body = await req.json().catch(() => null) as { site?: string; repo?: string; name?: string } | null;
  const site = body?.site ? parseSite(body.site) : null;
  const repo = body?.repo ? parseRepo(body.repo) : null;
  if (body?.site && !site) return fail(400, 'That does not look like a public website address.');
  if (body?.repo && !repo) return fail(400, 'Write the repository as owner/name.');
  if (!site && !repo) return fail(400, 'Give a website or a repository.');
  const name = String(body?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || site?.host || repo?.split('/')[1];
  const project = { id: crypto.randomUUID(), name, site: site?.site ?? '', repo: repo ?? '', created: now };
  return pass(await account.fetch('https://account/', { method: 'POST', body: JSON.stringify(project) }));
}

// An action in another service needs a sign-in from the last 24 hours: a GitHub name can change owner, and an old session must not
// act for the new one (flisk-sh/connectors ADR 0132).
const FRESH_MS = 24 * 3600_000;

async function ship({ req, env, user, url, now }: ApiCall<Env>) {
  const reading = req.method === 'GET';
  const what = url.pathname.slice('/api/ship'.length);
  if (!canCallShip(env)) return fail(503, 'Deploying from here is not set up yet. Open Ship to deploy.');
  const client = shipClient(env, user, now);
  try {
    if (reading && what.startsWith('/deployments/')) return json(await client.deployment(what.slice('/deployments/'.length)));
    if (!(reading && what === '') && !(req.method === 'POST' && (what === '/deploy' || what === '/stop'))) return fail(405, 'Method not allowed.');
    const repo = parseRepo(reading ? url.searchParams.get('repo') : (await req.json().catch(() => null) as { repo?: string } | null)?.repo);
    if (!repo) return fail(400, 'Write the repository as owner/name.');
    if (reading) return json({ app: await client.find(repo) });
    if (now - user.since > FRESH_MS) return fail(401, 'Sign in again first. For your safety, this needs a sign-in from the last 24 hours.', 'signin');
    return what === '/deploy' ? json(await client.deploy(repo), 202) : json(await client.stop(repo));
  } catch (e) {
    if (e instanceof ShipError) return fail(e.status, e.message, e.needs);
    throw e;
  }
}

const worker = createWorker<Env>({
  slug: 'platform',
  routes: ['/api/check', '/api/projects', '/api/ship', '/api/ship/deploy', '/api/ship/stop'],
  // Anyone may check a site (docs/adr/0003-live-checks.md).
  open: (call) => (call.url.pathname === '/api/check' && (call.req.method === 'GET' || call.req.method === 'HEAD') ? check(call) : null),
  async api(call): Promise<Response | null> {
    const { pathname } = call.url;
    if (pathname === '/api/me') {
      if (call.req.method !== 'DELETE') return fail(405, 'Method not allowed.');
      await accountOf(call.env, call.user).fetch('https://account/', { method: 'DELETE' });
      return worker.signedOut(call.env);
    }
    if (pathname === '/api/ship' || pathname.startsWith('/api/ship/')) return ship(call);
    if (pathname === '/api/projects' || pathname.startsWith('/api/projects/')) return projects(call);
    return null;
  },
});
// Calls from account.flisk.si come first: they carry a service token and no session.
export const handle = async (req: Request, env: Env, ctx?: Ctx, deps: Deps = {}): Promise<Response> =>
  (await personRoutes(req, env, deps.now ?? Date.now())) ?? worker.handle(req, env, ctx, deps);
export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const { pathname } = new URL(req.url);
    return pathname === '/person-data' || pathname === '/fs1/check' ? handle(req, env, ctx) : worker.fetch(req, env, ctx);
  },
};
