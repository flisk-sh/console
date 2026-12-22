// One Durable Object per person, found by their GitHub id. It holds their projects in SQLite and nothing else
// (docs/adr/0002-sign-in-and-projects.md). Only this Worker can reach it, and only after it has checked the session.
export const MAX_PROJECTS = 50;

export class Account {
  constructor(state) {
    this.storage = state.storage;
  }

  rows(query, ...args) {
    return this.storage.sql.exec(query, ...args).toArray();
  }

  async fetch(req) {
    // Not in the constructor: deleting everything also drops the table, and the same object may be used again.
    this.rows('CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL, repo TEXT NOT NULL, created INTEGER NOT NULL)');
    const id = new URL(req.url).pathname.slice(1);
    if (req.method === 'GET') return Response.json({ projects: this.rows('SELECT * FROM projects ORDER BY created DESC, id') });
    if (req.method === 'DELETE') {
      if (id) this.rows('DELETE FROM projects WHERE id = ?', id);
      else await this.storage.deleteAll();
      return Response.json({ ok: true });
    }
    const p = await req.json();
    const same = this.rows('SELECT * FROM projects WHERE site = ? AND repo = ?', p.site, p.repo)[0];
    if (same) return Response.json({ project: same });
    if (this.rows('SELECT COUNT(*) AS n FROM projects')[0].n >= MAX_PROJECTS) return Response.json({ error: `You can keep ${MAX_PROJECTS} projects. Remove one first.` }, { status: 409 });
    this.rows('INSERT INTO projects (id, name, site, repo, created) VALUES (?, ?, ?, ?, ?)', p.id, p.name, p.site, p.repo, p.created);
    return Response.json({ project: p }, { status: 201 });
  }
}
