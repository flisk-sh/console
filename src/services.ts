// The connections of the platform: every service a site can connect to, and what the live check says about each.
// To add a service, add an entry. `read(ctx)` is pure: { site, repo, results, busy, ship } in, one line out.
//   action: a link { label, href }, or { label, opens } for a dialog of the platform. page: a second link.
//   state: 'on' (seen by the check) · 'todo' (checked, something to fix or install) · 'ready' (open, nothing to see)
//          'closed' (not open to everyone) · 'unknown' (could not be checked) · 'wait' (being checked)
import { analyticsDomain, isSharedHost, isShortHost, tagCounts } from '../worker/hosts.js';
import { analyticsNew, analyticsSite, shipPage, type PlaceId, type Result, type Results, type ShipApp } from './api.ts';
import { whyFailed } from './deploy-reason.ts';
import { newPageUrl } from './places.ts';

export type WireState = 'on' | 'todo' | 'ready' | 'closed' | 'unknown' | 'wait';
/** A dialog of the platform: one of the places, or the steps of Analytics. */
export type DialogId = PlaceId | 'analytics';
export interface Action { label: string; href?: string; opens?: DialogId }
export interface Wire { state: WireState; text: string; action?: Action; page?: Action; score?: number; word?: string }
/** What is known about a project. Everything can be missing: a visitor on the first page has none of it.
 *  `tag` is when the platform last saw the Analytics tag. `isSaved`: a person's own project, so the dialogs of the platform are there. */
export interface Known { tag?: number; isSaved?: boolean; isPractice?: boolean; site?: string; repo?: string; results?: Results; busy?: boolean; login?: string; ship?: { app: ShipApp | null; loading?: boolean; error?: string } }
export type Group = 'Run' | 'Watch' | 'Check';
export interface Service { id: string; host: string; name: string; product: string; icon: string; group: Group; read: (ctx: Known & { results: Results }) => Wire }

const plain = (state: WireState, text: string, action?: Action): Wire => ({ state, text, action });
const open = (label: string, href: string): Action => ({ label, href });
const NEED_REPO = plain('ready', 'Add a repository to use this');

function scored(result: Result | undefined, busy: boolean | undefined, { good, page, noun }: { good: number; page: Action; noun: string }): Wire {
  if (!result) return busy ? plain('wait', 'Checking') : plain('ready', 'Not checked yet');
  if (result.state !== 'ok') return plain('unknown', result.message ?? 'No answer');
  const score = result.score ?? 0;
  const fixes = result.fixes?.length ? `Fix first: ${result.fixes.slice(0, 2).join(', ')}` : '';
  return { ...plain(score >= good ? 'on' : 'todo', fixes || noun, page), score };
}

// A sleeping app answers with an error page. A score of that page would say nothing about the app.
const asleep = (results: Results): Wire | null => (results.site?.rests ? plain('unknown', 'The app is asleep. Open it, then check again') : null);

// The service looked, and there is nothing to judge.
const none = (result: Result | undefined, text: string): Wire | null => (result?.none ? plain('ready', text) : null);

