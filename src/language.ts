// Which language the platform speaks (docs/adr/0016). English is in the code; Ukrainian is put over it by uk.ts, which only its readers load.
export type Lang = 'en' | 'uk';
const KEY = 'platform_lang';

/** The choice of the person, then the first language of the browser. `store` and `languages` are given in tests. */
export function pickLanguage(chosen: string | null | undefined, languages: readonly string[]): Lang {
  if (chosen === 'uk' || chosen === 'en') return chosen;
  return /^uk\b/i.test(languages[0] ?? '') ? 'uk' : 'en';
}

const inBrowser = typeof document !== 'undefined';
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } }; // storage can be turned off

/** ?lang=uk in a link wins, so a person can send the platform to somebody in a language. Then it is the choice of that browser too. */
function read(): Lang {
  if (!inBrowser) return 'en';
  const url = new URL(location.href);
  const asked = url.searchParams.get('lang');
  if (asked === 'uk' || asked === 'en') {
    try { localStorage.setItem(KEY, asked); } catch { return asked; } // without storage the address has to keep it
    url.searchParams.delete('lang');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    return asked;
  }
  return pickLanguage(stored(), navigator.languages);
}

export const LANG: Lang = read();

/** The names the person gave: a project called "Links" stays "Links". */
const names = new Set<string>();
export const keepNames = (all: string[]) => { for (const name of all) names.add(name); };
export const isName = (text: string) => names.has(text);

/** The text in the language of the page, for what is compared and not shown, such as search words. uk.ts sets it. */
let inOther: (text: string) => string | undefined = () => undefined;
export const setSay = (say: typeof inOther) => { inOther = say; };
export const say = (text: string) => inOther(text) ?? text;

/** The menu item leads here: the same page in the other language. */
export const otherLanguage = LANG === 'uk' ? { label: 'English', lang: 'en' } : { label: 'Українська', lang: 'uk' };
export const inLanguage = (lang: string, path: string, query: URLSearchParams) => {
  const next = new URLSearchParams(query);
  next.set('lang', lang);
  return `${path}?${next}`;
};
