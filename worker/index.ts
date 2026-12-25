// platform.flisk.si. The kit does sign-in and the checks around the API; this adds the live check, the projects and Ship.
// The pages are static files, so this Worker runs only for /api, /auth, /healthz, /person-data and /fs1/check for account.flisk.si, and /service/projects for Ship and Analytics.
import { createWorker, fail, HEADERS, json, type ApiCall, type Ctx, type Deps, type OpenCall, type PortalEnv } from '../kit/server/portal.ts';
import { sendTrace } from '../kit/server/trace.js';
import { checkSite, runChecks } from './check.js';
import { parseRepo, parseSite, tagCounts } from './hosts.js';
import { clearPracticeCookie, endPracticeOf, practiceCookie, practiceIdOf, practiceOf, startPractice } from './practice.js';
import { PATHS, practiceKind } from './practice-routes.js';
import { practiceCalls } from './practice-calls.js';
import { projectCalls } from './project-calls.js';
import { readEdit, readNew } from './project-input.js';
import { personRoutes } from './person.js';
import { checkPlace } from './repo-files.js';
import { ServiceError } from './service-call.js';
import { computers, keys, visitors } from './service-screens.js';
import { canCallShip, shipClient } from './ship.js';

export { Deletions } from './person.js';
export { Practice, PracticeDesk } from './practice.js';
export { Account } from './projects.js';

interface Service { fetch(req: Request): Promise<Response> }
interface Objects { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response> } }
export interface Env extends PortalEnv {
  ACCOUNTS: Objects; DELETIONS: Objects; PRACTICE: Objects; PRACTICE_DESK: Objects;
  CITABLE: Service; LINK_PREVIEW: Service; README: Service; MAIL: Service; PINS: Service; VERSIONS: Service; RANKER: Service; SHIP?: Service; INFERENCE?: Service; ANALYTICS?: Service; FLEET?: Service;
  CHECK_LIMIT?: { limit(of: { key: string }): Promise<{ success: boolean }> };
}

const ELSEWHERE = new Set(['site', 'gel', 'place', 'design']);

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
    // The answer is a 200 even when a Flisk service did not answer, so it is reported here: which service, never which site or repository. The checks in ELSEWHERE ask other servers, not ours.
    for (const r of results) if (r.state === 'unknown' && !ELSEWHERE.has(r.check)) sendTrace(env, ctx, { route: '/api/check', kind: 'unexpected', why: `${r.check}: could not be checked` });
    // A failed check is tried again next time, so only a complete result is kept.
    if (cache && results.every((r) => r.state !== 'unknown')) await cache.put(key, new Response(lines.join(''), { headers: { ...type, 'cache-control': 'public, max-age=300' } }));
  })();
  ctx.waitUntil(work);
  return new Response(readable, { headers: type });
}

const ID = /^[a-f0-9-]{36}$/;
const accountOf = (env: Env, user: { id: number }) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`github:${user.id}`));

// A look at one project's own page and repository, now: never from the cache, which is up to 5 minutes old. "Check again" in the setup
// uses it (docs/adr/0015). It remembers that the tag was seen, because an app on Ship is asleep most of the day and cannot be read then.
const LOOK = /^([a-f0-9-]{36})\/look$/;
async function look({ env, user, now, deps }: ApiCall<Env>, id: string) {
  const account = accountOf(env, user);
  const { projects: mine } = await (await account.fetch('https://account/')).json() as { projects: { id: string; site: string; repo: string; tag?: number }[] };
  const p = mine.find((x) => x.id === id);
  if (!p) return fail(404, 'Not found.');
  if (env.CHECK_LIMIT && !(await env.CHECK_LIMIT.limit({ key: `person:${user.id}` })).success) return fail(429, 'Too many checks. Wait a minute and try again.');
  const site = p.site ? parseSite(p.site) : null;
  const [seen, place] = await Promise.all([site ? checkSite(site, deps) : null, p.repo ? checkPlace(p.repo, deps) : null]);
  let project: unknown = p;
  const analytics = seen && 'analytics' in seen ? seen.analytics : undefined;
  if (analytics) {
    const tag = analytics.found && tagCounts(analytics.domain, p.site) ? now : 0;
    if (tag || p.tag) project = (await (await account.fetch(`https://account/${id}`, { method: 'PUT', body: JSON.stringify({ site: p.site, tag }) })).json() as { project?: unknown }).project ?? p;
  }
  return json({ at: now, results: [seen, place].filter(Boolean), project });
}