export const isBusy = (status?: string | null) => status === 'queued' || status === 'running';
/** Ship keeps its finished files and serves them itself, so it never sleeps. Ship says so once it is online; before that, the files of the repository do. */
export const isBuilt = (app?: ShipApp | null, place?: Result) => (isUp(app) ? app?.isStatic : undefined) ?? Boolean(place?.needsBuild);
/** Online, or asleep and awake again on a visit. While a push is deployed the version before it still answers: Ship then keeps the address. */
export const isUp = (app?: ShipApp | null) => Boolean(app && (app.status === 'live' || app.sleeping || (isBusy(app.status) && app.domain)));
/** Is it still the same deploy? A repository that Ship did not know, and one that it knows and never deployed, both have none. */
export const isSameDeploy = (a?: string | null, b?: string | null) => (a ?? null) === (b ?? null);
export const SHIP_STEPS = ['Starting a computer', 'Getting the code', 'Building', 'Going online'];
/** "building…": the step a deploy is at, inside a sentence. */
export const stepOf = (app?: ShipApp | null) => `${(SHIP_STEPS[app?.step ?? 0] ?? '').toLowerCase()}…`;
// `ship` is what Ship says about this repository for the signed-in person. Without it (signed out, not a saved project) or when
// Ship cannot be asked, the button opens Ship itself, so a person is never stuck here.
function shipWire({ repo = '', ship, login, isPractice, results }: Known): Wire {
  const place = results?.place;
  const link = open('Deploy', shipPage(repo, login));
  const ask = (label: string): Action => ({ label, opens: 'ship' });
  if (!ship) return plain('ready', place?.fits === 'ship' && place.why ? `Fits this project. ${place.why}` : 'Its computer sleeps 30 minutes after a deploy and wakes on a visit', link);
  if (ship.loading) return plain('wait', 'Asking Ship');
  if (ship.error) return plain('unknown', ship.error, link);
  const { app } = ship;
  if (app?.status === 'queued' || app?.status === 'running') return plain('wait', `${SHIP_STEPS[app.step ?? 0]}…`);
  if (app?.status === 'failed') return { ...plain('todo', whyFailed(app.reason) ?? (app.reason || 'Ship has the log'), ask('Try again')), word: 'Failed' };
  if (isPractice && isUp(app)) return plain('ready', 'You saw the steps of a deploy. Nothing is online', ask('Look again'));
  if (app?.status === 'live' || app?.sleeping) return { ...plain('on', app.sleeping ? `Asleep, wakes on a visit: ${app.domain}` : app.domain ?? 'Online', ask('Manage')), page: open('Open', `https://${app.domain}`) };
  if (app?.status === 'stopped') return plain('ready', 'Stopped. Deploy to put it online again', ask('Deploy'));
  return plain('ready', 'Not online yet', ask('Deploy'));
}

// Pages publishes from a workflow file in the repository, so the platform only sees whether the page is there (docs/adr/0012).
function pagesWire(repo: string, results: Results, busy: boolean | undefined, saved: boolean): Wire {
  const place = results.place;
  if (!place) return busy ? plain('wait', 'Looking for a page') : plain('ready', 'Not checked yet');
  if (place.state !== 'ok') return plain('unknown', place.message ?? 'No answer');
  const add: Action = saved ? { label: 'Publish', opens: 'pages' } : open('Publish', newPageUrl(repo, place));
  if (place.closed) return plain('unknown', 'The repository is private or not there', add);
  if (place.needsBuild) return plain('ready', 'Not for this project. It has to be built first, and Ship does that');
  // A saved project can still name a folder of its own in the window, such as reports.
  if (place.noPage && !saved) return plain('ready', 'Not for this project. It has a server and no page file, such as index.html');
  if (!place.page) return plain('ready', place.fits === 'pages' && place.why ? `Fits this project. ${place.why}. Free and always on` : 'Free and always on, for files without a server', add);
  const address = place.page.url.replace('https://', '');
  return place.page.online ? { ...plain('on', address, saved ? { label: 'Manage', opens: 'pages' } : undefined), page: open('Open', place.page.url) }
    : plain('todo', 'The workflow is there, but the page is not online yet', open('See its runs', `https://github.com/${repo}/actions/workflows/flisk-pages.yml`));
}

