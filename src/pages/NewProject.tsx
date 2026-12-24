// Add a project: one question, what happens after it, and a way in for a person who has nothing yet (docs/adr/0015).
// /new?repo=owner/name and /new?site=example.com fill in the box; the person still presses the button.
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { Link } from '@astryxdesign/core/Link';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Page } from '../../kit/Page.tsx';
import { useRoute } from '../../kit/router.ts';
import { wordsOf } from '../../kit/session.tsx';
import { parseRepo, parseSite } from '../../worker/hosts.js';
import type { Target } from '../api.ts';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { useProjects } from '../projects.tsx';
import { COURSE_URL } from '../samples.ts';
import { TargetInput } from '../TargetInput.tsx';

const NEXT = ['Put it online, with Ship or Pages.', 'Save the address it gets.', 'Count your visits with Flisk Analytics.'];

export default function NewProject() {
  const { add } = useProjects();
  const { query } = useRoute();
  const [initial] = useState(() => parseRepo(query.get('repo')) ?? parseSite(query.get('site'))?.site ?? '');
  const [problem, setProblem] = useState('');
  const save = async (t: Target) => { setProblem(''); try { await add(t); } catch (e) { setProblem(wordsOf(e)); } };
  return (
    <Page title="Add a project" about="A project keeps your code, your website and its services in one place." trail={[{ label: 'Your projects', to: '/' }]} width="text">
      <VStack gap={8}>
        <PracticeBanner />
        {problem && <Banner status="error" title={problem} />}
        <TargetInput label="Where is your project?" description="Its GitHub repository, or its website if you have no repository" placeholder="owner/repo or example.com" button="Add" size="lg" hasAutoFocus initial={initial} onTarget={save} />
        <VStack gap={2}>
          <Heading level={2}>What happens next</Heading>
          <Text color="secondary">Adding a project changes nothing in your repository and puts nothing online. Its page then takes you through the rest, one step at a time:</Text>
          {NEXT.map((text, i) => <Text key={text}>{`${i + 1}. ${text}`}</Text>)}
        </VStack>
        <Divider />
        <VStack gap={3}>
          <Heading level={2}>Nothing to add yet?</Heading>
          <Text color="secondary">Make an app with React or Next.js and put it on GitHub. It takes a few commands.</Text>
          <HStack><Button label="Start a project" href="/start" /></HStack>
          <Text type="supporting" color="secondary">Want to learn it lesson by lesson? <Link href={COURSE_URL} isExternalLink>Take the free course</Link></Text>
        </VStack>
      </VStack>
    </Page>
  );
}
