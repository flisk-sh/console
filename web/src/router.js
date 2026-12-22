// The platform has six pages, so the browser's own history is enough: a click on a link to one of them changes the
// address without loading the page again. Every link stays a real link (new tab, copy, middle click).
import { useSyncExternalStore } from 'react';

const PAGE = /^\/(check|services|connect|compare|p\/[a-f0-9-]{36})?$/;
const tell = () => dispatchEvent(new Event('flisk:route'));

export function go(to, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  tell();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !PAGE.test(url.pathname) || (url.hash && url.pathname === location.pathname)) return;
  e.preventDefault();
  if (url.href !== location.href) go(url.pathname + url.search);
});

const subscribe = (fn) => { addEventListener('popstate', fn); addEventListener('flisk:route', fn); return () => { removeEventListener('popstate', fn); removeEventListener('flisk:route', fn); }; };
export function useRoute() {
  const here = useSyncExternalStore(subscribe, () => location.pathname + location.search);
  const url = new URL(here, location.origin);
  return { path: url.pathname, query: url.searchParams };
}
