// The live check of a site and its repository: only what any visitor can read (docs/adr/0003-live-checks.md).
// Each check is a function that returns one plain object. The Worker sends each as a JSON line when it is done.
import { parseSite } from './hosts.js';

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 10_000;
const AGENT = 'FliskPlatform/1.0 (+https://platform.flisk.si)';

/** The first MAX_BYTES of a body as text. The rest is never downloaded. */
export async function readSome(res, max = MAX_BYTES) {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const parts = [];
  let size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value.subarray(0, max - size));
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  const all = new Uint8Array(Math.min(size, max));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return new TextDecoder().decode(all);
}

const HOSTS = [
  ['Vercel', (h) => h.has('x-vercel-id')],
  ['Netlify', (h) => h.has('x-nf-request-id')],
  ['Render', (h) => h.has('x-render-origin-server') || h.has('rndr-id')],
  ['Fly.io', (h) => h.has('fly-request-id')],
  ['GitHub Pages', (h) => /github\.com/i.test(h.get('server') || '')],
  ['Google Cloud', (h) => /google frontend/i.test(h.get('server') || '')],
  ['AWS', (h) => h.has('x-amz-cf-id') || h.has('x-amz-request-id') || h.has('x-amzn-requestid')],
  ['Cloudflare', (h) => /cloudflare/i.test(h.get('server') || '')],
];
export const hostedOn = (headers) => HOSTS.find(([, is]) => is(headers))?.[0] ?? null;

/** The Flisk Analytics tag in a page: { domain } or null. Reads tags only; it does not run the page. */
export function findTracker(html) {
  for (const [tag] of html.matchAll(/<script\b[^>]{0,1000}>/gi)) {
    if (!/\bsrc\s*=\s*["']?https:\/\/(analytics\.flisk\.si|flisk\.sh)\/a\.js/i.test(tag)) continue;
    return { domain: /\bdata-domain\s*=\s*["']?([a-z0-9.-]{1,253})/i.exec(tag)?.[1].toLowerCase() ?? null };
  }
  return null;
}
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" };
export const findTitle = (html) => (/<title[^>]{0,200}>([^<]{1,300})/i.exec(html)?.[1] ?? '')
  .replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, e) => ENTITY[e]).replace(/\s+/g, ' ').trim().slice(0, 140);

/** Is the site up, how fast, where is it hosted, and is the analytics tag in the page. */
export async function checkSite(site, { fetch: fetchFn = fetch, clock = () => performance.now() } = {}) {
  let next = site;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; hop < 6; hop++) {
      const start = clock();
      const res = await fetchFn(next.url, { redirect: 'manual', signal, headers: { 'user-agent': AGENT, accept: 'text/html,*/*;q=0.5' } });
      const ms = Math.round(clock() - start);
      if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
        await res.body?.cancel();
        // Every hop passes the same rule, so a public page cannot send the check somewhere private.
        const to = parseSite(new URL(res.headers.get('location'), next.url).href);
        if (!to) return { check: 'site', state: 'unknown', message: 'The site redirects to an address the check does not open.' };
        next = { ...to, url: new URL(res.headers.get('location'), next.url).href.replace(/^http:/, 'https:') };
        continue;
      }
      const html = /html/i.test(res.headers.get('content-type') || '') ? await readSome(res) : (await res.body?.cancel(), '');
      const tracker = findTracker(html);
      return {
        check: 'site', state: res.status < 400 ? 'ok' : 'bad', status: res.status, ms, url: next.url, title: findTitle(html), host: hostedOn(res.headers),
        analytics: tracker ? { found: true, domain: tracker.domain } : { found: false },
        ...(res.status >= 400 && { message: `The site answered ${res.status}.` }),
      };
    }
    return { check: 'site', state: 'bad', message: 'The site redirects too many times.' };
  } catch (e) {
    return { check: 'site', state: 'bad', message: e?.name === 'TimeoutError' ? 'The site did not answer in 10 seconds.' : 'The site could not be reached.' };
  }
}

// A score from another Flisk service, over its service binding. `unknown` when it does not answer: never a made-up number.
async function score(check, name, binding, url, ip, pick) {
  try {
    if (!binding) throw new Error('no binding');
    const res = await binding.fetch(new Request(url, { headers: { 'user-agent': AGENT, ...(ip && { 'cf-connecting-ip': ip }) }, signal: AbortSignal.timeout(25_000) }));
    const body = await res.json();
    if (!res.ok || typeof body.score !== 'number') throw new Error(`answered ${res.status}`);
    return { check, state: 'ok', score: body.score, ...pick(body) };
  } catch {
    return { check, state: 'unknown', message: `${name} could not check this right now.` };
  }
}
const firstFixes = (list) => list.slice(0, 3);

export const checkCitable = (site, env, ip) =>
  score('citable', 'Citable', env.CITABLE, `https://citable.flisk.si/api/check?url=${encodeURIComponent(site.url)}`, ip, (b) => ({
    grade: b.grade ?? null,
    fixes: firstFixes((b.checks || []).filter((c) => c.status === 'fail' || c.status === 'warn').map((c) => String(c.title))),
  }));

export const checkPreview = (site, env, ip) =>
  score('preview', 'Link Preview', env.LINK_PREVIEW, `https://link-preview.flisk.si/api/check?url=${encodeURIComponent(site.url)}`, ip, (b) => ({
    fixes: firstFixes((b.checks || []).filter((c) => c.points < c.max).map((c) => String(c.id))),
  }));

export const checkReadme = (repo, env, ip) =>
  score('readme', 'README Score', env.README, `https://readme.flisk.si/api/score?repo=${encodeURIComponent(repo)}`, ip, (b) => ({
    grade: b.grade ?? null,
    fixes: firstFixes((b.groups || []).flatMap((g) => g.checks || []).filter((c) => c.pass === false).sort((a, z) => z.max - a.max).map((c) => String(c.title))),
  }));

/** Does GEL guard the repository: its workflow file is there, or it is not. Public repositories only. */
export async function checkGel(repo, { fetch: fetchFn = fetch } = {}) {
  try {
    const res = await fetchFn(`https://raw.githubusercontent.com/${repo}/HEAD/.github/workflows/gel.yml`, { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    await res.body?.cancel();
    if (res.status !== 200 && res.status !== 404) throw new Error();
    return { check: 'gel', state: 'ok', found: res.status === 200 };
  } catch {
    return { check: 'gel', state: 'unknown', message: 'GitHub did not answer.' };
  }
}

/** Every check for this site and repository, as promises that never reject. */
export function runChecks({ site, repo }, env, ip, deps = {}) {
  return [
    ...(site ? [checkSite(site, deps), checkCitable(site, env, ip), checkPreview(site, env, ip)] : []),
    ...(repo ? [checkReadme(repo, env, ip), checkGel(repo, deps)] : []),
  ];
}
