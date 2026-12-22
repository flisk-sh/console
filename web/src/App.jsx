import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CommandPalette } from '@astryxdesign/core/CommandPalette';
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';
import { Link } from '@astryxdesign/core/Link';
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav';
import { Spinner } from '@astryxdesign/core/Spinner';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { createStaticSource } from '@astryxdesign/core/Typeahead';
import { ArrowRightStartOnRectangleIcon, ArrowsRightLeftIcon, CodeBracketIcon, ComputerDesktopIcon, FolderIcon, HomeIcon, MagnifyingGlassIcon, MoonIcon, ScaleIcon, Squares2X2Icon, SunIcon, TrashIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import { deleteMyData, getMe, listProjects, signInUrl, signOut, SWITCHED, switchUrl } from './api.js';
import catalog from './data/catalog.json';
import { Check, Compare, Connect, NotFound, Overview, Project, Services, Start } from './pages.jsx';
import { go, useRoute } from './router.js';

const NAV = [['/', 'Home', HomeIcon], ['/services', 'Services', Squares2X2Icon], ['/connect', 'SDK and API', CodeBracketIcon], ['/compare', 'Compare clouds', ScaleIcon]];
const TITLES = { '/services': 'Services', '/connect': 'SDK and API', '/compare': 'Compare clouds', '/check': 'Site check' };
const SCHEMES = [['system', 'Same as my computer', ComputerDesktopIcon], ['light', 'Light', SunIcon], ['dark', 'Dark', MoonIcon]];
const openTab = (url) => window.open(url, '_blank', 'noopener');

function Account({ me, scheme, setScheme }) {
  const [sure, setSure] = useState(false);
  const leave = async (how) => { try { await how(); } catch (e) { if (e.needs === 'reload') return; throw e; } location.assign('/'); };
  const look = SCHEMES.map(([id, label, icon]) => ({ icon, label: `${label}${scheme === id ? ' (now)' : ''}`, onClick: () => setScheme(id) }));
  return (
    <VStack gap={2}>
      {!me && <Button variant="primary" label="Sign in with GitHub" href={signInUrl()} width="100%" />}
      <DropdownMenu
        button={{ label: me || 'Appearance', variant: 'ghost', width: '100%', icon: me ? <Avatar src={`https://github.com/${me}.png?size=48`} name={me} size="xsm" tooltip={false} /> : undefined }}
        items={[
          { type: 'section', title: 'Appearance', items: look },
          ...(me ? [{ type: 'section', title: 'Account', items: [
            { icon: UserCircleIcon, label: 'Flisk Account', onClick: () => openTab('https://account.flisk.si/') },
            { icon: ArrowsRightLeftIcon, label: 'Switch account', onClick: () => location.assign(switchUrl) },
            { icon: ArrowRightStartOnRectangleIcon, label: 'Sign out', onClick: () => leave(signOut) },
            { icon: TrashIcon, variant: 'destructive', label: 'Delete my data…', onClick: () => setSure(true) },
          ] }] : []),
        ]} />
      <AlertDialog isOpen={sure} onOpenChange={setSure} title="Delete your data here?"
        description="This removes all your projects from Flisk Platform and signs you out. It cannot be undone. Your apps on Ship and your connections stay."
        cancelLabel="Keep it" actionLabel="Delete all" onAction={async () => { await leave(deleteMyData); setSure(false); }} />
    </VStack>
  );
}

function Finder({ isOpen, setOpen, projects }) {
  const first = useRef(null);
  const items = useMemo(() => [
    ...NAV.map(([to, label]) => ({ id: to, label, auxiliaryData: { group: 'Pages', to } })),
    ...(projects || []).map((p) => ({ id: p.id, label: p.name, auxiliaryData: { group: 'Projects', to: `/p/${p.id}`, words: [p.site, p.repo] } })),
    ...catalog.flatMap((g) => g.items.map((i) => ({ id: `${g.id}:${i.name}`, label: i.name, auxiliaryData: { group: 'Services', url: i.url, words: [i.text], text: i.text } }))),
  ], [projects]);
  const source = useMemo(() => {
    const base = createStaticSource(items, { keywords: (i) => i.auxiliaryData.words ?? [] });
    // The first result is remembered, so Enter opens it without an arrow key first.
    return { ...base, bootstrap: () => base.bootstrap(), search(...args) { const found = base.search(...args); first.current = found[0]?.id ?? null; return found; } };
  }, [items]);
  const pick = (id) => {
    const { to, url } = items.find((i) => i.id === id)?.auxiliaryData ?? {};
    setOpen(false);
    if (to) go(to); else if (url) openTab(url);
  };
  const onEnter = (e) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !e.target.value || !first.current || e.currentTarget.querySelector('[data-highlighted]')) return;
    e.preventDefault();
    pick(first.current);
  };
  return <div onKeyDownCapture={onEnter}><CommandPalette label="Find a page, project or service" isOpen={isOpen} onOpenChange={setOpen} searchSource={source} onValueChange={pick} renderItem={(i) => <span className="found"><Text>{i.label}</Text>{i.auxiliaryData.text && <Text type="supporting" color="secondary" maxLines={1}>{i.auxiliaryData.text}</Text>}</span>} /></div>;
}

