// What the screens of other services share: reading, a failed press, and a link to the whole service (docs/adr/0017).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { VStack } from '@astryxdesign/core/Stack';
import { Page } from '../kit/Page.tsx';
import { call, CallError, signInUrl, wordsOf } from '../kit/session.tsx';
import { LoadingRows } from '../kit/states.tsx';
import type { Project } from './api.ts';
import { trailOf } from './AppScreen.tsx';
import { PracticeBanner } from './PracticeBanner.tsx';
import { useProjects } from './projects.tsx';

export interface Service { name: string; url: string; picture: string }
export interface Asked<T> { data: T | null; error: string; load: () => Promise<void> }

/** Reads one address of this site's API. '' reads nothing. When reading again fails, the answer from before stays, but never the answer of
 *  another address. A new `turn` reads again. */
export function useAsked<T>(path: string, turn = 0): Asked<T> {
  const [state, setState] = useState<{ path: string; data: T | null; error: string }>({ path, data: null, error: '' });
  const wanted = useRef(path);
  const load = useCallback(async () => {
    if (!path) return;
    const keep = (next: (before: T | null) => { data: T | null; error: string }) => { if (wanted.current === path) setState((s) => ({ path, ...next(s.path === path ? s.data : null) })); };
    try { const data = await call<T>(path); keep(() => ({ data, error: '' })); } catch (e) { keep((data) => ({ data, error: wordsOf(e) })); }
  }, [path]);
  useEffect(() => { wanted.current = path; void load(); }, [path, load, turn]);
  return state.path === path ? { data: state.data, error: state.error, load } : { data: null, error: '', load };
}

/** Something that cannot be undone: `ask` opens the question, `run` does it once and closes the question when it has ended. */
export function useSure<T>(act: (what: T) => Promise<void>) {
  const [going, setGoing] = useState<T | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const ask = (what: T) => { setProblem(null); setGoing(what); };
  const run = async () => {
    if (!going || isBusy) return;
    setIsBusy(true);
    try { await act(going); } catch (e) { setProblem(e); }
    setIsBusy(false);
    setGoing(null);
  };
  // While it runs the question stays: closing it would not stop what was asked for.
  const dialog = { isOpen: Boolean(going), onOpenChange: (isOpen: boolean) => { if (!isOpen && !isBusy) setGoing(null); }, isActionLoading: isBusy, onAction: run };
  return { going, problem, setProblem, ask, dialog };
}

/** Why a press did not work. An old sign-in gets the way to a new one. */
export function Problem({ of }: { of: unknown }) {
  if (!of) return null;
  return <Banner status="error" title={wordsOf(of)} endContent={of instanceof CallError && of.needs === 'signin' ? <Button size="sm" label="Sign in" href={signInUrl()} /> : undefined} />;
}

export function ServiceScreen<T>({ p, title, about, service, asked, actions, children }: { p: Project; title: string; about: string; service: Service; asked: Asked<T>; actions?: ReactNode; children: (data: T) => ReactNode }) {
  const { practice } = useProjects();
  const openIt = <Button label={`Open ${service.name}`} href={service.url} target="_blank" rel="noopener" />;
  const body = () => {
    if (practice?.active) return <EmptyState title="Not in practice" description="This screen shows your real data, and practice has none." headingLevel={2} />;
    if (asked.data) return children(asked.data);
    if (!asked.error) return <LoadingRows rows={3} label="Loading" />;
    return <EmptyState title="This did not load" description={asked.error} headingLevel={2} actions={<><Button label="Try again" clickAction={asked.load} />{openIt}</>} />;
  };
  return (
    <Page title={title} trail={trailOf(p)} about={about} from={service} width="mixed" actions={practice?.active || !asked.data ? undefined : actions}>
      <VStack gap={8}>
        <PracticeBanner />
        {asked.data && asked.error && <Banner status="warning" title={asked.error} />}
        {body()}
      </VStack>
    </Page>
  );
}
