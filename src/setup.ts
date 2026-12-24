// "Set up your project": which steps are done and which one is next (docs/adr/0015). Pure: what the platform knows goes in, four
// steps come out. Nothing here comes from a click on "done". A step is done when Ship, GitHub or the page itself says so.
import { analyticsDomain, isSharedHost, isShipHost, isShortHost, tagCounts } from '../worker/hosts.js';
import type { PlaceId } from './api.ts';
import { isBusy, isUp, SHIP_STEPS, stepOf, type Known } from './services.ts';

export type StepId = 'repo' | 'online' | 'site' | 'analytics';
//   done       seen to be true
//   practised  the same in a practice session, where nothing is real, so it is never called done
//   current    the one to do now
//   later      not its turn yet
//   wait       being checked: nothing is said about it, and no later step is offered
//   skipped    not needed for this project; `text` says why
export type StepState = 'done' | 'practised' | 'current' | 'later' | 'wait' | 'skipped';
export interface Step { id: StepId; title: string; state: StepState; text: string }

/** What is going on at Ship or Pages while the project is not online. */
export type Online = 'up' | 'none' | 'working' | 'failed' | 'stopped' | 'publishing' | 'unknown';
/** The tag in the page. other: it counts another domain. asleep and unread: the page could not be read. */
export type Tag = 'on' | 'missing' | 'other' | 'asleep' | 'unread' | 'none';
export interface Setup {
  steps: Step[];
  current: StepId | null;
  /** Every step is done, practised or skipped. */
  isDone: boolean;
  /** An answer is still on its way. */
  isWaiting: boolean;
  /** The tag is in the page, for this domain. If the website was added in Analytics too, only Analytics knows. Never in practice. */
  isMeasured: boolean;
  online: Online;
  tag: Tag;
  /** The domain the tag in the page is for, when it is another one. */
  tagFor?: string | null;
  /** The name Analytics keeps the visits under: the domain of the tag, which can be one above the website. */
  countedAs: string;
  /** Where the app is, when the project has no website yet: "Use this address". */
  offer?: string;
  /** Ship and Pages both need a repository that everyone can read. */
  isHidden: boolean;
  /** Why the last deploy failed, in Ship's words. */
  problem?: string;
  fits?: PlaceId;
}

type Fact = { is: 'yes' | 'no' | 'wait' | 'skip'; text: string };
const yes = (text: string): Fact => ({ is: 'yes', text });
const no = (text: string): Fact => ({ is: 'no', text });
const wait = (text: string): Fact => ({ is: 'wait', text });
const skip = (text: string): Fact => ({ is: 'skip', text });
const bare = (url: string) => url.replace('https://', '').replace(/\/$/, '');

function readOnline({ site, repo, results = {}, busy, ship, isPractice }: Known): { fact: Fact; online: Online; offer?: string } {
  const app = ship?.app;
  const page = results.place?.page;
  const seen = results.site;
  if (isUp(app) && app) {
    if (isPractice) return { fact: yes('Ship showed the steps. Nothing is online'), online: 'up' };
    const address = app.address ?? app.domain ?? undefined;
    return { fact: yes(`${app.sleeping ? 'On Ship, asleep until the next visit' : 'On Ship'}: ${address}${isBusy(app.status) ? `. New version: ${stepOf(app)}` : ''}`), online: 'up', offer: address };
  }
  if (page?.online) return { fact: yes(`On Pages: ${bare(page.url)}`), online: 'up', offer: bare(page.url) };
  // Kept for 5 minutes, so an answer from before the owner stopped the app is not believed.
  if (site && seen?.state === 'ok' && !(isShipHost(site) && app?.status === 'stopped')) return { fact: yes(`${site} answers${seen.host ? `, from ${seen.host}` : ''}`), online: 'up' };
  if (isBusy(app?.status)) return { fact: no(`${SHIP_STEPS[app?.step ?? 0]}…`), online: 'working' };
  if (ship?.loading || (busy && (site ? !seen : !results.place))) return { fact: wait('Looking if it is online already'), online: 'none' };
  if (app?.status === 'failed') return { fact: no('The last deploy did not finish'), online: 'failed' };
  if (app?.status === 'stopped') return { fact: no('You stopped the app. Deploy it to put it online again'), online: 'stopped' };
  // In practice nothing on GitHub is waited for: Ship shows its steps for any repository.
  if (page && !isPractice) return { fact: no('The workflow is in the repository, and the page is not online yet'), online: 'publishing' };
  if (ship?.error) return { fact: no(ship.error), online: 'unknown' };
  return { fact: no(site && !repo ? seen?.message ?? 'The website did not answer' : 'Give it a public address'), online: 'none' };
}

