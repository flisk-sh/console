// One call to another Flisk service for the signed-in person (docs/adr/0006 and 0017, flisk-sh/connectors ADR 0132).
// Each call carries a token for one person and one action, good for 60 seconds. What the platform may do is a list in the service
// itself (service-callers). flisk-sh/secrets makes and replaces the key; without one, nothing is sent.
import { newestKey, signServiceJwt } from './service-jwt.js';

export class ServiceError extends Error {
  constructor(status, message, needs) {
    super(message);
    this.status = status;
    this.needs = needs;
  }
}

/** `name` is how a person knows the service, `closed` what they read while there is no key. `routes`: { action: [method, path with {id}] }.
 *  @typedef {{ binding: string, origin: string, name: string, closed: string, refused: string, routes: Record<string, string[]> }} Service */

/** @param {Service} service */
export const canCall = (service, env) => Boolean(env[service.binding] && newestKey(env));

// `who` is the signed-in person: { login, id }. The service compares the id, because a GitHub name can pass to someone else.
// `practice` is a practice session id: the token is then a practice token for that session, with no GitHub id (connectors ADR 0151).
/** @param {Service} service @param {{ login: string, id: number }} who @param {number} [now] @param {string | null} [practice] */
export function serviceCaller(service, env, who, now = Date.now(), practice = null) {
  /** @param {string} action @param {{ id?: string, query?: Record<string, string>, body?: unknown }} [args] @returns {Promise<any>} */
  return async (action, { id = '', query, body } = {}) => {
    const key = newestKey(env);
    if (!key || !env[service.binding]) throw new ServiceError(503, service.closed);
    const [method, path] = service.routes[action];
    const jwt = await signServiceJwt({ iss: 'platform', kid: key.kid, aud: service.origin, ...(practice ? { login: practice, mode: 'practice' } : { login: who.login, githubId: who.id }), action, why: 'person' }, key.privateKey, now / 1000);
    let res;
    try {
      res = await env[service.binding].fetch(new Request(service.origin + path.replace('{id}', encodeURIComponent(id)) + (query ? `?${new URLSearchParams(query)}` : ''), {
        method,
        headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json', 'user-agent': 'flisk-platform' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      }));
    } catch {
      throw new ServiceError(502, `${service.name} did not answer. Try again.`);
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    // 401 is about our key, not about the person, so it must not look like "sign in again".
    if (res.status === 401) console.error(JSON.stringify({ service_refused: service.name, action }));
    const why = data.error;
    if (res.status === 401 || res.status >= 500) throw new ServiceError(502, res.status === 401 ? service.refused : why || `${service.name} did not answer. Try again.`);
    throw new ServiceError(res.status, why || `${service.name} answered ${res.status}.`, data.needs);
  };
}
