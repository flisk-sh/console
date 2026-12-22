// Flisk next to other clouds. The names come from flisk-sh/learn (bun run sync).
import { useState } from 'react';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { VStack } from '@astryxdesign/core/Stack';
import { Table, type TableColumn } from '@astryxdesign/core/Table';
import { Heading, Text } from '@astryxdesign/core/Text';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Page } from '../../kit/Page.tsx';
import compare from '../data/compare.json';

type Row = Record<string, unknown> & { id: string; name: string; use: string };
const CLOUDS = [['aws', 'AWS'], ['google', 'Google Cloud'], ['vercel', 'Vercel']] as const;

export default function Compare() {
  const isPhone = useMediaQuery('(max-width: 767px)');
  const [cloud, setCloud] = useState('aws');
  const columns: TableColumn<Row>[] = [
    { key: 'name', header: 'Flisk', renderCell: (r) => <VStack gap={0}><Text weight="semibold">{r.name}</Text><Text type="supporting" color="secondary">{r.use}</Text></VStack> },
    ...CLOUDS.filter(([key]) => !isPhone || key === cloud).map(([key, header]): TableColumn<Row> => ({ key, header, renderCell: (r) => (typeof r[key] === 'string' && r[key] ? <Text>{r[key]}</Text> : <Text color="secondary">No match found</Text>) })),
  ];
  return (
    <Page title="Flisk next to other clouds" about={`The closest idea in each cloud, not an equal product. Names checked on ${compare.checked}.`}
      bar={isPhone ? <SegmentedControl label="Cloud to compare" value={cloud} onChange={setCloud} layout="fill">{CLOUDS.map(([value, label]) => <SegmentedControlItem key={value} value={value} label={label.split(' ')[0] ?? label} />)}</SegmentedControl> : undefined}>
      <VStack gap={8}>
        <Table data={compare.rows as Row[]} columns={columns} idKey="id" />
        <VStack gap={2}>
          <Heading level={2}>When to choose another cloud</Heading>
          <Text>You need an uptime promise in a contract, or a database that someone else looks after. Flisk has neither. You can still build and check the app here, and deploy it there.</Text>
          <Text>The same table is in <Link href="https://learn.flisk.si/flisk-handbook.pdf" isExternalLink>The Flisk Handbook</Link>.</Text>
        </VStack>
      </VStack>
    </Page>
  );
}
