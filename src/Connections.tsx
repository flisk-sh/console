// The list the platform is built around: every service a site can use, and what the live check says about each.
import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import { List, ListItem } from '@astryxdesign/core/List';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot, type StatusDotVariant } from '@astryxdesign/core/StatusDot';
import { Heading, Text } from '@astryxdesign/core/Text';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import type { PlaceId, Results, Target } from './api.ts';
import { countOn, readWires, type Action, type Connected, type Known, type WireState } from './services.ts';

const SAY: Record<WireState, [StatusDotVariant, string]> = {
  on: ['success', 'Connected'], todo: ['warning', 'To do'], ready: ['neutral', 'Ready'], closed: ['neutral', 'Not open yet'], unknown: ['neutral', 'Could not check'], wait: ['neutral', 'Checking'],
};
const GROUPS = [['Run', 'Put it online, and give it what it needs'], ['Watch', 'See who comes, and what breaks'], ['Check', 'Find what to fix']] as const;

function Status({ s }: { s: Connected }) {
  const { wire } = s;
  if (wire.state === 'wait') return <Spinner size="sm" aria-label={`${s.name}: ${wire.text}`} />;
  const [variant, word] = SAY[wire.state];
  const label = wire.word ?? (wire.score === undefined ? word : `${Math.round(wire.score)} of 100`);
  return <HStack gap={2} vAlign="center"><StatusDot variant={wire.word ? 'error' : variant} label={label} /><Text type="supporting" hasTabularNumbers>{label}</Text></HStack>;
}

function Act({ action, s, isMain, onOpen }: { action: Action; s: Connected; isMain?: boolean; onOpen?: (place: PlaceId) => void }) {
  const { opens } = action;
  const props = { size: 'sm', variant: isMain ? 'primary' : 'secondary', label: action.label, 'aria-label': `${action.label}: ${s.product}` } as const;
  return opens ? <Button {...props} onClick={() => onOpen?.(opens)} /> : <Button {...props} href={action.href} target="_blank" rel="noopener" />;
}

export function Connections({ onOpen, ...known }: Known & { onOpen?: (place: PlaceId) => void }) {
  const isPhone = useMediaQuery('(max-width: 767px)');
  const seen = readWires(known);
  // One main button: the place that fits, unless the project is already online there.
  const main = known.results?.place?.fits ?? 'ship';
  // What needs fixing comes first in its group (docs/adr/0007), once the check is done, so no line moves while a person reads.
  const wires = known.busy ? seen : [...seen.filter((s) => s.wire.state === 'todo'), ...seen.filter((s) => s.wire.state !== 'todo')];
  return (
    <VStack gap={8}>
      {GROUPS.map(([group, about]) => (
        <List key={group} hasDividers edge="flush" header={<VStack gap={0.5}><Heading level={2}>{group}</Heading><Text color="secondary">{about}</Text></VStack>}>
          {wires.filter((s) => s.group === group).map((s) => {
            const buttons = [
              s.wire.page && <Act key="page" action={s.wire.page} s={s} />,
              s.wire.action && <Act key="action" action={s.wire.action} s={s} isMain={s.wire.action.opens === main && s.wire.state === 'ready'} onOpen={onOpen} />,
            ];
            return (
              <ListItem key={s.id} startContent={<Avatar src={s.icon} alt="" name={s.product} shape="rounded" size="md" tooltip={false} />}
                label={<HStack gap={2} vAlign="center" wrap="wrap"><Text weight="semibold">{s.name}</Text><Text type="supporting" color="secondary">{s.product}</Text></HStack>}
                description={isPhone ? <VStack gap={2}><Text type="supporting" color="secondary">{s.wire.text}</Text><Status s={s} /></VStack> : s.wire.text}
                endContent={isPhone ? <VStack gap={2} hAlign="end">{buttons}</VStack> : <HStack gap={4} vAlign="center"><Status s={s} /><HStack gap={2}>{buttons}</HStack></HStack>} />
            );
          })}
        </List>
      ))}
    </VStack>
  );
}

/** Is the site up: a dot and a word next to the title. Nothing without a website or before the first answer. */
export function UpMark({ site, results }: { site: string; results: Results }) {
  const s = results.site;
  if (!site || !s) return null;
  const [variant, label] = s.state === 'ok' ? ['success', 'Up'] as const : s.state === 'bad' ? ['error', 'Down'] as const : ['neutral', 'Unknown'] as const;
  return <HStack gap={2} vAlign="center"><StatusDot variant={variant} label={label} /><Text>{label}</Text></HStack>;
}

/** The line under the title: how the site answered, and how much is connected. */
export function summary(known: Known & Target): string {
  const s = known.results?.site;
  const wires = readWires(known);
  const site = s?.state === 'ok' ? `Answered in ${s.ms} ms${s.host ? `, from ${s.host}` : ''}. ` : s?.message ? `${s.message} ` : '';
  if (known.busy) return `${site}Checking…`;
  const at = known.results?.start?.at;
  return `${site}${countOn(wires)} of ${wires.length} connected${at ? `, checked at ${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}.`;
}
