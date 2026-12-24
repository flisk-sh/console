// The design system in the project's repository, read and never stored (docs/adr/0013).
import { Avatar } from '@astryxdesign/core/Avatar';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import type { Result } from './api.ts';

// The values were checked by the Worker, and a picture made this way cannot run or load anything.
const swatch = (color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x=".5" y=".5" width="39" height="39" rx="9" fill="${color}" stroke="#808080" stroke-opacity=".6"/></svg>`)}`;

export function Design({ repo, design }: { repo: string; design: Result }) {
  const files = `https://github.com/${repo}/tree/HEAD/docs/design`;
  return (
    <VStack gap={8}>
      <VStack gap={3}>
        <Heading level={2}>For an agent</Heading>
        <Text color="secondary">Paste this line into Flisk Chat, Claude Code or another agent, so that what it builds looks like this project.</Text>
        <CodeBlock width="100%" isWrapped hasLanguageLabel={false} code={`Follow the design system in docs/design/${design.rules ? 'README.md' : 'tokens.json'} of github.com/${repo}.`} />
      </VStack>
      {(design.broken || !design.themes?.length) && <Banner status="warning" title="docs/design/tokens.json is there, but no colours could be read from it." />}
      {design.themes?.map((t) => (
        <VStack key={t.name} gap={3}>
          <Heading level={2}>{t.name}</Heading>
          <HStack gap={4} wrap="wrap">
            {t.colors.map((c) => (
              <HStack key={c.name} gap={2} vAlign="center">
                <Avatar src={swatch(c.value)} alt="" name={c.name} shape="rounded" size={40} tooltip={false} />
                <VStack gap={0}><Text weight="medium">{c.name}</Text><Text type="supporting" color="secondary">{c.value}</Text></VStack>
              </HStack>
            ))}
          </HStack>
        </VStack>
      ))}
      {Boolean(design.fonts?.length) && <VStack gap={2}><Heading level={2}>Type</Heading><Text>{design.fonts?.join(', ')}</Text></VStack>}
      <HStack><Button label="Open the files" href={files} target="_blank" rel="noopener" /></HStack>
    </VStack>
  );
}
