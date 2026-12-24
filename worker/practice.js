// Practice: a session with its own data, that ends by itself (docs/adr/0011, flisk-sh/connectors ADR 0151, lane B2).
// A practice session has no GitHub id. Its data lives in a Durable Object named `practice:<practice id>`, never in a person's own
// `github:<id>` object, and nothing in it is real: no key, no deploy, no public address, no cost.
import { Account } from './projects.js';

export const PRACTICE_ID = /^practice-[0-9a-f]{12}$/;
const HOUR = 3600_000;
const DAY = 24 * HOUR;
export const LIMITS = {
  // Sessions started a day: for each person, and for everything Learn starts together. Kept in PracticeDesk, one for the platform.
  personPerDay: 5,
  learnPerDay: 100,
  // Calls a session may make in all (a project call counts, a look at the status does not). Past it, the session answers 429.
  calls: 600,
  // A person's session lasts 7 days from the last use, at most 30 days from the start. Learn's lasts 24 hours and is never renewed.
  personMs: 7 * DAY,
  maxMs: 30 * DAY,
  learnMs: DAY,
};

const json = (body, status = 200) => Response.json(body, { status });
export const newPracticeId = () => `practice-${[...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;

/** One practice session. The projects are the same as a person's (the Account class), in a table of their own object. */
export class Practice extends Account {
  exists() {
    return this.rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'practice'").length > 0;
  }

  meta() {
    return this.rows('SELECT id, person, created, expires, calls FROM practice')[0];
  }

  async end() {
    await this.storage.deleteAll();
  }

  async fetch(req) {
    const path = new URL(req.url).pathname;
    const now = Number(req.headers.get('x-now')) || Date.now();
    if (path === '/_start') return this.start(await req.json(), now);
    // Nothing is written for an id that was never started: a probe makes no table.
    if (!this.exists()) return json({ error: 'There is no such practice session.', ended: true }, 404);
    const m = this.meta();
    // A session belongs to the person who started it, or to Learn when nobody did. Another person's cookie is not this session.
    if (String(m.person ?? '') !== String(req.headers.get('x-person') ?? '')) return json({ error: 'There is no such practice session.', ended: true }, 404);
    if (now >= m.expires) {
      await this.end();
      return json({ error: 'This practice session has ended.', ended: true }, 410);
    }
    if (path === '/_end') {
      await this.end();
      return json({ ok: true });
    }
    if (path === '/_status') return json(this.status(m));
    if (path === '/_reset') {
      // Empty again, with the clock and the calls started over. The id stays.
      this.rows('DROP TABLE IF EXISTS projects'); // the Account class makes it again when it is next used
      return json(this.status(await this.renew({ ...m, calls: 0 }, now, true)));
    }
    if (m.calls >= LIMITS.calls) return json({ error: `This practice session reached its limit of ${LIMITS.calls} calls. Reset practice to start again.` }, 429);
    const used = await this.renew({ ...m, calls: m.calls + 1 }, now, false);
    // A call that is not about projects (a deploy in Ship's practice target) is counted and renewed here and answered by the Worker.
    if (path === '/_use') return json(this.status(used));
    return super.fetch(req);
  }

  async start({ id, person, by, now }) {
    if (this.exists()) return json({ error: 'This practice session exists.' }, 409);
    this.rows('CREATE TABLE practice (id TEXT PRIMARY KEY, person INTEGER, by TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, calls INTEGER NOT NULL)');
    const expires = now + (by === 'learn' ? LIMITS.learnMs : LIMITS.personMs);
    this.rows('INSERT INTO practice (id, person, by, created, expires, calls) VALUES (?, ?, ?, ?, ?, 0)', id, person ?? null, by, now, expires);
    await this.storage.setAlarm(expires);
    return json({ ...this.status(this.meta()), by }, 201);
  }

  // A person's session is renewed by use, up to 30 days from its start. Learn's is not renewed.
  async renew(m, now, reset) {
    let { expires } = m;
    if (m.person !== null && m.person !== undefined) expires = Math.min(m.created + LIMITS.maxMs, now + LIMITS.personMs);
    // A reset of Learn's session starts nothing again: it stays inside its 24 hours.
    if (reset && (m.person === null || m.person === undefined)) expires = m.expires;
    this.rows('UPDATE practice SET calls = ?, expires = ? WHERE id = ?', m.calls, expires, m.id);
    if (expires !== m.expires) await this.storage.setAlarm(expires);
    return { ...m, expires };
  }

  status(m) {
    return { id: m.id, created: m.created, expires: m.expires, calls: m.calls, callsLeft: Math.max(0, LIMITS.calls - m.calls), projectsMax: 50 };
  }

  // The end time, by alarm. A renewed session sets a later one.
  async alarm() {
    if (!this.exists()) return;
    const { expires } = this.meta();
    if (Date.now() >= expires) await this.end();
    else await this.storage.setAlarm(expires);
  }
}

/** Counts sessions a day, remembers used tokens and which sessions a person started. One for the whole platform. */
export class PracticeDesk {
  constructor(state) {
    this.storage = state.storage;
  }

  rows(query, ...args) {
    return this.storage.sql.exec(query, ...args).toArray();
  }

  async fetch(req) {
    const b = await req.json();
    this.rows('CREATE TABLE IF NOT EXISTS starts (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))');
    this.rows('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, person INTEGER, expires INTEGER NOT NULL)');
    this.rows('CREATE TABLE IF NOT EXISTS tokens (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL)');
    const today = new Date(b.now).toISOString().slice(0, 10);
    this.rows('DELETE FROM starts WHERE day < ?', today);
    this.rows('DELETE FROM sessions WHERE expires <= ?', b.now);
    this.rows('DELETE FROM tokens WHERE exp <= ?', b.now / 1000);
    if (b.op === 'token') return json({ first: this.rows('INSERT INTO tokens (jti, exp) VALUES (?, ?) ON CONFLICT(jti) DO NOTHING RETURNING jti', b.jti, b.exp).length === 1 });
    if (b.op === 'person') return json({ sessions: this.rows('SELECT id FROM sessions WHERE person = ?', b.person).map((r) => r.id) });
    if (b.op === 'forget') {
      this.rows(b.person === undefined ? 'DELETE FROM sessions WHERE id = ?' : 'DELETE FROM sessions WHERE person = ?', b.person ?? b.id);
      return json({ ok: true });
    }
    // op: start. The day's count is taken before the session is made; a failed make gives it back (op: give back).
    const who = b.person ? `person:${b.person}` : 'learn';
    const limit = b.person ? LIMITS.personPerDay : LIMITS.learnPerDay;
    if (b.op === 'give back') {
      this.rows('UPDATE starts SET n = MAX(0, n - 1) WHERE day = ? AND who = ?', today, who);
      this.rows('DELETE FROM sessions WHERE id = ?', b.id);
      return json({ ok: true });
    }
    const used = this.rows('SELECT n FROM starts WHERE day = ? AND who = ?', today, who)[0]?.n ?? 0;
    if (used >= limit) return json({ ok: false, error: b.person ? `You can start ${limit} practice sessions a day. Try again tomorrow, or use the one you have.` : 'Too many practice sessions today.' });
    this.rows('INSERT INTO starts (day, who, n) VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1', today, who);
    // Kept for as long as the longest a session can last, so deleting a person's data finds it.
    this.rows('INSERT INTO sessions (id, person, expires) VALUES (?, ?, ?)', b.id, b.person ?? null, b.now + LIMITS.maxMs);
    return json({ ok: true });
  }
}

// ---- What the Worker does with them ----

const practiceStub = (env, id) => env.PRACTICE.get(env.PRACTICE.idFromName(`practice:${id}`));
const desk = async (env, body) => (await env.PRACTICE_DESK.get(env.PRACTICE_DESK.idFromName('all')).fetch('https://desk/', { method: 'POST', body: JSON.stringify(body) })).json();

/** A session's object, with the time and the person it is for in the headers. `person` is the GitHub id, or null for Learn's. */
export function practiceOf(env, id, person, now) {
  const stub = practiceStub(env, id);
  return { fetch: (url, init = {}) => stub.fetch(url, { ...init, headers: { ...init.headers, 'x-now': String(now), 'x-person': person === null ? '' : String(person) } }) };
}

/** Starts a session: the day's limit first, then the object. Returns { session } or { error, status }. */
export async function startPractice(env, { person, now }) {
  const id = newPracticeId();
  const by = person ? 'person' : 'learn';
  const taken = await desk(env, { op: 'start', person, id, now });
  if (!taken.ok) return { error: taken.error, status: 429 };
  const res = await practiceOf(env, id, person ?? null, now).fetch('https://practice/_start', { method: 'POST', body: JSON.stringify({ id, person: person ?? null, by, now }) });
  if (res.status !== 201) {
    await desk(env, { op: 'give back', person, id, now });
    return { error: 'Practice could not start. Try again.', status: 502 };
  }
  return { session: await res.json() };
}

/** Ends every session a person started: when they delete their data. */
export async function endPracticeOf(env, person, now) {
  const { sessions } = await desk(env, { op: 'person', person, now });
  for (const id of sessions) {
    const res = await practiceOf(env, id, person, now).fetch('https://practice/_end', { method: 'POST' });
    if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`a practice session answered ${res.status}`);
  }
  await desk(env, { op: 'forget', person, now });
}

export const forgetPractice = (env, id, now) => desk(env, { op: 'forget', id, now });
export const firstUse = async (env, { jti, exp }, now) => (await desk(env, { op: 'token', jti, exp, now })).first;

// ---- The cookie of a person who is in practice ----
// It says which session, for which person. It is checked against the session itself, so it only ever points; it grants nothing.

const enc = new TextEncoder();
const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
const secure = (env) => env.PUBLIC_ORIGIN.startsWith('https://');
export const cookieName = (env) => `${secure(env) ? '__Host-' : ''}platform_practice`;
const macKey = (env) => crypto.subtle.importKey('raw', enc.encode(`platform-practice|${env.SESSION_SECRET}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function practiceCookie(env, { id, person }, now) {
  const body = b64u(enc.encode(JSON.stringify({ id, person, exp: now + LIMITS.maxMs })));
  const mac = b64u(await crypto.subtle.sign('HMAC', await macKey(env), enc.encode(body)));
  return `${cookieName(env)}=${body}.${mac}; Path=/; HttpOnly; ${secure(env) ? 'Secure; ' : ''}SameSite=Lax; Max-Age=${LIMITS.maxMs / 1000}`;
}
export const clearPracticeCookie = (env) => `${cookieName(env)}=; Path=/; HttpOnly; ${secure(env) ? 'Secure; ' : ''}SameSite=Lax; Max-Age=0`;

/** The session id in the request's cookie, when it is ours, for this person and not past its time. Otherwise null. */
export async function practiceIdOf(req, env, user, now) {
  if (!env.SESSION_SECRET) return null;
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(env)}=`))?.slice(cookieName(env).length + 1);
  const [body, mac] = String(raw || '').split('.');
  if (!body || !mac) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await macKey(env), Buffer.from(mac, 'base64url'), enc.encode(body)))) return null;
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
    return PRACTICE_ID.test(claims.id) && claims.person === user.id && claims.exp > now ? claims.id : null;
  } catch {
    return null;
  }
}
