// A person's projects, shared by all screens, the menu and search.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { FolderIcon, LanguageIcon, Squares2X2Icon, TrashIcon } from '@heroicons/react/24/outline';
import type { Live } from '../kit/config.ts';
import { go, useRoute } from '../kit/router.ts';
import { useSession, wordsOf } from '../kit/session.tsx';
import { addProject, deleteMyData, leavePractice, listProjects, practiceState, resetPractice, startPractice, type PracticeState, type Project, type Target } from './api.ts';
import catalog from './data/catalog.json';
import { appMenu, appPath, readAppPath } from './app-screens.ts';
import { inLanguage, keepNames, otherLanguage, say } from './language.ts';

interface Shared {
  /** null: not read yet. */
  projects: Project[] | null;
  error: string;
  load: () => Promise<void>;
  /** Saves a project and opens it. */
  add: (t: Target) => Promise<void>;
  askDelete: () => void;
  /** Practice: a session with data of its own. `active` is false when the person is not in it. null: not read yet. */
  practice: PracticeState | null;
  /** Starts, resets or leaves practice, then reads the projects again: they are the practice session's own. */
  practise: (what: 'start' | 'reset' | 'leave') => Promise<void>;
}
const Projects = createContext<Shared | null>(null);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const { who } = useSession();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  const [practice, setPractice] = useState<PracticeState | null>(null);
  const [isSure, setIsSure] = useState(false);
  const [problem, setProblem] = useState('');
  const load = useCallback(async () => {
    try { const all = await listProjects(); keepNames(all.map((p) => p.name)); setProjects(all); setError(''); } catch (e) { setProjects((old) => old ?? []); setError(wordsOf(e)); }
  }, []);
  // Practice first: it decides whose projects `load` reads.
  useEffect(() => { if (who) void practiceState().then(setPractice, () => setPractice({ active: false })).then(load); }, [who, load]);
  const practise = useCallback(async (what: 'start' | 'reset' | 'leave') => {
    setPractice(await { start: startPractice, reset: resetPractice, leave: leavePractice }[what]());
    await load();
  }, [load]);
  const add = useCallback(async (t: Target) => { const p = await addProject(t); await load(); go(`/p/${p.id}`); }, [load]);
  const askDelete = useCallback(() => { setProblem(''); setIsSure(true); }, []);
  const value = useMemo(() => ({ projects, error, load, add, askDelete, practice, practise }), [projects, error, load, add, askDelete, practice, practise]);
  return (
    <Projects value={value}>
      {children}
      <AlertDialog isOpen={isSure} onOpenChange={setIsSure} title="Delete your data here?" cancelLabel="Keep it" actionLabel="Delete all"
        description={problem || 'This removes all your projects from Flisk Platform and signs you out. It cannot be undone. Your apps on Ship, your keys, your computers and your connections stay.'}
        onAction={async () => { try { await deleteMyData(); location.assign('/'); } catch (e) { setProblem(wordsOf(e)); } }} />
    </Projects>
  );
}

export function useProjects() {
  const shared = useContext(Projects);
  if (!shared) throw new Error('useProjects needs ProjectsProvider around it.');
  return shared;
}

// A function, because the words of the language are there only when the portal opens.
const findServices = () => catalog.flatMap((g) => g.items.map((i) => ({ id: `${g.id}:${i.name}`, label: i.name, group: 'Services', to: i.url, icon: Squares2X2Icon, words: [i.text, say(i.text)], about: i.text })));

/** What the kit shows next to the fixed menu: the projects, the other language, everything search can find, and "Delete my data". */
export function useLive(): Live {
  const { projects, askDelete } = useProjects();
  const { path, query } = useRoute();
  const to = inLanguage(otherLanguage.lang, path, query);
  const services = useMemo(findServices, []);
  const open = readAppPath(path);
  const app = projects?.find((p) => p.id === open?.id);
  const part = app ? open?.part : '';
  // The address has another language now: the page is opened again in it (language.ts reads it).
  const asked = query.get('lang');
  useEffect(() => { if (asked === otherLanguage.lang) location.reload(); }, [asked]);
  return useMemo(() => ({
    // One app is chosen, and the menu is about it. Choosing another one keeps the screen (docs/adr/0017).
    scope: projects?.length ? { label: 'Your project', placeholder: 'Choose a project', now: app && appPath(app.id, part), options: projects.map((p) => ({ label: p.name, to: appPath(p.id, part) })) } : undefined,
    first: app && [{ title: 'Your project', isTitleHidden: true, items: appMenu(app.id) }],
    menu: [{ title: 'Language', items: [{ label: otherLanguage.label, to, icon: LanguageIcon }] }],
    find: [...(projects ?? []).map((p) => ({ id: p.id, label: p.name, group: 'Projects', to: `/p/${p.id}`, icon: FolderIcon, words: [p.site, p.repo] })), ...services],
    account: [{ label: 'Delete my data…', icon: TrashIcon, variant: 'destructive', onClick: askDelete }],
  }), [projects, app, part, askDelete, to, services]);
}
