// Calls to this site's own API. An error always carries words a person can read.
// Every call says which account this page was opened with, so an old tab cannot act for an account that was switched to later.
let account = null;
let login = null;
export const SWITCHED = 'flisk:switched';
async function call(path, init = {}) {
  let res;
  try {
    res = await fetch(path, account ? { ...init, headers: { ...init.headers, 'x-flisk-account': String(account) } } : init);
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (body.needs === 'reload') dispatchEvent(new CustomEvent(SWITCHED, { detail: body.error }));
  if (!res.ok) throw Object.assign(new Error(body.error || `The server answered ${res.status}.`), { status: res.status, needs: body.needs });
  return body;
}
export const getMe = () => call('/api/me').then((me) => { account = me.id; login = me.login; return me; });
export const listProjects = () => call('/api/projects').then((b) => b.projects);
export const addProject = (p) => call('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) }).then((b) => b.project);
export const removeProject = (id) => call(`/api/projects/${id}`, { method: 'DELETE' });
export const signOut = () => call('/auth/logout', { method: 'POST' });
export const deleteMyData = () => call('/api/me', { method: 'DELETE' });
const post = (path, body) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
export const shipApp = (repo) => call(`/api/ship?${new URLSearchParams({ repo })}`);
export const shipDeployment = (id) => call(`/api/ship/deployments/${id}`);
export const shipDeploy = (repo) => post('/api/ship/deploy', { repo });
export const shipStop = (repo) => post('/api/ship/stop', { repo });
/** A repository in Ship, with the account used here, so Ship can ask when it is signed in as another one (flisk-sh/connectors ADR 0133). */
export const shipPage = (repo, as = login) => `https://ship.flisk.si/?repo=${encodeURIComponent(repo)}${as ? `#account=${as}` : ''}`;
// To the start page: the page a person is on may be a project of the account they leave.
export const switchUrl = '/auth/start?switch=1&next=%2F';
export const signInUrl = (next = location.pathname + location.search) => `/auth/start?next=${encodeURIComponent(next)}`;

/** Splits a stream of JSON lines. Returns the objects so far and the unfinished rest. */
export function takeLines(buffer) {
  const parts = buffer.split('\n');
  const rest = parts.pop();
  return { items: parts.filter(Boolean).map((l) => JSON.parse(l)), rest };
}

/** The live check. onResult gets each check as it arrives. */
export async function runCheck({ site, repo }, onResult, signal) {
  const q = new URLSearchParams({ ...(site && { site }), ...(repo && { repo }) });
  const res = await fetch(`/api/check?${q}`, { signal });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The check answered ${res.status}.`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const { items, rest } = takeLines(buffer + value);
    buffer = rest;
    items.forEach(onResult);
  }
}
