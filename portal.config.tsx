// Flisk Platform: its name, its menu and its screens. The frame around them is the kit (docs/adr/0008).
import { lazy } from 'react';
import { CodeBracketIcon, CodeBracketSquareIcon, CommandLineIcon, HomeIcon, QuestionMarkCircleIcon, RocketLaunchIcon, DocumentTextIcon, ShieldCheckIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import { CodeBracketSquareIcon as CodeSolid, HomeIcon as HomeSolid, RocketLaunchIcon as RocketSolid, Squares2X2Icon as SquaresSolid } from '@heroicons/react/24/solid';
import { definePortal } from './kit/config.ts';
import { ProjectsProvider, useLive } from './src/projects.tsx';

const Choose = lazy(() => import('./src/AppScreen.tsx').then((m) => ({ default: m.Choose })));

export default definePortal({
  name: 'Flisk Platform',
  slug: 'platform',
  icon: CommandLineIcon,
  picture: 'platform',
  color: 'green',
  create: { label: 'Add a project', to: '/new', needsSignIn: true },
  menu: [
    { title: 'Platform', isTitleHidden: true, items: [
      { label: 'Home', to: '/', icon: HomeIcon, selectedIcon: HomeSolid, picture: 'websites' },
      { label: 'Start a project', to: '/start', icon: RocketLaunchIcon, selectedIcon: RocketSolid, picture: 'build-me-an-app' },
      { label: 'Tools for developers', icon: CodeBracketSquareIcon, selectedIcon: CodeSolid, picture: 'code', items: [
        { label: 'SDK and API', to: '/connect' }, { label: 'Compare clouds', to: '/compare' }, { label: 'Practice', to: '/practice' }] },
      { label: 'Other Flisk sites', to: '/services', icon: Squares2X2Icon, selectedIcon: SquaresSolid, picture: 'flisk-tools' },
    ] },
  ],
  screens: [
    { path: '/', title: 'Home', page: lazy(() => import('./src/pages/Home.tsx')), words: ['projects', 'start', 'головна', 'проєкти'] },
    { path: '/start', title: 'Start a project', page: lazy(() => import('./src/pages/Start.tsx')), words: ['react', 'next', 'vite', 'template', 'starter', 'new', 'create', 'api', 'почати', 'створити', 'проєкт'] },
    { path: '/new', title: 'Add a project', page: lazy(() => import('./src/pages/NewProject.tsx')), words: ['new', 'create', 'додати', 'проєкт'], needsSignIn: true },
    { path: '/check', title: 'Site check', page: lazy(() => import('./src/pages/Check.tsx')), isHidden: true },
    { path: '/p/:id', title: 'Project', page: lazy(() => import('./src/pages/Project.tsx')), needsSignIn: true },
    { path: '/p/:id/chat', title: 'Chat', page: lazy(() => import('./src/pages/Chat.tsx')), needsSignIn: true },
    { path: '/p/:id/deploy', title: 'Deploy', page: lazy(() => import('./src/pages/Deploy.tsx')), needsSignIn: true },
    { path: '/p/:id/checks', title: 'Checks', page: lazy(() => import('./src/pages/Checks.tsx')), needsSignIn: true },
    { path: '/p/:id/keys', title: 'AI and keys', page: lazy(() => import('./src/pages/Keys.tsx')), needsSignIn: true },
    { path: '/p/:id/visitors', title: 'Visitors', page: lazy(() => import('./src/pages/Visitors.tsx')), needsSignIn: true },
    { path: '/p/:id/computers', title: 'Computers', page: lazy(() => import('./src/pages/Computers.tsx')), needsSignIn: true },
    { path: '/chat', title: 'Chat', page: Choose, words: ['ask', 'ai', 'build', 'чат', 'запитати'], needsSignIn: true },
    { path: '/deploy', title: 'Deploy', page: Choose, words: ['ship', 'pages', 'publish', 'деплой', 'викласти'], needsSignIn: true },
    { path: '/checks', title: 'Checks', page: Choose, words: ['score', 'citable', 'readme', 'перевірки'], needsSignIn: true },
    { path: '/keys', title: 'AI and keys', page: Choose, words: ['inference', 'model', 'token', 'ключі', 'модель', 'ші'], needsSignIn: true },
    { path: '/visitors', title: 'Visitors', page: Choose, words: ['analytics', 'traffic', 'statistics', 'відвідувачі', 'статистика'], needsSignIn: true },
    { path: '/computers', title: 'Computers', page: Choose, words: ['fleet', 'agents', 'pods', 'комп’ютери', 'агенти'], needsSignIn: true },
    { path: '/services', title: 'Other Flisk sites', page: lazy(() => import('./src/pages/Services.tsx')), words: ['products', 'catalog', 'сервіси', 'продукти'] },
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
