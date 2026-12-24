// A Flisk service that does not answer a check is reported to Flisk Traces (flisk-sh/connectors ADR 0149): the page still gets a 200.
import { expect, test } from 'bun:test';
import { handle, type Env } from '../worker/index.ts';

test('a check that could not be done names the service, never the site or the repository', async () => {
  const rows: Record<string, unknown>[] = [], work: Promise<unknown>[] = [];
  const down = { fetch: async () => { throw new Error('down'); } };
  const env = { PUBLIC_ORIGIN: 'https://platform.flisk.si', CITABLE: down, LINK_PREVIEW: down, README: down, MAIL: down, PINS: down, VERSIONS: down, RANKER: down, TRACES: { report: async (r: Record<string, unknown>) => { rows.push(r); return { ok: true }; } } } as unknown as Env;
  const res = await handle(new Request('https://platform.flisk.si/api/check?site=jane-shop.com&repo=jane/shop'), env, { waitUntil: (p) => { work.push(p); } }, { fetch: (async () => new Response('', { status: 200 })) as unknown as typeof fetch });
  expect(res.status).toBe(200);
  await res.text();
  await work[0];
  await Promise.all(work);
  expect(rows.map((r) => r.why).sort()).toEqual(['citable', 'mail', 'pins', 'preview', 'readme', 'stars', 'versions'].map((c) => `${c}: could not be checked`));
  expect(rows.every((r) => r.route === '/api/check' && r.kind === 'unexpected')).toBe(true);
  expect(JSON.stringify(rows)).not.toContain('jane');
});
