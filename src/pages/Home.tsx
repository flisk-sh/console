// Signed out: start a project, or check one you have. Signed in: your projects.
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Link } from '@astryxdesign/core/Link';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { FolderIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { go, useRoute } from '../../kit/router.ts';
import { signInUrl, useSession } from '../../kit/session.tsx';
import { Cover, Covers, OpeningPage, Part } from '../../kit/Show.tsx';
import { Empty, Failed, LoadingRows } from '../../kit/states.tsx';
import { checkUrl, type Project } from '../api.ts';
import { UpMark } from '../Connections.tsx';
import app from '../opening.svg';
import { useProjects } from '../projects.tsx';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { COURSE_URL } from '../samples.ts';
import { STARTS } from '../starts.ts';
import { TargetInput } from '../TargetInput.tsx';
import { useCheck } from '../useCheck.ts';

// Only what a new project can use today.
const ADDS = [
  { name: 'A public address', about: 'Ship builds your repository and puts it online.', picture: 'ship', color: 'blue', to: '/start' },
  { name: 'Analytics', about: 'Visits without cookies. Free for 3 websites.', picture: 'flisk-analytics', color: 'yellow', to: '/connect' },
  { name: 'AI', about: 'A free model with an OpenAI-style API. Everyone shares its daily limit.', picture: 'flisk-inference', color: 'pink', to: '/connect' },
  { name: 'Checks', about: 'See if links, email, README and AI answers show your project well.', picture: 'checks', color: 'green', to: '/connect' },
] as const;
const LOOKS = { react: { picture: 'websites', color: 'cyan' }, next: { picture: 'stack', color: 'purple' }, api: { picture: 'flisk-cli', color: 'orange' } } as const;

function Start() {
  const { query } = useRoute();
  const [isFailed] = useState(() => query.get('signin') === 'failed');
  return (
    <OpeningPage title="Put your app online, then connect what it needs" lead="For developers. Start with React or bring your own code. Your code stays in your GitHub." color="green" picture={app}
      notice={isFailed && <Banner status="error" title="Sign-in did not finish" description="The sign-in link works for one minute, in the browser that started it. Try again." endContent={<Button size="sm" label="Sign in" href={signInUrl('/')} />} />}
      action={<TargetInput label="Your GitHub repository or website" description="See where it can run and what to fix. Free, no sign-in." placeholder="owner/repo or example.com" button="Check it" size="lg" onTarget={(t) => go(checkUrl(t))} />}>
      <Part title="Start something new">
        <Covers>{STARTS.map((s) => <Cover key={s.id} title={s.name} label={`Start with ${s.name}`} href={`/start?with=${s.id}`} {...LOOKS[s.id as keyof typeof LOOKS]}><Text color="secondary">{s.about}</Text></Cover>)}</Covers>
      </Part>
      <Part title="What you can add">
        <Covers columns={4}>{ADDS.map((x) => <Cover key={x.name} title={x.name} href={x.to} picture={x.picture} color={x.color}><Text color="secondary">{x.about}</Text></Cover>)}</Covers>
        <Text color="secondary">Error reports are not open to other apps yet. <Link href="/services">See every service</Link></Text>
      </Part>
    </OpeningPage>
  );
}

function ProjectCard({ p }: { p: Project }) {
  const { results, busy } = useCheck(p);
  const scores = ([['AI', results.citable], ['Links', results.preview], ['README', results.readme]] as const).flatMap(([name, r]) => (r?.score === undefined ? [] : [`${name} ${Math.round(r.score)}`])).join(' · ');
  const words = scores || (busy ? 'Reading scores…' : 'No scores yet');
  return (
    <Cover title={p.name} href={`/p/${p.id}`} mark={busy && !results.site ? <Spinner size="sm" aria-label={`Checking ${p.name}`} /> : <UpMark site={p.site} results={results} />}>
      <Text color="secondary" maxLines={1}>{[p.site, p.repo].filter(Boolean).join(' · ')}</Text>
      <Text type="supporting" color="secondary" hasTabularNumbers>{words}</Text>
    </Cover>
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
    return <Covers>{projects.map((p) => <ProjectCard key={p.id} p={p} />)}</Covers>;
  };
  return <Page title="Your projects" about="Each one is a website, a repository, or both." width="wide"><VStack gap={5}><PracticeBanner />{body()}</VStack></Page>;
}

export default function Home() {
  const { who } = useSession();
  if (who === undefined) return <Page title="Flisk Platform" width="mixed"><LoadingRows label="Opening the platform" /></Page>;
  return who ? <Overview /> : <Start />;
}
