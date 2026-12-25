// Checks, for the chosen app: every score of the live check, with what to fix first (docs/adr/0017).
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Page } from '../../kit/Page.tsx';
import { LoadingRows } from '../../kit/states.tsx';
import type { Project } from '../api.ts';
import { appScreen, trailOf } from '../AppScreen.tsx';
import { lastCheck, Rows, UpMark } from '../Connections.tsx';
import { PracticeBanner } from '../PracticeBanner.tsx';
import { readWires, splitWires } from '../services.ts';
import { TargetInput } from '../TargetInput.tsx';
import { useProject } from '../useProject.ts';

const head = (title: string, about: string) => <VStack gap={0.5}><Heading level={2}>{title}</Heading><Text color="secondary">{about}</Text></VStack>;

const FROM = { name: 'Citable, Link Preview, README Score, Email Score', picture: 'checks' };

function One({ one: p }: { one: Project }) {
  const { check, known, problem, add, checkAgain } = useProject(p);
  // `fixes` puts each advice of the check on its own line. The other screens show the first two in a sentence.
  const { todo, on, more } = splitWires(readWires(known).filter((s) => s.group === 'Check'));
  return (
    <Page title="Checks" trail={trailOf(p)} about={lastCheck(known)} from={FROM} mark={<UpMark site={p.site} results={check.results} />} width="mixed"
      actions={<Button label="Check again" onClick={checkAgain} isDisabled={check.busy} />}>
      <VStack gap={8}>
        <PracticeBanner />
        {(problem || check.error) && <Banner status="error" title={problem || check.error} />}
        {check.busy ? <LoadingRows label="Checking" /> : (
          <>
            {todo.length > 0 && <Rows wires={todo} fixes={check.results} header={head('Worth fixing', 'Found by the last check')} />}
            {on.length > 0 && <Rows wires={on} fixes={check.results} header={head('Good', 'Set up, or 80 of 100 and more')} />}
            {more.length > 0 && <Rows wires={more} header={head('No score', 'Not checked, or nothing to judge')} />}
          </>
        )}
        {!p.site && <TargetInput label="Add its website" description="Turns on the checks of a public page" placeholder="example.com" button="Add" want="site" isQuiet onTarget={add} />}
        {!p.repo && <TargetInput label="Add its GitHub repository" description="Turns on the checks of the code" placeholder="owner/repo" button="Add" want="repo" isQuiet onTarget={add} />}
      </VStack>
    </Page>
  );
}

export default appScreen('Checks', One);