export function App({ scheme, setScheme }) {
  const { path, query } = useRoute();
  const [me, setMe] = useState(undefined); // undefined: not known yet · null: signed out
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [finding, setFinding] = useState(false);
  const [switched, setSwitched] = useState('');

  const load = useCallback(() => listProjects().then((p) => { setProjects(p); setError(''); }, (e) => { setProjects((old) => old ?? []); setError(e.message); }), []);
  useEffect(() => { getMe().then(({ login }) => { setMe(login); if (login) load(); }, () => setMe(null)); }, [load]);
  useEffect(() => {
    const told = (e) => setSwitched(e.detail);
    addEventListener(SWITCHED, told);
    return () => removeEventListener(SWITCHED, told);
  }, []);
  useEffect(() => {
    const key = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFinding((o) => !o); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const project = path.startsWith('/p/') ? projects?.find((p) => `/p/${p.id}` === path) : null;
  const title = project?.name ?? TITLES[path];
  useEffect(() => { document.title = title ? `${title} · Flisk Platform` : 'Flisk Platform: connect your website to everything'; }, [title]);
  useEffect(() => { document.getElementById('page')?.scrollIntoView(); }, [path]);

  const waiting = me === undefined || (me && !projects);
  const page = () => {
    // The rest belongs to the account this tab was opened with, so it goes away.
    if (switched) return <Banner status="warning" title={switched} endContent={<Button size="sm" label="Reload" onClick={() => location.assign('/')} />} />;
    if (path === '/services') return <Services />;
    if (path === '/connect') return <Connect />;
    if (path === '/compare') return <Compare />;
    if (path === '/check') return <Check query={query} me={me} onSaved={load} />;
    if (path !== '/' && !path.startsWith('/p/')) return <NotFound />;
    if (waiting) return <div className="waiting"><Spinner label="Opening the platform" /></div>;
    if (path === '/') return me ? <Overview me={me} projects={projects} error={error} onSaved={load} /> : <Start failed={query.get('signin') === 'failed'} />;
    return project ? <Project key={project.id} p={project} onChanged={load} /> : <NotFound />;
  };

  return (
    <>
      <AppShell variant="section" height="fill" contentPadding={0} sideNav={(
        <SideNav
          header={<SideNavHeading heading="Flisk Platform" headingHref="/" icon={<img src="/icon.svg" alt="" width="28" height="28" />} />}
          topContent={<Button label="Find anything" variant="secondary" width="100%" icon={<MagnifyingGlassIcon width="16" />} onClick={() => setFinding(true)} tooltip="Command or Ctrl + K" />}
          footer={me === undefined ? null : <Account me={me} scheme={scheme} setScheme={setScheme} />}>
          <SideNavSection title="Platform" isHeaderHidden>
            {NAV.map(([to, label, icon]) => <SideNavItem key={to} label={label} href={to} icon={icon} isSelected={path === to} />)}
          </SideNavSection>
          {projects?.length > 0 && <SideNavSection title="Projects">{projects.map((p) => <SideNavItem key={p.id} label={p.name} href={`/p/${p.id}`} icon={FolderIcon} isSelected={path === `/p/${p.id}`} />)}</SideNavSection>}
        </SideNav>
      )}>
        <div className="page" id="page">
          {page()}
          <footer className="foot"><Link type="supporting" color="secondary" href="https://flisk.si/">All Flisk products</Link><Link type="supporting" color="secondary" href="https://github.com/flisk-sh/platform">Source</Link><Link type="supporting" color="secondary" href="https://github.com/flisk-sh/platform/blob/main/PRIVACY.md">Privacy</Link></footer>
        </div>
      </AppShell>
      <Finder isOpen={finding} setOpen={setFinding} projects={projects} />
    </>
  );
}
