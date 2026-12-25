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

/** What became of one deploy in the list of earlier ones. `isAsleep`: it is the one that wakes on a visit, which the list calls stopped. */
export function pastOf({ status, isPush, commit, reason }: Omit<Earlier, 'id' | 'startedAt'>, isAsleep = false): { dot: StatusDotVariant; word: string; about: string } {
  const [dot, word]: [StatusDotVariant, string] = status === 'live' ? ['success', 'Online'] : status === 'failed' ? ['error', 'Failed'] : isBusy(status) ? ['accent', 'Deploying'] : status === 'replaced' ? ['neutral', 'Replaced'] : ['neutral', isAsleep ? 'Asleep' : 'Stopped'];
  return { dot, word, about: [reason, isPush ? 'After a push' : 'By a press', commit && `Commit ${commit.slice(0, 7)}`].filter(Boolean).join(' · ') };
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
