// Deploy, for the chosen app: where it is, what is going on, and the button. Ship and Pages do the work (docs/adr/0006, 0012 and 0017).
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Link } from '@astryxdesign/core/Link';
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack';
import { StatusDot, type StatusDotVariant } from '@astryxdesign/core/StatusDot';
import { Step, Stepper } from '@astryxdesign/core/Stepper';
import { Heading, Text } from '@astryxdesign/core/Text';
import { isShipHost } from '../../worker/hosts.js';
import { Page } from '../../kit/Page.tsx';
import { LoadingRows } from '../../kit/states.tsx';
import { shipHome, shipPage, type Project, type Result, type ShipApp } from '../api.ts';
import { appScreen, trailOf } from '../AppScreen.tsx';
import { HiddenRepo } from '../Connections.tsx';
import { DeployForm } from '../DeployDialog.tsx';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { isBusy, isUp, SHIP_STEPS } from '../services.ts';
import { TargetInput } from '../TargetInput.tsx';
import { useProject } from '../useProject.ts';

interface Facts { app: ShipApp | null; page?: Result['page']; isPractice?: boolean; /** Ship or GitHub did not answer, so "not deployed" would be a guess. */ isUnknown?: boolean; /** The website of the project, when it is on Ship and answers. Ship gives no address with a failed deploy. */ answers?: string }

/** Where the app is now, in one word, and its address. A new version that failed leaves the one before it online. */
export function stateOf({ app, page, isPractice, isUnknown, answers }: Facts): { dot: StatusDotVariant; word: string; address?: string } {
  if (isPractice) return isBusy(app?.status) ? { dot: 'accent', word: 'Deploying' } : app?.status === 'failed' ? { dot: 'error', word: 'Failed' } : { dot: 'neutral', word: isUp(app) ? 'Practised' : 'Not deployed' };
  const address = app?.domain ?? (page?.online ? page.url.replace('https://', '') : undefined);
  if (isBusy(app?.status)) return { dot: 'accent', word: 'Deploying', address };
  if (app?.status === 'failed') return { dot: 'error', word: 'Failed', address: address ?? answers };
  if (app?.sleeping) return { dot: 'neutral', word: 'Asleep', address };
  if (isUp(app) || page?.online) return { dot: 'success', word: 'Online', address };
  if (app?.status === 'stopped') return { dot: 'neutral', word: 'Stopped' };
  if (page) return { dot: 'warning', word: 'Not online yet' };
  return { dot: 'neutral', word: isUnknown ? 'Could not check' : 'Not deployed' };
}

function Now({ login, ...facts }: Facts & { login?: string }) {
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
          {app && !isPractice && <Button label="Log and earlier deploys in Ship" href={shipHome(login)} target="_blank" rel="noopener" />}
        </HStack>
        {isBusy(app?.status) && (
          <Stepper label="Steps of the deploy" orientation="vertical" activeStep={app?.step ?? 0}>
            {SHIP_STEPS.map((s, i) => <Step key={s} step={i} label={s} />)}
          </Stepper>
        )}
        {app?.status === 'failed' && <Banner status="error" title="The deploy failed" description={app.reason ?? 'Ship has the log.'} />}
        {app?.status === 'failed' && address && <Text>The version before it is still online.</Text>}
      </VStack>
    </Card>
  );
}

function One({ one: p }: { one: Project }) {
  const { login, isPractice, check, ship, setup, problem, add, checkAgain } = useProject(p);
  const place = check.results.place;
  // Practice is about Ship's steps only. A real page of the repository is not part of it.
  const page = isPractice ? undefined : place?.page;
  const app = ship?.app ?? null;
  const answers = isShipHost(p.site) && check.results.site?.state === 'ok' ? p.site : undefined;
  const isWaiting = Boolean(ship?.loading) || (check.busy && !place && !app);
  const start = app || isPractice ? 'ship' : page ? 'pages' : place?.fits ?? 'ship';
  // GitHub did not say if there is a page. Ship knows its own app, so this matters only without one.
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
        <Now app={app} page={page} isPractice={isPractice} login={login} isUnknown={Boolean(ship.error || unread)} answers={answers} />
        {canDeploy && setup.isHidden && <HiddenRepo repo={p.repo} />}
        {canDeploy && (
          <VStack gap={4}>
            <Heading level={2}>{app?.domain || (app && answers) ? 'Next version' : page && !app ? 'Your page' : 'Put it online'}</Heading>
            <DeployForm key={`${start}-${app?.deployId ?? ''}`} repo={p.repo} login={login} app={app} place={place} start={start} onDone={ship.again} isPractice={isPractice} />
          </VStack>
        )}
      </>
    );
  };
  return (
    <Page title="Deploy" trail={trailOf(p)} about={p.repo || undefined} width="mixed"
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