export const SERVICES: Service[] = [
  {
    id: 'ship', host: 'ship.flisk.si', name: 'Deploy', product: 'Ship', icon: '/marks/ship.svg', group: 'Run',
    read: (known) => (known.repo ? shipWire(known) : NEED_REPO),
  },
  {
    id: 'pages', host: 'pages.flisk.si', name: 'Page', product: 'Pages', icon: '/icons/put-my-page-online.svg', group: 'Run',
    read: ({ repo, results, busy, ship }) => (repo ? pagesWire(repo, results, busy, Boolean(ship)) : NEED_REPO),
  },
  {
    id: 'inference', host: 'inference.flisk.si', name: 'AI', product: 'Inference', icon: '/icons/flisk-inference.svg', group: 'Run',
    read: () => plain('ready', 'Free, with a daily limit that everyone shares', open('Get a key', 'https://inference.flisk.si/')),
  },
  {
    id: 'fleet', host: 'fleet.flisk.si', name: 'Computers for agents', product: 'Fleet', icon: '/icons/fleet.svg', group: 'Run',
    read: () => plain('ready', 'You pay your own provider. Flisk adds no fee', open('Get a key', 'https://fleet.flisk.si/developers')),
  },
  {
    id: 'connectors', host: 'connectors.flisk.si', name: 'Connections', product: 'Connectors', icon: '/marks/connectors.svg', group: 'Run',
    read: () => plain('ready', 'Kept in your Flisk Account', open('Manage', 'https://account.flisk.si/')),
  },
  {
    id: 'analytics', host: 'analytics.flisk.si', name: 'Analytics', product: 'Flisk Analytics', icon: '/icons/flisk-analytics.svg', group: 'Watch',
    read({ site, results, busy, tag, isSaved, isPractice }) {
      const seen = results.site?.analytics;
      if (isPractice) return plain('ready', 'Not in practice: it reads a real page');
      if (!site) return plain('ready', 'Free, without cookies. For 3 websites', open('Open', 'https://analytics.flisk.si/'));
      if (isSharedHost(site)) return plain('ready', 'Needs a domain of your own. Many people share this one');
      const domain = analyticsDomain(site);
      const connect: Action = isSaved ? { label: 'Connect', opens: 'analytics' } : open('Connect', analyticsNew(domain));
      // A tag for the domain above this one counts too, and the numbers are under that name.
      const numbers = open('Open', analyticsSite(analyticsDomain(seen?.domain || domain)));
      // As in setup.ts: a tag that was seen after this check is newer than it, so the list and the setup say the same.
      const isIn = Boolean(seen?.found && tagCounts(seen.domain, site));
      if (tag && !isIn && (!seen || tag > (results.start?.at ?? 0))) return plain('on', 'The tag was in your page when it was last read', numbers);
      if (!results.site) return busy ? plain('wait', 'Looking for the tag') : plain('ready', 'Not checked yet', connect);
      if (!seen) return plain('unknown', results.site.rests ? 'The app is asleep, so its page was not read' : 'The page could not be read', connect);
      if (!seen.found && isShortHost(site)) return plain('ready', 'Needs the long address of the app, not its short name');
      if (!seen.found) return plain('todo', 'No tag in the page yet', connect);
      const other = seen.domain && seen.domain !== site.split('/')[0];
      return plain('on', other ? `The tag counts for ${seen.domain}` : 'The tag is in your page', numbers);
    },
  },
  {
    id: 'traces', host: 'traces.flisk.si', name: 'Errors and slow calls', product: 'Traces', icon: '/icons/traces.svg', group: 'Watch',
    read: () => plain('closed', "Open to Flisk's own apps only, for now", open('About', 'https://traces.flisk.si/')),
  },
  {
    id: 'stars', host: 'ranker.flisk.si', name: 'Stars', product: 'Ranker', icon: '/icons/ranker.svg', group: 'Watch',
    read({ repo, results, busy }) {
      if (!repo) return NEED_REPO;
      const s = results.stars;
      if (!s) return busy ? plain('wait', 'Asking Ranker') : plain('ready', 'Not checked yet');
      if (s.state !== 'ok') return plain('unknown', s.message ?? 'No answer');
      return s.found ? plain('on', `${(s.stars ?? 0).toLocaleString('en')} stars on Ranker`, open('Open', 'https://ranker.flisk.si/')) : plain('ready', 'Not on Ranker yet', open('Add it', 'https://ranker.flisk.si/'));
    },
  },
  {
    id: 'citable', host: 'citable.flisk.si', name: 'Found by AI', product: 'Citable', icon: '/icons/citable.svg', group: 'Check',
    read: ({ site, results, busy }) => asleep(results) ?? (site ? scored(results.citable, busy, { good: 80, noun: 'AI answers can cite this site', page: open('Report', `https://citable.flisk.si/${site.split('/')[0]}`) }) : null) ?? plain('ready', 'Add a website to check it'),
  },
  {
    id: 'preview', host: 'link-preview.flisk.si', name: 'Shared links', product: 'Link Preview', icon: '/marks/link-preview.svg', group: 'Check',
    read: ({ site, results, busy }) => asleep(results) ?? (site ? scored(results.preview, busy, { good: 80, noun: 'Links look right when shared', page: open('Report', 'https://link-preview.flisk.si/') }) : null) ?? plain('ready', 'Add a website to check it'),
  },
  {
    id: 'readme', host: 'readme.flisk.si', name: 'README', product: 'README Score', icon: '/icons/readme-checker.svg', group: 'Check',
    read: ({ repo, results, busy }) => (repo ? scored(results.readme, busy, { good: 80, noun: 'A clear README', page: open('Report', `https://readme.flisk.si/${repo}`) }) : null) ?? NEED_REPO,
  },
  {
    id: 'gel', host: 'gel.flisk.si', name: 'Pull request guard', product: 'GEL', icon: '/icons/gel.svg', group: 'Check',
    read({ repo, results, busy }) {
      if (!repo) return NEED_REPO;
      const g = results.gel;
      if (!g) return busy ? plain('wait', 'Looking for the workflow') : plain('ready', 'Not checked yet');
      if (g.state !== 'ok') return plain('unknown', g.message ?? 'No answer');
      return g.found ? plain('on', 'Its workflow is in your repository', open('About', 'https://gel.flisk.si/')) : plain('todo', 'Not in this repository, or the repository is private', open('Install', 'https://gel.flisk.si/'));
    },
  },
  {
    id: 'pins', host: 'pin-check.flisk.si', name: 'Pinned actions', product: 'Actions Pin Check', icon: '/marks/pin-check.svg', group: 'Check',
    read: ({ repo, results, busy }) => (repo ? none(results.pins, 'No GitHub Actions found') ?? scored(results.pins, busy, { good: 80, noun: 'Every action is pinned', page: open('Report', 'https://pin-check.flisk.si/') }) : null) ?? NEED_REPO,
  },
  {
    id: 'versions', host: 'eol-check.flisk.si', name: 'Supported versions', product: 'Still Supported', icon: '/marks/eol-check.svg', group: 'Check',
    read: ({ repo, results, busy }) => (repo ? none(results.versions, 'No versions to check were found') ?? scored(results.versions, busy, { good: 80, noun: 'Every version is still supported', page: open('Report', 'https://eol-check.flisk.si/') }) : null) ?? NEED_REPO,
  },
  {
    id: 'mail', host: 'mail-score.flisk.si', name: 'Email', product: 'Email Domain Score', icon: '/marks/mail-score.svg', group: 'Check',
    read: ({ site, results, busy }) => (site ? none(results.mail, `No email on ${results.mail?.domain}`) ?? scored(results.mail, busy, { good: 80, noun: 'Your mail is set up well', page: open('Report', 'https://mail-score.flisk.si/') }) : null) ?? plain('ready', 'Add a website to check it'),
  },
];

export type Connected = Service & { wire: Wire };
export const readWires = (ctx: Known): Connected[] => SERVICES.map((s) => ({ ...s, wire: s.read({ results: {}, ...ctx }) }));
/** For a project's page: what needs attention, what works, and the rest. `hide` are services the setup shows already. */
export function splitWires(wires: Connected[], hide: string[] = []) {
  const shown = wires.filter((w) => !hide.includes(w.id));
  const is = (state: WireState) => shown.filter((w) => w.wire.state === state);
  // The checks are done by now, so what still waits is a new version that Ship is putting online. It is not folded away.
  const on = shown.filter((w) => w.wire.state === 'on' || w.wire.state === 'wait');
  return { todo: is('todo'), on, more: shown.filter((w) => !['todo', 'on', 'wait'].includes(w.wire.state)) };
}
export const countOn = (wires: Connected[]) => wires.filter((w) => w.wire.state === 'on').length;
