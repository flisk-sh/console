// Deploy and stop, from the platform. Deploying makes something public and can cost money, so it says what will happen and asks once.
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { CallError, signInUrl, wordsOf } from '../kit/session.tsx';
import { shipDeploy, shipPage, shipStop, type ShipApp } from './api.ts';

interface Props { repo: string; login?: string; app: ShipApp | null; isOpen: boolean; setIsOpen: (o: boolean) => void; onDone: () => Promise<void>; isPractice?: boolean }

export function ShipDialog({ repo, login, app, isOpen, setIsOpen, onDone, isPractice }: Props) {
  const [problem, setProblem] = useState<CallError | null>(null);
  const close = (open: boolean) => { setIsOpen(open); if (!open) setProblem(null); };
  const run = (action: (repo: string) => Promise<unknown>) => async () => {
    setProblem(null);
    try { await action(repo); await onDone(); close(false); } catch (e) { setProblem(e instanceof CallError ? e : new CallError(wordsOf(e))); }
  };
  const isUp = app?.status === 'live' || app?.sleeping;
  const sleeps = app?.stopAfterMinutes ?? 30;
  return (
    <Dialog isOpen={isOpen} onOpenChange={close} width={480} purpose="form">
      <Layout header={<DialogHeader title={isUp ? repo : `Deploy ${repo}?`} onOpenChange={close} />} content={(
        <LayoutContent>
          <VStack gap={4}>
        {problem && <Banner status="error" title={problem.message} endContent={
          problem.needs === 'signin' ? <Button size="sm" label="Sign in" href={signInUrl()} />
            : problem.needs === 'provider' ? <Button size="sm" label="Connect one in Ship" href={shipPage(repo, login)} target="_blank" rel="noopener" /> : undefined} />}
        {isPractice && <Banner status="warning" title="You are practising. Nothing is deployed." description="Ship only shows you the steps of a deploy. Nothing starts, nothing is public, nothing costs money, and the address it gives is not real." />}
        {isUp && app && isPractice && <Text>It would be at {app.domain}. That address is not real.</Text>}
        {isUp && app && !isPractice && <Text>It is at <Link href={`https://${app.domain}`} isExternalLink>{app.domain}</Link>.{app.sleeping ? ' It is asleep, and wakes when someone opens it.' : ''}</Text>}
        <VStack gap={2}>
          <Text>{isPractice ? 'Press Deploy to see the steps of a deploy, from the clone to the address.' : isUp ? 'Deploying again puts the newest code online at the same address.' : 'Anyone with the link can open the app.'}</Text>
          {isPractice ? <Text color="secondary">Practice has no computer behind it, so there is nothing to bill.</Text> : app?.target === 'sevalla'
            ? <Text color="secondary">It runs in your own Sevalla account, which can bill you.</Text>
            : <Text color="secondary">{`It runs on a computer in your own provider account, which can bill you if you are past its free plan.${sleeps ? ` The computer stops ${sleeps} minutes after a deploy and starts again on a visit.` : ''}`}</Text>}
        </VStack>
        <HStack gap={2} wrap="wrap">
          <Button variant="primary" label={isUp ? 'Deploy again' : 'Deploy'} clickAction={run(shipDeploy)} />
          {app?.status === 'live' && app.target !== 'sevalla' && <Button label="Stop the app" clickAction={run(shipStop)} />}
          {!isPractice && <Button variant="ghost" label="Settings and log in Ship" href={shipPage(repo, login)} target="_blank" rel="noopener" />}
        </HStack>
          </VStack>
        </LayoutContent>
      )} />
    </Dialog>
  );
}
