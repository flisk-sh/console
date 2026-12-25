import { Banner } from '@astryxdesign/core/Banner';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { whyFailed } from './deploy-reason.ts';

/** A deploy that failed: what it means and what to do, then Ship's own words, which stay as they are for a search or an AI. */
export function FailedDeploy({ reason }: { reason?: string | null }) {
  const why = whyFailed(reason);
  return (
    <Banner status="error" title="The deploy failed" description={!reason ? 'The log says why.' : (
      <VStack gap={2}>
        {why && <Text size="sm">{why}</Text>}
        <Text size="sm" data-translate="no">{reason}</Text>
      </VStack>
    )} />
  );
}
