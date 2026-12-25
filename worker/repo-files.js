// What a public repository says about itself, from a few of its files: where it can be deployed, whether Flisk Pages publishes it, and
// its design system (docs/adr/0012, docs/adr/0013). Nothing is stored, and a private repository is only told apart, never read.
import { readSome } from './read.js';

const TIMEOUT_MS = 10_000;
const HEADERS = { 'user-agent': 'FliskPlatform/1.0 (+https://platform.flisk.si)' };
export const PAGES_FILE = '.github/workflows/flisk-pages.yml';
export const DESIGN_FILE = 'docs/design/tokens.json';
// Where the files of a page usually are. The first one found is offered.
const INDEXES = ['index.html', 'index.md', 'site/index.html', 'docs/index.html', 'docs/index.md', 'public/index.html'];
// An index.html that loads source files, as a Vite app has (React, Vue). Pages would publish them as they are, a blank page. Ship builds it.
// TypeScript and JSX never run in a browser. A .js file in src/ can, so there the build script has to be Vite's.
const LOADS_TS = /<script[^>]{0,200}\ssrc=["']?[^"'\s>]{0,200}\.(tsx?|jsx|mts)\b/i;
const LOADS_SRC = /<script[^>]{0,200}\ssrc=["']?(\.?\/)?src\//i;
const needsBuild = (html, build) => Boolean(build) && (LOADS_TS.test(html) || (LOADS_SRC.test(html) && /\bvite\b/.test(build)));
const get = (fetchFn, url) => fetchFn(url, { headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });

/** The text of a file on the default branch, or null when it is not there. */
async function file(fetchFn, repo, path, max) {
  const res = await get(fetchFn, `https://raw.githubusercontent.com/${repo}/HEAD/${path}`);
  if (res.status === 200) return readSome(res, max);
  await res.body?.cancel();
  if (res.status === 404) return null;
  throw new Error(`answered ${res.status}`);
}

/** The default branch, or null when a visitor cannot read the repository. This is git's own first answer, which has no hourly limit. */
async function branchOf(fetchFn, repo) {
  const res = await get(fetchFn, `https://github.com/${repo}.git/info/refs?service=git-upload-pack`);
  if (res.status !== 200) {
    await res.body?.cancel();
    if (res.status === 401 || res.status === 404) return null;
    throw new Error(`answered ${res.status}`);
  }
  return /symref=HEAD:refs\/heads\/([\w./-]{1,200})/.exec(await readSome(res, 4096))?.[1] ?? 'main';
}

/** A script of package.json, or null. */
function script(text, name) {
  try { const value = JSON.parse(text)?.scripts?.[name]; return typeof value === 'string' ? value : null; } catch { return null; }
}

/** The address a workflow of ours publishes to, or null. */
export function publishedAt(workflow, repo) {
  const line = (workflow ?? '').split('\n').map((l) => l.trim()).find((l) => l.startsWith('slug:'));
  const slug = /^["']?([a-z0-9][a-z0-9-]{0,62})["']?$/.exec(line?.slice('slug:'.length).trim() ?? '')?.[1];
  return slug ? `https://pages.flisk.si/@${repo.split('/')[0].toLowerCase()}/${slug}/` : null;
}

/** Which place fits the repository, and is it on Flisk Pages: { fits, why, folder, branch, page: { url, online } }. */
export async function checkPlace(repo, { fetch: fetchFn = fetch } = {}) {
  try {
    const branch = await branchOf(fetchFn, repo);
    if (!branch) return { check: 'place', state: 'ok', closed: true };
    const [pkg, docker, flisk, workflow, ...indexes] = await Promise.all(['package.json', 'Dockerfile', '.flisk/project.json', PAGES_FILE, ...INDEXES].map((path) => file(fetchFn, repo, path, path === 'package.json' ? 256 * 1024 : 16 * 1024)));
    const server = flisk !== null ? 'It is a Flisk project' : docker !== null ? 'It has a Dockerfile' : script(pkg, 'start') !== null ? 'It has a start script' : null;
    const index = INDEXES.find((_, i) => indexes[i] !== null);
    const url = publishedAt(workflow, repo);
    let page;
    if (url) {
      const res = await get(fetchFn, url);
      await res.body?.cancel();
      page = { url, online: res.status === 200 };
    }
    // A repository that already publishes a page there made its choice.
    const isBuilt = !server && !page && index === 'index.html' && needsBuild(indexes[0], script(pkg, 'build'));
    return {
      check: 'place', state: 'ok', branch, folder: index?.includes('/') ? index.split('/')[0] : '.',
      ...(isBuilt ? { fits: 'ship', why: 'It has to be built first', needsBuild: true } : server ? { fits: 'ship', why: server } : index && { fits: 'pages', why: `It has ${index} and no server` }),
      ...(server && !index && !page && { noPage: true }),
      ...(page && { page }),
    };
  } catch {
    return { check: 'place', state: 'unknown', message: 'GitHub did not answer.' };
  }
}

const COLOR = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|color)\([\w\s.,%/+-]{1,80}\))$/i;
const words = (v, max) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, max) : '');

/** The colours and typefaces of docs/design/tokens.json. Every value is checked, because a stranger wrote it. */
export function readDesign(text) {
  const tokens = JSON.parse(text);
  const list = Array.isArray(tokens?.color?.tokens) ? tokens.color.tokens.slice(0, 600) : [];
  const themes = (Array.isArray(tokens?.color?.themes) ? tokens.color.themes : []).slice(0, 4).map((t) => ({ id: String(t?.id ?? ''), name: words(t?.name, 40) || words(t?.id, 40) })).filter((t) => t.id);
  if (!themes.length) themes.push({ id: '', name: 'Colours' });
  const byName = new Map(list.map((t) => [t?.name, t]));
  const valueIn = (t, id, deep = 0) => {
    const v = typeof t?.value === 'string' ? t.value : t?.value?.[id] ?? t?.value?.[themes[0].id];
    if (typeof v !== 'string') return null;
    const other = /^\{(.+)\}$/.exec(v)?.[1];
    if (other) return deep < 8 ? valueIn(byName.get(other), id, deep + 1) : null;
    return COLOR.test(v.trim()) ? v.trim() : null;
  };
  return {
    name: words(tokens?.name, 60),
    themes: themes.map((t) => ({ name: t.name, colors: list.map((c) => ({ name: words(c?.name, 64), value: valueIn(c, t.id) })).filter((c) => c.name && c.value).slice(0, 24) })).filter((t) => t.colors.length),
    fonts: [...new Set(Object.values(tokens?.type?.families ?? {}).map((f) => words(String(f).split(',')[0], 60)).filter(Boolean))].slice(0, 6),
  };
}

/** Has the repository a design system, and what is in it. */
export async function checkDesign(repo, { fetch: fetchFn = fetch } = {}) {
  try {
    const [text, readme] = await Promise.all([file(fetchFn, repo, DESIGN_FILE, 512 * 1024), file(fetchFn, repo, 'docs/design/README.md', 1024)]);
    if (text === null) return { check: 'design', state: 'ok', found: false };
    const design = { check: 'design', state: 'ok', found: true, rules: readme !== null };
    try { return { ...design, ...readDesign(text) }; } catch { return { ...design, broken: true }; }
  } catch {
    return { check: 'design', state: 'unknown', message: 'GitHub did not answer.' };
  }
}
