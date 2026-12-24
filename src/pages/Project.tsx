// One project: its setup first, step by step (docs/adr/0015), then the other services and the code that connects them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { ArrowTopRightOnSquareIcon, PencilSquareIcon, SwatchIcon, TrashIcon } from '@heroicons/react/24/outline';
import type { Params } from '../../kit/config.ts';
import { Page } from '../../kit/Page.tsx';
import { go } from '../../kit/router.ts';
import { useSession, wordsOf } from '../../kit/session.tsx';
import { Failed, LoadingRows, Missing } from '../../kit/states.tsx';
import { editProject, LINK_KINDS, removeProject, type PlaceId, type Project, type Target } from '../api.ts';
import { AnalyticsDialog } from '../AnalyticsSteps.tsx';
import { newDesignUrl } from '../places.ts';
import { lastCheck, Others, UpMark } from '../Connections.tsx';
import { DeployDialog } from '../DeployDialog.tsx';
import { Design } from '../Design.tsx';
import { EditDialog } from '../EditDialog.tsx';
import { useProjects } from '../projects.tsx';
import { Samples } from '../Samples.tsx';
import { isBuilt, isBusy, isUp } from '../services.ts';
import { Setup } from '../Setup.tsx';
import { isTagNews, readSetup, shownBySetup } from '../setup.ts';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { TargetInput } from '../TargetInput.tsx';
import { useCheck } from '../useCheck.ts';
import { useLookAt } from '../useLookAt.ts';
import { useShip } from '../useShip.ts';

const TRAIL = [{ label: 'Your projects', to: '/' }];

function One({ p }: { p: Project }) {
  const { who } = useSession();
  const { load, practice, practise } = useProjects();
  const isPractice = Boolean(practice?.active);
  const checked = useCheck(p);
  const { results, look } = useLookAt(p, checked.results, load);
  const check = { ...checked, results };
  // In practice Ship shows the steps of a deploy and starts nothing (flisk-sh/ship ADR 0035).
  const ship = useShip(p.repo);
  const [tab, setTab] = useState('connections');
  // `turn` makes each opening of the dialog a new one, so it starts with the place whose button was pressed.
  const [deploy, setDeploy] = useState<{ isOpen: boolean; start: PlaceId; turn: number }>({ isOpen: false, start: 'ship', turn: 0 });
  const [isSure, setIsSure] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [problem, setProblem] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const known = { site: p.site, repo: p.repo, results, busy: check.busy, login: who?.login, ship, tag: p.tag, isSaved: true, isPractice };
  const setup = readSetup(known);

  // A look at a real page: '' or why it could not be done. In practice there is none.
  const tryLook = useCallback(async () => {
    if (isPractice) return '';
    try { await look(); return ''; } catch (e) { return wordsOf(e); }
  }, [isPractice, look]);
  const lookNow = useCallback(async () => { setProblem(await tryLook()); }, [tryLook]);
  // When a deploy that was watched here ends, the page is read again: the tag may be in the new version.
  const isDeploying = isBusy(ship?.app?.status);
  const isOnline = isUp(ship?.app) && !isDeploying;
  const wasDeploying = useRef(false);
  useEffect(() => {
    if (wasDeploying.current && isOnline && p.site) void lookNow();
    wasDeploying.current = isDeploying;
  }, [isDeploying, isOnline, p.site, lookNow]);
  // The check found the tag for the first time, or found it gone: look once, so that it is remembered while the app sleeps.
  const isNew = isTagNews(setup, p.tag);
  useEffect(() => { if (isNew) void lookNow(); }, [isNew, lookNow]);

  const hidden = shownBySetup(setup, Boolean(p.site));

  const design = check.results.design?.found ? check.results.design : undefined;
  const shown = tab === 'design' && !design ? 'connections' : tab;

  const openDeploy = (start: PlaceId) => setDeploy((d) => ({ isOpen: true, start, turn: d.turn + 1 }));
  const add = async (t: Target) => {
    setProblem('');
    // The same project is edited, so its id and everything that points to it stay.
    try {
      await editProject(p.id, { ...(!p.site && t.site && { site: t.site }), ...(!p.repo && t.repo && { repo: t.repo }) });
      await load();
    } catch (e) { setProblem(wordsOf(e)); }
  };
  const remove = async () => {
    try { await removeProject(p.id); go('/'); await load(); } catch (e) { setProblem(wordsOf(e)); setIsSure(false); }
  };

  return (
    <Page title={p.name} trail={TRAIL} about={lastCheck(known)} mark={<UpMark site={p.site} results={check.results} />} width="mixed"
      actions={(
        <>
          <Button label="Check again" onClick={() => { check.again(); void ship?.again(); void lookNow(); }} isDisabled={check.busy} />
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
            <Setup p={p} setup={setup} app={ship?.app} login={who?.login} place={results.place} isPractice={isPractice} onDeploy={openDeploy} onAdd={add} onEdit={() => setIsEditing(true)}
              onLook={lookNow} onRead={tryLook} onAskShip={async () => { await ship?.again(); }} onLeavePractice={() => { practise('leave').then(() => go('/'), (e: unknown) => setProblem(wordsOf(e))); }} />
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
      {ship && <DeployDialog key={`deploy-${deploy.turn}`} repo={p.repo} login={who?.login} app={ship.app} place={check.results.place} start={deploy.start} isOpen={deploy.isOpen} setIsOpen={(isOpen) => setDeploy((d) => ({ ...d, isOpen }))} onDone={ship.again} isPractice={isPractice} />}
      {p.site && <AnalyticsDialog site={p.site} tag={setup.tag} tagFor={setup.tagFor} isOnShip={isUp(ship?.app)} isAlwaysOn={isBuilt(ship?.app, results.place)} onLook={tryLook} onDeploy={() => { setIsConnecting(false); openDeploy('ship'); }} isOpen={isConnecting} setIsOpen={setIsConnecting} />}
      <AlertDialog isOpen={isSure} onOpenChange={setIsSure} title={`Remove ${p.name}?`} description="It goes from your list here. The website, the repository and the app on Ship stay as they are." cancelLabel="Keep" actionLabel="Remove" onAction={remove} />
    </Page>
  );
}

export default function ProjectPage({ params }: { params: Params }) {
  const { projects, error, load } = useProjects();
  if (!projects) return <Page title="Project" trail={TRAIL} width="mixed"><LoadingRows label="Loading the project" /></Page>;
  const p = projects.find((x) => x.id === params.id);
  if (p) return <One key={p.id} p={p} />;
  return error ? <Page title="Project" trail={TRAIL}><Failed message={error} onRetry={() => { void load(); }} /></Page> : <Missing />;
}
