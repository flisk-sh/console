// Where an app is now, in one word: for the Deploy screen and the project page.
import type { StatusDotVariant } from '@astryxdesign/core/StatusDot';
import { isShipHost } from '../worker/hosts.js';
import type { Earlier, Result, ShipApp } from './api.ts';
import { isBusy, isUp, type Known } from './services.ts';

export interface DeployFacts { app: ShipApp | null; page?: Result['page']; isPractice?: boolean; /** Ship or GitHub did not answer, so "not deployed" would be a guess. */ isUnknown?: boolean; /** The website of the project, when it is on Ship and answers. Ship gives no address with a failed deploy. */ answers?: string }

/** Where the app is now, in one word, and its address. A new version that failed leaves the one before it online. */
export function stateOf({ app, page, isPractice, isUnknown, answers }: DeployFacts): { dot: StatusDotVariant; word: string; address?: string } {
  if (isPractice) return isBusy(app?.status) ? { dot: 'accent', word: 'Deploying' } : app?.status === 'failed' ? { dot: 'error', word: 'Failed' } : { dot: 'neutral', word: isUp(app) ? 'Practised' : 'Not deployed' };
  const address = app?.domain ?? (page?.online ? page.url.replace('https://', '') : undefined);
  if (isBusy(app?.status)) return { dot: 'accent', word: 'Deploying', address };
  if (app?.status === 'failed') return { dot: 'error', word: 'Failed', address: address ?? answers };
  if (app?.sleeping) return { dot: 'neutral', word: 'Asleep', address };
  if (isUp(app) || page?.online) return { dot: 'success', word: 'Online', address };
  if (app?.status === 'stopped') return { dot: 'neutral', word: 'Stopped' };
  if (page) return { dot: 'warning', word: 'Not online yet' };
  return { dot: 'neutral', word: isUnknown ? 'Could not check' : 'Not deployed' };
}

const PAST: Record<string, [StatusDotVariant, string]> = { live: ['success', 'Online'], failed: ['error', 'Failed'], queued: ['accent', 'Deploying'], running: ['accent', 'Deploying'], replaced: ['neutral', 'Replaced'] };
/** What became of one deploy in the list. The last one says what Ship says of the app: its computer may be off while the list still has it as live. */
export function pastOf({ id, status, isPush, isVisit, commit, reason }: Omit<Earlier, 'startedAt'>, app: Pick<ShipApp, 'deployId' | 'status' | 'sleeping'>, isPractice = false): { dot: StatusDotVariant; word: string; about: string } {
  const isLast = id === app.deployId;
  const now = (isLast && app.status) || status;
  const [dot, word] = isPractice && now === 'live' ? ['neutral', 'Practised'] as const : PAST[now] ?? ['neutral', isLast && app.sleeping ? 'Asleep' : 'Stopped'];
  return { dot, word, about: [reason, isPush ? 'After a push' : isVisit && 'After a visit', commit && `Commit ${commit.slice(0, 7)}`].filter(Boolean).join(' · ') };
}

/** The same facts for the project page and the Deploy screen, so the two never say different things. */
export function deployFacts({ ship, results = {}, site = '', isPractice }: Known): DeployFacts {
  const app = ship?.app ?? null;
  // Practice is about Ship's steps only. A real page of the repository is not part of it.
  if (isPractice) return { app, isPractice, isUnknown: Boolean(ship?.error) };
  const { place } = results;
  return {
    app, page: place?.page,
    // GitHub did not say if there is a page. Ship knows its own app, so this matters only without one.
    isUnknown: Boolean(ship?.error) || (!app && place?.state !== 'ok'),
    answers: isShipHost(site) && results.site?.state === 'ok' ? site : undefined,
  };
}
