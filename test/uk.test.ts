// The platform in Ukrainian (docs/adr/0016): nothing that a person can read is forgotten, and a name stays a name.
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { analyticsTag, samples } from '../src/samples.ts';
import { inLanguage, pickLanguage } from '../src/language.ts';
import { translator } from '../src/translate.ts';
import { LEAVE } from '../src/uk.ts';
import { words } from '../src/uk-words.ts';
import { allTexts } from './texts.ts';

const translate = translator(words);

// Not for a visitor: SQL, headers, what goes to the log or to another service, and the messages of the linter and the build.
const INSIDE = /^The person works on |^Its (?:website|code): |^(?:SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP) |Path=\/|^\{\}=|_(?:mode|sidebar|practice)$|flisk_\{\}|"alg"|Ed25519|EdDSA|Bearer|max-age|SESSION_SECRET|ServiceJwtError|service token|the store answered|^a (?:request|practice session|secret)|^(?:no|not|give|too many)\b(?! practice)[a-z ]*$|remove\(\)|\{\{|Astryx|stylesheet|index\.html has no|needs (?:the Portal|ProjectsProvider)|have no screen|^base is one part|^The first screen has part|^#|^git init|^np[mx] |^Error$|^transform \d+ms/;
// Answers for account.flisk.si and other services, never on a screen of the platform.
const FOR_SERVICES = new Set(['Method not allowed.', 'Use GET or POST.', 'Use POST or DELETE.', 'Use GET or DELETE.', 'This token is not accepted here.', 'Only account.flisk.si can ask this.', 'The token does not say the GitHub id.', 'The data could not be read.', 'This token was used before.', 'Too many deletions in this hour. Try again later.', 'Not everything could be stopped or deleted. Try again.', "Copies in our provider's backups", 'They cannot be deleted one by one. They expire by themselves.', 'Links must be a list.', 'Send the fields to change.']);
// Names of products and companies.
const NAMES = new Set(['Flisk Chat', 'Flisk Ship', 'Flisk Fleet', 'Citable, Link Preview, README Score, Email Score', 'Flisk Inference', 'Flisk Analytics', 'Fleet', 'LinkedIn', 'YouTube', 'Instagram', 'Mastodon', 'Google Cloud', 'Vercel', 'Netlify', 'Render', 'Fly.io', 'GitHub Pages', 'Cloudflare', 'Flisk', 'Flisk Platform', 'Flisk Business', 'React', 'Next.js', 'React + API', 'Vue', 'Angular', 'AdonisJS', 'GitHub CLI', 'Ship', 'Dockerfile', 'Citable', 'Link Preview', 'README Score', 'Email Domain Score', 'Actions Pin Check', 'Still Supported', 'Ranker', 'Українська', 'English', 'Flisk {}', 'Remove {}' /* the title of an issue on GitHub */]);
// Sentences that the code puts together from the pieces on the left. Each is written as a person reads it.
const JOINED: Record<string, string[]> = {
  '{} more than in the 7 days before': ['12 more than in the 7 days before'],
  '{} fewer than in the 7 days before': ['12 fewer than in the 7 days before'],
  '{} answers{}': ['ada.dev answers', 'ada.dev answers, from Vercel'],
  '. New version: {}': ['On Ship: a-b.app.flisk.si. New version: building…'],
  'On Ship, asleep until the next visit': ['On Ship, asleep until the next visit: a-b.app.flisk.si'],
  'On Ship': ['On Ship: a-b.app.flisk.si'],
  'Starting a computer': ['Starting a computer…', 'starting a computer…'],
  'Getting the code': ['Getting the code…', 'getting the code…'],
  Building: ['Building…', 'building…'],
  'Going online': ['Going online…', 'going online…'],
  'Step {} of {}: {}. It takes a few minutes, and goes on when you leave this page.': ['Step 2 of 4: getting the code. It takes a few minutes, and goes on when you leave this page.'],
  '{} of {}{}': ['1 of 4 done', '1 of 4'],
  '{} of 100': ['85 of 100'],
  'More services ({})': ['More services (7)'],
  'Answered in {} ms{}.': ['Answered in 90 ms.', 'Answered in 90 ms, from Vercel.', 'Answered in 90 ms. Checked at 14:05.', 'Answered in 90 ms. Checking…', 'Answered in 90 ms, from Vercel. Checked at 14:05.'],
  '{}Checking…': ['Checking…', 'Answered in 90 ms, from Vercel. Checking…'],
  '{}{} of {} connected{}.': ['3 of 14 connected.', 'Answered in 90 ms, from Vercel. 3 of 14 connected, checked at 14:05.', 'The site did not answer in 10 seconds. 3 of 14 connected, checked at 14:05.'],
  ', checked at {}': ['3 of 14 connected, checked at 14:05.'],
  'A provider is a company that lends you a small computer. Your app {} there, in an account that is yours, on its free plan. You connect it once, for all your apps.': ['runs', 'is built'].map((how) => `A provider is a company that lends you a small computer. Your app ${how} there, in an account that is yours, on its free plan. You connect it once, for all your apps.`),
  'is built': ['It is built on a computer in your own provider account, on its free plan. The provider can bill you if you go past that plan.'],
  'It {} on a computer in your own provider account, on its free plan. The provider can bill you if you go past that plan.{}': ['', ' Ship keeps the finished files, so the app does not sleep.', ' The computer stops 30 minutes after a deploy and starts again on a visit.'].map((more) => `It runs on a computer in your own provider account, on its free plan. The provider can bill you if you go past that plan.${more}`),
  'The computer stops {} minutes after a deploy and starts again on a visit.': ['The computer stops 30 minutes after a deploy and starts again on a visit.'],
  'Commit and push. {} deploys a push by itself within a few minutes. You can also deploy it yourself.': ['Ship', 'While the app is awake, Ship'].map((who) => `Commit and push. ${who} deploys a push by itself within a few minutes. You can also deploy it yourself.`),
  'While the app is awake, Ship': ['Commit and push. While the app is awake, Ship deploys a push by itself within a few minutes. You can also deploy it yourself.'],
  'Put it online, with Ship or Pages.': ['1. Put it online, with Ship or Pages.'],
  'Save the address it gets.': ['2. Save the address it gets.'],
  'Count your visits with Flisk Analytics.': ['3. Count your visits with Flisk Analytics.'],
  '{} already uses this {}.': ['My shop already uses this website.', 'My shop already uses this repository.'],
  'You can start {} practice sessions a day. Try again tomorrow, or use the one you have.': ['You can start 5 practice sessions a day. Try again tomorrow, or use the one you have.'],
  'You can keep {} projects. Remove one first.': ['You can keep 50 projects. Remove one first.'],
  'You can keep {} links.': ['You can keep 8 links.'],
};

const isUkrainian = (text: string) => { const to = translate(text); return to !== undefined && /\p{Script=Cyrillic}/u.test(to); };

test('every text a person can read has its Ukrainian in src/uk-words.ts', () => {
  const missing = [...allTexts()].filter(([t]) => !INSIDE.test(t) && !FOR_SERVICES.has(t) && !NAMES.has(t))
    .filter(([t]) => !(JOINED[t] ?? [t.replaceAll('{}', 'x-1')]).every(isUkrainian)).map(([t, file]) => `${file}: ${t}`);
  expect(missing).toEqual([]);
});

test('the words around the code to copy are translated, and the code is not touched', () => {
  for (const s of samples({ site: 'ada.dev', repo: 'ada/shop' })) {
    for (const t of [s.name, s.text, s.link?.label, ...s.code.map((c) => c.title)]) if (t && !/^[\w.]+\.js$/.test(t)) expect([t, isUkrainian(t)]).toEqual([t, true]);
  }
  expect(translate(analyticsTag('ada.dev'))).toBeUndefined();
});

test('the title of a code block is translated, and its code is not', () => {
  const html = renderToStaticMarkup(createElement(CodeBlock, { title: 'A second terminal, in the folder my-app', language: 'bash', code: 'git-init' }));
  const isLeft = (part: string) => {
    const open: string[] = [];
    for (const [, end, tag] of html.slice(0, html.indexOf(part)).matchAll(/<(\/?)([a-z][a-z0-9]*)[^>]*>/g)) if (end) open.pop(); else if (tag && !['img', 'br', 'input'].includes(tag)) open.push(tag);
    return open.some((tag) => LEAVE.split(', ').includes(tag));
  };
  expect(isLeft('A second terminal')).toBe(false);
  expect(isLeft('git-init')).toBe(true);
});

test('a translation has the parts of its English text, and says nothing about he or she', () => {
  for (const [from, to] of Object.entries(words)) {
    const parts = (from.match(/\{n?\}/g) ?? []).length;
    for (let i = 0; i < parts; i++) expect(to, from).toContain(`{${i}`);
    for (const [, i] of to.matchAll(/\{(\d)/g)) expect(Number(i), from).toBeLessThan(parts);
    expect(to, from).not.toMatch(/(?<!\p{L})[Тт]и (?:не )?\p{L}+(?:в|ла|вся|лася)(?!\p{L})/u);
  }
});

test('a translation keeps the numbers of its English text, such as how long an app stays awake', () => {
  const numbers = (text: string) => (text.replace(/\{[^}]*\}/g, '').replace(/(?<=\d)[,\s](?=\d{3})/g, '').match(/\d+/g) ?? []).sort();
  for (const [from, to] of Object.entries(words)) expect(numbers(to), from).toEqual(numbers(from));
});

test('the name of a project is never translated, also inside a sentence', () => {
  const own = translator(words, (t) => t === 'Links');
  expect(own('Links')).toBeUndefined();
  expect(own('Remove Links?')).toBe('Прибрати Links?');
  expect(own('Links · Flisk Platform')).toBeUndefined();
  expect(translate('Services · Flisk Platform')).toBe('Сервіси · Flisk Platform');
  expect(translate('Ada and Bob')).toBeUndefined();
  expect(translate('constructor')).toBeUndefined();
});

test('numbers get the right word, and spaces stay', () => {
  for (const [n, word] of [[1, 'проєкт'], [3, 'проєкти'], [5, 'проєктів'], [11, 'проєктів'], [21, 'проєкт'], [50, 'проєктів']]) expect(translate(`You can keep ${n} projects. Remove one first.`)).toBe(`Можна мати ${n} ${word}. Спершу прибери один.`);
  expect(translate(' Save ')).toBe(' Зберегти ');
  expect(translate('Open ')).toBe('Відкрий ');
  expect(translate('Open')).toBe('Відкрити');
});

test('the choice of the person wins, then the first language of the browser', () => {
  expect(pickLanguage('en', ['uk-UA'])).toBe('en');
  expect(pickLanguage('uk', ['en'])).toBe('uk');
  expect(pickLanguage(null, ['uk-UA', 'en'])).toBe('uk');
  expect(pickLanguage(null, ['en-GB', 'uk'])).toBe('en');
  expect(pickLanguage('klingon', [])).toBe('en');
  expect(inLanguage('uk', '/start', new URLSearchParams('with=next'))).toBe('/start?with=next&lang=uk');
});
