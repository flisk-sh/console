// Every Flisk product. The list comes from flisk-sh/flisk.si (bun run sync).
import { useMemo, useState } from 'react';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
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
    <Page title="Other Flisk sites" about="Every Flisk product. Each one also works alone."
      bar={<TextInput label="Search services" isLabelHidden type="search" placeholder="Search services" startIcon="search" value={q} onChange={setQ} hasClear width="100%" />}>
      <VStack gap={8}>
        {groups.length === 0 && <Empty icon={MagnifyingGlassIcon} title="No service matches" message="Try one word, like deploy or README." action={<Button label="Show all" onClick={() => setQ('')} />} />}
        {groups.map((g) => (
          <VStack gap={3} key={g.id}>
            <VStack gap={0.5}><Heading level={2}>{g.title}</Heading><Text color="secondary">{g.text}</Text></VStack>
            <Grid columns={{ minWidth: 260, max: 4 }} gap={3}>
              {g.items.map((i) => (
                <ClickableCard key={i.name + i.url} label={`Open ${i.name}`} href={i.url} target="_blank" padding={4} height="100%">
                  <HStack gap={3} vAlign="start">
                    <Avatar src={`/icons/${i.icon}.svg`} alt="" name={i.name} shape="rounded" size="md" tooltip={false} />
                    <StackItem size="fill">
                      <VStack gap={0.5}>
                        <HStack gap={2} vAlign="center" wrap="wrap"><Text weight="semibold" data-translate="no">{i.name}</Text>{i.status === 'experimental' && <Badge label="Experimental" />}</HStack>
                        <Text type="supporting" color="secondary">{i.text}</Text>
                      </VStack>
                    </StackItem>
                  </HStack>
                </ClickableCard>
              ))}
            </Grid>
          </VStack>
        ))}
      </VStack>
    </Page>
  );
}
