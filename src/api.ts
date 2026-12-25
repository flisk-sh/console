// Calls to this site's own API. The kit's call() adds which account the page was opened with, and fails with readable words.
import { call } from '../kit/session.tsx';

export interface Target { site: string; repo: string }
export const LINK_KINDS = [
  { value: 'x', label: 'X' }, { value: 'linkedin', label: 'LinkedIn' }, { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'Instagram' }, { value: 'mastodon', label: 'Mastodon' }, { value: 'other', label: 'Other' },
] as const;
export const MAX_LINKS = 8;
export interface Link { kind: (typeof LINK_KINDS)[number]['value']; url: string }
export interface Project extends Target { id: string; name: string; links: Link[]; created: number; updated: number;
  /** When the Flisk Analytics tag was last seen in the page of `site` (ms). Left out when it never was. */
  tag?: number }
/** What can change in a project. Only the fields sent change; '' clears a website or a repository. */
export interface Edit { name?: string; site?: string; repo?: string; links?: Link[] }
export interface ShipApp { id: string; target: string; deployId: string; status: string | null; sleeping: boolean; /** Online as finished files that Ship keeps: it does not sleep, and Ship cannot stop it, only delete it. */ isStatic?: boolean; domain: string | null; /** The long address, also when `domain` is a short name. Analytics takes only this one. */ address?: string | null; stopAfterMinutes?: number; step?: number; reason?: string | null }
/** One deploy of the past, as Ship keeps it. `isPush`, `isVisit`: Ship started it by itself, after a push or after a visit to a sleeping app. */
export interface Earlier { id: string; status: string; startedAt: string; isPush: boolean; isVisit: boolean; commit: string | null; reason: string | null }
interface Deployment { id: string; status: string; step?: number; reason?: string | null }

/** One line of the live check. Which fields it has depends on the check. */
export interface Result {
  check: string; state?: string; message?: string; at?: number;
  ms?: number; host?: string | null; rests?: boolean; analytics?: { found: boolean; domain?: string | null };
  score?: number; fixes?: string[]; found?: boolean; none?: boolean; domain?: string; stars?: number;
  /** check: place. `closed` is a repository that a visitor cannot read. */
  closed?: boolean; fits?: PlaceId; why?: string; /** Pages cannot show it: its files are source. */ needsBuild?: boolean; /** An app with a server and no page file, so Pages has nothing to show. */ noPage?: boolean; folder?: string; branch?: string; page?: { url: string; online: boolean };
  /** check: design */
  rules?: boolean; broken?: boolean; name?: string; themes?: { name: string; colors: { name: string; value: string }[] }[]; fonts?: string[];
}
export type PlaceId = 'ship' | 'pages';
export type Results = Record<string, Result>;

export const listProjects = () => call<{ projects: Project[] }>('/api/projects').then((b) => b.projects);
export const addProject = (p: Target & { name?: string }) => call<{ project: Project }>('/api/projects', { method: 'POST', body: p }).then((b) => b.project);
export const editProject = (id: string, edit: Edit) => call<{ project: Project }>(`/api/projects/${id}`, { method: 'PATCH', body: edit }).then((b) => b.project);
/** Looks at the project's page and repository now, past the 5 minutes that a check is kept, and remembers the tag (docs/adr/0015). */
export const lookAt = (id: string) => call<{ at: number; results: Result[]; project: Project }>(`/api/projects/${id}/look`, { method: 'POST' });
export const removeProject = (id: string) => call(`/api/projects/${id}`, { method: 'DELETE' });
/** The practice session of this person: nothing in it is real, and it ends by itself (docs/adr/0011). */
export interface PracticeState { active: boolean; id?: string; expires?: number; calls?: number; callsLeft?: number }
export const practiceState = () => call<PracticeState>('/api/practice');
export const startPractice = () => call<PracticeState>('/api/practice', { method: 'POST' });
export const resetPractice = () => call<PracticeState>('/api/practice/reset', { method: 'POST' });
export const leavePractice = () => call<PracticeState>('/api/practice', { method: 'DELETE' });
export const deleteMyData = () => call('/api/me', { method: 'DELETE' });
export const shipApp = (repo: string) => call<{ app: ShipApp | null }>(`/api/ship?${new URLSearchParams({ repo })}`);
export const shipDeployment = (id: string) => call<Deployment>(`/api/ship/deployments/${id}`);
// `isPractice` is what the page shows. The Worker refuses when practice was left in another tab, so a page that says "nothing starts" starts nothing.
export const shipDeploy = (repo: string, isPractice = false) => call('/api/ship/deploy', { method: 'POST', body: { repo, isPractice } });
export const shipStop = (repo: string, isPractice = false) => call('/api/ship/stop', { method: 'POST', body: { repo, isPractice } });

