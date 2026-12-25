// The list the platform is built around: every service a site can use, and what the live check says about each.
import { useState, type ReactNode } from 'react';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { List, ListItem } from '@astryxdesign/core/List';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot, type StatusDotVariant } from '@astryxdesign/core/StatusDot';
import { Heading, Text } from '@astryxdesign/core/Text';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { LoadingRows } from '../kit/states.tsx';
import type { Results, Target } from './api.ts';
import { countOn, readWires, splitWires, type Action, type Connected, type DialogId, type Known, type WireState } from './services.ts';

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

type OnOpen = (dialog: DialogId) => void;

function Act({ action, s, onOpen }: { action: Action; s: Connected; onOpen?: OnOpen }) {
  const { opens } = action;
  const props = { size: 'sm', label: action.label, 'aria-label': `${action.label}: ${s.product}` } as const;
  return opens ? <Button {...props} onClick={() => onOpen?.(opens)} /> : <Button {...props} href={action.href} target="_blank" rel="noopener" />;
}

/** `fixes`: the live check, to give each advice its own line in place of one sentence with the first two. */
export function Rows({ wires, onOpen, header, fixes }: { wires: Connected[]; onOpen?: OnOpen; header?: ReactNode; fixes?: Results }) {
  const isPhone = useMediaQuery('(max-width: 767px)');
  return (
    <List hasDividers edge="flush" header={header}>
      {wires.map((s) => {
        const advice = fixes?.[s.id]?.fixes ?? [];
        const about = advice.length ? <VStack gap={0.5}><Text type="supporting" color="secondary">To fix:</Text>{advice.map((f) => <Text key={f} type="supporting" color="secondary">{f}</Text>)}</VStack> : <Text type="supporting" color="secondary">{s.wire.text}</Text>;
        const buttons = [
          s.wire.page && <Act key="page" action={s.wire.page} s={s} />,
          s.wire.action && <Act key="action" action={s.wire.action} s={s} onOpen={onOpen} />,
        ];
        return (
          <ListItem key={s.id} startContent={<Avatar src={s.icon} alt="" name={s.product} shape="rounded" size="md" tooltip={false} />}
            label={<HStack gap={2} vAlign="center" wrap="wrap"><Text weight="semibold">{s.name}</Text><Text type="supporting" color="secondary" data-translate="no">{s.product}</Text></HStack>}
            description={isPhone ? <VStack gap={2}>{about}<Status s={s} /></VStack> : about}
            endContent={isPhone ? <VStack gap={2} hAlign="end">{buttons}</VStack> : <HStack gap={4} vAlign="center"><Status s={s} /><HStack gap={2}>{buttons}</HStack></HStack>} />
        );
      })}
    </List>
  );
}

/** Every service, in three groups: for a visitor who looks at a website or at what there is. */
export function Connections(known: Known) {
  const seen = readWires(known);
  // What needs fixing comes first in its group (docs/adr/0007), once the check is done, so no line moves while a person reads.
  const wires = known.busy ? seen : [...seen.filter((s) => s.wire.state === 'todo'), ...seen.filter((s) => s.wire.state !== 'todo')];
  return (
    <VStack gap={8}>
      {GROUPS.map(([group, about]) => (
        <Rows key={group} wires={wires.filter((s) => s.group === group)} header={<VStack gap={0.5}><Heading level={2}>{group}</Heading><Text color="secondary">{about}</Text></VStack>} />
      ))}
    </VStack>
  );
}

/** The services of a project, below its setup: what needs attention first, then what is connected, and the rest folded away.
 *  `hide` are the services the setup is about right now. They come in when the check is done, so no line moves while a person reads. */
export function Others({ hide, onOpen, ...known }: Known & { hide: string[]; onOpen: OnOpen }) {
  const [isMore, setIsMore] = useState(false);
  if (known.busy || known.ship?.loading) return <VStack gap={3}><Heading level={2}>Other services</Heading><LoadingRows rows={3} label="Checking the other services" /></VStack>;
  const { todo, on, more } = splitWires(readWires(known), hide);
  const group = (title: string, about: string) => <VStack gap={0.5}><Heading level={2}>{title}</Heading><Text color="secondary">{about}</Text></VStack>;
  return (
    <VStack gap={8}>
      {todo.length > 0 && <Rows wires={todo} onOpen={onOpen} header={group('Worth fixing', 'Found by the last check')} />}
      {on.length > 0 && <Rows wires={on} onOpen={onOpen} header={group('Connected', 'Working for this project now')} />}
      <Collapsible isOpen={isMore} onOpenChange={setIsMore} trigger={<Text weight="medium">{`More services (${more.length})`}</Text>}><Rows wires={more} onOpen={onOpen} /></Collapsible>
    </VStack>
  );
}

/** Ship and Pages read the repository as a visitor does. */
export const HiddenRepo = ({ repo }: { repo: string }) => (
  <Banner status="warning" title={`GitHub does not show ${repo} to visitors`} description="Ship and Pages use public repositories. Check the name, or make the repository public." />
);

/** Is the site up: a dot and a word next to the title. Nothing without a website or before the first answer. */
export function UpMark({ site, results }: { site: string; results: Results }) {
  const s = results.site;
  if (!site || !s) return null;
  const [variant, label] = s.state === 'ok' ? ['success', 'Up'] as const : s.rests ? ['neutral', 'Asleep or stopped'] as const : s.state === 'bad' ? ['error', 'Down'] as const : ['neutral', 'Unknown'] as const;
  return <HStack gap={2} vAlign="center"><StatusDot variant={variant} label={label} /><Text>{label}</Text></HStack>;
}

const answered = (s: Results[string] | undefined) => (s?.state === 'ok' ? `Answered in ${s.ms} ms${s.host ? `, from ${s.host}` : ''}. ` : s?.message ? `${s.message} ` : '');
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** The line under the title: how the site answered, and how much is connected. */
export function summary(known: Known & Target): string {
  const site = answered(known.results?.site);
  const wires = readWires(known);
  if (known.busy) return `${site}Checking…`;
  const at = known.results?.start?.at;
  return `${site}${countOn(wires)} of ${wires.length} connected${at ? `, checked at ${clock(at)}` : ''}.`;
}

/** The same line for a saved project. Its setup says what is done, so nothing is counted here. */
export function lastCheck({ results, busy }: Known): string {
  const at = results?.start?.at;
  return `${answered(results?.site)}${busy ? 'Checking…' : at ? `Checked at ${clock(at)}.` : ''}`.trim();
}
