// What the screens "AI and keys", "Visitors" and "Computers" ask the services for (docs/adr/0017). `read` looks; `create` and
// `remove` act, so index.ts asks for a fresh sign-in first. Each passes on only what its screen shows.
import { analyticsDomain, parseSite, tagCounts } from './hosts.js';
import { ServiceError, serviceCaller } from './service-call.js';

/** @typedef {{ id: string, body: any, site: string | null }} Asked */
/** @typedef {{ read(asked: Asked): Promise<unknown>, create?(asked: Asked): Promise<unknown>, remove?(asked: Asked): Promise<unknown> }} Acts */

const words = (binding, name) => ({ binding, name, closed: `${name} is not connected to the platform yet. Open it to go on.`, refused: `${name} did not accept the platform. Open it to go on.` });
const INFERENCE = {
  ...words('INFERENCE', 'Flisk Inference'), origin: 'https://inference.flisk.si',
  routes: { usage_read: ['GET', '/api/usage'], key_list: ['GET', '/api/keys'], key_create: ['POST', '/api/keys'], key_revoke: ['DELETE', '/api/keys/{id}'] },
};
const ANALYTICS = { ...words('ANALYTICS', 'Flisk Analytics'), origin: 'https://analytics.flisk.si', routes: { site_stats: ['GET', '/api/stats'], list_sites: ['GET', '/api/sites'] } };
const FLEET = {
  ...words('FLEET', 'Fleet'), origin: 'https://fleet.flisk.si',
  routes: { pod_list: ['GET', '/v1/pods'], connections: ['GET', '/v1/connections'], pod_stop: ['DELETE', '/v1/pods/{id}'] },
};
const notFound = () => new ServiceError(404, 'Not found.');

/** @returns {Acts} */
export function keys(env, who, now) {
  const call = serviceCaller(INFERENCE, env, who, now);
  return {
    async read() {
      // The numbers are extra: without them the keys can still be managed.
      const [list, usage] = await Promise.all([call('key_list'), call('usage_read').catch(() => null)]);
      return {
        keys: list.map(({ id, name, prefix, last4, created, lastUsed }) => ({ id, name, prefix, last4, created, lastUsed })),
        usage: usage && { requests: usage.totals.requests, daily: usage.daily.map(({ date, requests }) => ({ date, requests })) },
      };
    },
    async create({ body }) {
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 40) throw new ServiceError(400, 'Give the key a name of at most 40 characters.');
      const made = await call('key_create', { body: { name } });
      return { id: made.id, name: made.name, key: made.key };
    },
    async remove({ id }) {
      if (!/^[0-9a-f]{1,40}$/.test(id)) throw notFound();
      await call('key_revoke', { id });
      return { removed: true };
    },
  };
}

/** @returns {Acts} */
export function visitors(env, who, now) {
  const call = serviceCaller(ANALYTICS, env, who, now);
  return {
    async read({ site }) {
      const typed = site ? parseSite(site) : null;
      if (!typed) throw new ServiceError(400, 'That does not look like a public website address.');
      const domain = analyticsDomain(typed.site);
      const top = (rows) => (rows ?? []).slice(0, 5).map(({ k, v }) => ({ name: k, visitors: v }));
      const stats = async (of) => {
        const s = await call('site_stats', { query: { site: of, range: '7d', parts: 'pages,channels' } });
        return { domain: of, stats: { visitors: s.current.visitors, before: s.previous?.visitors ?? null, series: s.series.map(({ t, v }) => ({ day: String(t).slice(0, 10), visitors: v })), pages: top(s.panels?.pages), channels: top(s.panels?.channels) } };
      };
      try {
        return await stats(domain);
      } catch (e) {
        // Not added in Analytics yet, or added by someone else. Analytics does not say which.
        if (!(e instanceof ServiceError) || e.status !== 404) throw e;
      }
      // The person may have added the domain above this one, which counts its subdomains too.
      const { sites = [] } = await call('list_sites');
      const above = sites.find((s) => s.domain !== domain && tagCounts(s.domain, domain));
      return above ? stats(above.domain) : { domain, stats: null };
    },
  };
}

/** @returns {Acts} */
export function computers(env, who, now) {
  const call = serviceCaller(FLEET, env, who, now);
  return {
    async read() {
      const [{ pods = [] }, connected] = await Promise.all([call('pod_list'), call('connections').catch(() => null)]);
      // One that is stopped or gone is history, which Fleet keeps.
      return {
        computers: pods.filter((p) => p.status === 'running' || p.status === 'likely-stopped').map(({ id, provider, cpu, ram, pricePerHour, started, status }) => ({ id, provider, cpu, ram, pricePerHour: pricePerHour ?? null, started, isUnsure: status === 'likely-stopped' })),
        // null: Fleet did not say.
        hasProvider: connected ? Object.keys(connected.connections ?? {}).length > 0 : null,
      };
    },
    async remove({ id }) {
      if (!/^[\w.:~=+-]{1,200}$/.test(id) || /^\.+$/.test(id)) throw notFound();
      await call('pod_stop', { id });
      return { stopped: true };
    },
  };
}
