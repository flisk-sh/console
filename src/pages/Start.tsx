// From an empty folder to a public address, for a person who has no project yet (docs/adr/0014).
import { Banner } from '@astryxdesign/core/Banner';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Fragment, useState, type ReactNode } from 'react';
import { Page } from '../../kit/Page.tsx';
import { go, useRoute } from '../../kit/router.ts';
import { useSession, wordsOf } from '../../kit/session.tsx';
import { checkUrl, type Target } from '../api.ts';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { useProjects } from '../projects.tsx';
import { OTHERS, STARTS, startOf } from '../starts.ts';
import { TargetInput } from '../TargetInput.tsx';

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <VStack gap={3}><Heading level={2}>{title}</Heading>{children}</VStack>;
}

export default function Start() {
  const { query } = useRoute();
  const { who } = useSession();
  const { add } = useProjects();
  const [problem, setProblem] = useState('');
  const s = startOf(query.get('with'));
  // Signed in, the repository becomes a project and its page has Deploy. Signed out, the check shows what fits and offers sign-in.
  const next = async (t: Target) => {
    setProblem('');
    if (!who) { go(checkUrl(t)); return; }
    try { await add(t); } catch (e) { setProblem(wordsOf(e)); }
  };
  return (
    <Page title="Start a project" about="From an empty folder to an address you can send to a friend. You need Node.js and a free GitHub account." width="text">
      <VStack gap={8}>
        <PracticeBanner />
        <VStack gap={3}>
          <SegmentedControl label="What to start with" value={s.id} onChange={(id) => go(`/start?with=${id}`, { replace: true })} layout="fill">
            {STARTS.map((x) => <SegmentedControlItem key={x.id} value={x.id} label={x.name} />)}
          </SegmentedControl>
          <Text color="secondary">{s.about}</Text>
        </VStack>
        <Part title="1. Make it">
          <CodeBlock width="100%" title="Terminal" language="bash" code={s.create} />
          <Text>Open <Link href={s.address} isExternalLink>{s.address.replace('http://', '')}</Link>. Change something in the code, and the page changes with it.</Text>
          {s.example && <Text>Prefer a finished app? <Link href={`https://github.com/${s.example}`} isExternalLink>See a small to-do list</Link>, or <Link href={`https://github.com/${s.example}/fork`} isExternalLink>fork it to your GitHub</Link> and go to step 3.</Text>}
        </Part>
        <Part title="2. Put the code on GitHub">
          <CodeBlock width="100%" title="A second terminal, in the folder my-app" language="bash" code={s.push} />
          <Text>This uses <Link href="https://cli.github.com/" isExternalLink>GitHub CLI</Link> and makes a public repository. Without it, <Link href="https://github.com/new" isExternalLink>make a repository on GitHub</Link> and follow the steps there.</Text>
        </Part>
        <Part title="3. Put it online">
          {s.warning && <Banner status="info" title="This is new" description={s.warning} />}
          {problem && <Banner status="error" title={problem} />}
          <TargetInput label="Your new repository" description="Next you press Deploy. The first time, Ship asks you to connect a provider with a free plan. Your app is built there." placeholder="your-name/my-app" button="Continue" want="repo" onTarget={next} />
          <Text color="secondary">{s.after}</Text>
        </Part>
        <Part title="4. Add what it needs">
          {s.deploys && <Text>The page of your project takes you further: it saves the address, then counts the visits.</Text>}
          <Text>Ask a free AI model, or check your page after each deploy. <Link href="/connect">Copy the code</Link>. A key stays on a server, never in React code that runs in the browser.</Text>
        </Part>
        <Text color="secondary">Not React? See a finished app in {OTHERS.map((o, i) => <Fragment key={o.repo}>{i > 0 && (i === OTHERS.length - 1 ? ' or ' : ', ')}<Link href={`https://github.com/${o.repo}`} isExternalLink>{o.name}</Link></Fragment>)}.</Text>
      </VStack>
    </Page>
  );
}
