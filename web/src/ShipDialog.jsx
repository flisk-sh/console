// Deploy and stop, from the platform. Deploying makes something public and can cost money, so it says what will happen and asks once.
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Link } from '@astryxdesign/core/Link';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { shipDeploy, shipStop, signInUrl } from './api.js';

export const shipPage = (repo) => `https://ship.flisk.si/?repo=${encodeURIComponent(repo)}`;

export function ShipDialog({ repo, app, isOpen, setOpen, onDone }) {
  const [problem, setProblem] = useState(null);
  const close = (open) => { setOpen(open); if (!open) setProblem(null); };
  const run = (action) => async () => {
    setProblem(null);
    try { await action(repo); await onDone(); close(false); } catch (e) { setProblem(e); }
  };
  const isUp = app?.status === 'live' || app?.sleeping;
  const sleeps = app?.stopAfterMinutes ?? 30;
  return (
    <Dialog isOpen={isOpen} onOpenChange={close} width={480} purpose="form" padding={0}>
      <VStack gap={4} className="dialog-body">
        <DialogHeader title={isUp ? repo : `Deploy ${repo}?`} onOpenChange={close} />
        {problem && <Banner status="error" title={problem.message} endContent={
          problem.needs === 'signin' ? <Button size="sm" label="Sign in" href={signInUrl()} />
            : problem.needs === 'provider' ? <Button size="sm" label="Connect one in Ship" href={shipPage(repo)} target="_blank" rel="noopener" /> : undefined} />}
        {isUp && <Text as="p" display="block">It is at <Link href={`https://${app.domain}`} isExternalLink>{app.domain}</Link>.{app.sleeping ? ' It is asleep, and wakes when someone opens it.' : ''}</Text>}
        <VStack gap={2}>
          <Text as="p" display="block">{isUp ? 'Deploying again puts the newest code online at the same address.' : 'Anyone with the link can open the app.'}</Text>
          {app?.target === 'sevalla'
            ? <Text as="p" display="block" color="secondary">It runs in your own Sevalla account, which can bill you.</Text>
            : <Text as="p" display="block" color="secondary">{`It runs on a computer in your own provider account, which can bill you if you are past its free plan.${sleeps ? ` The computer stops ${sleeps} minutes after a deploy and starts again on a visit.` : ''}`}</Text>}
        </VStack>
        <HStack gap={2} wrap="wrap">
          <Button variant="primary" label={isUp ? 'Deploy again' : 'Deploy'} clickAction={run(shipDeploy)} />
          {app?.status === 'live' && app.target !== 'sevalla' && <Button label="Stop the app" clickAction={run(shipStop)} />}
          <Button variant="ghost" label="Settings and log in Ship" href={shipPage(repo)} target="_blank" rel="noopener" />
        </HStack>
      </VStack>
    </Dialog>
  );
}
