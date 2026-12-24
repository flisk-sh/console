// One Durable Object per person, found by their GitHub id. It holds their projects in SQLite and nothing else
// (docs/adr/0002-sign-in-and-projects.md, docs/adr/0010-edit-and-share-projects.md). Only this Worker can reach it, and only after
// it has checked a session or a service token. Everything it is given has been checked by project-input.js.
export const MAX_PROJECTS = 50;

const json = (body, status = 200) => Response.json(body, { status });
const same = (a, b) => a !== '' && a.toLowerCase() === b.toLowerCase();

// links, updated and tag are later additions: rows from before have none, which reads as no links, "never edited" and no tag.
// tag: when the platform last saw the Flisk Analytics tag in the page of `site` (docs/adr/0015). Left out when it never did.
const shape = ({ links, updated, tag, ...p }) => ({ ...p, links: JSON.parse(links || '[]'), updated: updated || p.created, ...(tag && { tag }) });

export class Account {
  constructor(state) {
    this.storage = state.storage;
  }

  rows(query, ...args) {
    return this.storage.sql.exec(query, ...args).toArray();
  }

  list() {
    return this.rows('SELECT * FROM projects ORDER BY created DESC, id').map(shape);
  }

  async fetch(req) {
    // Not in the constructor: deleting everything also drops the table, and the same object may be used again.
    this.rows('CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL, repo TEXT NOT NULL, created INTEGER NOT NULL)');
    // Added later, one column at a time, so a table from before keeps working and nothing is copied.
    const have = this.rows("SELECT name FROM pragma_table_info('projects')").map((c) => c.name);
    if (!have.includes('links')) this.rows("ALTER TABLE projects ADD COLUMN links TEXT NOT NULL DEFAULT '[]'");
    if (!have.includes('updated')) this.rows('ALTER TABLE projects ADD COLUMN updated INTEGER NOT NULL DEFAULT 0');
    if (!have.includes('tag')) this.rows('ALTER TABLE projects ADD COLUMN tag INTEGER NOT NULL DEFAULT 0');

    const id = new URL(req.url).pathname.slice(1);
    if (req.method === 'GET') return json({ projects: this.list() });
    if (req.method === 'DELETE') {
      if (id) this.rows('DELETE FROM projects WHERE id = ?', id);
      else await this.storage.deleteAll();
      return json({ ok: true });
    }
    const body = await req.json();
    if (req.method === 'PUT') return this.sawTag(id, body);
    return req.method === 'PATCH' ? this.edit(id, body.change, body.now) : this.add(body.project, body.by);
  }

  // What the Worker saw in the page of `site`. Not an edit, so `updated` stays. A site that was changed meanwhile was not looked at.
  sawTag(id, { site, tag }) {
    this.rows('UPDATE projects SET tag = ? WHERE id = ? AND site = ?', tag, id, site);
    const project = this.list().find((x) => x.id === id);
    return project ? json({ project }) : json({ error: 'Not found.' }, 404);
  }

  // Adding what the person already has changes nothing in a second project. A project that has the site but not the repo (or the other
  // way round) gets the missing half, when the person adds it. A service never edits: by === 'service' only finds or adds.
  add(p, by) {
    const all = this.list();
    const bySite = all.find((x) => same(x.site, p.site));
    const byRepo = all.find((x) => same(x.repo, p.repo));
    const found = bySite ?? byRepo;
    if (found) {
      if (by === 'service') return json({ project: found });
      if (bySite && byRepo && bySite.id !== byRepo.id) return json({ error: `You already have this website in ${bySite.name} and this repository in ${byRepo.name}. Open one of them and edit it.` }, 409);
      const missing = { site: found.site || p.site, repo: found.repo || p.repo };
      // The same website with another repository, or the same repository with another website, is a different thing.
      if ((p.site && found.site && !same(found.site, p.site)) || (p.repo && found.repo && !same(found.repo, p.repo))) {
        return json({ error: `You already have ${found.name}, with ${bySite ? 'this website' : 'this repository'}. Open it and edit it.` }, 409);
      }
      if (missing.site === found.site && missing.repo === found.repo) return json({ project: found });
      return this.edit(found.id, missing, p.created);
    }
    if (all.length >= MAX_PROJECTS) return json({ error: `You can keep ${MAX_PROJECTS} projects. Remove one first.` }, 409);
    this.rows('INSERT INTO projects (id, name, site, repo, links, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)', p.id, p.name, p.site, p.repo, JSON.stringify(p.links ?? []), p.created, p.created);
    return json({ project: { ...p, links: p.links ?? [], updated: p.created } }, 201);
  }

  // The id never changes. A site or a repo that another project of this person has is refused, but only when it is the one being changed.
  edit(id, change, now) {
    const all = this.list();
    const old = all.find((x) => x.id === id);
    if (!old) return json({ error: 'Not found.' }, 404);
    const next = { ...old, ...change };
    if (next.site !== old.site) delete next.tag; // it was seen in another page
    if (!next.site && !next.repo) return json({ error: 'A project needs a website or a repository.' }, 400);
    for (const [field, word] of [['site', 'website'], ['repo', 'repository']]) {
      if (change[field] === undefined || !next[field] || same(old[field], next[field])) continue;
      const other = all.find((x) => x.id !== id && same(x[field], next[field]));
      if (other) return json({ error: `${other.name} already uses this ${word}.` }, 409);
    }
    this.rows('UPDATE projects SET name = ?, site = ?, repo = ?, links = ?, updated = ?, tag = ? WHERE id = ?', next.name, next.site, next.repo, JSON.stringify(next.links), now, next.tag ?? 0, id);
    return json({ project: { ...next, updated: now } });
  }
}
