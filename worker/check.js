// The live check of a site and its repository: only what any visitor can read (docs/adr/0003-live-checks.md).
// Each check is a function that returns one plain object. The Worker sends each as a JSON line when it is done.
import { isShipHost, parseSite } from './hosts.js';
import { readSome } from './read.js';
import { checkDesign, checkPlace } from './repo-files.js';

const TIMEOUT_MS = 10_000;
const AGENT = 'FliskPlatform/1.0 (+https://platform.flisk.si)';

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

// A tag that is commented out does not run. Split and not one expression, so a page full of "<!--" costs no more than its length.
const withoutComments = (html) => html.split('<!--').map((part, i) => {
  if (!i) return part;
  const end = part.indexOf('-->');
  return end < 0 ? '' : part.slice(end + 3);
}).join('');

/** The Flisk Analytics tag in a page: { domain } or null. Reads tags only; it does not run the page.
 *  A tag ends at the next "<" too, so a page full of "<script" costs no more than its length. */
export function findTracker(html) {
  for (const [tag] of withoutComments(html).matchAll(/<script\b[^<>]{0,1000}>/gi)) {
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
      const type = res.headers.get('content-type') || '';
      // An app on Ship that is asleep or stopped has no page. A check does not wake it: only a person who opens it does (flisk-sh/ship ADR 0014).
      const rests = res.status === 404 && isShipHost(next.host) && /text\/plain/i.test(type) && (await readSome(res, 200)).startsWith('This site is not online');
      const html = !rests && /html/i.test(type) ? await readSome(res) : (await res.body?.cancel().catch(() => {}), '');
      const tracker = findTracker(html);
      return {
        check: 'site', state: res.status < 400 ? 'ok' : 'bad', status: res.status, ms, url: next.url, title: findTitle(html), host: hostedOn(res.headers),
        // An error page says nothing about the tag in the real one.
        ...(res.status < 400 && { analytics: tracker ? { found: true, domain: tracker.domain } : { found: false } }),
        ...(res.status >= 400 && { message: rests ? 'The app is asleep or stopped.' : `The site answered ${res.status}.` }),
        ...(rests && { rests: true }),
      };
    }
    return { check: 'site', state: 'bad', message: 'The site redirects too many times.' };
  } catch (e) {
    return { check: 'site', state: 'bad', message: e?.name === 'TimeoutError' ? 'The site did not answer in 10 seconds.' : 'The site could not be reached.' };
  }
}

// An answer from another Flisk service, over its service binding. `unknown` when it does not answer: never a made-up number.
async function ask(check, name, binding, url, ip, read) {
  try {
    if (!binding) throw new Error('no binding');
    const res = await binding.fetch(new Request(url, { headers: { 'user-agent': AGENT, ...(ip && { 'cf-connecting-ip': ip }) }, signal: AbortSignal.timeout(25_000) }));
    return { check, state: 'ok', ...read(await res.json(), res) };
  } catch {
    return { check, state: 'unknown', message: `${name} could not check this right now.` };
  }
}
const needOk = (body, res) => { if (!res.ok || body.error) throw new Error(`answered ${res.status}`); };
const score = (check, name, binding, url, ip, pick) => ask(check, name, binding, url, ip, (body, res) => {
  needOk(body, res);
  if (typeof body.score !== 'number') throw new Error('no score');
  return { score: body.score, ...pick(body) };
});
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

/** Does mail from this domain arrive. An address under another domain, such as shop.example.com, often has no mail of its own: then no score. */
export const checkMail = (site, env, ip) => {
  const domain = site.host.replace(/^www\./, '');
  return ask('mail', 'Email Domain Score', env.MAIL, `https://mail-score.flisk.si/api/check?domain=${encodeURIComponent(domain)}`, ip, (b, res) => {
    needOk(b, res);
    if (typeof b.score !== 'number') throw new Error('no score');
    if (domain.split('.').length > 2 && b.checks?.find((c) => c.id === 'mx')?.status !== 'pass') return { domain, none: true };
    return { domain, score: b.score, fixes: firstFixes((b.checks || []).filter((c) => c.points < c.max).sort((x, y) => (y.max - y.points) - (x.max - x.points)).map((c) => c.id.toUpperCase())) };
  });
};

// Both read a repository's files and answer `score: null` when there is nothing to judge.
const repoScore = (check, name, binding, host, repo, ip, fixes) =>
  ask(check, name, binding, `https://${host}/api/check?repo=${encodeURIComponent(repo)}`, ip, (b, res) => {
    needOk(b, res);
    if (typeof b.score === 'number') return { score: b.score, fixes: fixes(b) };
    if (b.score !== null || b.incomplete) throw new Error('not complete');
    return { none: true };
  });
export const checkPins = (repo, env, ip) => repoScore('pins', 'Actions Pin Check', env.PINS, 'pin-check.flisk.si', repo, ip,
  ({ counts: c }) => (c.mutable ? [`pin ${c.mutable} of ${c.mutable + c.pinned} actions`] : []));
export const checkVersions = (repo, env, ip) => repoScore('versions', 'Still Supported', env.VERSIONS, 'eol-check.flisk.si', repo, ip,
  (b) => firstFixes([...new Set((b.findings || []).filter((f) => f.status === 'eol' || f.status === 'ending').map((f) => `${f.product} ${f.version}`))]));

/** The stars Ranker counts for the repository, or that it is not listed there. */
export const checkStars = (repo, env, ip) =>
  ask('stars', 'Ranker', env.RANKER, `https://ranker.flisk.si/api/v1/stars?repo=${encodeURIComponent(`https://github.com/${repo}`)}`, ip, (b, res) => {
    if (res.status === 404) return { found: false };
    needOk(b, res);
    if (!Number.isSafeInteger(b.stars)) throw new Error('no stars');
    return { found: true, stars: b.stars };
  });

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
    ...(site ? [checkSite(site, deps), checkCitable(site, env, ip), checkPreview(site, env, ip), checkMail(site, env, ip)] : []),
    ...(repo ? [checkReadme(repo, env, ip), checkGel(repo, deps), checkPins(repo, env, ip), checkVersions(repo, env, ip), checkStars(repo, env, ip), checkPlace(repo, deps), checkDesign(repo, deps)] : []),
  ];
}
