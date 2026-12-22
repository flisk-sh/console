// The lint rules are the promise "100% Astryx", so each way around them is tried here.
import { expect, test } from 'bun:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const wrap = (jsx: string, before = '') => `import { Card } from '@astryxdesign/core/Card';\n${before}\nexport const X = () => ${jsx};\nexport const keep = Card;\n`;
async function rules(code: string, filePath = 'src/pages/Try.tsx') {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? m.message);
}

const HTML: Record<string, string> = {
  'a tag': wrap('<div />'),
  'a tag inside a component': wrap('<Card><span>hi</span></Card>'),
  'a picture drawn by hand': wrap('<svg><path d="M0 0" /></svg>'),
  'a custom element': wrap('<my-thing />'),
  'a tag behind a name': wrap('<Tag />', "const Tag = 'div';"),
  'a tag chosen later': wrap('<Tag />', "const Tag = Math.random() > 1 ? 'a' : Card;"),
  'as="section"': wrap('<Card as="section" />'),
  'createElement': "import { createElement } from 'react';\nexport const x = createElement('div');\n",
  'React.createElement': "import * as React from 'react';\nexport const x = React.createElement('div');\n",
  'document.createElement': "export const x = () => document.createElement('div');\n",
  'inner HTML as a prop': wrap("<Card dangerouslySetInnerHTML={{ __html: 'x' }} />"),
  'inner HTML in an object': "export const p = { dangerouslySetInnerHTML: { __html: 'x' } };\n",
  'innerHTML': "export const f = (e: Element) => { e.innerHTML = 'x'; };\n",
  'insertAdjacentHTML': "export const f = (e: Element) => e.insertAdjacentHTML('beforeend', 'x');\n",
};
for (const [name, code] of Object.entries(HTML)) test(`no HTML: ${name}`, async () => expect(await rules(code)).toContain('astryx-only/no-html'));

const STYLE: Record<string, string> = {
  className: wrap('<Card className="a" />'),
  style: wrap('<Card style={{ color: "red" }} />'),
  xstyle: wrap('<Card xstyle={undefined} />'),
  containerStyle: wrap('<Card containerStyle={{}} />'),
  'a stylesheet': "import './mine.css';\n",
  'an Astryx stylesheet outside the theme file': "import '@astryxdesign/core/astryx.css';\n",
};
for (const [name, code] of Object.entries(STYLE)) test(`no style of our own: ${name}`, async () => expect(await rules(code)).toContain('astryx-only/no-own-style'));

for (const from of ['@mui/material', 'lucide-react', '@stylexjs/stylex', 'recharts', 'react-dom']) {
  test(`no other UI library: ${from}`, async () => expect(await rules(`import * as x from '${from}';\nexport const y = x;\n`)).toContain('astryx-only/only-astryx'));
}

test('a comment cannot switch a rule off', async () => {
  expect(await rules(wrap('<div />', '/* eslint-disable */'))).toContain('astryx-only/no-html');
  expect(await rules(`// eslint-disable-next-line astryx-only/no-html\nexport const X = () => <div />;\n`)).toContain('astryx-only/no-html');
});

test('Astryx itself is fine', async () => expect(await rules(wrap('<Card padding={4}>hi</Card>'))).toEqual([]));
