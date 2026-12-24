// Editing a project keeps its id, and the same site or repo is never in two projects (flisk-sh/connectors ADR 0151, rules in docs/adr/0010).
import { Database } from 'bun:sqlite';
import { describe, expect, test } from 'bun:test';
import { handle } from '../worker/index.ts';
import { parseLink, readLinks } from '../worker/project-input.js';
import { Account } from '../worker/projects.js';
import { practiceEnv } from './practice-env.js';
import { sessionCookie } from './session.js';

const ORIGIN = 'https://platform.flisk.si';
const NOW = 1_800_000_000_000;

// The real class over bun's SQLite. `before` runs on a new database first, so a table from before this change can be made.
function accounts(before) {
  const all = new Map();
  return {
    idFromName: (n) => n,
    get(name) {
      if (!all.has(name)) {
        let db = new Database(':memory:');
        before?.(db, name);
        const sql = { exec: (q, ...a) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; } };
        all.set(name, new Account({ storage: { sql, deleteAll: async () => { db = new Database(':memory:'); } } }));
      }
      return { fetch: (u, init) => all.get(name).fetch(new Request(u, init)) };
    },
  };
}
const env = (before) => ({ PUBLIC_ORIGIN: ORIGIN, LOGIN_ORIGIN: 'https://login.flisk.si', LOGIN_PUBLIC_KEY: 'AAAA', SESSION_SECRET: 'test-only', ACCOUNTS: accounts(before), ...practiceEnv() });
const as = async (user = { login: 'ana', id: 7 }) => ({ cookie: await sessionCookie(user, NOW), origin: ORIGIN, 'x-flisk-account': String(user.id) });
const call = async (e, method, path, body, user) => {
  const res = await handle(new Request(`${ORIGIN}${path}`, { method, headers: await as(user), body: body === undefined ? undefined : JSON.stringify(body) }), e, { waitUntil() {} }, { now: NOW });
  return { status: res.status, body: await res.json() };
};
const add = async (e, body, user) => call(e, 'POST', '/api/projects', body, user);
const list = async (e, user) => (await call(e, 'GET', '/api/projects', undefined, user)).body.projects;
const patch = (e, id, body, user) => call(e, 'PATCH', `/api/projects/${id}`, body, user);

describe('editing a project', () => {
  test('keeps the id, and changes only what was sent', async () => {
    const e = env();
    const { project } = (await add(e, { site: 'a.com', name: 'Shop' })).body;
    const { status, body } = await patch(e, project.id, { repo: 'github.com/ana/shop', name: '  The   shop ' });
    expect(status).toBe(200);
    expect(body.project).toMatchObject({ id: project.id, name: 'The shop', site: 'a.com', repo: 'ana/shop', links: [], updated: NOW, created: NOW });
    expect(await list(e)).toHaveLength(1);
    expect((await patch(e, project.id, { site: '' })).body.project).toMatchObject({ id: project.id, site: '', repo: 'ana/shop' });
  });
  test('needs a site or a repo, and a name', async () => {
    const e = env();
    const { project } = (await add(e, { site: 'a.com' })).body;
    expect((await patch(e, project.id, { site: '' })).status).toBe(400);
    expect((await patch(e, project.id, { name: ' ' })).status).toBe(400);
    expect((await patch(e, project.id, {})).status).toBe(400);
    expect((await patch(e, project.id, { site: 'localhost' })).status).toBe(400);
    expect((await patch(e, project.id, { repo: 'x' })).status).toBe(400);
    expect((await list(e))[0]).toMatchObject({ site: 'a.com', name: 'a.com' });
  });
  test('a site and a repo are each unique in one list, ignoring case', async () => {
    const e = env();
    const a = (await add(e, { site: 'a.com', repo: 'ana/a' })).body.project;
    const b = (await add(e, { site: 'b.com', repo: 'ana/b' })).body.project;
    expect((await patch(e, b.id, { site: 'A.com' })).status).toBe(409);
    expect((await patch(e, b.id, { repo: 'Ana/A' })).status).toBe(409);
    // Its own values again are fine, and so is a change to something else.
    expect((await patch(e, a.id, { site: 'a.com', name: 'A' })).status).toBe(200);
    expect((await list(e)).map((p) => p.site).sort()).toEqual(['a.com', 'b.com']);
    // Another person may have the same site.
    expect((await add(e, { site: 'a.com' }, { login: 'bob', id: 8 })).status).toBe(201);
  });
  test('an old duplicate can still be renamed', async () => {
    const e = env((db) => {
      db.run('CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL, repo TEXT NOT NULL, created INTEGER NOT NULL)');
      db.run("INSERT INTO projects VALUES ('11111111-1111-1111-1111-111111111111', 'One', 'a.com', 'ana/one', 1), ('22222222-2222-2222-2222-222222222222', 'Two', 'a.com', 'ana/two', 2)");
    });
    expect((await patch(e, '22222222-2222-2222-2222-222222222222', { name: 'Second' })).body.project).toMatchObject({ name: 'Second', site: 'a.com' });
  });
  test('only the owner can edit, and only an existing project', async () => {
    const e = env();
    const { project } = (await add(e, { site: 'a.com' })).body;
    expect((await patch(e, project.id, { name: 'Mine now' }, { login: 'bob', id: 8 })).status).toBe(404);
    expect((await patch(e, crypto.randomUUID(), { name: 'x' })).status).toBe(404);
    expect((await call(e, 'PATCH', '/api/projects/not-an-id', { name: 'x' })).status).toBe(405);
    expect((await list(e))[0].name).toBe('a.com');
    const res = await handle(new Request(`${ORIGIN}/api/projects/${project.id}`, { method: 'PATCH', headers: { ...(await as()), origin: 'https://evil.example' }, body: '{"name":"x"}' }), e, { waitUntil() {} }, { now: NOW });
    expect(res.status).toBe(403);
    expect((await handle(new Request(`${ORIGIN}/api/projects/${project.id}`, { method: 'PATCH', body: '{"name":"x"}', headers: { origin: ORIGIN } }), e, { waitUntil() {} }, { now: NOW })).status).toBe(401);
  });
});

