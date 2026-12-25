// Deploy, for the chosen app: where it is, what is going on, and the button. Ship and Pages do the work (docs/adr/0006, 0012 and 0017).
import { useEffect, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { Link } from '@astryxdesign/core/Link';
import { List, ListItem } from '@astryxdesign/core/List';
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Step, Stepper } from '@astryxdesign/core/Stepper';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Page } from '../../kit/Page.tsx';
import { Failed, LoadingRows } from '../../kit/states.tsx';
import { shipHome, shipPage, type Earlier, type Project, type ShipApp } from '../api.ts';
import { appScreen, trailOf } from '../AppScreen.tsx';
import { HiddenRepo } from '../Connections.tsx';
import { DeployForm } from '../DeployDialog.tsx';
import { agoOf } from '../days.ts';
import { deployFacts, pastOf, stateOf, type DeployFacts } from '../deploy-state.ts';
import { FailedDeploy } from '../FailedDeploy.tsx';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { isBusy, SHIP_STEPS } from '../services.ts';
import { useAsked } from '../ServiceScreen.tsx';
import { TargetInput } from '../TargetInput.tsx';
import { useProject } from '../useProject.ts';

const READ_AGAIN_MS = 10_000;
/** The end of Ship's log for one deploy, read when it is opened, and again and again while the deploy runs. */
function Log({ id, isRunning }: { id: string; isRunning: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Collapsible isOpen={isOpen} onOpenChange={setIsOpen} trigger={<Text weight="medium">Log</Text>}>
      {isOpen && <LogText id={id} isRunning={isRunning} />}
    </Collapsible>
  );
}
function LogText({ id, isRunning }: { id: string; isRunning: boolean }) {
  // The end of the deploy is one more turn, for its last lines.
  const { data, error, load } = useAsked<{ log: string }>(`/api/ship/deployments/${id}?log=1`, isRunning ? 0 : 1);
  useEffect(() => {
    if (!isRunning) return undefined;
    const timer = setInterval(() => { if (!document.hidden) void load(); }, READ_AGAIN_MS);
    return () => clearInterval(timer);
  }, [isRunning, load]);
  if (error && !data) return <Failed message={error} onRetry={() => { void load(); }} />;
  if (!data) return <LoadingRows rows={3} label="Loading the log" />;
  return data.log ? <CodeBlock code={data.log} width="100%" isWrapped size="sm" maxHeight={360} hasLanguageLabel={false} /> : <Text color="secondary">The log is empty.</Text>;
}

const FROM = { name: 'Flisk Ship', picture: 'ship' };

/** The last deploys, newest first. Without them the rest of the screen works, and Ship has them. */
function Past({ repo, login, turn, app, isPractice }: { repo: string; login?: string; turn: number; app: ShipApp; isPractice: boolean }) {
  const { data, error, load } = useAsked<{ deployments: Earlier[] }>(`/api/ship/deployments?${new URLSearchParams({ repo })}`, turn);
  if (error && !data) return <Banner status="warning" title="The earlier deploys did not load" description={error} endContent={<HStack gap={2} wrap="wrap"><Button size="sm" label="Try again" clickAction={load} /><Button size="sm" label="Open Ship" href={shipHome(login)} target="_blank" rel="noopener" /></HStack>} />;
  if (!data) return <LoadingRows rows={3} label="Loading the deploys" />;
  return (
    <VStack gap={3}>
      <List hasDividers edge="flush" header={<Heading level={2}>Last deploys</Heading>}>
        {data.deployments.map((d) => {
          const { dot, word, about } = pastOf(d, app, isPractice);
          return (
            <ListItem key={d.id} label={<Text weight="semibold">{agoOf(d.startedAt)}</Text>} description={(
              <VStack gap={2}>
                {about && <Text type="supporting" color="secondary" wordBreak="break-word">{about}</Text>}
                {d.id !== app.deployId && <Log id={d.id} isRunning={false} />}
              </VStack>
            )}
              endContent={<HStack gap={2} vAlign="center"><StatusDot variant={dot} label={word} aria-hidden="true" /><Text>{word}</Text></HStack>} />
          );
        })}
      </List>
      {!isPractice && <HStack><Button size="sm" label="All deploys in Ship" href={shipHome(login)} target="_blank" rel="noopener" /></HStack>}
    </VStack>
  );
}

