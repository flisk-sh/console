// "Check again" for one project: its page and its repository read now, not from the 5 minutes that a check is kept (docs/adr/0015).
import { useCallback, useState } from 'react';
import { lookAt, type Project, type Results } from './api.ts';

interface Look { key: string; at: number; results: Results }
// Kept while the platform is open, so going to another page and back does not bring the older answer back.
const kept = new Map<string, Look>();

/** `results` are the ones of the check, with what was seen since then in their place. `look` fails with readable words. */
export function useLookAt(p: Project, checked: Results, onRemembered: () => Promise<void>) {
  const { id, tag } = p;
  const key = `${p.site}|${p.repo}`;
  const [, setTurn] = useState(0);
  const look = useCallback(async () => {
    const seen = await lookAt(id);
    kept.set(id, { key: `${seen.project.site}|${seen.project.repo}`, at: seen.at, results: Object.fromEntries(seen.results.map((r) => [r.check, r])) });
    setTurn((n) => n + 1);
    if (Boolean(seen.project.tag) !== Boolean(tag)) await onRemembered();
  }, [id, tag, onRemembered]);
  const last = kept.get(id);
  const isNewer = last?.key === key && last.at > (checked.start?.at ?? 0);
  return { results: isNewer ? { ...checked, ...last.results } : checked, look };
}
