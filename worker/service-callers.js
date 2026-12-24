// Which Flisk services may call the platform for a person with a signed token, and for what (docs/adr/0010, flisk-sh/connectors
// ADRs 0129, 0132 and 0151). A change here changes who can read a person's projects: keep each list to what the caller uses.
// The public keys are Worker secrets that flisk-sh/secrets sets (FS1_PUB_<CALLER>_<time>). A caller without one is refused.
import { callersWithKeys, ServiceJwtError, serviceJwtOf, verifyServiceJwt } from './service-jwt.js';

export const CALLERS = {
  // Ship and Analytics show "Pick one of your Flisk projects" next to their own field. They list, and add only when the person
  // pressed "Save to my projects". Neither can edit or delete: only the person's own page here can.
  ship: { actions: ['project_list', 'project_add'], why: ['person'] },
  analytics: { actions: ['project_list', 'project_add'], why: ['person'] },
  // Learn runs the course as a test, with no person (ADR 0151, lane B). It starts a practice session with `practice_start`, signed
  // as the login flisk-learn, and then acts inside that session with practice tokens only: the actions in `practice` below. An
  // ordinary token of Learn is refused for those (PRACTICE_ONLY). Learn can never reach a person's own projects.
  learn: { actions: ['practice_start', 'practice_end', 'project_list', 'project_add'], why: ['person'], practice: ['practice_end', 'project_list', 'project_add'] },
};
export const PRACTICE_ONLY = { learn: ['practice_end', 'project_list', 'project_add'] };
export const LEARN_LOGIN = 'flisk-learn';

const ROUTES = [
  ['GET', '/service/projects', 'project_list'],
  ['POST', '/service/projects', 'project_add'],
  ['POST', '/service/practice', 'practice_start'],
  ['DELETE', '/service/practice', 'practice_end'],
];
export const SERVICE_PATH = '/service/projects';
export const PRACTICE_PATH = '/service/practice';
// The action a route runs, or null: every other route has none, so no service token opens it.
export const actionOf = (method, path) => ROUTES.find(([m, p]) => m === method && p === path)?.[2] ?? null;

// null when the request carries no service token. Else { login, githubId, action }, or { practice, action } for a practice token, or
// { refused: reason }. A token that does not name the GitHub id is refused: a login can pass to someone else (ADR 0136).
export async function serviceCall(env, request, now) {
  const path = new URL(request.url).pathname;
  try {
    const token = serviceJwtOf(request);
    if (!token) return null;
    const got = await verifyServiceJwt(token, { callers: callersWithKeys(CALLERS, env), aud: env.PUBLIC_ORIGIN, action: actionOf(request.method, path), now: Math.floor(now / 1000) });
    if (PRACTICE_ONLY[got.iss]?.includes(got.action) && got.mode !== 'practice') return { refused: 'practice' };
    console.log(JSON.stringify({ service: got.iss, action: got.action, why: got.why, jti: got.jti, ...(got.mode ? { mode: got.mode } : {}) }));
    if (got.mode === 'practice') return { practice: got.login, action: got.action, jti: got.jti, exp: got.exp };
    // Starting a session has no person: it is Learn's own login, and it names no GitHub id.
    if (got.action === 'practice_start') return got.login === LEARN_LOGIN && !got.githubId ? { action: got.action, jti: got.jti, exp: got.exp } : { refused: 'login' };
    if (!got.githubId) return { refused: 'sub_id' };
    return { login: got.login, githubId: got.githubId, action: got.action };
  } catch (err) {
    if (err instanceof ServiceJwtError) return { refused: err.reason };
    throw err;
  }
}
