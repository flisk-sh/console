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
import { shipDeploy, shipPage, shipStop, type PlaceId, type Result, type ShipApp } from './api.ts';
import { folderProblem, newPageUrl, pageAddress, PLACES, slugOf, slugProblem, takeDownUrl } from './places.ts';

interface ShipProps { repo: string; login?: string; app: ShipApp | null; onDone: () => Promise<void>; close: () => void; isPractice?: boolean; needsBuild?: boolean }
const isUp = (app: ShipApp | null) => app?.status === 'live' || app?.sleeping;

function ShipPart({ repo, login, app, onDone, close, isPractice, needsBuild }: ShipProps) {
  const [problem, setProblem] = useState<CallError | null>(null);
  const run = (action: (repo: string) => Promise<unknown>) => async () => {
    setProblem(null);
    try { await action(repo); await onDone(); close(); } catch (e) { setProblem(e instanceof CallError ? e : new CallError(wordsOf(e))); }
  };
  const up = isUp(app);
  const sleeps = app?.stopAfterMinutes ?? 30;
  return (
    <VStack gap={4}>
      {problem && <Banner status="error" title={problem.message} endContent={
        problem.needs === 'signin' ? <Button size="sm" label="Sign in" href={signInUrl()} />
          : problem.needs === 'provider' ? <Button size="sm" label="Connect one in Ship" href={shipPage(repo, login)} target="_blank" rel="noopener" /> : undefined} />}
      {isPractice && <Banner status="warning" title="You are practising. Nothing is deployed." description="Ship only shows you the steps of a deploy. Nothing starts, nothing is public, nothing costs money, and the address it gives is not real." />}
      {up && app && isPractice && <Text>It would be at {app.domain}. That address is not real.</Text>}
      {up && app && !isPractice && <Text>It is at <Link href={`https://${app.domain}`} isExternalLink>{app.domain}</Link>.{app.sleeping ? ' It is asleep, and wakes when someone opens it.' : ''}</Text>}
      <VStack gap={2}>
        <Text>{isPractice ? 'Press Deploy to see the steps of a deploy, from the clone to the address.' : up ? 'Deploying again puts the newest code online at the same address.' : 'Anyone with the link can open the app.'}</Text>
        {isPractice ? <Text color="secondary">Practice has no computer behind it, so there is nothing to bill.</Text> : app?.target === 'sevalla'
          ? <Text color="secondary">It runs in your own Sevalla account, which can bill you.</Text>
          : needsBuild ? <Text color="secondary">It is built on a computer in your own provider account, which can bill you if you are past its free plan. Ship keeps the finished files, so the app does not sleep.</Text>
          : <Text color="secondary">{`It runs on a computer in your own provider account, which can bill you if you are past its free plan.${sleeps ? ` The computer stops ${sleeps} minutes after a deploy and starts again on a visit.` : ''}`}</Text>}
      </VStack>
      <HStack gap={2} wrap="wrap">
        <Button variant="primary" label={up ? 'Deploy again' : 'Deploy'} clickAction={run(shipDeploy)} />
        {app?.status === 'live' && app.target !== 'sevalla' && <Button label="Stop the app" clickAction={run(shipStop)} />}
        {!isPractice && <Button variant="ghost" label="Settings and log in Ship" href={shipPage(repo, login)} target="_blank" rel="noopener" />}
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

interface Props { repo: string; login?: string; app: ShipApp | null; place?: Result; start: PlaceId; isOpen: boolean; setIsOpen: (o: boolean) => void; onDone: () => Promise<void>; isPractice?: boolean }

/** No choice of a place in practice (Pages would put a real file in a real repository) and for an app that has to be built first (only Ship can). `start` is the place whose button was pressed. A place that is already online is managed, not chosen again. */
export function DeployDialog({ repo, login, app, place, start, isOpen, setIsOpen, onDone, isPractice }: Props) {
  const [where, setWhere] = useState<PlaceId>(start);
  const isOnline = isPractice || start === 'ship' ? isUp(app) : Boolean(place?.page);
  const shown = isPractice ? 'ship' : isOnline ? start : where;
  return (
    <Dialog isOpen={isOpen} onOpenChange={setIsOpen} width={520} purpose="form">
      <Layout header={<DialogHeader title={isOnline ? repo : `Deploy ${repo}`} onOpenChange={setIsOpen} />} content={(
        <LayoutContent>
          <VStack gap={6}>
            {!isOnline && !isPractice && !place?.needsBuild && (
              <RadioList label="Where should it go?" value={where} onChange={(v) => setWhere(v as PlaceId)}>
                {PLACES.map((p) => (
                  <RadioListItem key={p.id} value={p.id} aria-label={p.name} description={place?.fits === p.id ? `${p.about} ${place.why}.` : p.about}
                    label={place?.fits === p.id ? <HStack gap={2} vAlign="center"><Text>{p.name}</Text><Badge variant="success" label="Fits this project" /></HStack> : p.name} />
                ))}
              </RadioList>
            )}
            {shown === 'ship' ? <ShipPart repo={repo} login={login} app={app} onDone={onDone} close={() => setIsOpen(false)} isPractice={isPractice} needsBuild={place?.needsBuild} /> : <PagesPart repo={repo} place={place} />}
          </VStack>
        </LayoutContent>
      )} />
    </Dialog>
  );
}