function Now(facts: DeployFacts) {
  const { app, isPractice, isUnknown } = facts;
  const { dot, word, address } = stateOf(facts);
  const none = isPractice ? 'Practice gives no real address' : isUnknown ? 'It could not be checked if the app is online' : 'No address yet';
  return (
    <Card padding={5} width="100%">
      <VStack gap={5}>
        <HStack gap={4} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <VStack gap={1}>
              <Text weight="semibold" size="lg">{address ? <Link href={`https://${address}`} isExternalLink>{address}</Link> : none}</Text>
              <HStack gap={2} vAlign="center" role="status"><StatusDot variant={dot} label={word} /><Text color="secondary">{word}</Text></HStack>
            </VStack>
          </StackItem>
        </HStack>
        {isBusy(app?.status) && (
          <Stepper label="Steps of the deploy" orientation="vertical" activeStep={app?.step ?? 0}>
            {SHIP_STEPS.map((s, i) => <Step key={s} step={i} label={s} />)}
          </Stepper>
        )}
        {app?.status === 'failed' && <FailedDeploy reason={app.reason} />}
        {app?.status === 'failed' && address && <Text>The version before it is still online.</Text>}
        {app?.deployId && <Log key={app.deployId} id={app.deployId} isRunning={isBusy(app.status)} />}
      </VStack>
    </Card>
  );
}

function One({ one: p }: { one: Project }) {
  const { login, isPractice, check, ship, known, setup, problem, add, checkAgain, turn } = useProject(p);
  const place = check.results.place;
  const facts = deployFacts(known);
  const { page, answers } = facts;
  const app = ship?.app ?? null;
  const isWaiting = Boolean(ship?.loading) || (check.busy && !place && !app);
  const start = app || isPractice ? 'ship' : page ? 'pages' : place?.fits ?? 'ship';
  const unread = !isPractice && !app && place?.state !== 'ok' ? place?.message ?? check.error : '';
  const body = () => {
    if (!p.repo) return <TargetInput label="Add its GitHub repository" description="Ship and Pages take the code from there" placeholder="owner/repo" button="Add" want="repo" onTarget={add} />;
    if (isWaiting || !ship) return <LoadingRows rows={3} label="Asking Ship" />;
    // Without Ship, what Pages does still works.
    const canDeploy = !isBusy(app?.status) && (!ship.error || start === 'pages');
    return (
      <>
        {ship.error && <Banner status="error" title="Ship did not answer" description={ship.error} endContent={(
          <HStack gap={2} wrap="wrap"><Button size="sm" label="Try again" clickAction={ship.again} /><Button size="sm" label="Open Ship" href={shipPage(p.repo, login)} target="_blank" rel="noopener" /></HStack>)} />}
        {unread && <Banner status="warning" title={unread} />}
        <Now {...facts} />
        {canDeploy && setup.isHidden && <HiddenRepo repo={p.repo} />}
        {canDeploy && (
          <VStack gap={4}>
            <Heading level={2}>{app?.domain || (app && answers) ? 'Next version' : page && !app ? 'Your page' : 'Put it online'}</Heading>
            <DeployForm key={`${start}-${app?.deployId ?? ''}`} repo={p.repo} login={login} app={app} place={place} start={start} onDone={ship.again} isPractice={isPractice} />
          </VStack>
        )}
        {app?.deployId && <Past key={`${app.deployId}-${app.status}`} repo={p.repo} login={login} turn={turn} app={app} isPractice={isPractice} />}
      </>
    );
  };
  return (
    <Page title="Deploy" trail={trailOf(p)} about={p.repo || undefined} from={FROM} width="mixed"
      actions={p.repo ? <Button label="Check again" onClick={checkAgain} isDisabled={check.busy} /> : undefined}>
      <VStack gap={8}>
        <PracticeBanner />
        {problem && <Banner status="error" title={problem} />}
        {body()}
      </VStack>
    </Page>
  );
}

export default appScreen('Deploy', One);
