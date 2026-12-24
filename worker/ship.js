// The platform's calls to ship.flisk.si for the signed-in person (docs/adr/0006, flisk-sh/connectors ADR 0132).
// Each call carries a token for one person and one action, good for 60 seconds. What the platform may do is a list in
// flisk-sh/ship (src/service-callers.js). flisk-sh/secrets makes and replaces the key; without one, nothing is sent.
import { newestKey, signServiceJwt } from './service-jwt.js';

const SHIP = 'https://ship.flisk.si';
const ID = /^[0-9a-f]{16}$/;
const ROUTES = {
  project_list: ['GET', '/api/projects'],
  project_create: ['POST', '/api/projects'],
  project_deploy: ['POST', '/api/projects/{id}/deploy'],
  project_stop: ['POST', '/api/projects/{id}/stop'],
  deployment_read: ['GET', '/api/deployments/{id}'],
};
export class ShipError extends Error {
  constructor(status, message, needs) {
    super(message);
    this.status = status;
    this.needs = needs;
  }
}

// Ship writes an address as https://name.app.flisk.si. The platform keeps the host only, as it does for every website.
const hostOf = (address) => (address ? String(address).replace(/^https?:\/\//, '').split('/')[0] : null);

export const canCallShip = (env) => Boolean(env.SHIP && newestKey(env));

// `who` is the signed-in person: { login, id }. Ship compares the id, because a GitHub name can pass to someone else.
/** @param {{ login: string, id: number }} who @param {number} [now] @param {string | null} [practice] */
// `practice` is a practice session id: the token is then a practice token for that session, with no GitHub id (connectors ADR 0151).
export function shipClient(env, who, now = Date.now(), practice = null) {
  const call = async (action, { id = '', body } = {}) => {
    const key = newestKey(env);
    if (!key || !env.SHIP) throw new ShipError(503, 'Deploying from here is not set up yet. Open Ship to deploy.');
    const [method, path] = ROUTES[action];
    const jwt = await signServiceJwt({ iss: 'platform', kid: key.kid, aud: SHIP, ...(practice ? { login: practice, mode: 'practice' } : { login: who.login, githubId: who.id }), action, why: 'person' }, key.privateKey, now / 1000);
    let res;
    try {
      res = await env.SHIP.fetch(new Request(SHIP + path.replace('{id}', id), {
        method,
        headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json', 'user-agent': 'flisk-platform' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      }));
    } catch {
      throw new ShipError(502, 'Ship did not answer. Try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    // 401 is about our key, not about the person, so it must not look like "sign in again".
    if (res.status === 401) console.error(JSON.stringify({ ship_refused: action }));
    if (res.status === 401 || res.status >= 500) throw new ShipError(502, res.status === 401 ? 'Ship did not accept the platform. Open Ship to deploy.' : data.error || 'Ship did not answer. Try again.');
    throw new ShipError(res.status, data.error || `Ship answered ${res.status}.`, data.needs);
  };

  const list = () => call('project_list');
  // The person's project for a repository. Ship can have two, one for each place it runs; the one on a Fleet computer is preferred.
  const find = async (repo) => {
    const { projects = [], stopAfterMinutes } = await list();
    const mine = projects.filter((p) => p.repo.toLowerCase() === repo.toLowerCase());
    const p = mine.find((x) => x.target === 'fleet') ?? mine[0];
    return p ? { id: p.id, target: p.target, deployId: p.deployId, status: p.status, sleeping: p.sleeping, isStatic: Boolean(p.static), domain: hostOf(p.shortDomain || p.domain), address: hostOf(p.domain), stopAfterMinutes } : null;
  };
  const deployment = async (id) => {
    if (!ID.test(id)) throw new ShipError(404, 'Not found.');
    const d = await call('deployment_read', { id });
    return { id: d.id, status: d.status, step: d.step, reason: d.reason, domain: hostOf(d.shortDomain || d.domain) };
  };
  return {
    find,
    deployment,
    async deploy(repo) {
      const id = (await find(repo))?.id ?? (await call('project_create', { body: { repo } })).id;
      return { deployId: (await call('project_deploy', { id })).id };
    },
    async stop(repo) {
      const app = await find(repo);
      if (!app) throw new ShipError(404, 'Ship has no app for this repository.');
      await call('project_stop', { id: app.id });
      return { stopped: true };
    },
  };
}
