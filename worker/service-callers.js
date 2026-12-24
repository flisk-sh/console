// Which Flisk services may call the platform for a person with a signed token, and for what (docs/adr/0010, flisk-sh/connectors
// ADRs 0129, 0132 and 0151). A change here changes who can read a person's projects: keep each list to what the caller uses.
// The public keys are Worker secrets that flisk-sh/secrets sets (FS1_PUB_<CALLER>_<time>). A caller without one is refused.
import { callersWithKeys, ServiceJwtError, serviceJwtOf, verifyServiceJwt } from './service-jwt.js';

export const CALLERS = {
  // Ship and Analytics show "Pick one of your Flisk projects" next to their own field. They list, and add only when the person
  // pressed "Save to my projects". Neither can edit or delete: only the person's own page here can.
  ship: { actions: ['project_list', 'project_add'], why: ['person'] },
  analytics: { actions: ['project_list', 'project_add'], why: ['person'] },
};

const ROUTES = [
  ['GET', '/service/projects', 'project_list'],
  ['POST', '/service/projects', 'project_add'],
];
export const SERVICE_PATH = '/service/projects';
// The action a route runs, or null: every other route has none, so no service token opens it.
export const actionOf = (method, path) => ROUTES.find(([m, p]) => m === method && p === path)?.[2] ?? null;

// null when the request carries no service token. Else { login, githubId, action }, or { refused: reason }. A token that does not
// name the GitHub id is refused: a login can pass to someone else (ADR 0136).
export async function serviceCall(env, request, now) {
  const path = new URL(request.url).pathname;
  try {
    const token = serviceJwtOf(request);
    if (!token) return null;
    const got = await verifyServiceJwt(token, { callers: callersWithKeys(CALLERS, env), aud: env.PUBLIC_ORIGIN, action: actionOf(request.method, path), now: Math.floor(now / 1000) });
    if (!got.githubId) return { refused: 'sub_id' };
    console.log(JSON.stringify({ service: got.iss, action: got.action, why: got.why, jti: got.jti }));
    return { login: got.login, githubId: got.githubId, action: got.action };
  } catch (err) {
    if (err instanceof ServiceJwtError) return { refused: err.reason };
    throw err;
  }
}
