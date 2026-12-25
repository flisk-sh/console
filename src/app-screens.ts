// The screens of a chosen app (docs/adr/0017). The app is in the address, so a link opens the right screen and changing the app keeps it.
// To add one: a line here, its file in src/pages, and its line in portal.config.tsx. The paths are the ones `platform:` names in
// _data/catalog.yml of flisk-sh/flisk.si, so a site in the shared bar opens the screen that shows it.
import { ChartBarIcon, ChatBubbleLeftRightIcon, ClipboardDocumentCheckIcon, KeyIcon, RocketLaunchIcon, RectangleStackIcon, ServerStackIcon } from '@heroicons/react/24/outline';
import { ChartBarIcon as VisitorsSolid, ChatBubbleLeftRightIcon as ChatSolid, ClipboardDocumentCheckIcon as ChecksSolid, KeyIcon as KeysSolid, RocketLaunchIcon as RocketSolid, RectangleStackIcon as OverviewSolid, ServerStackIcon as ComputersSolid } from '@heroicons/react/24/solid';
import { defineThings } from '../kit/things.ts';

export const apps = defineThings({ base: '/p', screens: [
  { part: '', label: 'Overview', icon: RectangleStackIcon, selectedIcon: OverviewSolid },
  { part: 'chat', label: 'Chat', icon: ChatBubbleLeftRightIcon, selectedIcon: ChatSolid },
  { part: 'deploy', label: 'Deploy', icon: RocketLaunchIcon, selectedIcon: RocketSolid },
  { part: 'keys', label: 'AI and keys', icon: KeyIcon, selectedIcon: KeysSolid },
  { part: 'visitors', label: 'Visitors', icon: ChartBarIcon, selectedIcon: VisitorsSolid },
  { part: 'checks', label: 'Checks', icon: ClipboardDocumentCheckIcon, selectedIcon: ChecksSolid },
  { part: 'computers', label: 'Computers', icon: ServerStackIcon, selectedIcon: ComputersSolid },
] });