function readTag({ site, results = {}, busy, tag = 0, isPractice }: Known): { fact: Fact; tag: Tag; tagFor?: string | null; countedAs?: string } {
  if (isPractice) return { fact: skip('In a real project you add the Flisk Analytics tag here'), tag: 'none' };
  if (!site) return { fact: no('See who visits, without cookies'), tag: 'none' };
  if (isSharedHost(site)) return { fact: skip(`Analytics counts a whole domain, and many people share ${analyticsDomain(site)}`), tag: 'none' };
  const seen = results.site;
  const there = yes('The Flisk Analytics tag is in the page');
  if (seen?.analytics?.found && tagCounts(seen.analytics.domain, site)) return { fact: there, tag: 'on', countedAs: analyticsDomain(seen.analytics.domain) };
  // The newer of the two is right: a check that is up to 5 minutes old does not undo what was seen after it.
  if (tag > (results.start?.at ?? 0) || (tag && !seen?.analytics)) return { fact: there, tag: 'on' };
  if (isShortHost(site)) return { fact: skip('Analytics does not take short names. To count visits, save the long address of the app'), tag: 'none' };
  if (seen?.analytics?.found) {
    return { fact: no(seen.analytics.domain ? `The tag in the page is for ${seen.analytics.domain}` : 'The tag in the page has no data-domain'), tag: 'other', tagFor: seen.analytics.domain };
  }
  if (seen?.analytics) return { fact: no('See who visits, without cookies'), tag: 'missing' };
  if (!seen) return { fact: busy ? wait('Looking for the tag') : no('See who visits, without cookies'), tag: 'none' };
  return { fact: no('See who visits, without cookies'), tag: seen.rests ? 'asleep' : 'unread' };
}

export function readSetup(known: Known): Setup {
  const { site, repo, results = {}, busy, isPractice } = known;
  const { fact: up, online, offer } = readOnline(known);
  const measured = readTag(known);
  const facts: [StepId, string, Fact][] = [
    // A website that is already online somewhere needs no repository here.
    ['repo', 'Add your repository', repo ? yes(repo) : up.is === 'yes' ? skip('This website is online without it') : up.is === 'wait' ? wait('Looking if this website needs one') : no('The code of your app, on GitHub')],
    ['online', 'Put it online', up],
    ['site', 'Save its address', site ? yes(site) : isPractice && up.is === 'yes' ? yes('In a real project you save the address here') : no('The project then knows which website is yours')],
    ['analytics', 'Count your visits', measured.fact],
  ];
  let isOpen = true; // no step before this one is waiting for the person or for an answer
  const steps = facts.map(([id, title, fact]): Step => {
    const state: StepState = fact.is === 'yes' ? (isPractice ? 'practised' : 'done') : fact.is === 'skip' ? 'skipped' : fact.is === 'wait' ? 'wait' : isOpen ? 'current' : 'later';
    if (fact.is === 'no' || fact.is === 'wait') isOpen = false;
    return { id, title, state, text: fact.text };
  });
  return {
    steps, online, offer: site ? undefined : offer, tag: measured.tag, tagFor: measured.tagFor, countedAs: measured.countedAs ?? analyticsDomain(site),
    current: steps.find((s) => s.state === 'current')?.id ?? null,
    isDone: steps.every((s) => s.state === 'done' || s.state === 'practised' || s.state === 'skipped'),
    isWaiting: steps.some((s) => s.state === 'wait') || (Boolean(busy) && !results.site && Boolean(site)),
    isMeasured: measured.tag === 'on',
    isHidden: Boolean(results.place?.closed) && !isPractice, fits: results.place?.fits,
    problem: online === 'failed' ? known.ship?.app?.reason ?? undefined : undefined,
  };
}

/** Does the page say something else about the tag than what was remembered (`tag` of the project)? Then it is looked at once more, because
 *  only a look is remembered. Without it, a tag that was taken out would be there again as soon as the app sleeps. */
export const isTagNews = ({ tag }: Setup, remembered?: number) => (remembered ? tag === 'missing' || tag === 'other' : tag === 'on');

/** The services the setup is about right now, so the list below does not repeat them. Analytics comes back when the setup is stuck before
 *  its step, for example at a website that answers people and refuses the check: the person can still connect it from the list. */
export function shownBySetup({ steps }: Setup, hasSite: boolean): string[] {
  return steps.flatMap((s) => (s.state === 'current' || s.state === 'wait' || (s.state === 'later' && !hasSite) ? (s.id === 'online' ? ['ship'] : s.id === 'analytics' ? ['analytics'] : []) : []));
}
