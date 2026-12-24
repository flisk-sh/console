// Durable Objects for the tests: the real classes over bun's SQLite, so the SQL itself is tested.
import { Database } from 'bun:sqlite';
import { Practice, PracticeDesk } from '../worker/practice.js';

export function objects(Class) {
  const all = new Map();
  return {
    all,
    idFromName: (n) => n,
    get(name) {
      if (!all.has(name)) {
        let db = new Database(':memory:');
        const storage = {
          alarm: null,
          sql: { exec: (q, ...a) => { const rows = db.query(q).all(...a); return { toArray: () => rows }; } },
          setAlarm: async (at) => { storage.alarm = at; },
          deleteAll: async () => { db = new Database(':memory:'); storage.alarm = null; },
        };
        all.set(name, { object: new Class({ storage }), storage });
      }
      return { fetch: (u, init) => all.get(name).object.fetch(new Request(u, init)) };
    },
  };
}
export const practiceEnv = () => ({ PRACTICE: objects(Practice), PRACTICE_DESK: objects(PracticeDesk) });
