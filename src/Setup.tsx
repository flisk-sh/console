// "Set up your project" on the project page: what is done, what is next, and the one main button for it (docs/adr/0014).
// Which step is which is decided in setup.ts. This file only shows it.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Icon } from '@astryxdesign/core/Icon';
import { Link } from '@astryxdesign/core/Link';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack';
import { Step as StepLine, Stepper } from '@astryxdesign/core/Stepper';
import { Heading, Text } from '@astryxdesign/core/Text';
import { useAnnounce } from '@astryxdesign/core/hooks';
import { BeakerIcon, CheckCircleIcon, MinusCircleIcon } from '@heroicons/react/24/outline';
import { CheckCircleIcon as CheckSolid } from '@heroicons/react/24/solid';
import { analyticsDomain, isShipHost } from '../worker/hosts.js';
import { AnalyticsSteps, type AnalyticsProps } from './AnalyticsSteps.tsx';
import { analyticsSite, shipHome, shipPage, type PlaceId, type Project, type ShipApp, type Target } from './api.ts';
import { isBusy, isUp, SHIP_STEPS, stepOf } from './services.ts';
import type { Setup as Facts, Step, StepState } from './setup.ts';
import { TargetInput } from './TargetInput.tsx';

interface Props {
  p: Project; setup: Facts; app?: ShipApp | null; login?: string; why?: string; isPractice?: boolean;
  onDeploy: (start: PlaceId) => void;
  onAdd: (t: Target) => Promise<void>;
  onEdit: () => void;
  onLook: () => Promise<void>;
  /** The same look, for the step that shows by itself what went wrong. */
  onRead: AnalyticsProps['onLook'];
  onAskShip: () => Promise<void>;
  onLeavePractice: () => void;
}

const SAY: Record<StepState, string> = { done: 'Done', practised: 'Practised', skipped: 'Not here', wait: 'Checking', current: 'Now', later: '' };
const mark = (state: StepState): ReactNode => (state === 'done' ? <Icon icon={CheckSolid} color="success" /> : state === 'practised' ? <Icon icon={BeakerIcon} color="secondary" />
  : state === 'skipped' ? <Icon icon={MinusCircleIcon} color="secondary" /> : state === 'wait' ? <Spinner size="sm" aria-label="Checking" /> : 'number');

function PutOnline({ p, setup, app, login, why, isPractice, onDeploy, onLook, onAskShip }: Props) {
  const start = setup.fits ?? 'ship';
  const log = <Button variant="ghost" label="Open the log in Ship" href={shipHome(login)} target="_blank" rel="noopener" />;
  if (setup.online === 'working') {
    const at = app?.step ?? 0;
    return <HStack gap={3} vAlign="center"><Spinner size="sm" aria-label="Ship is working" /><Text>{`Step ${at + 1} of ${SHIP_STEPS.length}: ${SHIP_STEPS[at]?.toLowerCase()}. It takes a few minutes, and goes on when you leave this page.`}</Text></HStack>;
  }
  if (setup.online === 'publishing') {
    return (
      <VStack gap={4}>
        <Text>The first time takes a few minutes. If it takes longer, look at its runs on GitHub.</Text>
        <HStack gap={2} wrap="wrap"><Button variant="primary" label="Check again" clickAction={onLook} /><Button label="See its runs" href={`https://github.com/${p.repo}/actions/workflows/flisk-pages.yml`} target="_blank" rel="noopener" /></HStack>
      </VStack>
    );
  }
  if (setup.online === 'unknown') {
    return <HStack gap={2} wrap="wrap"><Button variant="primary" label="Ask Ship again" clickAction={onAskShip} /><Button label="Deploy in Ship" href={shipPage(p.repo, login)} target="_blank" rel="noopener" /></HStack>;
  }
  return (
    <VStack gap={4}>
      {setup.online === 'failed' && <Banner status="error" title="The deploy failed" description={setup.problem ?? 'Ship has the log.'} />}
      {setup.isHidden && <Banner status="warning" title={`GitHub does not show ${p.repo} to visitors`} description="Ship and Pages use public repositories. Check the name, or make the repository public." />}
      {setup.online !== 'failed' && (
        <Text>{isPractice ? 'Ship shows you the steps of a deploy. Nothing starts, and nothing is public.' : setup.fits === 'pages' ? `${why ?? 'It has no server'}, so Pages fits: free and always on.` : 'Ship builds an app with a server and gives it an address. Files without a server go to Pages. You choose in the next window.'}</Text>
      )}
      <HStack gap={2} wrap="wrap">
        <Button variant="primary" label={setup.online === 'failed' ? 'Try again' : 'Deploy'} onClick={() => onDeploy(app ? 'ship' : start)} />
        {setup.online === 'failed' && log}
        {setup.isHidden && <Button label="Open it on GitHub" href={`https://github.com/${p.repo}`} target="_blank" rel="noopener" />}
      </HStack>
    </VStack>
  );
}