type Store = { fetch(url: string, init?: RequestInit): Promise<Response> };
async function projects(call: ApiCall<Env>, store?: Store) {
  const { req, env, user, now, url } = call;
  const id = url.pathname.slice('/api/projects/'.length);
  const looked = LOOK.exec(id)?.[1];
  if (looked && !store) return req.method === 'POST' ? look(call, looked) : fail(405, 'Method not allowed.');
  const account = store ?? accountOf(env, user);
  const pass = async (res: Response) => json(await res.json(), res.status);
  if (req.method === 'GET' && !id) return pass(await account.fetch('https://account/'));
  if (req.method === 'DELETE' && ID.test(id)) return pass(await account.fetch(`https://account/${id}`, { method: 'DELETE' }));
  const isEdit = req.method === 'PATCH' && ID.test(id);
  if (!isEdit && (req.method !== 'POST' || id)) return fail(405, 'Method not allowed.');

  if (Number(req.headers.get('content-length') || 0) > 8192) return fail(413, 'Too large.');
  const body = await req.json().catch(() => null);
  if (isEdit) {
    const edit = readEdit(body);
    return 'error' in edit ? fail(400, edit.error) : pass(await account.fetch(`https://account/${id}`, { method: 'PATCH', body: JSON.stringify({ change: edit.change, now }) }));
  }
  const made = readNew(body, now);
  return 'error' in made ? fail(400, made.error) : pass(await account.fetch('https://account/', { method: 'POST', body: JSON.stringify({ project: made.project }) }));
}

// An action in another service needs a sign-in from the last 24 hours: a GitHub name can change owner, and an old session must not
// act for the new one (flisk-sh/connectors ADR 0132).
const FRESH_MS = 24 * 3600_000;

async function ship({ req, env, user, url, now }: ApiCall<Env>, practiceId: string | null = null) {
  const reading = req.method === 'GET';
  const what = url.pathname.slice('/api/ship'.length);
  if (!canCallShip(env)) return fail(503, 'Deploying from here is not set up yet. Open Ship to deploy.');
  const client = shipClient(env, user, now, practiceId);
  try {
    if (reading && what.startsWith('/deployments/')) return json(await client.deployment(what.slice('/deployments/'.length), url.searchParams.has('log')));
    const isList = reading && what === '/deployments';
    if (!isList && !(reading && what === '') && !(req.method === 'POST' && (what === '/deploy' || what === '/stop'))) return fail(405, 'Method not allowed.');
    const body = reading ? null : await req.json().catch(() => null) as { repo?: string; isPractice?: boolean } | null;
    // The page still says that nothing is real, and practice was left in another tab or ended. Then nothing real may start or stop.
    if (body?.isPractice && !practiceId) return fail(409, 'Practice has ended, so nothing was done. Reload this page to see your own projects.');
    const repo = parseRepo(reading ? url.searchParams.get('repo') : body?.repo);
    if (!repo) return fail(400, 'Write the repository as owner/name.');
    if (isList) return json({ deployments: await client.earlier(repo) });
    if (reading) return json({ app: await client.find(repo) });
    // Nothing in practice is real, so it asks for no fresh sign-in.
    if (!practiceId && now - user.since > FRESH_MS) return fail(401, 'Sign in again first. For your safety, this needs a sign-in from the last 24 hours.', 'signin');
    return what === '/deploy' ? json(await client.deploy(repo), 202) : json(await client.stop(repo));
  } catch (e) {
    if (e instanceof ServiceError) return fail(e.status, e.message, e.needs);
    throw e;
  }
}

// The screens "AI and keys", "Visitors" and "Computers" (docs/adr/0017): each reads its service in the person's name, and changes
// something only when they press a button. The service keeps the data; nothing is stored or logged here, above all not a new key.
const SCREENS = { keys, visitors, computers };
const SCREEN = /^\/api\/(keys|visitors|computers)(?:\/([\w.:%~-]{1,300}))?$/;
async function screen({ req, env, user, url, now }: ApiCall<Env>, name: keyof typeof SCREENS, id: string) {
  const acts = SCREENS[name](env, user, now);
  const act = req.method === 'GET' && !id ? 'read' : req.method === 'POST' && !id ? 'create' : req.method === 'DELETE' && id ? 'remove' : '';
  const run = act ? acts[act] : undefined;
  if (!run) return fail(405, 'Method not allowed.');
  if (act !== 'read' && now - user.since > FRESH_MS) return fail(401, 'Sign in again first. For your safety, this needs a sign-in from the last 24 hours.', 'signin');
  const body = act === 'create' ? await req.json().catch(() => null) : null;
  try {
    return json(await run({ id, body, site: url.searchParams.get('site') }), act === 'create' ? 201 : 200);
  } catch (e) {
    if (e instanceof ServiceError) return fail(e.status, e.message, e.needs);
    throw e;
  }
}

