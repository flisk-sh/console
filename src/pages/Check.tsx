// The live check of any site or repository, without signing in.
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/Stack';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { go, useRoute } from '../../kit/router.ts';
import { signInUrl, useSession, wordsOf } from '../../kit/session.tsx';
import { Empty } from '../../kit/states.tsx';
import { parseRepo, parseSite } from '../../worker/hosts.js';
import { checkUrl } from '../api.ts';
import { Connections, summary, UpMark } from '../Connections.tsx';
import { useProjects } from '../projects.tsx';
import { TargetInput } from '../TargetInput.tsx';
import { useCheck } from '../useCheck.ts';

export default function Check() {
  const { query } = useRoute();
  const { who } = useSession();
  const { add } = useProjects();
  const site = parseSite(query.get('site'))?.site ?? '';
  const repo = parseRepo(query.get('repo')) ?? '';
  const check = useCheck({ site, repo });
  const [problem, setProblem] = useState('');
  if (!site && !repo) return <Page title="Site check"><Empty icon={MagnifyingGlassIcon} title="Nothing to check" message="Type a website or a repository on the first page." action={<Button variant="primary" label="Go to the first page" href="/" />} /></Page>;
  const save = async () => { setProblem(''); try { await add({ site, repo }); } catch (e) { setProblem(wordsOf(e)); } };
  const known = { site, repo, results: check.results, busy: check.busy, login: who?.login };
  return (
    <Page title={site || repo} isThing about={summary(known)} mark={<UpMark site={site} results={check.results} />} width="mixed"
      actions={(
        <>
          <Button label="Check again" onClick={check.again} isDisabled={check.busy} />
          {who ? <Button variant="primary" label="Save as a project" clickAction={save} /> : <Button variant="primary" label="Sign in to save" href={signInUrl()} />}
        </>
      )}>
      <VStack gap={8}>
        {(check.error || problem) && <Banner status="error" title={check.error || problem} />}
        {!repo && <TargetInput label="Add its GitHub repository" description="Turns on deploy, README and pull request checks" placeholder="owner/repo" button="Add" want="repo" isQuiet onTarget={(t) => go(checkUrl({ site, repo: t.repo }))} />}
        <Connections {...known} />
      </VStack>
    </Page>
  );
}
