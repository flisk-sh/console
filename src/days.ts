// Days as a person reads them, in the language of the page.
import { LANG } from './language.ts';

const locale = LANG === 'uk' ? 'uk' : 'en-GB';
/** "24 December", in the browser's own time zone. */
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
/** "12 minutes ago" on the first day, then the day itself. The first minute counts as one, so it never says "0 minutes ago", or "in 2 minutes" when a clock is behind. */
export function agoOf(iso: string, now = Date.now()) {
  const minutes = Math.max(1, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes >= 24 * 60) return dayOf(iso);
  const words = new Intl.RelativeTimeFormat(locale);
  return minutes < 60 ? words.format(-minutes, 'minute') : words.format(-Math.floor(minutes / 60), 'hour');
}
/** "24 Dec" for a day that a service counts in UTC, "2026-12-24". */
export const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
