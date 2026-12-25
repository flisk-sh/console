// Days as a person reads them, in the language of the page.
import { LANG } from './language.ts';

const locale = LANG === 'uk' ? 'uk' : 'en-GB';
/** "24 December", in the browser's own time zone. */
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
/** "24 Dec" for a day that a service counts in UTC, "2026-12-24". */
export const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
