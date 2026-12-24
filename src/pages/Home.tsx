// Signed out: start a project, or check one you have. Signed in: your projects.
import { useState } from 'react';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Grid } from '@astryxdesign/core/Grid';
import { Link } from '@astryxdesign/core/Link';
import { List, ListItem } from '@astryxdesign/core/List';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { FolderIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { go, useRoute } from '../../kit/router.ts';
import { signInUrl, useSession } from '../../kit/session.tsx';
import { Empty, Failed, LoadingRows } from '../../kit/states.tsx';
import { checkUrl, type Project } from '../api.ts';
import { UpMark } from '../Connections.tsx';
import { useProjects } from '../projects.tsx';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { COURSE_URL } from '../samples.ts';
import { STARTS } from '../starts.ts';
import { TargetInput } from '../TargetInput.tsx';
import { useCheck } from '../useCheck.ts';

// Only what a new project can use today.
const ADDS = [
  { name: 'A public address', about: 'Ship builds your repository and puts it online.', icon: '/marks/ship.svg', to: '/start' },
  { name: 'Analytics', about: 'Visits without cookies. Free for 3 websites.', icon: '/icons/flisk-analytics.svg', to: '/connect' },
  { name: 'AI', about: 'A free model with an OpenAI-style API. Everyone shares its daily limit.', icon: '/icons/flisk-inference.svg', to: '/connect' },
  { name: 'Checks', about: 'See if links, email, README and AI answers show your project well.', icon: '/icons/citable.svg', to: '/connect' },
];

function Start() {
  const { query } = useRoute();
  const [isFailed] = useState(() => query.get('signin') === 'failed');
  return (
    <Page title="Put your app online, then connect what it needs" about="For developers. Start with React or bring your own code. Your code stays in your GitHub." width="mixed">
      <VStack gap={8}>
        {isFailed && <Banner status="error" title="Sign-in did not finish" description="The sign-in link works for one minute, in the browser that started it. Try again." endContent={<Button size="sm" label="Sign in" href={signInUrl('/')} />} />}
        <VStack gap={3}>
          <Heading level={2}>Start something new</Heading>
          <Grid columns={{ minWidth: 240, max: 3 }} gap={3}>
            {STARTS.map((s) => (
              <ClickableCard key={s.id} label={`Start with ${s.name}`} href={`/start?with=${s.id}`} padding={4} height="100%">
                <VStack gap={1}><Text weight="semibold">{s.name}</Text><Text type="supporting" color="secondary">{s.about}</Text></VStack>
              </ClickableCard>
            ))}
          </Grid>
        </VStack>
        <VStack gap={3}>
          <Heading level={2}>Bring what you have</Heading>
          <TargetInput label="Your GitHub repository or website" description="See where it can run and what to fix. Free, no sign-in." placeholder="owner/repo or example.com" button="Check it" size="lg" onTarget={(t) => go(checkUrl(t))} />
        </VStack>
        <VStack gap={3}>
          <Heading level={2}>What you can add</Heading>
          <List hasDividers edge="flush">
            {ADDS.map((x) => (
              <ListItem key={x.name} href={x.to} label={<Text weight="semibold">{x.name}</Text>} description={x.about} startContent={<Avatar src={x.icon} alt="" name={x.name} shape="rounded" size="md" tooltip={false} />} />
            ))}
          </List>
          <Text color="secondary">Error reports are not open to other apps yet. <Link href="/services">See every service</Link></Text>
        </VStack>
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
    if (!projects.length) return <Empty icon={FolderIcon} title="No projects yet" message="Start with React, or add a repository or a website that you already have."
      action={(
        <VStack gap={4} hAlign="center">
          <HStack gap={2} wrap="wrap" hAlign="center"><Button variant="primary" label="Start a project" href="/start" /><Button label="Add what I have" href="/new" /></HStack>
          <Text type="supporting" color="secondary" justify="center">Want to learn it lesson by lesson? <Link href={COURSE_URL} isExternalLink>Take the free course</Link></Text>
        </VStack>
      )} />;
    return <List hasDividers edge="flush">{projects.map((p) => <ProjectRow key={p.id} p={p} />)}</List>;
  };
  return <Page title="Your projects" about="Each one is a website, a repository, or both." width="mixed"><VStack gap={5}><PracticeBanner />{body()}</VStack></Page>;
}

export default function Home() {
  const { who } = useSession();
  if (who === undefined) return <Page title="Flisk Platform" width="mixed"><LoadingRows label="Opening the platform" /></Page>;
  return who ? <Overview /> : <Start />;
}
