// Turns what a person typed into a public web address, or null. This is the rule that keeps the live check away from
// private places (docs/adr/0003-live-checks.md): https on the normal port, a real public name, never an IP address.
const PRIVATE_SUFFIX = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|private|test|example|invalid|onion|arpa)$/;
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export function isPublicHost(host) {
  if (host.length > 253 || PRIVATE_SUFFIX.test(host)) return false;
  const labels = host.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return false;
  // The last label of an IPv4 address is a number. A top-level domain never is.
  return /^(xn--[a-z0-9-]+|[a-z]{2,63})$/.test(labels.at(-1));
}

/** { url, host, site } for a typed site such as "Example.com/shop", or null. A query and a fragment are dropped. */
export function parseSite(input) {
  const text = String(input ?? '').trim();
  if (!text || text.length > 500) return null;
  let u;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.port || u.username || u.password || !isPublicHost(u.hostname)) return null;
  const path = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '');
  return { url: `https://${u.hostname}${path || '/'}`, host: u.hostname, site: `${u.hostname}${path}` };
}

/** The domain Flisk Analytics knows a website by: its host without www. It keeps one entry for a whole domain, never for a page. */
export const analyticsDomain = (site) => String(site ?? '').split('/')[0].toLowerCase().replace(/^www\./, '');
/** Does a tag for `domain` count this website? Analytics takes a visit from that domain and from the names under it, and drops any other. */
export const tagCounts = (domain, site) => {
  const host = analyticsDomain(site);
  const named = analyticsDomain(domain);
  return Boolean(named) && (host === named || host.endsWith(`.${named}`));
};
/** An address many people share, so no one person can add it to Analytics. */
export const isSharedHost = (site) => analyticsDomain(site) === 'pages.flisk.si';
/** A short name of an app on Ship, <name>.flisk.sh. Analytics takes the long address only and refuses these (flisk-sh/analytics src/claim.js). */
export const isShortHost = (site) => analyticsDomain(site).endsWith('.flisk.sh');
/** An app that Ship runs, by its long address or its short name. */
export const isShipHost = (site) => analyticsDomain(site).endsWith('.app.flisk.si') || isShortHost(site);

/** "owner/name" for a typed repository or a github.com address, or null. */
export function parseRepo(input) {
  const text = String(input ?? '').trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^git@github\.com:/i, '');
  const [owner, raw] = text.split(/[/?#]/);
  const name = raw?.replace(/\.git$/, '');
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner || '') || !/^[A-Za-z0-9._-]{1,100}$/.test(name || '') || /^\.+$/.test(name)) return null;
  return `${owner}/${name}`;
}
