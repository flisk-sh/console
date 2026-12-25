// Flisk Platform: its name, its menu and its screens. The frame around them is the kit (docs/adr/0008).
import { lazy } from 'react';
import { BeakerIcon, CodeBracketIcon, CodeBracketSquareIcon, CommandLineIcon, HomeIcon, QuestionMarkCircleIcon, RocketLaunchIcon, ScaleIcon, DocumentTextIcon, ShieldCheckIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import { BeakerIcon as BeakerSolid, CodeBracketSquareIcon as CodeSolid, HomeIcon as HomeSolid, RocketLaunchIcon as RocketSolid, ScaleIcon as ScaleSolid, Squares2X2Icon as SquaresSolid } from '@heroicons/react/24/solid';
import { definePortal } from './kit/config.ts';
import { ProjectsProvider, useLive } from './src/projects.tsx';

export default definePortal({
  name: 'Flisk Platform',
  slug: 'platform',
  icon: CommandLineIcon,
  create: { label: 'Add a project', to: '/new', needsSignIn: true },
  menu: [
    { title: 'Platform', isTitleHidden: true, items: [
      { label: 'Home', to: '/', icon: HomeIcon, selectedIcon: HomeSolid },
      { label: 'Start a project', to: '/start', icon: RocketLaunchIcon, selectedIcon: RocketSolid },
      { label: 'Services', to: '/services', icon: Squares2X2Icon, selectedIcon: SquaresSolid },
      { label: 'SDK and API', to: '/connect', icon: CodeBracketSquareIcon, selectedIcon: CodeSolid },
      { label: 'Compare clouds', to: '/compare', icon: ScaleIcon, selectedIcon: ScaleSolid },
      { label: 'Practice', to: '/practice', icon: BeakerIcon, selectedIcon: BeakerSolid },
    ] },
  ],
  screens: [
    { path: '/', title: 'Home', page: lazy(() => import('./src/pages/Home.tsx')), words: ['projects', 'start', 'головна', 'проєкти'] },
    { path: '/start', title: 'Start a project', page: lazy(() => import('./src/pages/Start.tsx')), words: ['react', 'next', 'vite', 'template', 'starter', 'new', 'create', 'api', 'почати', 'створити', 'проєкт'] },
    { path: '/new', title: 'Add a project', page: lazy(() => import('./src/pages/NewProject.tsx')), words: ['new', 'create', 'додати', 'проєкт'], needsSignIn: true },
    { path: '/check', title: 'Site check', page: lazy(() => import('./src/pages/Check.tsx')), isHidden: true },
    { path: '/p/:id', title: 'Project', page: lazy(() => import('./src/pages/Project.tsx')), needsSignIn: true },
    { path: '/services', title: 'Services', page: lazy(() => import('./src/pages/Services.tsx')), words: ['products', 'catalog', 'сервіси', 'продукти'] },
    { path: '/connect', title: 'SDK and API', page: lazy(() => import('./src/pages/Connect.tsx')), words: ['code', 'keys', 'developer', 'код', 'ключі'] },
    { path: '/practice', title: 'Practice', page: lazy(() => import('./src/pages/Practice.tsx')), words: ['try', 'learn', 'sandbox', 'test', 'практика', 'спробувати'], needsSignIn: true },
    { path: '/compare', title: 'Compare clouds', page: lazy(() => import('./src/pages/Compare.tsx')), words: ['aws', 'google', 'vercel', 'порівняти', 'хмари'] },
  ],
  links: [
    { label: 'Learn', href: 'https://learn.flisk.si/', icon: QuestionMarkCircleIcon },
    { label: 'Source', href: 'https://github.com/flisk-sh/platform', icon: CodeBracketIcon },
    { label: 'Privacy', href: 'https://flisk.si/privacy/', icon: ShieldCheckIcon },
    { label: 'Terms', href: 'https://flisk.si/terms/', icon: DocumentTextIcon },
  ],
  around: ProjectsProvider,
  useLive,
});
