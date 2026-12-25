// What every screen of one project knows: the live check, what Ship says, and the look at the page after a deploy ends here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession, wordsOf } from '../kit/session.tsx';
import { editProject, type Project, type Target } from './api.ts';
import { useProjects } from './projects.tsx';
import { isBusy, isUp } from './services.ts';
import { isTagNews, readSetup } from './setup.ts';
import { useCheck } from './useCheck.ts';
import { useLookAt } from './useLookAt.ts';
import { useShip } from './useShip.ts';

export function useProject(p: Project) {
  const { who } = useSession();
  const { load, practice } = useProjects();
  const isPractice = Boolean(practice?.active);
  const checked = useCheck(p);
  const { results, look } = useLookAt(p, checked.results, load);
  const check = { ...checked, results };
  // In practice Ship shows the steps of a deploy and starts nothing (flisk-sh/ship ADR 0035).
  const ship = useShip(p.repo);
  const [problem, setProblem] = useState('');
  const known = { site: p.site, repo: p.repo, results, busy: check.busy, login: who?.login, ship, tag: p.tag, isSaved: true, isPractice };
  const setup = readSetup(known);

  // A look at a real page: '' or why it could not be done. In practice there is none.
  const tryLook = useCallback(async () => {
    if (isPractice) return '';
    try { await look(); return ''; } catch (e) { return wordsOf(e); }
  }, [isPractice, look]);
  const lookNow = useCallback(async () => { setProblem(await tryLook()); }, [tryLook]);
  // When a deploy that was watched here ends, the page is read again: the tag may be in the new version.
  const isDeploying = isBusy(ship?.app?.status);
  const isOnline = isUp(ship?.app) && !isDeploying;
  const wasDeploying = useRef(false);
  useEffect(() => {
    if (wasDeploying.current && isOnline && p.site) void lookNow();
    wasDeploying.current = isDeploying;
  }, [isDeploying, isOnline, p.site, lookNow]);
  // The check found the tag for the first time, or found it gone: look once, so that it is remembered while the app sleeps.
  const isNew = isTagNews(setup, p.tag);
  useEffect(() => { if (isNew) void lookNow(); }, [isNew, lookNow]);

  const add = async (t: Target) => {
    setProblem('');
    // The same project is edited, so its id and everything that points to it stay.
    try {
      await editProject(p.id, { ...(!p.site && t.site && { site: t.site }), ...(!p.repo && t.repo && { repo: t.repo }) });
      await load();
    } catch (e) { setProblem(wordsOf(e)); }
  };
  const checkAgain = () => { check.again(); void ship?.again(); void lookNow(); };
  return { login: who?.login, isPractice, check, ship, known, setup, problem, setProblem, tryLook, lookNow, add, checkAgain };
}