function Now(props: Props) {
  const { p, setup, app, onAdd, onEdit, onRead, onDeploy } = props;
  // A new version that failed leaves the one before it online, so the setup does not go back.
  const hasFailed = app?.status === 'failed' && isShipHost(p.site);
  if (setup.current === 'repo') {
    return (
      <VStack gap={3}>
        <TargetInput label="GitHub repository" placeholder="owner/repo" button="Add" want="repo" onTarget={onAdd} />
        <Text color="secondary">No repository yet? <Link href="https://github.com/new" isExternalLink>Make one on GitHub</Link>{p.site ? '. Or change the website, if the address is wrong.' : '.'}</Text>
        {p.site && <HStack><Button label="Change the website" onClick={onEdit} /></HStack>}
      </VStack>
    );
  }
  if (setup.current === 'online') return <PutOnline {...props} />;
  if (setup.current === 'site') {
    const { offer } = setup;
    if (!offer) return <TargetInput label="Website" placeholder="example.com" button="Save" want="site" onTarget={onAdd} />;
    return (
      <VStack gap={4}>
        <Text>Your app is at <Link href={`https://${offer}`} isExternalLink>{offer}</Link>.</Text>
        <HStack gap={2} wrap="wrap"><Button variant="primary" label="Use this address" clickAction={() => onAdd({ site: offer, repo: '' })} /><Button label="Use my own domain" onClick={onEdit} /></HStack>
      </VStack>
    );
  }
  if (setup.current === 'analytics') return <AnalyticsSteps site={p.site} tag={setup.tag} tagFor={setup.tagFor} isOnShip={isUp(app) || hasFailed} deploying={isBusy(app?.status) ? stepOf(app) : undefined}
    failed={hasFailed ? `${app.reason ?? 'Ship has the log'}.` : undefined} onLook={onRead} onDeploy={() => onDeploy('ship')} />;
  return null;
}

const doneTitle = (setup: Facts, isPractice?: boolean) => (isPractice ? 'You have seen every step' : setup.isMeasured ? 'Everything is connected' : 'Your project is online');

/** The end: said only when each step was seen to be true. In practice it says that nothing was. */
function Done({ p, setup, isPractice, onLeavePractice, children }: Props & { children: ReactNode }) {
  const text = isPractice ? 'Nothing was put online. Leave practice and add a project to do it for real.'
    : setup.isMeasured ? 'The Analytics tag is in your page. Your own visits do not count in the browser where you are signed in to Analytics, so open the website on your phone to see the first one.' : p.site;
  return (
    <HStack gap={3} vAlign="start">
      <Icon icon={isPractice ? BeakerIcon : CheckCircleIcon} size="lg" color={isPractice ? 'secondary' : 'success'} />
      <StackItem size="fill">
        <VStack gap={3}>
          <VStack gap={0.5}><Heading level={2}>{doneTitle(setup, isPractice)}</Heading><Text color="secondary">{text}</Text></VStack>
          <HStack gap={2} wrap="wrap">
            {isPractice ? <Button variant="primary" label="Leave practice" onClick={onLeavePractice} /> : <Button variant="primary" label="Open the website" href={`https://${p.site}`} target="_blank" rel="noopener" />}
            {setup.isMeasured && <Button label="See the visits" href={analyticsSite(analyticsDomain(p.site))} target="_blank" rel="noopener" />}
            {children}
          </HStack>
        </VStack>
      </StackItem>
    </HStack>
  );
}

export function Setup(props: Props) {
  const { setup, isPractice } = props;
  // null: as it is by itself, open until every step is done.
  const [choice, setChoice] = useState<boolean | null>(null);
  const isOpen = choice ?? !setup.isDone;
  const isOver = (s: Step) => s.state === 'done' || s.state === 'practised' || s.state === 'skipped';
  // While an answer is on its way there is no current step; the line then stops at the one that waits.
  const at = setup.steps.findIndex((s) => (setup.current ? s.id === setup.current : !isOver(s)));
  // A step that is not needed here is not counted as done, and not as open.
  const needed = setup.steps.filter((s) => s.state !== 'skipped');
  const done = needed.filter(isOver).length;
  // A step ends minutes after the press, and only the picture changes: a screen reader is told.
  const now = setup.steps.find((s) => s.id === setup.current);
  const news = setup.isDone ? doneTitle(setup, isPractice) : now ? `${now.title}. ${now.text}` : '';
  const said = useRef('');
  const announce = useAnnounce();
  useEffect(() => {
    if (!news) return;
    if (said.current && said.current !== news) announce(news);
    said.current = news;
  }, [news, announce]);
  // -1 in practice: a screen reader hears "completed" for every step before the active one, and nothing was.
  const lines = (
    <Stepper label="Steps of the setup" orientation="vertical" activeStep={at >= 0 ? at : isPractice ? -1 : setup.steps.length}>
      {setup.steps.map((s, i) => (
        <StepLine key={s.id} step={i} label={s.title} description={s.text} indicator={mark(s.state)} status={s.state === 'done' ? 'success' : undefined}
          endContent={SAY[s.state] ? <Text type="supporting" color="secondary">{SAY[s.state]}</Text> : undefined}>
          {s.state === 'current' ? <Now {...props} /> : undefined}
        </StepLine>
      ))}
    </Stepper>
  );
  // It was done the last time, and the answers are on their way: the steps do not open and close again.
  const isSettling = !setup.isDone && !setup.current && Boolean(props.p.tag);
  return (
    <Card padding={5} width="100%">
      <VStack gap={5}>
        {isSettling ? <HStack gap={3} vAlign="center"><Spinner size="sm" aria-label="Checking" /><VStack gap={0.5}><Heading level={2}>Set up your project</Heading><Text color="secondary">Looking if everything is still connected</Text></VStack></HStack> : setup.isDone ? <Done {...props}><Button variant="ghost" label={isOpen ? 'Hide the steps' : 'Show the steps'} aria-expanded={isOpen} onClick={() => setChoice(!isOpen)} /></Done> : (
          <HStack gap={3} vAlign="center" wrap="wrap">
            <StackItem size="fill"><Heading level={2}>{isPractice ? 'Practise setting up a project' : 'Set up your project'}</Heading></StackItem>
            <Text color="secondary" hasTabularNumbers>{`${done} of ${needed.length}${isPractice ? '' : ' done'}`}</Text>
          </HStack>
        )}
        {!isSettling && (isOpen || !setup.isDone) && lines}
      </VStack>
    </Card>
  );
}
