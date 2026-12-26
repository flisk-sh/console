// One project: its setup first, step by step (docs/adr/0015), then the other services and the code that connects them.
import { useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { ArrowTopRightOnSquareIcon, PencilSquareIcon, SwatchIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { go } from '../../kit/router.ts';
import { wordsOf } from '../../kit/session.tsx';
import { LINK_KINDS, removeProject, type PlaceId, type Project } from '../api.ts';
import { appScreen, TRAIL } from '../AppScreen.tsx';
import { AnalyticsDialog } from '../AnalyticsSteps.tsx';
import { newDesignUrl } from '../places.ts';
import { lastCheck, Others, UpMark } from '../Connections.tsx';
import { DeployDialog } from '../DeployDialog.tsx';
import { Design } from '../Design.tsx';
import { EditDialog } from '../EditDialog.tsx';
import { Glance, saidHere } from '../Glance.tsx';
import { useProjects } from '../projects.tsx';
import { Samples } from '../Samples.tsx';
import { isBuilt, isUp } from '../services.ts';
import { Setup } from '../Setup.tsx';
import { shownBySetup } from '../setup.ts';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { TargetInput } from '../TargetInput.tsx';
import { useProject } from '../useProject.ts';

function One({ one: p }: { one: Project }) {
  const { load, practise } = useProjects();
  const { login, isPractice, check, ship, known, setup, problem, setProblem, tryLook, lookNow, add, checkAgain, turn } = useProject(p);
  const { results } = check;
  const [tab, setTab] = useState('connections');
  // `turn` makes each opening of the dialog a new one, so it starts with the place whose button was pressed.
  const [deploy, setDeploy] = useState<{ isOpen: boolean; start: PlaceId; turn: number }>({ isOpen: false, start: 'ship', turn: 0 });
  const [isSure, setIsSure] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const hidden = [...shownBySetup(setup, Boolean(p.site)), ...saidHere(known)];

  const design = check.results.design?.found ? check.results.design : undefined;
  const shown = tab === 'design' && !design ? 'connections' : tab;

  const openDeploy = (start: PlaceId) => setDeploy((d) => ({ isOpen: true, start, turn: d.turn + 1 }));
  const remove = async () => {
    try { await removeProject(p.id); go('/'); await load(); } catch (e) { setProblem(wordsOf(e)); setIsSure(false); }
  };

  return (
    <Page title={p.name} isThing trail={TRAIL} about={lastCheck(known)} mark={<UpMark site={p.site} results={check.results} />} width="mixed"
      actions={(
        <>
          <Button label="Check again" onClick={checkAgain} isDisabled={check.busy} />
          <MoreMenu label={`More for ${p.name}`} items={[
            ...(p.site ? [{ label: 'Open the site', icon: ArrowTopRightOnSquareIcon, onClick: () => { window.open(`https://${p.site}`, '_blank', 'noopener'); } }] : []),
            ...(p.repo ? [{ label: 'Open the repository', icon: ArrowTopRightOnSquareIcon, onClick: () => { window.open(`https://github.com/${p.repo}`, '_blank', 'noopener'); } }] : []),
            ...(check.results.design?.found === false && check.results.place?.branch ? [{ label: 'Start a design system', icon: SwatchIcon, onClick: () => { window.open(newDesignUrl(p.repo, check.results.place?.branch), '_blank', 'noopener'); } }] : []),
            { type: 'divider' as const },
            { label: 'Edit the project', icon: PencilSquareIcon, onClick: () => setIsEditing(true) },
            { label: 'Remove the project', icon: TrashIcon, variant: 'destructive' as const, onClick: () => setIsSure(true) },
          ]} />
        </>
      )}
      bar={<TabList value={shown} onChange={setTab}><Tab value="connections" label="Connections" /><Tab value="code" label="Code for this project" />{design && <Tab value="design" label="Design" />}</TabList>}>
      <VStack gap={8}>
        <PracticeBanner />
        {(problem || check.error) && <Banner status="error" title={problem || check.error} />}
        {shown === 'design' && design ? <Design repo={p.repo} design={design} /> : shown === 'code' ? <Samples site={p.site} repo={p.repo} /> : (
          <>
            <Setup p={p} setup={setup} app={ship?.app} login={login} place={results.place} isPractice={isPractice} onDeploy={openDeploy} onAdd={add} onEdit={() => setIsEditing(true)}
              onLook={lookNow} onRead={tryLook} onAskShip={async () => { await ship?.again(); }} onLeavePractice={() => { practise('leave').then(() => go('/'), (e: unknown) => setProblem(wordsOf(e))); }} />
            <Glance p={p} known={known} turn={turn} />
            {!p.repo && setup.current !== 'repo' && !setup.isWaiting && <TargetInput label="Add its GitHub repository" description="Turns on deploy, README and pull request checks" placeholder="owner/repo" button="Add" want="repo" isQuiet onTarget={add} />}
            {p.links.length > 0 && (
              <HStack gap={2} wrap="wrap" aria-label="Links">
                {p.links.map((l) => <Button key={l.url} size="sm" label={l.kind === 'other' ? new URL(l.url).host : `${LINK_KINDS.find((k) => k.value === l.kind)?.label}: ${new URL(l.url).host}`} href={l.url} target="_blank" rel="noopener noreferrer" />)}
              </HStack>
            )}
            <Others {...known} hide={hidden} onOpen={(id) => { if (id === 'analytics') setIsConnecting(true); else openDeploy(id); }} />
          </>
        )}
      </VStack>
      <EditDialog key={p.updated} project={p} isOpen={isEditing} setIsOpen={setIsEditing} onSaved={load} />
      {ship && <DeployDialog key={`deploy-${deploy.turn}`} repo={p.repo} login={login} app={ship.app} place={check.results.place} start={deploy.start} isOpen={deploy.isOpen} setIsOpen={(isOpen) => setDeploy((d) => ({ ...d, isOpen }))} onDone={ship.again} isPractice={isPractice} />}
      {p.site && <AnalyticsDialog site={p.site} tag={setup.tag} tagFor={setup.tagFor} isOnShip={isUp(ship?.app)} isAlwaysOn={isBuilt(ship?.app, results.place)} onLook={tryLook} onDeploy={() => { setIsConnecting(false); openDeploy('ship'); }} isOpen={isConnecting} setIsOpen={setIsConnecting} />}
      <AlertDialog isOpen={isSure} onOpenChange={setIsSure} title={`Remove ${p.name}?`} description="It goes from your list here. The website, the repository and the app on Ship stay as they are." cancelLabel="Keep" actionLabel="Remove" onAction={remove} />
    </Page>
  );
}

export default appScreen('Project', One);
