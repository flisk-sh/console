import { useCallback, useEffect, useRef, useState } from 'react';
import { wordsOf } from '../kit/session.tsx';
import { shipApp, shipDeployment, type ShipApp } from './api.ts';
import { isBusy, isUp } from './services.ts';

const POLL_MS = 4000;
// Coming back to this tab asks again: the person may have connected a provider in Ship, or saved secrets there and deployed with them.
// Not more often than this; an app that is up is asked about less, as Ship's own page does.
const BACK_MS = 10_000;
const BACK_UP_MS = 60_000;

export interface ShipState { app: ShipApp | null; loading?: boolean; error?: string; again: () => Promise<void> }
interface State { repo: string | null; app: ShipApp | null; loading: boolean; error: string }

/** What Ship knows about a repository, for the signed-in person: { app, loading, error, again }. `app` is null when it was never deployed.
 *  While a deploy runs, only that deploy is asked for, and only while the page is in view. Off without a repository. */
export function useShip(repo: string): ShipState | undefined {
  const [state, setState] = useState<State>({ repo: null, app: null, loading: true, error: '' });
  const asked = useRef(0);
  const again = useCallback(async () => {
    if (!repo) return;
    asked.current = Date.now();
    try {
      const { app } = await shipApp(repo);
      // The reason of a failed deploy is not in the list.
      const last = app && (isBusy(app.status) || app.status === 'failed') ? await shipDeployment(app.deployId) : null;
      setState({ repo, app: app && { ...app, step: last?.step, reason: last?.reason }, loading: false, error: '' });
    } catch (e) {
      setState({ repo, app: null, loading: false, error: wordsOf(e) });
    }
  }, [repo]);
  useEffect(() => { void again(); }, [again]);

  const deployId = state.repo === repo && isBusy(state.app?.status) ? state.app?.deployId : null;
  useEffect(() => {
    if (!deployId) return undefined;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const d = await shipDeployment(deployId).catch(() => null); // one missed answer is not a failed deploy
      if (!d) return;
      if (isBusy(d.status)) setState((s) => ({ ...s, app: s.app && { ...s.app, status: d.status, step: d.step } }));
      else void again();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [deployId, again]);

  const isIdle = Boolean(repo) && state.repo === repo && !deployId;
  const every = isUp(state.app) ? BACK_UP_MS : BACK_MS;
  useEffect(() => {
    if (!isIdle) return undefined;
    const back = () => { if (!document.hidden && Date.now() - asked.current > every) void again(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [isIdle, every, again]);

  if (!repo) return undefined;
  return state.repo === repo ? { ...state, again } : { app: null, loading: true, error: '', again };
}
