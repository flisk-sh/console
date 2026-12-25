// Every text of the platform that a person can read, taken from the source with the TypeScript parser. test/uk.test.ts uses it to find a
// text without a translation. A part that the code fills in is `{}`, as in src/uk.ts.
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(ROOT + path, 'utf8');
const files = (dir: string): string[] => readdirSync(ROOT + dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.(tsx?|js)$/.test(f.name) ? [`${dir}/${f.name}`] : []));

// Properties whose value is a setting, a path or code, and never a sentence.
const SETTINGS = new Set(['variant', 'size', 'type', 'status', 'color', 'width', 'height', 'shape', 'gap', 'align', 'justify', 'wrap', 'rel', 'target', 'href', 'src', 'icon', 'startIcon', 'to', 'path', 'id', 'key', 'purpose', 'language', 'code', 'autoComplete', 'autoCapitalize', 'inputMode', 'enterKeyHint', 'method', 'credentials', 'content-type', 'url', 'host', 'product', 'words', 'weight', 'vAlign', 'hAlign', 'layout', 'edge', 'level', 'slug', 'state', 'group', 'opens', 'is']);
const isSentence = (s: string) => /[A-Za-z]{2}/.test(s) && (/^[A-Z{][^/]*[a-z]/.test(s) || /[a-z]{2,}[,.]? [a-z]/i.test(s)) && !/^(https?:|\/|[a-z-]+=|\w+\/\w)/.test(s) && !/[;{]\s*$|^M\d|^\(max-|^<|=>|\b(?:const|import|await)\b/.test(s.replace(/\{\}/g, ''));

function textsOf(path: string): Set<string> {
  const found = new Set<string>();
  const source = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : path.endsWith('.js') ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const add = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); if (isSentence(t)) found.add(t); };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) && SETTINGS.has(node.name.getText(source).replace(/['"]/g, ''))) return;
    if (ts.isBinaryExpression(node) && /^[!=]==?$/.test(node.operatorToken.getText(source))) return; // a comparison
    if (ts.isCallExpression(node) && /^(fetch|console\.\w+|matchMedia|useMediaQuery|\w*\.?(replace|split|test|includes|startsWith|endsWith|get|set|append|querySelector|getElementById|addEventListener))$/.test(node.expression.getText(source))) return;
    if (ts.isNewExpression(node) && /^(TypeError|RegExp|URL)$/.test(node.expression.getText(source))) return;
    if (ts.isJsxText(node)) { add(node.text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); return; }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) { add(node.text); return; }
    if (ts.isTemplateExpression(node)) add(node.head.text + node.templateSpans.map((s) => `{}${s.literal.text}`).join(''));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** text -> the first file that has it. */
export function allTexts(): Map<string, string> {
  const out = new Map<string, string>();
  for (const path of [...files('src').filter((f) => !/\/(samples|uk|uk-words|translate|language)\.tsx?$/.test(f)), 'portal.config.tsx', ...files('kit'), ...files('worker')]) for (const t of textsOf(path)) if (!out.has(t)) out.set(t, path);
  const catalog = JSON.parse(read('src/data/catalog.json')) as { title: string; text: string; items: { text: string }[] }[];
  for (const g of catalog) for (const t of [g.title, g.text, ...g.items.map((i) => i.text)]) out.set(t, 'src/data/catalog.json');
  const compare = JSON.parse(read('src/data/compare.json')) as { rows: { use: string }[] };
  for (const r of compare.rows) out.set(r.use, 'src/data/compare.json');
  return out;
}
