// The wires of the platform: every service a site can connect to, and what the live check says about each.
// To add a service, add an entry. `read(ctx)` is pure: { site, repo, results, busy, ship } in, one wire out.
//   action: a link { label, href }, or { label, opens } for a dialog of the platform. page: a second link.
//   state: 'on' (seen by the check) · 'todo' (checked, something to fix or install) · 'ready' (open, nothing to see)
//          'closed' (not open to everyone) · 'unknown' (could not be checked) · 'wait' (being checked)
import { shipPage } from './api.js';

const plain = (state, text, action) => ({ state, text, action });
const open = (label, href) => ({ label, href });
const NEED_REPO = plain('ready', 'Add a repository to use this');

function scored(result, busy, { good, page, noun }) {
  if (!result) return busy ? plain('wait', 'Checking') : null;
  if (result.state !== 'ok') return plain('unknown', result.message);
  const fixes = result.fixes?.length ? `Fix first: ${result.fixes.slice(0, 2).join(', ')}` : '';
  return { ...plain(result.score >= good ? 'on' : 'todo', result.score >= good && !fixes ? noun : fixes || noun, page), score: result.score };
}

// The service looked, and there is nothing to judge.
const none = (result, text) => (result?.none ? plain('ready', text) : null);

const SHIP_STEPS = ['Starting a computer', 'Getting the code', 'Building', 'Going online'];
// `ship` is what Ship says about this repository for the signed-in person. Without it (signed out, not a saved project) or when
// Ship cannot be asked, the button opens Ship itself, so a person is never stuck here.
function shipWire(repo, ship) {
  const link = open('Deploy', shipPage(repo));
  const ask = (label) => ({ label, opens: 'ship' });
  if (!ship) return plain('ready', 'Its computer sleeps 30 minutes after a deploy and wakes on a visit', link);
  if (ship.loading) return plain('wait', 'Asking Ship');
  if (ship.error) return plain('unknown', ship.error, link);
  const { app } = ship;
  if (app?.status === 'queued' || app?.status === 'running') return plain('wait', `${SHIP_STEPS[app.step ?? 0]}…`);
  if (app?.status === 'failed') return { ...plain('todo', app.reason || 'Ship has the log', ask('Try again')), word: 'Failed' };
  if (app?.status === 'live' || app?.sleeping) return { ...plain('on', app.sleeping ? `Asleep, wakes on a visit: ${app.domain}` : app.domain, ask('Manage')), page: open('Open', `https://${app.domain}`) };
  if (app?.status === 'stopped') return plain('ready', 'Stopped. Deploy to put it online again', ask('Deploy'));
  return plain('ready', 'Not online yet', ask('Deploy'));
}

