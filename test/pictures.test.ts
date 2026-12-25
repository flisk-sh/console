// The pictures of the menu are files of flisk.si, so a wrong name would show a letter in place of a picture.
import { expect, test } from 'bun:test';
import type { MenuItem } from '../kit/config.ts';
import portal from '../portal.config.tsx';
import { apps } from '../src/app-screens.ts';

const all = (items: readonly MenuItem[]): MenuItem[] => items.flatMap((i) => [i, ...all(i.items ?? [])]);

test('every item with an icon has a picture, so the words of the menu stand in one line', () => {
  const items = [...all(portal.menu.flatMap((s) => s.items)), ...apps.menu('a')].filter((i) => i.icon);
  expect(items.length).toBeGreaterThan(4);
  for (const i of items) expect([i.label, i.picture]).toEqual([i.label, expect.stringMatching(/^[a-z0-9-]+$/)]);
  expect(new Set(items.map((i) => i.picture)).size).toBe(items.length);
});
