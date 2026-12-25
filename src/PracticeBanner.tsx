// The line that says you are practising, on every page that shows projects. Nothing in practice is real (docs/adr/0011).
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { go } from '../kit/router.ts';
import { wordsOf } from '../kit/session.tsx';
import { LANG } from './language.ts';
import { useProjects } from './projects.tsx';

/** "7 January 2027": the day a practice session ends, in the browser's own time zone. */
// Ukrainian ends a full date with "р.", and the date stands before a full stop.
export const endDay = (ms: number) => new Date(ms).toLocaleDateString(LANG === 'uk' ? 'uk' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\sр\.$/u, ' року');

export function PracticeBanner() {
  const { practice, practise } = useProjects();
  const [problem, setProblem] = useState('');
  if (!practice?.active) return null;
  // A practice project goes with the session, so its page would say that nothing is here.
  const run = async (what: 'reset' | 'leave') => { setProblem(''); try { await practise(what); if (location.pathname.startsWith('/p/')) go('/'); } catch (e) { setProblem(wordsOf(e)); } };
  return (
    <Banner status="warning" title="You are practising. Nothing here is real."
      description={problem || `These projects are only for trying things. Nothing is deployed, nothing is public, nothing costs money. It ends on ${endDay(practice.expires ?? 0)}.`}
      endContent={<Button size="sm" label="Leave practice" onClick={() => { void run('leave'); }} />} />
  );
}
