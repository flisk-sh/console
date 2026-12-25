// Computers that Fleet started for the person's agents: what runs now, and a button to stop it (docs/adr/0017). Starting one stays in Fleet.
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { List, ListItem } from '@astryxdesign/core/List';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { ServerStackIcon } from '@heroicons/react/24/outline';
import { Empty } from '../../kit/states.tsx';
import { stopComputer, type Computer, type ComputersAnswer, type Project } from '../api.ts';
import { appScreen } from '../AppScreen.tsx';
import { agoOf } from '../days.ts';
import { useProjects } from '../projects.tsx';
import { Problem, ServiceScreen, useAsked, useSure } from '../ServiceScreen.tsx';

const SERVICE = { name: 'Flisk Fleet', url: 'https://fleet.flisk.si/', picture: 'fleet' };
export const sizeOf = (c: Computer) => [`${c.cpu} CPU, ${c.ram} GB`, c.pricePerHour === null ? '' : `$${c.pricePerHour} an hour`, `Started ${agoOf(c.started)}`].filter(Boolean).join(' · ');

// Fleet keeps every computer it did not see stop, so this list could go back a year.
const MOST = 10;

const Rows = ({ title, about, computers, onStop }: { title: string; about?: string; computers: Computer[]; onStop: (c: Computer) => void }) => (
  <List hasDividers edge="flush" header={<VStack gap={0.5}><Heading level={2}>{title}</Heading>{about && <Text color="secondary">{about}</Text>}</VStack>}>
    {computers.map((c) => (
      <ListItem key={c.id} label={<Text weight="semibold" data-translate="no">{c.provider}</Text>}
        description={<VStack gap={0.5}><Text type="supporting" color="secondary" hasTabularNumbers>{sizeOf(c)}</Text><Text type="supporting" color="secondary" data-translate="no" wordBreak="break-all">{c.id}</Text></VStack>}
        endContent={<Button size="sm" label="Stop" aria-label={`Stop ${c.id}`} onClick={() => onStop(c)} />} />
    ))}
  </List>
);

function One({ one: p }: { one: Project }) {
  const { practice } = useProjects();
  const asked = useAsked<ComputersAnswer>(practice && !practice.active ? '/api/computers' : '');
  const { problem, ask, dialog } = useSure(async (c: Computer) => { await stopComputer(c.id); await asked.load(); });
  const openFleet = <Button label="Open Fleet" href={SERVICE.url} target="_blank" rel="noopener" />;
  return (
    <ServiceScreen p={p} title="Computers" about="Where your agents work. They are yours, for all your projects" service={SERVICE} asked={asked} actions={asked.data?.computers.length ? openFleet : undefined}>
      {({ computers, hasProvider }) => {
        const running = computers.filter((c) => !c.isUnsure);
        const unsure = computers.filter((c) => c.isUnsure);
        return (<>
          <Problem of={problem} />
          {!computers.length && <Empty icon={ServerStackIcon} title="Nothing is running" action={openFleet}
            message={hasProvider === false ? 'Connect a provider in Fleet first. You pay the provider, and Flisk adds no fee.' : 'A computer that an agent starts through Fleet appears here, and you can stop it.'} />}
          {running.length > 0 && <Rows title="Running" computers={running} onStop={ask} />}
          {unsure.length > 0 && <Rows title="Started over an hour ago" about="Fleet did not see these stop. Their providers may have stopped them" computers={unsure.slice(0, MOST)} onStop={ask} />}
          {unsure.length > MOST && <Text color="secondary">Older ones are in Fleet.</Text>}
          <AlertDialog {...dialog} title="Stop this computer?" cancelLabel="Keep it" actionLabel="Stop"
            description="What runs on it ends, and its files are deleted. It cannot be undone." />
        </>);
      }}
    </ServiceScreen>
  );
}

export default appScreen('Computers', One);
