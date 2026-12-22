// One project: what it is connected to, and the code that connects the rest.
import { useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { VStack } from '@astryxdesign/core/Stack';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { ArrowTopRightOnSquareIcon, TrashIcon } from '@heroicons/react/24/outline';
import type { Params } from '../../kit/config.ts';
import { Page } from '../../kit/Page.tsx';
import { go } from '../../kit/router.ts';
import { useSession, wordsOf } from '../../kit/session.tsx';
import { Failed, LoadingRows, Missing } from '../../kit/states.tsx';
import { addProject, removeProject, type Project, type Target } from '../api.ts';
import { Connections, summary, UpMark } from '../Connections.tsx';
import { useProjects } from '../projects.tsx';
import { Samples } from '../Samples.tsx';
import { ShipDialog } from '../ShipDialog.tsx';
import { TargetInput } from '../TargetInput.tsx';
import { useCheck } from '../useCheck.ts';
import { useShip } from '../useShip.ts';

const TRAIL = [{ label: 'Your projects', to: '/' }];

function One({ p }: { p: Project }) {
  const { who } = useSession();
  const { load } = useProjects();
  const check = useCheck(p);
  const ship = useShip(p.repo);
  const [tab, setTab] = useState('connections');
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSure, setIsSure] = useState(false);
  const [problem, setProblem] = useState('');
  const known = { site: p.site, repo: p.repo, results: check.results, busy: check.busy, login: who?.login, ship };

  const addOther = async (t: Target) => {
    setProblem('');
    // The new entry is saved before the old one goes, so a failure in between loses nothing.
    try {
      const made = await addProject({ name: p.name, site: p.site || t.site, repo: p.repo || t.repo });
      await removeProject(p.id);
      await load();
      go(`/p/${made.id}`, { replace: true });
    } catch (e) { setProblem(wordsOf(e)); }
  };
  const remove = async () => {
    try { await removeProject(p.id); go('/'); await load(); } catch (e) { setProblem(wordsOf(e)); setIsSure(false); }
  };

  return (
    <Page title={p.name} trail={TRAIL} about={summary(known)} mark={<UpMark site={p.site} results={check.results} />} width="mixed"
      actions={(
        <>
          <Button label="Check again" onClick={check.again} isDisabled={check.busy} />
          <MoreMenu label={`More for ${p.name}`} items={[
            ...(p.site ? [{ label: 'Open the site', icon: ArrowTopRightOnSquareIcon, onClick: () => { window.open(`https://${p.site}`, '_blank', 'noopener'); } }] : []),
            ...(p.repo ? [{ label: 'Open the repository', icon: ArrowTopRightOnSquareIcon, onClick: () => { window.open(`https://github.com/${p.repo}`, '_blank', 'noopener'); } }] : []),
            { type: 'divider' as const },
            { label: 'Remove the project', icon: TrashIcon, variant: 'destructive' as const, onClick: () => setIsSure(true) },
          ]} />
        </>
      )}
      bar={<TabList value={tab} onChange={setTab}><Tab value="connections" label="Connections" /><Tab value="code" label="Code for this project" /></TabList>}>
      <VStack gap={8}>
        {(problem || check.error) && <Banner status="error" title={problem || check.error} />}
        {tab === 'code' ? <Samples site={p.site} repo={p.repo} /> : (
          <>
            {!(p.site && p.repo) && <TargetInput label={p.site ? 'Add its GitHub repository' : 'Add its website'} description={p.site ? 'Turns on deploy, README and pull request checks' : 'Turns on analytics, AI and link checks'}
              placeholder={p.site ? 'owner/repo' : 'example.com'} button="Add" want={p.site ? 'repo' : 'site'} onTarget={addOther} />}
            <Connections {...known} onOpen={() => setIsDeploying(true)} />
          </>
        )}
      </VStack>
      {ship && <ShipDialog repo={p.repo} login={who?.login} app={ship.app} isOpen={isDeploying} setIsOpen={setIsDeploying} onDone={ship.again} />}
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
