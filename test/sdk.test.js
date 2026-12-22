import { afterEach, expect, test } from 'bun:test';
import { createFlisk, FliskError } from '../web/public/sdk.js';

afterEach(() => { delete globalThis.window; delete globalThis.document; });
function fake(body, status = 200) {
  const calls = [];
  return { calls, fetch: async (url, init) => { calls.push({ url, ...init }); return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }); } };
}

test('ask sends the key and returns the text', async () => {
  const f = fake({ choices: [{ message: { content: 'hi' } }] });
  expect(await createFlisk({ inferenceKey: 'k', fetch: f.fetch }).ai.ask('hello')).toBe('hi');
  expect(f.calls[0]).toMatchObject({ url: 'https://inference.flisk.si/v1/chat/completions', method: 'POST', headers: { authorization: 'Bearer k' } });
  expect(JSON.parse(f.calls[0].body)).toEqual({ model: 'flisk-wolf-chat', messages: [{ role: 'user', content: 'hello' }] });
});
test('pods and checks call the right address', async () => {
  const f = fake({ id: 'p' });
  const flisk = createFlisk({ fleetKey: 'k', fetch: f.fetch });
  await flisk.pods.start();
  await flisk.pods.run('a/b', 'ls');
  await flisk.pods.stop('p');
  await flisk.check.readme('o/r');
  expect(f.calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST https://fleet.flisk.si/v1/pods', 'POST https://fleet.flisk.si/v1/pods/a%2Fb/run', 'DELETE https://fleet.flisk.si/v1/pods/p', 'GET https://readme.flisk.si/api/score?repo=o%2Fr']);
  expect(f.calls[3].headers.authorization).toBeUndefined();
});
test('errors carry the status and the words of the service', async () => {
  const f = fake({ error: { code: 'rate_limited', message: 'slow down' } }, 429);
  const err = await createFlisk({ inferenceKey: 'k', fetch: f.fetch }).ai.ask('x').catch((e) => e);
  expect(err).toBeInstanceOf(FliskError);
  expect(err).toMatchObject({ message: 'slow down', status: 429, code: 'rate_limited' });
  const html = await createFlisk({ fetch: fake('<h1>oops</h1>', 502).fetch }).check.citable('https://a.com').catch((e) => e);
  expect(html.message).toBe('citable.flisk.si answered 502');
});
test('a missing key is a clear error, before any request', async () => {
  const f = fake({});
  expect((await createFlisk({ fetch: f.fetch }).ai.ask('x').catch((e) => e)).code).toBe('no_key');
  expect(f.calls).toHaveLength(0);
});
test('in a page: keys are refused, events go to the analytics tag', () => {
  globalThis.document = {};
  const seen = [];
  globalThis.window = {};
  expect(() => createFlisk({ inferenceKey: 'k' })).toThrow('Keep Flisk keys on your server');
  expect(createFlisk().track('signup')).toBe(false);
  globalThis.window.flisk = (n) => seen.push(n);
  expect(createFlisk().track('signup')).toBe(true);
  expect(seen).toEqual(['signup']);
});
