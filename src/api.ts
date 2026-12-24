// Calls to this site's own API. The kit's call() adds which account the page was opened with, and fails with readable words.
import { call } from '../kit/session.tsx';

export interface Target { site: string; repo: string }
export const LINK_KINDS = [
  { value: 'x', label: 'X' }, { value: 'linkedin', label: 'LinkedIn' }, { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'Instagram' }, { value: 'mastodon', label: 'Mastodon' }, { value: 'other', label: 'Other' },
] as const;
export const MAX_LINKS = 8;
export interface Link { kind: (typeof LINK_KINDS)[number]['value']; url: string }
export interface Project extends Target { id: string; name: string; links: Link[]; created: number; updated: number }
/** What can change in a project. Only the fields sent change; '' clears a website or a repository. */
export interface Edit { name?: string; site?: string; repo?: string; links?: Link[] }
export interface ShipApp { id: string; target: string; deployId: string; status: string | null; sleeping: boolean; domain: string | null; stopAfterMinutes?: number; step?: number; reason?: string | null }
interface Deployment { id: string; status: string; step?: number; reason?: string | null }

/** One line of the live check. Which fields it has depends on the check. */
export interface Result {
  check: string; state?: string; message?: string; at?: number;
  ms?: number; host?: string | null; analytics?: { found: boolean; domain?: string | null };
  score?: number; fixes?: string[]; found?: boolean; none?: boolean; domain?: string; stars?: number;
  /** check: place. `closed` is a repository that a visitor cannot read. */
  closed?: boolean; fits?: PlaceId; why?: string; /** Pages cannot show it: its files are source. */ needsBuild?: boolean; folder?: string; branch?: string; page?: { url: string; online: boolean };
  /** check: design */
  rules?: boolean; broken?: boolean; name?: string; themes?: { name: string; colors: { name: string; value: string }[] }[]; fonts?: string[];
}
export type PlaceId = 'ship' | 'pages';
export type Results = Record<string, Result>;

export const listProjects = () => call<{ projects: Project[] }>('/api/projects').then((b) => b.projects);
export const addProject = (p: Target & { name?: string }) => call<{ project: Project }>('/api/projects', { method: 'POST', body: p }).then((b) => b.project);
export const editProject = (id: string, edit: Edit) => call<{ project: Project }>(`/api/projects/${id}`, { method: 'PATCH', body: edit }).then((b) => b.project);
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
export const shipDeploy = (repo: string) => call('/api/ship/deploy', { method: 'POST', body: { repo } });
export const shipStop = (repo: string) => call('/api/ship/stop', { method: 'POST', body: { repo } });

/** A repository in Ship, with the account used here, so Ship can ask when it is signed in as another one (flisk-sh/connectors ADR 0133). */
export const shipPage = (repo: string, login?: string) => `https://ship.flisk.si/?repo=${encodeURIComponent(repo)}${login ? `#account=${login}` : ''}`;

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
