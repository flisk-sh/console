import { parseRepo, parseSite } from '../worker/hosts.js';
import type { Target } from './api.ts';

/** What a person typed: a target or an error in words. `want` is for a box that takes only one of the two. */
export function readTarget(text: string, want?: 'site' | 'repo'): (Target & { error?: undefined }) | { error: string } {
  const t = text.trim();
  const say = { site: 'Type a website, like example.com', repo: 'Type a repository, like owner/repo' };
  if (!t) return { error: say[want ?? 'site'] };
  if (want === 'repo' || (!want && (/github\.com\/|^git@/i.test(t) || /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(t)))) {
    const repo = parseRepo(t);
    return repo ? { site: '', repo } : { error: say.repo };
  }
  const site = parseSite(t);
  return site ? { site: site.site, repo: '' } : { error: 'That is not a public website address. Try example.com' };
}
