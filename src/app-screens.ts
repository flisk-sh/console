// The screens of a chosen app (docs/adr/0017). The app is in the address, so a link opens the right screen and changing the app keeps it.
// To add one: a line here, its file in src/pages, and its line in portal.config.tsx. The paths are the ones `platform:` names in
// _data/catalog.yml of flisk-sh/flisk.si, so a site in the shared bar opens the screen that shows it.
import { ChartBarIcon, ChatBubbleLeftRightIcon, ClipboardDocumentCheckIcon, KeyIcon, RocketLaunchIcon, RectangleStackIcon, ServerStackIcon } from '@heroicons/react/24/outline';
import { ChartBarIcon as VisitorsSolid, ChatBubbleLeftRightIcon as ChatSolid, ClipboardDocumentCheckIcon as ChecksSolid, KeyIcon as KeysSolid, RocketLaunchIcon as RocketSolid, RectangleStackIcon as OverviewSolid, ServerStackIcon as ComputersSolid } from '@heroicons/react/24/solid';
import type { MenuItem } from '../kit/config.ts';

export const APP_SCREENS = [
  { part: '', label: 'Overview', icon: RectangleStackIcon, selectedIcon: OverviewSolid },
  { part: 'chat', label: 'Chat', icon: ChatBubbleLeftRightIcon, selectedIcon: ChatSolid },
  { part: 'deploy', label: 'Deploy', icon: RocketLaunchIcon, selectedIcon: RocketSolid },
  { part: 'keys', label: 'AI and keys', icon: KeyIcon, selectedIcon: KeysSolid },
  { part: 'visitors', label: 'Visitors', icon: ChartBarIcon, selectedIcon: VisitorsSolid },
  { part: 'checks', label: 'Checks', icon: ClipboardDocumentCheckIcon, selectedIcon: ChecksSolid },
  { part: 'computers', label: 'Computers', icon: ServerStackIcon, selectedIcon: ComputersSolid },
] as const;

export const appPath = (id: string, part = '') => `/p/${id}${part && `/${part}`}`;

/** The chosen app and its open screen, from the address. null on a page that is not about one app. */
export function readAppPath(path: string): { id: string; part: string } | null {
  const [p, id, part = '', ...rest] = path.split('/').filter(Boolean);
  return p === 'p' && id && !rest.length ? { id, part } : null;
}

export const appMenu = (id: string): MenuItem[] => APP_SCREENS.map(({ part, ...item }) => ({ ...item, to: appPath(id, part) }));
