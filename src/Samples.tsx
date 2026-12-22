// The code to copy, filled in with the person's own site and repository.
import { useState } from 'react';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import type { Target } from './api.ts';
import { samples } from './samples.ts';

export function Samples({ site, repo }: Target) {
  const isPhone = useMediaQuery('(max-width: 767px)');
  const all = samples({ site, repo });
  const [id, setId] = useState('ai');
  const s = all.find((x) => x.id === id);
  return (
    <VStack gap={5}>
      {isPhone
        ? <Selector label="What to connect" value={id} onChange={setId} options={all.map((x) => ({ value: x.id, label: x.name }))} />
        : <SegmentedControl label="What to connect" value={id} onChange={setId}>{all.map((x) => <SegmentedControlItem key={x.id} value={x.id} label={x.name} />)}</SegmentedControl>}
      {s && <Text color="secondary">{s.text}{s.link && <> <Link href={s.link.href} isExternalLink>{s.link.label}</Link></>}</Text>}
      {s?.code.map((c) => <CodeBlock key={c.title} width="100%" title={c.title} language={c.language} code={c.code} />)}
    </VStack>
  );
}
