import { useEffect, useState } from 'react';
import { runCheck } from './api.js';

// A result is good for 5 minutes, the time the server keeps it too, so moving between pages asks nothing again.
const KEEP_MS = 5 * 60_000;
const kept = new Map();

/** { results, busy, error, again } for a site and repository. `results` fills in as each check ends. */
export function useCheck({ site, repo }) {
  const key = `${site || ''}|${repo || ''}`;
  const [round, setRound] = useState(0);
  const [state, setState] = useState({ key: null, results: {}, busy: false, error: '' });

  useEffect(() => {
    if (!site && !repo) return undefined;
    const old = kept.get(key);
    if (old && Date.now() - old.at < KEEP_MS) { setState({ key, results: old.results, busy: false, error: '' }); return undefined; }
    const stop = new AbortController();
    let results = {};
    setState({ key, results, busy: true, error: '' });
    runCheck({ site, repo }, (r) => { results = { ...results, [r.check]: r }; setState({ key, results, busy: true, error: '' }); }, stop.signal)
      .then(() => { kept.set(key, { at: Date.now(), results }); setState({ key, results, busy: false, error: '' }); })
      .catch((e) => { if (!stop.signal.aborted) setState({ key, results, busy: false, error: e.message }); });
    return () => stop.abort();
  }, [key, round]);

  // The first render for a new address must not show the results of the one before.
  const now = state.key === key ? state : { results: {}, busy: Boolean(site || repo), error: '' };
  return { ...now, again: () => { kept.delete(key); setRound((n) => n + 1); } };
}
