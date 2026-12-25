// Deploy, from the platform: where first, then what that place needs (docs/adr/0012). Both places make something public, and Ship can
// cost money, so it says what will happen and asks once.
import { useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { CallError, signInUrl, wordsOf } from '../kit/session.tsx';
import { shipDeploy, shipHome, shipPage, shipStop, type PlaceId, type Result, type ShipApp } from './api.ts';
import { isBuilt, isBusy, isSameDeploy, isUp, SHIP_STEPS } from './services.ts';
import { folderProblem, newPageUrl, pageAddress, PLACES, slugOf, slugProblem, takeDownUrl } from './places.ts';

interface ShipProps { repo: string; login?: string; app: ShipApp | null; onDone: () => Promise<void>; /** Closes the window it is in. Left out on the Deploy screen, which stays. */ close?: () => void; isPractice?: boolean; place?: Result }

/** Ship answered that it has no place to run the app. What that means, what to do there, and the way back (flisk-sh/ship ADR 0029). */
function NeedsProvider({ repo, login, why, isFiles, onDeploy }: { repo: string; login?: string; why: string; isFiles: boolean; onDeploy: () => Promise<void> }) {
  const [isOpened, setIsOpened] = useState(false);
  return (
    <VStack gap={5}>
      <Banner status="info" title="One thing first: a computer for your app" description={`Ship said: ${why}.`} />
      <VStack gap={2}>
        <Text>{`A provider is a company that lends you a small computer. Your app ${isFiles ? 'is built' : 'runs'} there, in an account that is yours, on its free plan. You connect it once, for all your apps.`}</Text>
        <Text>1. Open Ship. Your repository is filled in: press Deploy there. Ship then shows the provider to pick, Upstash.</Text>
        <Text>2. Sign up at Upstash, make an API key, and paste it in Ship. Ship keeps it sealed. Press Connect and deploy.</Text>
        <Text>3. Come back to this tab. It shows the deploy as it goes on.</Text>
      </VStack>
      <HStack gap={2} wrap="wrap">
        <Button variant={isOpened ? 'secondary' : 'primary'} label="Connect a provider in Ship" href={shipPage(repo, login)} target="_blank" rel="noopener" onClick={() => setIsOpened(true)} />
        {isOpened && <Button variant="primary" label="It is connected, deploy now" clickAction={onDeploy} />}
      </HStack>
    </VStack>
  );
}

function ShipPart({ repo, login, app, onDone, close, isPractice, place }: ShipProps) {
  const [problem, setProblem] = useState<CallError | null>(null);
  // The deploy that was there when Ship asked for a provider. A newer one means that it was solved in Ship.
  const [refusedAt, setRefusedAt] = useState<string>();
  const run = (action: (repo: string, isPractice?: boolean) => Promise<unknown>) => async () => {
    try { await action(repo, isPractice); setProblem(null); await onDone(); close?.(); } catch (e) {
      const refused = e instanceof CallError ? e : new CallError(wordsOf(e));
      setProblem(refused);
      setRefusedAt(app?.deployId);
      if (refused.status === 409 && !refused.needs) await onDone(); // a deploy is running already, for example one started in Ship
    }
  };
  // Also a deploy that was started in Ship, after the person connected a provider there.
  if (isBusy(app?.status)) {
    return (
      <VStack gap={4}>
        <Banner status="info" title={`${SHIP_STEPS[app?.step ?? 0]}…`} description={isPractice ? 'These are the steps of a deploy. Nothing starts and nothing is public.' : 'Ship is putting it online. It takes a few minutes, and goes on when you leave this page.'} />
        {close && <HStack><Button variant="primary" label="Close" onClick={close} /></HStack>}
      </VStack>
    );
  }
  const up = isUp(app);
  const isFiles = isBuilt(app, place);
  if (problem?.needs === 'provider' && isSameDeploy(refusedAt, app?.deployId)) return <NeedsProvider repo={repo} login={login} why={problem.message} isFiles={isFiles} onDeploy={run(shipDeploy)} />;
  const sleeps = app?.stopAfterMinutes ?? 30;
  return (
    <VStack gap={4}>
      {problem && <Banner status="error" title={problem.message} endContent={
        problem.needs === 'signin' ? <Button size="sm" label="Sign in" href={signInUrl()} /> : undefined} />}
      {isPractice && <Banner status="warning" title="You are practising. Nothing is deployed." description="Ship only shows you the steps of a deploy. Nothing starts, nothing is public, nothing costs money, and the address it gives is not real." />}
      {up && app && isPractice && <Text>It would be at {app.domain}. That address is not real.</Text>}
      {up && app && !isPractice && <Text>It is at <Link href={`https://${app.domain}`} isExternalLink>{app.domain}</Link>.{app.sleeping ? ' It is asleep, and wakes when someone opens it.' : ''}</Text>}
      <VStack gap={2}>
        <Text>{isPractice ? 'Press Deploy to see the steps of a deploy, from the clone to the address.' : up ? 'Deploying again puts the newest code online at the same address.' : 'Anyone with the link can open the app.'}</Text>
        {isPractice ? <Text color="secondary">Practice has no computer behind it, so there is nothing to bill.</Text> : app?.target === 'sevalla'
          ? <Text color="secondary">It runs in your own Sevalla account, which can bill you.</Text>
          : <Text color="secondary">{`It ${isFiles ? 'is built' : 'runs'} on a computer in your own provider account, on its free plan. The provider can bill you if you go past that plan.${isFiles ? ' Ship keeps the finished files, so the app does not sleep.' : sleeps ? ` The computer stops ${sleeps} minutes after a deploy and starts again on a visit.` : ''}`}</Text>}
        {!isPractice && (isFiles ? <Text color="secondary">Do not put a key or a password in it: everyone who opens the app can read its code. An app that needs a secret needs a server.</Text> : (
          <Text color="secondary">
            {'Does it need a key or a password? Secrets are kept in Ship. '}
            {up ? 'Open Ship, press your app, then Secrets. Save each one, then press Redeploy with these secrets.' : 'Deploy it once first. Then open Ship, press your app, then Secrets.'}
          </Text>
        ))}
        {!isPractice && isFiles && up && <Text color="secondary">To take it offline, delete it in Ship.</Text>}
      </VStack>
      <HStack gap={2} wrap="wrap">
        <Button variant="primary" label={up ? 'Deploy again' : 'Deploy'} clickAction={run(shipDeploy)} />
        {app?.status === 'live' && app.target !== 'sevalla' && !app.isStatic && <Button label="Stop the app" clickAction={run(shipStop)} />}
        {!isPractice && <Button variant="ghost" label={isFiles ? 'Open Ship' : 'Secrets and log in Ship'} href={app ? shipHome(login) : shipPage(repo, login)} target="_blank" rel="noopener" />}
      </HStack>
    </VStack>
  );
}

function PagesPart({ repo, place }: { repo: string; place?: Result }) {
  const [folder, setFolder] = useState(place?.folder ?? '.');
  const [slug, setSlug] = useState(slugOf(repo));
  if (place?.page) {
    return (
      <VStack gap={4}>
        <Text>{place.page.online ? 'It is at ' : 'It will be at '}<Link href={place.page.url} isExternalLink>{place.page.url.replace('https://', '')}</Link>. Each change of the repository updates it.</Text>
        <Text color="secondary">To take it down, delete .github/workflows/flisk-pages.yml in the repository, then ask Pages to remove the page.</Text>
        <HStack gap={2} wrap="wrap">
          <Button label="See its runs" href={`https://github.com/${repo}/actions/workflows/flisk-pages.yml`} target="_blank" rel="noopener" />
          <Button variant="ghost" label="Ask to remove it" href={takeDownUrl(place.page.url)} target="_blank" rel="noopener" />
        </HStack>
      </VStack>
    );
  }
  const badFolder = folderProblem(folder.trim());
  const badSlug = slugProblem(slug.trim());
  const isReady = !badFolder && !badSlug;
  return (
    <VStack gap={4}>
      <TextInput label="Folder with the page" description="It needs an index.html or index.md. A dot means the whole repository" value={folder} onChange={setFolder} width="100%"
        autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} status={badFolder ? { type: 'error', message: badFolder } : undefined} />
      <TextInput label="Name in the address" value={slug} onChange={setSlug} width="100%"
        autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} status={badSlug ? { type: 'error', message: badSlug } : undefined} />
      <VStack gap={2}>
        {!badSlug && <Text>Anyone can open it at {pageAddress(repo, slug.trim()).replace('https://', '')}.</Text>}
        <Text color="secondary">GitHub opens with one new file, a workflow. Commit it, and each change of the repository updates the page. The first time takes a few minutes; then press Check again here.</Text>
        <Text color="secondary">At most 300 files and 10 MB. Pages does not host a page made mainly to sell something: use Ship for a shop.</Text>
      </VStack>
      <HStack gap={2} wrap="wrap">
        <Button variant="primary" label="Add the file on GitHub" isDisabled={!isReady} href={isReady ? newPageUrl(repo, place, folder.trim(), slug.trim()) : undefined} target="_blank" rel="noopener" />
      </HStack>
    </VStack>
  );
}