/** A repository in Ship, with the account used here, so Ship can ask when it is signed in as another one (flisk-sh/connectors ADR 0133). */
export const shipPage = (repo: string, login?: string) => `https://ship.flisk.si/?repo=${encodeURIComponent(repo)}${login ? `#account=${login}` : ''}`;
/** Ship itself, for what is only there: the secrets, the log and the providers. Its page has no address for one app, so the text says where to press. */
export const shipHome = (login?: string) => `https://ship.flisk.si/${login ? `#account=${login}` : ''}`;
/** The form in Analytics with the domain filled in. The person presses the button there. */
export const analyticsNew = (domain: string) => `https://analytics.flisk.si/new?${new URLSearchParams({ domain })}`;
export const analyticsSite = (domain: string) => `https://analytics.flisk.si/site/${domain}`;

const query = ({ site, repo }: Target) => new URLSearchParams({ ...(site && { site }), ...(repo && { repo }) });
export const checkUrl = (t: Target) => `/check?${query(t)}`;

/** Splits a stream of JSON lines. Returns the objects so far and the unfinished rest. */
export function takeLines(buffer: string): { items: Result[]; rest: string } {
  const parts = buffer.split('\n');
  const rest = parts.pop() ?? '';
  return { items: parts.filter(Boolean).map((l) => JSON.parse(l) as Result), rest };
}

/** The live check. onResult gets each check as it arrives. */
export async function runCheck(target: Target, onResult: (r: Result) => void, signal: AbortSignal) {
  const res = await fetch(`/api/check?${query(target)}`, { signal });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({})) as { error?: string }).error || `The check answered ${res.status}.`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const { items, rest } = takeLines(buffer + value);
    buffer = rest;
    items.forEach(onResult);
  }
}

// The screens of other services (docs/adr/0017). Keys and computers belong to the person, not to one project.
export interface AiKey { id: string; name: string; prefix: string; last4: string; created: string; lastUsed: string | null }
export interface KeysAnswer { keys: AiKey[]; /** null: the numbers could not be read. */ usage: { requests: number; daily: { date: string; requests: number }[] } | null }
export const createKey = (name: string) => call<{ id: string; name: string; /** Shown once, and kept nowhere. */ key: string }>('/api/keys', { method: 'POST', body: { name } });
export const removeKey = (id: string) => call<{ removed: true }>(`/api/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });

interface Top { name: string; visitors: number }
export interface VisitorsAnswer { domain: string; /** null: this person has not added the website in Analytics. */ stats: { visitors: number; before: number | null; series: { day: string; visitors: number }[]; pages: Top[]; channels: Top[] } | null }

export interface Computer { id: string; provider: string; cpu: number; ram: number; pricePerHour: number | null; started: string; /** It was started long ago, and its provider may have stopped it. */ isUnsure: boolean }
export interface ComputersAnswer { computers: Computer[]; hasProvider: boolean | null }
export const stopComputer = (id: string) => call<{ stopped: true }>(`/api/computers/${encodeURIComponent(id)}`, { method: 'DELETE' });
