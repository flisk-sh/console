// What a person (or a Flisk service for a person) may type into a project, checked once for every way in. The Account object
// trusts what comes out of here. The rules are in flisk-sh/connectors ADR 0151.
import { isPublicHost, parseRepo, parseSite } from './hosts.js';

export const MAX_LINKS = 8;
export const LINK_KINDS = ['x', 'linkedin', 'youtube', 'instagram', 'mastodon', 'other'];
export const NAME_CHARS = 60;

/** A public https page for a link, or null. A port, a password and a fragment are refused or dropped; the path and query stay. */
export function parseLink(input) {
  const text = String(input ?? '').trim();
  if (!text || text.length > 300) return null;
  let u;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.port || u.username || u.password || !isPublicHost(u.hostname)) return null;
  return `https://${u.hostname}${u.pathname}${u.search}`;
}

/** { links } for up to eight { kind, url }, or { error } in words. The same page twice is kept once. */
export function readLinks(list) {
  if (!Array.isArray(list)) return { error: 'Links must be a list.' };
  if (list.length > MAX_LINKS) return { error: `You can keep ${MAX_LINKS} links.` };
  const links = [];
  for (const item of list) {
    if (!LINK_KINDS.includes(item?.kind)) return { error: 'Pick what each link is: X, LinkedIn, YouTube, Instagram, Mastodon or other.' };
    const url = parseLink(item.url);
    if (!url) return { error: 'A link must be a public https page, like https://example.com/page.' };
    if (!links.some((l) => l.url === url)) links.push({ kind: item.kind, url });
  }
  return { links };
}

const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_CHARS);

/** The site and the repo of a body: { site, repo } (each '' when not given), or { error }. */
function readTarget(body) {
  const site = body?.site ? parseSite(body.site) : null;
  const repo = body?.repo ? parseRepo(body.repo) : null;
  if (body?.site && !site) return { error: 'That does not look like a public website address.' };
  if (body?.repo && !repo) return { error: 'Write the repository as owner/name.' };
  return { site: site?.site ?? '', repo: repo ?? '', host: site?.host };
}

/** A new project from a body { site, repo, name }, or { error }. It has a site or a repo, and no links. */
export function readNew(body, now) {
  const t = readTarget(body);
  if (t.error) return t;
  if (!t.site && !t.repo) return { error: 'Give a website or a repository.' };
  // A person's page on a shared address is named by its last part: pages.flisk.si/@lena/salon-lena is "salon-lena". A short path such as
  // example.com/en is still example.com.
  const parts = t.site.split('/').slice(1).filter(Boolean);
  const page = parts.length > 1 ? parts.at(-1) : '';
  const name = cleanName(body?.name) || cleanName(page) || t.host || t.repo.split('/')[1];
  return { project: { id: crypto.randomUUID(), name, site: t.site, repo: t.repo, links: [], created: now } };
}

/** The changes of a body, with only the fields it has: { change: { name?, site?, repo?, links? } }, or { error }. '' clears a site or a repo. */
export function readEdit(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Send the fields to change.' };
  const change = {};
  if ('name' in body) {
    change.name = cleanName(body.name);
    if (!change.name) return { error: 'Give the project a name.' };
  }
  for (const field of ['site', 'repo']) {
    if (!(field in body)) continue;
    if (body[field] === '' || body[field] === null) change[field] = '';
    else {
      const t = readTarget({ [field]: body[field] });
      if (t.error) return t;
      change[field] = t[field];
    }
  }
  if ('links' in body) {
    const l = readLinks(body.links);
    if (l.error) return l;
    change.links = l.links;
  }
  return Object.keys(change).length ? { change } : { error: 'Send the fields to change.' };
}
