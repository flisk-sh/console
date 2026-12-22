// The Worker side of every portal: sign-in with login.flisk.si (flisk-sh/connectors ADR 0126 and 0133), the session, and the
// checks before a portal's own API runs. The pages are static files, so this runs only for /api, /auth and /healthz.
import { cookieNames, makeSession, readCookie, readSession, SESSION_SECONDS, setCookie, type User } from './session.ts';
import { verifyToken } from './token.ts';

export interface PortalEnv { PUBLIC_ORIGIN: string; LOGIN_ORIGIN: string; LOGIN_PUBLIC_KEY: string; SESSION_SECRET?: string }
export interface Ctx { waitUntil(work: Promise<unknown>): void }
/** What a test replaces: the clock, the network and the cache. */
export interface Deps { now?: number; fetch?: typeof fetch; cache?: Pick<Cache, 'match' | 'put'> }
export interface OpenCall<E> { req: Request; env: E; ctx: Ctx; url: URL; now: number; deps: Deps }
export interface ApiCall<E> extends OpenCall<E> { user: User }
type Answer = Promise<Response | null> | Response | null;
/** A portal's own API. `api` is called for signed-in people only, `open` for everyone. Both return null for a path they do not know. */
export type Api<E> = (call: ApiCall<E>) => Answer;
export type OpenApi<E> = (call: OpenCall<E>) => Answer;

export const HEADERS = {
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
};
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { ...HEADERS, ...headers } });
export const fail = (status: number, error: string, needs?: string) => json({ error, needs }, status);
const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ ...HEADERS, location });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(null, { status: 302, headers });
};

/** Only a path on this site. "//evil.com" and "/\evil.com" are addresses of other sites, so they become "/". */
export const safeNext = (next: string | null | undefined) => (next && /^\/(?![/\\])[\x21-\x7e]{0,600}$/.test(next) && !next.includes('\\') ? next : '/');

export function createWorker<E extends PortalEnv>({ slug, api, open }: { slug: string; api?: Api<E>; open?: OpenApi<E> }) {
  const cookies = cookieNames(slug);

  async function handle(req: Request, env: E, ctx: Ctx = { waitUntil() {} }, deps: Deps = {}): Promise<Response> {
    const now = deps.now ?? Date.now();
    const url = new URL(req.url);
    const path = url.pathname;
    const reading = req.method === 'GET' || req.method === 'HEAD';

    if (path === '/healthz') return json({ ok: true });

    if (path === '/auth/start' && reading) {
      const state = crypto.randomUUID();
      const back = `${env.PUBLIC_ORIGIN}/auth/done?s=${state}`;
      const next = encodeURIComponent(safeNext(url.searchParams.get('next')));
      // Switch account: GitHub's own picker. The session changes only when that sign-in is complete.
      const pick = url.searchParams.get('switch') === '1' ? '&prompt=select_account' : '';
      return redirect(`${env.LOGIN_ORIGIN}/start?return=${encodeURIComponent(back)}${pick}`, [setCookie(cookies.state, `${state}.${next}`, 600)]);
    }
    if (path === '/auth/done' && reading) {
      const clear = setCookie(cookies.state, '', 0);
      const [state, next = ''] = (readCookie(req, cookies.state) || '').split(/\.(.*)/s);
      const user = state && state === url.searchParams.get('s') ? await verifyToken(url.searchParams.get('flisk_token'), env.LOGIN_PUBLIC_KEY, env.PUBLIC_ORIGIN, now) : null;
      if (!user || !env.SESSION_SECRET) return redirect('/?signin=failed', [clear]);
      let to = '/';
      try { to = safeNext(decodeURIComponent(next)); } catch { /* a broken cookie goes to the start page */ }
      return redirect(to, [clear, setCookie(cookies.session, await makeSession(env.SESSION_SECRET, user, now), SESSION_SECONDS)]);
    }

    // Everything that changes something must come from a page of this site.
    if (!reading && req.headers.get('origin') !== env.PUBLIC_ORIGIN) return fail(403, 'This request did not come from this site.');
    if (path === '/auth/logout' && req.method === 'POST') return signedOut();
    if (!path.startsWith('/api/')) return fail(404, 'Not found.');

    const call = { req, env, ctx, url, now, deps };
    const answer = await open?.(call);
    if (answer) return answer;

    const user = await readSession(env.SESSION_SECRET, req, cookies.session, now);
    if (path === '/api/me' && reading) return json({ login: user?.login ?? null, id: user?.id ?? null });
    if (!user) return fail(401, 'Sign in first.');
    // The page says which account it was opened with. A tab from before a switch must not show or change the new account's things.
    const opened = req.headers.get('x-flisk-account');
    if (opened !== String(user.id) && (opened || !reading)) {
      return fail(409, opened ? `You switched to ${user.login} in another tab. Reload this page to go on.` : 'This page is out of date. Reload it to go on.', 'reload');
    }
    return (await api?.({ ...call, user })) ?? fail(404, 'Not found.');
  }

  /** The answer that signs a person out, for a portal that deletes their data. */
  const signedOut = () => json({ ok: true }, 200, { 'set-cookie': setCookie(cookies.session, '', 0) });

  return {
    handle,
    signedOut,
    async fetch(req: Request, env: E, ctx?: Ctx): Promise<Response> {
      try {
        return await handle(req, env, ctx);
      } catch (e) {
        console.error('unhandled', e instanceof Error ? e.stack : e);
        return fail(500, 'Something broke on our side. Try again.');
      }
    },
  };
}
