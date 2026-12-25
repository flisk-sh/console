// The Ukrainian platform. React, Astryx and the Worker write English, and this puts the Ukrainian over it before the browser paints
// (docs/adr/0016). React compares with what it wrote itself, so it does not notice, and a new English text is translated again.
import { isName, setSay } from './language.ts';
import { translator } from './translate.ts';
import { words } from './uk-words.ts';

const ATTRIBUTES = ['aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'title', 'alt', 'placeholder'];
// Code, what a person typed, and what says that it is not for translation. Not `pre`: CodeBlock is one with its title inside, and its code
// is in `code`.
const NAMES = '[translate=no], [data-translate=no]';
export const LEAVE = 'code, textarea, script, style, [contenteditable=true], [translate=no], [data-translate=no]';

const translate = translator(words, isName);
const hasLatin = (text: string) => /[A-Za-z]{2}/.test(text);

function text(node: Text) {
  if (!hasLatin(node.data) || node.parentElement?.closest(LEAVE)) return;
  const to = translate(node.data);
  if (to !== undefined && to !== node.data) node.data = to;
}
function attributes(el: Element) {
  for (const name of ATTRIBUTES) {
    const value = el.getAttribute(name);
    if (!value || !hasLatin(value) || el.closest(NAMES)) continue;
    const to = translate(value);
    if (to !== undefined && to !== value) el.setAttribute(name, to);
  }
}
function all(root: Node) {
  if (root instanceof Text) { text(root); return; }
  if (!(root instanceof Element)) return;
  attributes(root);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const { currentNode: node } = walk; if (node instanceof Text) text(node); else if (node instanceof Element) attributes(node); }
}

export function speakUkrainian() {
  document.documentElement.lang = 'uk';
  setSay(translate);
  all(document.head.querySelector('title') ?? document.head);
  all(document.body);
  const watch = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.target instanceof Text) text(c.target);
      else if (c.type === 'attributes' && c.target instanceof Element) attributes(c.target);
      else c.addedNodes.forEach(all);
    }
  });
  const what = { subtree: true, childList: true, characterData: true };
  watch.observe(document.head, what); // the title of the tab
  watch.observe(document.body, { ...what, attributes: true, attributeFilter: ATTRIBUTES });
}
