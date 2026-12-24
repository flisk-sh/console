// Signed out: try it with your own site. Signed in: your projects.
import { useState } from 'react';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { List, ListItem } from '@astryxdesign/core/List';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { FolderIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { go, useRoute } from '../../kit/router.ts';
import { signInUrl, useSession } from '../../kit/session.tsx';
import { Empty, Failed, LoadingRows } from '../../kit/states.tsx';
import { checkUrl, type Project } from '../api.ts';
import { Connections, UpMark } from '../Connections.tsx';
import { useProjects } from '../projects.tsx';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { COURSE_URL } from '../samples.ts';
import { TargetInput } from '../TargetInput.tsx';
import { useCheck } from '../useCheck.ts';

function Start() {
  const { query } = useRoute();
  const [isFailed] = useState(() => query.get('signin') === 'failed');
  return (
    <Page title="Connect your website to everything" about="Deploy, AI, analytics and checks for your site, on one platform. See what is connected now. Free, no sign-in." width="mixed"
      actions={<Button label="Sign in to add a project" href={signInUrl('/new')} />}>
      <VStack gap={8}>
        {isFailed && <Banner status="error" title="Sign-in did not finish" description="The sign-in link works for one minute, in the browser that started it. Try again." endContent={<Button size="sm" label="Sign in" href={signInUrl('/')} />} />}
        <TargetInput label="Your website or GitHub repository" placeholder="example.com or owner/repo" button="Check my site" size="lg" onTarget={(t) => go(checkUrl(t))} />
        <Connections />
      </VStack>
    </Page>
  );
}

function ProjectRow({ p }: { p: Project }) {
  const isPhone = useMediaQuery('(max-width: 767px)');
  const { results, busy } = useCheck(p);
  const scores = ([['AI', results.citable], ['Links', results.preview], ['README', results.readme]] as const).flatMap(([name, r]) => (r?.score === undefined ? [] : [`${name} ${Math.round(r.score)}`])).join(' · ');
  const words = scores || (busy ? 'Reading scores…' : 'No scores yet');
  return (
    <ListItem href={`/p/${p.id}`} label={<Text weight="semibold">{p.name}</Text>} startContent={<Avatar name={p.name} shape="rounded" size="md" tooltip={false} />}
      description={<VStack gap={0.5}><Text type="supporting" color="secondary" maxLines={1}>{[p.site, p.repo].filter(Boolean).join(' · ')}</Text>{isPhone && <Text type="supporting" color="secondary" hasTabularNumbers>{words}</Text>}</VStack>}
      endContent={<HStack gap={5} vAlign="center">{!isPhone && <Text type="supporting" color="secondary" hasTabularNumbers>{words}</Text>}{busy && !results.site ? <Spinner size="sm" aria-label={`Checking ${p.name}`} /> : <UpMark site={p.site} results={results} />}</HStack>} />
  );
}

function Overview() {
  const { projects, error, load } = useProjects();
  const body = () => {
    if (!projects) return <LoadingRows label="Loading your projects" />;
    if (error && !projects.length) return <Failed message={error} onRetry={() => { void load(); }} />;
    if (!projects.length) return <Empty icon={FolderIcon} title="No projects yet" message="Add a repository or a website. Its page then takes you step by step: online, its address, its visits."
      action={<HStack gap={2} wrap="wrap" hAlign="center"><Button variant="primary" label="Add a project" href="/new" /><Button label="Learn with a course" href={COURSE_URL} target="_blank" rel="noopener" /></HStack>} />;
    return <List hasDividers edge="flush">{projects.map((p) => <ProjectRow key={p.id} p={p} />)}</List>;
  };
  return <Page title="Your projects" about="Each one is a website, a repository, or both." width="mixed"><VStack gap={5}><PracticeBanner />{body()}</VStack></Page>;
}

export default function Home() {
  const { who } = useSession();
  if (who === undefined) return <Page title="Flisk Platform" width="mixed"><LoadingRows label="Opening the platform" /></Page>;
  return who ? <Overview /> : <Start />;
}
