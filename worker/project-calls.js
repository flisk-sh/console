// The two calls a service may make for a person: list their projects, and add one they pressed "Save to my projects" for
// (flisk-sh/connectors ADR 0151). There is no call to edit or delete.
import { practiceOf } from './practice.js';
import { readNew } from './project-input.js';
import { actionOf, serviceCall, SERVICE_PATH } from './service-callers.js';

const answer = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
// Only what a service needs to fill its own field.
const record = ({ id, name, site, repo, links }) => ({ id, name, site, repo, links });

/** The answer to /service/projects, or null for every other path. */
export async function projectCalls(req, env, now) {
  if (new URL(req.url).pathname !== SERVICE_PATH) return null;
  if (!actionOf(req.method, SERVICE_PATH)) return answer({ error: 'Use GET or POST.' }, 405);
  const who = await serviceCall(env, req, now);
  // A browser or a stranger sees nothing about what is here.
  if (!who || who.refused) return answer({ error: 'This token is not accepted here.' }, 401);
  // A practice token reaches the practice session it names and nothing else: never a person's own object (ADR 0151).
  const account = who.practice ? practiceOf(env, who.practice, null, now) : env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`github:${who.githubId}`));
  if (who.action === 'project_list') {
    const res = await account.fetch('https://account/');
    // A session that is unknown or ended looks like any refused token.
    if (who.practice && !res.ok) return answer({ error: 'This token is not accepted here.' }, 401);
    return answer({ projects: (await res.json()).projects.map(record) });
  }
  if (Number(req.headers.get('content-length') || 0) > 2048) return answer({ error: 'Too large.' }, 413);
  const body = await req.json().catch(() => null);
  // A service adds a site or a repository and nothing more: the name is made here.
  const made = readNew({ site: body?.site, repo: body?.repo }, now);
  if (made.error) return answer({ error: made.error }, 400);
  const res = await account.fetch('https://account/', { method: 'POST', body: JSON.stringify({ project: made.project, by: 'service' }) });
  const data = await res.json();
  if (who.practice && (res.status === 404 || res.status === 410)) return answer({ error: 'This token is not accepted here.' }, 401);
  return answer(res.ok ? { project: record(data.project), added: res.status === 201 } : data, res.status);
}
