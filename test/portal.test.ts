import { expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FolderIcon } from '@heroicons/react/24/outline';
import { definePortal, findScreen, matchPath, menuPaths, type PortalConfig } from '../kit/config.ts';
import { findables } from '../kit/Finder.tsx';
import { mayReload } from '../kit/Guard.tsx';
import { isOpen } from '../kit/Menu.tsx';
import portal from '../portal.config.tsx';
import { fingerprint, stampOf } from '../scripts/kit.ts';

const page = () => null;

test('the kit was not edited by hand', () => {
  // In the template: run `bun run kit stamp` after a change. In a portal: change the template, then `bun run kit update`.
  expect(stampOf('kit')).toBe(fingerprint('kit'));
});

test('a file that flisk-sh/gel renews does not change the fingerprint, any other file does', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kit-test-'));
  try {
    writeFileSync(join(dir, 'own.ts'), 'one');
    const before = fingerprint(dir);
    writeFileSync(join(dir, 'shared.js'), '// gel:shared a/shared.js 1234\nnew text');
    expect(fingerprint(dir)).toBe(before);
    writeFileSync(join(dir, 'own.ts'), 'two');
    expect(fingerprint(dir)).not.toBe(before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('there is no stylesheet and no page of HTML except the empty index.html and the two sheets of the kit', () => {
  const files = ['src', 'kit', 'worker', 'public'].flatMap((d) => readdirSync(d, { recursive: true }).map((f) => `${d}/${f}`));
  expect(files.filter((f) => /\.(css|scss|less|html?)$/.test(f)).sort()).toEqual(['kit/flisk-sans.css', 'kit/show.css']);
});

test('the typeface is Flisk Sans: the stylesheet is linked, the policy allows it, the theme own font is gone', () => {
  const html = readFileSync('index.html', 'utf8');
  expect(html).toContain('<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">');
  expect(html).toContain('"Flisk Sans"'); // the page that shows without JavaScript
  const csp = /Content-Security-Policy: (.*)/.exec(readFileSync('public/_headers', 'utf8'))?.[1] ?? '';
  expect(/style-src [^;]*https:\/\/flisk\.si\b/.test(csp)).toBe(true);
  expect(/font-src [^;]*https:\/\/raw\.githubusercontent\.com\b/.test(csp)).toBe(true);
  expect(csp).not.toMatch(/googleapis|gstatic/);
  const css = readFileSync('kit/flisk-sans.css', 'utf8');
  expect(css).toContain("--font-family-body: 'Flisk Sans'");
  expect(css).toContain("--font-family-heading: 'Flisk Sans'");
  expect(readFileSync('kit/theme.ts', 'utf8')).not.toContain('fonts.css'); // Figtree and its files are not shipped
  expect(readFileSync('PRIVACY.md', 'utf8')).toContain('Flisk Sans');
});

test('the privacy page is the shared one on flisk.si, and the old address goes there', () => {
  expect(readFileSync('public/_redirects', 'utf8')).toContain('/privacy https://flisk.si/privacy/ 301');
  expect(readFileSync('portal.config.tsx', 'utf8')).toContain("href: 'https://flisk.si/privacy/'");
});

test('every menu item leads to a screen, and no address is used twice', () => {
  for (const to of menuPaths(portal.menu)) expect(findScreen(portal.screens, to)?.screen.path).toBe(to);
  if (portal.create) expect(findScreen(portal.screens, portal.create.to)).not.toBeNull();
  expect(new Set(portal.screens.map((s) => s.path)).size).toBe(portal.screens.length);
});

test('a menu item without a screen is refused at the start', () => {
  const bad: PortalConfig = { ...portal, menu: [{ title: 'x', items: [{ label: 'Lost', to: '/nowhere', icon: FolderIcon }] }], create: undefined };
  expect(() => definePortal(bad)).toThrow('/nowhere');
});

test('paths: a parameter matches one part, and a fixed path wins', () => {
  const screens = [{ path: '/projects/:id', title: 'One', page }, { path: '/projects/new', title: 'New', page }];
  expect(findScreen(screens, '/projects/new')?.screen.title).toBe('New');
  expect(findScreen(screens, '/projects/a%20b')?.params).toEqual({ id: 'a b' });
  expect(matchPath('/projects/:id', '/projects/a/b')).toBeNull();
  expect(matchPath('/projects/:id', '/projects/%E0%A4%A')).toBeNull();
  expect(matchPath('/', '/')).toEqual({});
});

test('the menu lights the section you are in', () => {
  expect(isOpen('/projects', '/projects/42')).toBe(true);
  expect(isOpen('/projects', '/projects-old')).toBe(false);
  expect(isOpen('/', '/projects')).toBe(false);
});

test('search finds every screen that can be opened without an id', () => {
  const ids = findables(portal).map((f) => f.id);
  for (const s of portal.screens) expect(ids.includes(s.path)).toBe(!s.path.includes(':') && !s.isHidden);
});

test('search finds what a portal adds while it runs', () => {
  const find = [{ id: 'p1', label: 'My shop', group: 'Projects', to: '/p/1', icon: FolderIcon }];
  expect(findables(portal, { find }).find((f) => f.id === 'p1')).toMatchObject({ label: 'My shop', auxiliaryData: { group: 'Projects', to: '/p/1', words: [] } });
});
test('a missing script file reloads the page once, not forever', () => {
  expect(mayReload(null, 100_000)).toBe(true);
  expect(mayReload('90000', 100_000)).toBe(false);
  expect(mayReload('10000', 100_000)).toBe(true);
  expect(mayReload('broken', 100_000)).toBe(true);
});
test('script files are asked for again, so a wrong answer during a deploy does not stay in a browser', async () => {
  expect(await Bun.file('public/_headers').text()).not.toContain('immutable');
});

test('the drawing of the first page is safe, small and still for a person who asked for less motion', () => {
  const svg = readFileSync(new URL('../src/opening.svg', import.meta.url), 'utf8');
  expect(svg).toStartWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 400">');
  expect(svg).not.toMatch(/<script|<image|href=|\son\w+=/);
  expect(svg.length).toBeLessThan(8000);
  expect((svg.split('prefers-reduced-motion: no-preference')[0] ?? '')).not.toContain('animation');
});
