// Flisk SDK, version 1. One file, no dependencies: https://platform.flisk.si/sdk.js
// It is a thin layer over public Flisk APIs. You can leave it out and call them yourself.
//
//   import { createFlisk } from './sdk.js';          // on your server: download the file next to your code
//   const flisk = createFlisk({ inferenceKey: process.env.FLISK_API_KEY });
//   const answer = await flisk.ai.ask('Write a haiku about deploys');
//
//   <script type="module">                            // in a page: events and checks only, no keys
//     import { createFlisk } from 'https://platform.flisk.si/sdk.js';
//     createFlisk().track('signup');
//   </script>

export class FliskError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'FliskError';
    this.status = status;
    this.code = code;
  }
}

const isPage = () => typeof window !== 'undefined' && typeof document !== 'undefined';

export function createFlisk({ inferenceKey, fleetKey, fetch: fetchFn = globalThis.fetch } = {}) {
  // Anyone can read a key that is sent to a browser.
  if (isPage() && (inferenceKey || fleetKey)) throw new FliskError('Keep Flisk keys on your server. A key in a web page can be read by every visitor.', 0, 'key_in_browser');

  async function call(url, { method = 'GET', key, keyName, body, signal } = {}) {
    if (keyName && !key) throw new FliskError(`Set ${keyName} in createFlisk({ ${keyName} }).`, 0, 'no_key');
    const res = await fetchFn(url, {
      method, signal,
      headers: { accept: 'application/json', ...(key && { authorization: `Bearer ${key}` }), ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* not JSON: the status below says what happened */ }
    if (!res.ok) {
      const e = data?.error;
      throw new FliskError((typeof e === 'string' ? e : e?.message) || `${new URL(url).host} answered ${res.status}`, res.status, e?.code);
    }
    return data;
  }

  const inference = (path, body, signal) => call(`https://inference.flisk.si/v1${path}`, { method: body ? 'POST' : 'GET', key: inferenceKey, keyName: 'inferenceKey', body, signal });
  const fleet = (path, method = 'GET', body) => call(`https://fleet.flisk.si/v1${path}`, { method, key: fleetKey, keyName: 'fleetKey', body });
  const id = encodeURIComponent;

  return {
    /** AI, from inference.flisk.si. Needs inferenceKey. */
    ai: {
      /** The full OpenAI-style answer. */
      chat: ({ messages, model = 'flisk-wolf-chat', signal, ...rest }) => inference('/chat/completions', { model, messages, ...rest }, signal),
      /** One question in, the text of the answer out. */
      async ask(prompt, options = {}) {
        const res = await this.chat({ ...options, messages: [{ role: 'user', content: prompt }] });
        return res?.choices?.[0]?.message?.content ?? '';
      },
      models: () => inference('/models'),
    },
    /** Linux machines for agents, from fleet.flisk.si. Needs fleetKey. A pod can cost money at your provider: stop it when done. */
    pods: {
      start: (options = { cpu: 1, ram: 1 }) => fleet('/pods', 'POST', options),
      run: (pod, command) => fleet(`/pods/${id(pod)}/run`, 'POST', { command }),
      stop: (pod) => fleet(`/pods/${id(pod)}`, 'DELETE'),
    },
    /** Public checks. No key. */
    check: {
      citable: (url) => call(`https://citable.flisk.si/api/check?url=${id(url)}`),
      linkPreview: (url) => call(`https://link-preview.flisk.si/api/check?url=${id(url)}`),
      readme: (repo) => call(`https://readme.flisk.si/api/score?repo=${id(repo)}`),
    },
    /** An event for Flisk Analytics. Only in a page that has the analytics tag. Returns false when the tag is missing. */
    track(name) {
      if (!isPage() || typeof window.flisk !== 'function') return false;
      window.flisk(name);
      return true;
    },
  };
}