// Practice: the person's own session with data of its own (docs/adr/0011). `id` is the session the person's cookie names.
async function practice(call: ApiCall<Env>, id: string | null) {
  const { req, env, user, now } = call;
  const kind = practiceKind(req.method, call.url.pathname);
  if (kind === 'refused') return fail(403, id ? 'Not in practice. This would touch real data, another service, or cost something. Leave practice first.' : 'Not found.', id ? 'leave-practice' : undefined);
  const store = id ? practiceOf(env, id, user.id, now) : null;
  const ended = () => json({ active: false }, 200, { 'set-cookie': clearPracticeCookie(env) });
  if (kind === 'same') return projects(call, store as Store);
  if (kind === 'ship') {
    // The session must be alive, and the call counts like any other.
    const used = await (store as Store).fetch('https://practice/_use', { method: 'POST' });
    if (!used.ok) return json({ error: used.status === 429 ? (await used.json() as { error: string }).error : 'This practice session has ended.', needs: used.status === 429 ? undefined : 'practice-ended' }, used.status === 429 ? 429 : 410, used.status === 429 ? {} : { 'set-cookie': clearPracticeCookie(env) });
    return ship(call, id);
  }

  const path = call.url.pathname;
  if (req.method === 'GET') {
    if (!store) return json({ active: false });
    const res = await store.fetch('https://practice/_status');
    return res.ok ? json({ active: true, ...(await res.json()) }) : ended();
  }
  if (req.method === 'POST' && path === '/api/practice') {
    if (store) {
      const res = await store.fetch('https://practice/_status');
      if (res.ok) return json({ active: true, ...(await res.json()) });
    }
    const made = await startPractice(env, { person: user.id, now });
    if ('error' in made) return fail(made.status ?? 500, made.error ?? 'Practice could not start.');
    return json({ active: true, ...made.session }, 201, { 'set-cookie': await practiceCookie(env, { id: made.session.id, person: user.id }, now) });
  }
  if (!store) return fail(404, 'You are not in practice.');
  if (req.method === 'POST') {
    const res = await store.fetch('https://practice/_reset', { method: 'POST' });
    return res.ok ? json({ active: true, ...(await res.json()) }) : ended();
  }
  await store.fetch('https://practice/_end', { method: 'POST' });
  return json({ active: false }, 200, { 'set-cookie': clearPracticeCookie(env) });
}

const worker = createWorker<Env>({
  slug: 'platform',
  routes: ['/api/check', '/api/projects', '/api/ship', '/api/ship/deploy', '/api/ship/stop', ...(PATHS as string[])],
  // Anyone may check a site (docs/adr/0003-live-checks.md).
  open: (call) => (call.url.pathname === '/api/check' && (call.req.method === 'GET' || call.req.method === 'HEAD') ? check(call) : null),
  async api(call): Promise<Response | null> {
    const { pathname } = call.url;
    // In practice, every route is decided by the table in practice-routes.js. What is not in it is refused.
    const inPractice = await practiceIdOf(call.req, call.env, call.user, call.now);
    if (inPractice || pathname === '/api/practice' || pathname.startsWith('/api/practice/')) return practice(call, inPractice);
    if (pathname === '/api/me') {
      if (call.req.method !== 'DELETE') return fail(405, 'Method not allowed.');
      await accountOf(call.env, call.user).fetch('https://account/', { method: 'DELETE' });
      await endPracticeOf(call.env, call.user.id, call.now);
      return worker.signedOut(call.env);
    }
    if (pathname === '/api/ship' || pathname.startsWith('/api/ship/')) return ship(call);
    if (pathname === '/api/projects' || pathname.startsWith('/api/projects/')) return projects(call);
    const [, name, id = ''] = SCREEN.exec(pathname) ?? [];
    if (name) {
      let named = '';
      try { named = decodeURIComponent(id); } catch { return fail(404, 'Not found.'); }
      return screen(call, name as keyof typeof SCREENS, named);
    }
    return null;
  },
});
// Calls from account.flisk.si come first: they carry a service token and no session.
export const handle = async (req: Request, env: Env, ctx?: Ctx, deps: Deps = {}): Promise<Response> =>
  (await personRoutes(req, env, deps.now ?? Date.now())) ?? (await practiceCalls(req, env, deps.now ?? Date.now())) ?? (await projectCalls(req, env, deps.now ?? Date.now())) ?? worker.handle(req, env, ctx, deps);
export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const { pathname } = new URL(req.url);
    return pathname === '/person-data' || pathname === '/fs1/check' || pathname === '/service/projects' || pathname === '/service/practice' ? handle(req, env, ctx) : worker.fetch(req, env, ctx);
  },
};
