// How the platform answers account.flisk.si when a person downloads or deletes their data (flisk-sh/connectors ADR 0136).
// The rules of the two calls are in person-data.js, which is shared. This file says what the platform keeps: the projects.
import { CALLERS, personData } from './person-data.js';
import { CALLERS as SERVICE_CALLERS } from './service-callers.js';
import { endPracticeOf } from './practice.js';
import * as jwt from './service-jwt.js';

const HOUR = 3600_000;
const BACKUP_DAYS = 30;

/** Counts deletions and remembers used tokens. One for the whole platform. It forgets everything an hour after the last deletion. */
export class Deletions {
  constructor(state) {
    this.storage = state.storage;
  }

  async fetch(req) {
    const { jti, exp, person, now } = await req.json();
    const rows = (query, ...args) => this.storage.sql.exec(query, ...args).toArray();
    rows('CREATE TABLE IF NOT EXISTS tokens (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL)');
    rows('CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, at INTEGER NOT NULL)');
    if (jti) {
      rows('DELETE FROM tokens WHERE exp <= ?', now / 1000);
      return Response.json({ first: rows('INSERT INTO tokens (jti, exp) VALUES (?, ?) ON CONFLICT(jti) DO NOTHING RETURNING jti', jti, exp).length === 1 });
    }
    rows('DELETE FROM people WHERE at <= ?', now - HOUR);
    if (person) {
      rows('INSERT INTO people (id, at) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET at = excluded.at', person, now);
      await this.storage.setAlarm(now + HOUR);
    }
    return Response.json({ count: rows('SELECT COUNT(*) AS n FROM people')[0].n });
  }

  async alarm() {
    await this.storage.deleteAll();
  }
}

/** The answer to /person-data and /fs1/check, or null for every other path. */
export async function personRoutes(req, env, now) {
  const origin = env.PUBLIC_ORIGIN;
  // flisk-sh/secrets tests a new key of account, ship or analytics here, before the caller gets it.
  if (req.method === 'GET' && new URL(req.url).pathname === '/fs1/check') {
    const callers = jwt.callersWithKeys(Object.fromEntries(Object.keys({ ...CALLERS, ...SERVICE_CALLERS }).map((iss) => [iss, { actions: ['check'], why: ['cleanup'] }])), env);
    const good = await (async () => jwt.verifyServiceJwt(jwt.serviceJwtOf(req), { callers, aud: origin, action: 'check', now: now / 1000 }))().then(() => true, () => false);
    return new Response(null, { status: good ? 204 : 401, headers: { 'cache-control': 'no-store' } });
  }
  const ask = async (body) => (await env.DELETIONS.get(env.DELETIONS.idFromName('all')).fetch('https://deletions/', { method: 'POST', body: JSON.stringify({ ...body, now }) })).json();
  const store = ({ githubId }) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`github:${githubId}`));
  return personData(req, {
    jwt, env, service: 'platform', origin, now,
    async read(person) {
      const { projects } = await (await store(person).fetch('https://account/')).json();
      return { projects: projects.map((p) => ({ name: p.name, site: p.site, repo: p.repo, links: p.links, created: new Date(p.created).toISOString(), ...(p.tag && { analyticsTagSeen: new Date(p.tag).toISOString() }) })) };
    },
    async remove(person) {
      const res = await store(person).fetch('https://account/', { method: 'DELETE' });
      if (!res.ok) throw new Error(`the store answered ${res.status}`);
      // Practice sessions this person started go too. They are not in a download: nothing in them is theirs (ADR 0151).
      await endPracticeOf(env, person.githubId, now);
      return { status: 'completed', stays: [{ what: "Copies in our provider's backups", why: 'They cannot be deleted one by one. They expire by themselves.', until: new Date(now + BACKUP_DAYS * 24 * HOUR).toISOString().slice(0, 10) }] };
    },
    firstUse: async ({ jti, exp }) => (await ask({ jti, exp })).first,
    countDelete: async ({ githubId }) => (await ask({ person: githubId })).count,
    recent: async () => (await ask({})).count,
  });
}
