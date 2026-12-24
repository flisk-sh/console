import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { VStack } from '@astryxdesign/core/Stack';
import { Page } from '../../kit/Page.tsx';
import { wordsOf } from '../../kit/session.tsx';
import type { Target } from '../api.ts';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { useProjects } from '../projects.tsx';
import { TargetInput } from '../TargetInput.tsx';

export default function NewProject() {
  const { add } = useProjects();
  const [problem, setProblem] = useState('');
  const save = async (t: Target) => { setProblem(''); try { await add(t); } catch (e) { setProblem(wordsOf(e)); } };
  return (
    <Page title="Add a project" about="A website or a repository. You can add the other one later." trail={[{ label: 'Your projects', to: '/' }]} width="text">
      <VStack gap={5}>
        <PracticeBanner />
        {problem && <Banner status="error" title={problem} />}
        <TargetInput label="Your website or GitHub repository" placeholder="example.com or owner/repo" button="Add" size="lg" hasAutoFocus onTarget={save} />
      </VStack>
    </Page>
  );
}
