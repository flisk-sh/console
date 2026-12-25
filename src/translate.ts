// English in, another language out (docs/adr/0016). The same rules as web/translate.js in flisk-sh/learn.
//   'Open the site': 'Відкрити сайт'                       the whole text
//   'Remove {}?': 'Прибрати {0}?'                          {} is any text. It is translated too, when it is known
//   '{n} links': '{0} {0:посилання|посилання|посилань}'    {n} is a number, and {0:one|few|many} is the word that goes with it
// "a · b" and "One. Two." are looked up part by part when the whole is not known.
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function plural(n: number, [one = '', few = '', many = '']: string[]) {
  const ten = n % 10;
  const hundred = n % 100;
  if (ten === 1 && hundred !== 11) return one;
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many;
}

/** A function that gives the translation of one text, or undefined when there is none. Spaces around the text stay.
 *  `isName` says which texts belong to the person, such as the name of a project: these are never translated. */
export function translator(words: Record<string, string>, isName: (text: string) => boolean = () => false) {
  const whole = new Map<string, string>();
  const patterns: { to: string; size: number; is: RegExp }[] = [];
  for (const [from, to] of Object.entries(words)) {
    if (!/\{n?\}/.test(from)) { whole.set(from, to); continue; }
    const parts = from.split(/(\{n?\})/).map((p) => (p === '{}' ? '([\\s\\S]+?)' : p === '{n}' ? '(\\d+)' : escaped(p)));
    patterns.push({ to, size: from.replace(/\{n?\}/g, '').length, is: new RegExp(`^${parts.join('')}$`) });
  }
  patterns.sort((a, b) => b.size - a.size); // the pattern that says the most is tried first

  const byPattern = (text: string): string | undefined => {
    for (const { is, to } of patterns) {
      const got = is.exec(text);
      if (!got) continue;
      return to.replace(/\{(\d)(?::([^}]*))?\}/g, (_, i: string, forms?: string) => {
        const part = got[Number(i) + 1] ?? '';
        return forms ? plural(Number(part), forms.split('|')) : find(part) ?? part;
      });
    }
    return undefined;
  };
  const find = (text: string): string | undefined => {
    if (isName(text)) return undefined;
    const known = whole.get(text) ?? byPattern(text);
    if (known !== undefined) return known;
    for (let i = text.indexOf('. '); i > 0; i = text.indexOf('. ', i + 1)) {
      const bare = whole.get(text.slice(0, i));
      const one = whole.get(text.slice(0, i + 1)) ?? (bare && `${bare}.`) ?? byPattern(text.slice(0, i + 1));
      const rest = one && find(text.slice(i + 2));
      if (rest) return `${one} ${rest}`;
    }
    if (!text.includes(' · ')) return undefined;
    const parts = text.split(' · ');
    const found = parts.map(find);
    return found.some((p) => p !== undefined) ? parts.map((p, i) => found[i] ?? p).join(' · ') : undefined;
  };
  return (text: string): string | undefined => {
    if (whole.has(text) && !isName(text)) return whole.get(text);
    const [, before = '', middle = '', after = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
    const to = middle ? find(middle.replace(/\s+/g, ' ')) : undefined;
    return to === undefined ? undefined : before + to + after;
  };
}
