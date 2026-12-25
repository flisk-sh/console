// Adds the website or the repository that a project does not have yet.
import { useState } from 'react';
import { wordsOf } from '../kit/session.tsx';
import { editProject, type Project, type Target } from './api.ts';
import { useProjects } from './projects.tsx';

export function useAddTarget(p: Project) {
  const { load } = useProjects();
  const [problem, setProblem] = useState('');
  const add = async (t: Target) => {
    setProblem('');
    // The same project is edited, so its id and everything that points to it stay.
    try {
      await editProject(p.id, { ...(!p.site && t.site && { site: t.site }), ...(!p.repo && t.repo && { repo: t.repo }) });
      await load();
    } catch (e) { setProblem(wordsOf(e)); }
  };
  return { problem, setProblem, add };
}