describe('adding what a project is missing', () => {
  test('the other half of a project edits it, and does not make a second', async () => {
    const e = env();
    const first = (await add(e, { site: 'a.com' })).body.project;
    const again = await add(e, { site: 'a.com', repo: 'ana/a' });
    expect(again.status).toBe(200);
    expect(again.body.project).toMatchObject({ id: first.id, site: 'a.com', repo: 'ana/a' });
    const third = await add(e, { repo: 'ANA/a' });
    expect([third.status, third.body.project.id]).toEqual([200, first.id]);
    expect(await list(e)).toHaveLength(1);
    const repoOnly = (await add(e, { repo: 'ana/b' })).body.project;
    expect((await add(e, { site: 'b.com', repo: 'ana/b' })).body.project).toMatchObject({ id: repoOnly.id, site: 'b.com' });
    expect(await list(e)).toHaveLength(2);
  });
  test('another repository for the same website is refused, and says where to go', async () => {
    const e = env();
    await add(e, { site: 'a.com', repo: 'ana/a' });
    const res = await add(e, { site: 'a.com', repo: 'ana/other' });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('a.com');
    await add(e, { site: 'c.com' });
    const two = await add(e, { site: 'c.com', repo: 'ana/a' });
    expect(two.status).toBe(409);
    expect(two.body.error).toContain('edit');
    expect(await list(e)).toHaveLength(2);
  });
});

describe('links', () => {
  const some = [{ kind: 'x', url: 'https://x.com/ana' }, { kind: 'youtube', url: 'youtube.com/@ana?feature=x#top' }];
  test('are kept in order, as https pages without a fragment', async () => {
    const e = env();
    const { project } = (await add(e, { site: 'a.com' })).body;
    const { body } = await patch(e, project.id, { links: some });
    expect(body.project.links).toEqual([{ kind: 'x', url: 'https://x.com/ana' }, { kind: 'youtube', url: 'https://youtube.com/@ana?feature=x' }]);
    expect((await list(e))[0].links).toEqual(body.project.links);
    expect((await patch(e, project.id, { links: [] })).body.project.links).toEqual([]);
  });
  test('are at most 8, of a known kind, and public', () => {
    const link = (i) => ({ kind: 'other', url: `https://a${i}.com/` });
    expect(readLinks(Array.from({ length: 8 }, (_, i) => link(i))).links).toHaveLength(8);
    expect(readLinks(Array.from({ length: 9 }, (_, i) => link(i))).error).toBe('You can keep 8 links.');
    expect(readLinks([{ kind: 'tiktok', url: 'https://a.com/' }]).error).toContain('Pick what each link is');
    expect(readLinks('x').error).toBeTruthy();
    for (const url of ['https://localhost/x', 'https://127.0.0.1/', 'https://a.com:8443/', 'https://u:p@a.com/', 'ftp://a.com', 'javascript:alert(1)', 'printer.local', '', 'a'.repeat(400)]) {
      expect([url.slice(0, 30), readLinks([{ kind: 'other', url }]).error]).toEqual([url.slice(0, 30), 'A link must be a public https page, like https://example.com/page.']);
    }
    expect(parseLink('http://a.com/p')).toBe('https://a.com/p');
    expect(readLinks([...some, { kind: 'x', url: 'x.com/ana' }]).links).toHaveLength(2);
  });
  test('a bad link changes nothing', async () => {
    const e = env();
    const { project } = (await add(e, { site: 'a.com' })).body;
    expect((await patch(e, project.id, { name: 'New', links: [{ kind: 'x', url: 'http://127.0.0.1' }] })).status).toBe(400);
    expect((await list(e))[0]).toMatchObject({ name: 'a.com', links: [] });
  });
});

test('a page on a shared address is named by its last part, and a website by its address', async () => {
  const e = env();
  const name = async (site) => (await add(e, { site })).body.project.name;
  expect(await name('https://pages.flisk.si/@lena/salon-lena/')).toBe('salon-lena');
  expect(await name('example.com/en')).toBe('example.com');
  expect(await name('b.com')).toBe('b.com');
});

describe('a list from before links and edits', () => {
  test('keeps every id, and reads as having no links', async () => {
    const e = env((db) => {
      db.run('CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL, repo TEXT NOT NULL, created INTEGER NOT NULL)');
      db.run("INSERT INTO projects VALUES ('11111111-1111-1111-1111-111111111111', 'Old', 'old.com', '', 5)");
    });
    expect((await list(e))[0]).toEqual({ id: '11111111-1111-1111-1111-111111111111', name: 'Old', site: 'old.com', repo: '', links: [], created: 5, updated: 5 });
    const { body } = await patch(e, '11111111-1111-1111-1111-111111111111', { repo: 'ana/old', links: [{ kind: 'other', url: 'https://old.com/about' }] });
    expect(body.project).toMatchObject({ id: '11111111-1111-1111-1111-111111111111', repo: 'ana/old', updated: NOW });
    expect(await list(e)).toHaveLength(1);
  });
});