interface FormProps extends ShipProps { start: PlaceId }

const isThere = ({ app, place, start, isPractice }: FormProps) => (isPractice || start === 'ship' ? isUp(app) : Boolean(place?.page));

/** Where to, what that place needs, and the button: in a window on the project page, and as the Deploy screen.
 *  No choice of a place in practice (Pages would put a real file in a real repository) and for an app that has to be built first (only
 *  Ship can). `start` is the place whose button was pressed. A place that is already online is managed, not chosen again. */
export function DeployForm(props: FormProps) {
  const { repo, place, start, isPractice } = props;
  const [where, setWhere] = useState<PlaceId>(start);
  const isOnline = isThere(props);
  const shown = isPractice ? 'ship' : isOnline ? start : where;
  return (
    <VStack gap={6}>
      {!isOnline && !isPractice && !place?.needsBuild && (
        <RadioList label="Where should it go?" value={where} onChange={(v) => setWhere(v as PlaceId)}>
          {PLACES.map((p) => (
            <RadioListItem key={p.id} value={p.id} aria-label={`Flisk ${p.name}`} description={place?.fits === p.id ? <>{p.about} {place.why}.</> : p.about}
              label={place?.fits === p.id ? <HStack gap={2} vAlign="center"><Text data-translate="no">{p.name}</Text><Badge variant="success" label="Fits this project" /></HStack> : <Text data-translate="no">{p.name}</Text>} />
          ))}
        </RadioList>
      )}
      {shown === 'ship' ? <ShipPart {...props} /> : <PagesPart repo={repo} place={place} />}
    </VStack>
  );
}

export function DeployDialog({ isOpen, setIsOpen, ...form }: FormProps & { isOpen: boolean; setIsOpen: (o: boolean) => void }) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={setIsOpen} width={520} purpose="form">
      <Layout header={<DialogHeader title={isThere(form) ? form.repo : `Deploy ${form.repo}`} onOpenChange={setIsOpen} />}
        content={<LayoutContent><DeployForm {...form} close={() => setIsOpen(false)} /></LayoutContent>} />
    </Dialog>
  );
}
