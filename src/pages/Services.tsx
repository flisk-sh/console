// Every Flisk product. The list comes from flisk-sh/flisk.si (bun run sync).
import { useMemo, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { Cover, Covers } from '../../kit/Show.tsx';
import { Empty } from '../../kit/states.tsx';
import catalog from '../data/catalog.json';
import { say } from '../language.ts';

export default function Services() {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return catalog.map((g) => ({ ...g, items: g.items.filter((i) => words.every((w) => `${i.name} ${i.text} ${say(i.text)}`.toLowerCase().includes(w))) })).filter((g) => g.items.length);
  }, [q]);
  return (
    <Page title="Other Flisk sites" about="Every Flisk product. Each one also works alone." width="wide"
      bar={<TextInput label="Search services" isLabelHidden type="search" placeholder="Search services" startIcon="search" value={q} onChange={setQ} hasClear width="100%" />}>
      <VStack gap={10}>
        {groups.length === 0 && <Empty icon={MagnifyingGlassIcon} title="No service matches" message="Try one word, like deploy or README." action={<Button label="Show all" onClick={() => setQ('')} />} />}
        {groups.map((g) => (
          <VStack gap={5} key={g.id}>
            <VStack gap={0.5}><Heading level={2}>{g.title}</Heading><Text color="secondary">{g.text}</Text></VStack>
            <Covers columns={4}>
              {g.items.map((i) => (
                <Cover key={i.name + i.url} title={i.name} label={`Open ${i.name}`} href={i.url} isExternal picture={i.icon} mark={i.status === 'experimental' && <Badge label="Experimental" />}>
                  <Text color="secondary">{i.text}</Text>
                </Cover>
              ))}
            </Covers>
          </VStack>
        ))}
      </VStack>
    </Page>
  );
}