export const SERVICES = [
  {
    id: 'ship', host: 'ship.flisk.si', name: 'Deploy', product: 'Ship', icon: '/marks/ship.svg', group: 'Run',
    about: 'Puts your repository online from its address',
    read: ({ repo, ship }) => (repo ? shipWire(repo, ship) : NEED_REPO),
  },
  {
    id: 'inference', host: 'inference.flisk.si', name: 'AI', product: 'Inference', icon: '/icons/flisk-inference.svg', group: 'Run',
    about: 'A free model for your app, with one key',
    read: () => plain('ready', 'Free, with a daily limit that everyone shares', open('Get a key', 'https://inference.flisk.si/')),
  },
  {
    id: 'fleet', host: 'fleet.flisk.si', name: 'Computers for agents', product: 'Fleet', icon: '/icons/fleet.svg', group: 'Run',
    about: 'Linux machines on provider accounts you own',
    read: () => plain('ready', 'You pay your own provider. Flisk adds no fee', open('Get a key', 'https://fleet.flisk.si/developers')),
  },
  {
    id: 'connectors', host: 'connectors.flisk.si', name: 'Connections', product: 'Connectors', icon: '/marks/connectors.svg', group: 'Run',
    about: 'GitHub, Slack, Notion and others, with your consent',
    read: () => plain('ready', 'Kept in your Flisk Account', open('Manage', 'https://account.flisk.si/')),
  },
  {
    id: 'analytics', host: 'analytics.flisk.si', name: 'Analytics', product: 'Flisk Analytics', icon: '/icons/flisk-analytics.svg', group: 'Watch',
    about: 'Who visits your site, without cookies',
    read({ site, results, busy }) {
      const seen = results.site?.analytics;
      const invite = open('About', 'https://analytics.flisk.si/');
      if (!site) return plain('closed', 'Invite only for now', invite);
      if (!results.site) return busy ? plain('wait', 'Looking for the tag') : plain('closed', 'Invite only for now', invite);
      if (!seen) return plain('unknown', 'The page could not be read');
      if (!seen.found) return plain('closed', 'No tag in the page. Invite only for now', invite);
      const other = seen.domain && seen.domain !== site.split('/')[0];
      return plain('on', other ? `The tag counts for ${seen.domain}` : 'The tag is in your page', open('Open', 'https://analytics.flisk.si/'));
    },
  },
  {
    id: 'traces', host: 'traces.flisk.si', name: 'Errors and slow calls', product: 'Traces', icon: '/icons/traces.svg', group: 'Watch',
    about: 'What broke in production',
    read: () => plain('closed', "Open to Flisk's own apps only, for now", open('About', 'https://traces.flisk.si/')),
  },
  {
    id: 'stars', host: 'ranker.flisk.si', name: 'Stars', product: 'Ranker', icon: '/icons/ranker.svg', group: 'Watch',
    about: 'Your stars, next to products like yours',
    read({ repo, results, busy }) {
      if (!repo) return NEED_REPO;
      const s = results.stars;
      if (!s) return busy ? plain('wait', 'Asking Ranker') : plain('ready', 'Not checked yet');
      if (s.state !== 'ok') return plain('unknown', s.message);
      return s.found ? plain('on', `${s.stars.toLocaleString('en')} stars on Ranker`, open('Open', 'https://ranker.flisk.si/')) : plain('ready', 'Not on Ranker yet', open('Add it', 'https://ranker.flisk.si/'));
    },
  },
  {
    id: 'citable', host: 'citable.flisk.si', name: 'Found by AI', product: 'Citable', icon: '/icons/citable.svg', group: 'Check',
    about: 'Can AI answers read and cite your site',
    read: ({ site, results, busy }) => (site ? scored(results.citable, busy, { good: 80, noun: 'AI answers can cite this site', page: open('Report', `https://citable.flisk.si/${site.split('/')[0]}`) }) : null) ?? plain('ready', 'Add a website to check it'),
  },
  {
    id: 'preview', host: 'link-preview.flisk.si', name: 'Shared links', product: 'Link Preview', icon: '/marks/link-preview.svg', group: 'Check',
    about: 'How your link looks in Slack, X and others',
    read: ({ site, results, busy }) => (site ? scored(results.preview, busy, { good: 80, noun: 'Links look right when shared', page: open('Report', 'https://link-preview.flisk.si/') }) : null) ?? plain('ready', 'Add a website to check it'),
  },
  {
    id: 'readme', host: 'readme.flisk.si', name: 'README', product: 'README Score', icon: '/icons/readme-checker.svg', group: 'Check',
    about: 'Is your README clear, with a fix for each miss',
    read: ({ repo, results, busy }) => (repo ? scored(results.readme, busy, { good: 80, noun: 'A clear README', page: open('Report', `https://readme.flisk.si/${repo}`) }) : null) ?? NEED_REPO,
  },
  {
    id: 'gel', host: 'gel.flisk.si', name: 'Pull request guard', product: 'GEL', icon: '/icons/gel.svg', group: 'Check',
    about: 'Stops leaked keys and dead links before a merge',
    read({ repo, results, busy }) {
      if (!repo) return NEED_REPO;
      const g = results.gel;
      if (!g) return busy ? plain('wait', 'Looking for the workflow') : plain('ready', 'Not checked yet');
      if (g.state !== 'ok') return plain('unknown', g.message);
      return g.found ? plain('on', 'Its workflow is in your repository', open('About', 'https://gel.flisk.si/')) : plain('todo', 'Not in this repository, or the repository is private', open('Install', 'https://gel.flisk.si/'));
    },
  },
  {
    id: 'pins', host: 'pin-check.flisk.si', name: 'Pinned actions', product: 'Actions Pin Check', icon: '/marks/pin-check.svg', group: 'Check',
    about: 'Can a GitHub Action change under you',
    read: ({ repo, results, busy }) => (repo ? none(results.pins, 'No GitHub Actions found') ?? scored(results.pins, busy, { good: 80, noun: 'Every action is pinned', page: open('Report', 'https://pin-check.flisk.si/') }) : null) ?? NEED_REPO,
  },
  {
    id: 'versions', host: 'eol-check.flisk.si', name: 'Supported versions', product: 'Still Supported', icon: '/marks/eol-check.svg', group: 'Check',
    about: 'Runtimes past their end of life',
    read: ({ repo, results, busy }) => (repo ? none(results.versions, 'No versions to check were found') ?? scored(results.versions, busy, { good: 80, noun: 'Every version is still supported', page: open('Report', 'https://eol-check.flisk.si/') }) : null) ?? NEED_REPO,
  },
  {
    id: 'mail', host: 'mail-score.flisk.si', name: 'Email', product: 'Email Domain Score', icon: '/marks/mail-score.svg', group: 'Check',
    about: 'Does your mail arrive, or go to spam',
    read: ({ site, results, busy }) => (site ? none(results.mail, `No email on ${results.mail?.domain}`) ?? scored(results.mail, busy, { good: 80, noun: 'Your mail is set up well', page: open('Report', 'https://mail-score.flisk.si/') }) : null) ?? plain('ready', 'Add a website to check it'),
  },
];

export const readWires = (ctx) => SERVICES.map((s) => ({ ...s, wire: s.read({ results: {}, ...ctx }) }));
export const countOn = (wires) => wires.filter((w) => w.wire.state === 'on').length;
