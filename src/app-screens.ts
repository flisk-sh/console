// The screens of a chosen app (docs/adr/0017). The app is in the address, so a link opens the right screen and changing the app keeps it.
// To add one: a line here, its file in src/pages, and its line in portal.config.tsx.
import { ChartBarIcon, ChatBubbleLeftRightIcon, ClipboardDocumentCheckIcon, KeyIcon, RocketLaunchIcon, RectangleStackIcon, ServerStackIcon } from '@heroicons/react/24/outline';
import { ChartBarIcon as VisitorsSolid, ChatBubbleLeftRightIcon as ChatSolid, ClipboardDocumentCheckIcon as ChecksSolid, KeyIcon as KeysSolid, RocketLaunchIcon as RocketSolid, RectangleStackIcon as OverviewSolid, ServerStackIcon as ComputersSolid } from '@heroicons/react/24/solid';
import { defineThings } from '../kit/things.ts';

export const apps = defineThings({ base: '/p', screens: [
  { part: '', label: 'Overview', icon: RectangleStackIcon, selectedIcon: OverviewSolid, picture: 'platform' },
  { part: 'chat', label: 'Chat', icon: ChatBubbleLeftRightIcon, selectedIcon: ChatSolid, picture: 'chat' },
  { part: 'deploy', label: 'Deploy', icon: RocketLaunchIcon, selectedIcon: RocketSolid, picture: 'ship' },
  { part: 'keys', label: 'AI and keys', icon: KeyIcon, selectedIcon: KeysSolid, picture: 'flisk-inference' },
  { part: 'visitors', label: 'Visitors', icon: ChartBarIcon, selectedIcon: VisitorsSolid, picture: 'flisk-analytics' },
  { part: 'checks', label: 'Checks', icon: ClipboardDocumentCheckIcon, selectedIcon: ChecksSolid, picture: 'checks' },
  { part: 'computers', label: 'Computers', icon: ServerStackIcon, selectedIcon: ComputersSolid, picture: 'fleet' },
] });
