import { isSharedHost, isShortHost } from '../worker/hosts.js';

/** Where the visitors of a website are read. '' when they cannot be counted: no website, or an address that many people share. */
export const visitorsPath = (site: string) => (site && !isSharedHost(site) && !isShortHost(site) ? `/api/visitors?${new URLSearchParams({ site })}` : '');
