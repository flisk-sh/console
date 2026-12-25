// The first thing on a project page: how the app is doing, one line for each screen of the menu (docs/adr/0018). A line opens its screen.
import { Avatar } from '@astryxdesign/core/Avatar';
import { List, ListItem } from '@astryxdesign/core/List';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack } from '@astryxdesign/core/Stack';
import { StatusDot, type StatusDotVariant } from '@astryxdesign/core/StatusDot';
import { Heading, Text } from '@astryxdesign/core/Text';
import { analyticsDomain, isShipHost } from '../worker/hosts.js';
import { pictureUrl } from '../kit/config.ts';
import type { ComputersAnswer, KeysAnswer, Project, VisitorsAnswer } from './api.ts';
import { apps } from './app-screens.ts';
import { deployFacts, stateOf } from './deploy-state.ts';
import { useAsked, type Asked } from './ServiceScreen.tsx';
import { readWires, type Known } from './services.ts';
import { visitorsPath } from './visitors.ts';

/** `text` is null while it is asked. */
export interface Say { text: string | null; dot?: StatusDotVariant }
export interface Line extends Say { part: string; about: string }

const WAIT: Say = { text: null };
const of = <T,>({ data, error }: Pick<Asked<T>, 'data' | 'error'>, say: (d: T) => Say): Say => (data ? say(data) : error ? { text: 'Did not load' } : WAIT);

export interface Facts {
  known: Known;
  visitors: Pick<Asked<VisitorsAnswer>, 'data' | 'error'>;
  /** The website can be counted at all: it has a domain of its own. */
  canCount: boolean;
  keys: Pick<Asked<KeysAnswer>, 'data' | 'error'>;
  computers: Pick<Asked<ComputersAnswer>, 'data' | 'error'>;
}

/** What each line says, from what is known. Pure, so a line never says more than a service did. */
export function readGlance({ known, visitors, canCount, keys, computers }: Facts): Line[] {
  const { ship, results = {}, busy, isPractice, site = '', repo } = known;
  const deploy = (): Line => {
    const offline = { part: 'deploy', about: 'Not online yet' };
    const app = repo ? ship?.app : null;
    if (repo && ship?.loading) return { ...offline, ...WAIT, about: 'Asking Ship' };
    // The results of a check arrive one by one, and each of these can say that it is online.
    if (busy && !app && ((repo && !results.place) || (site && !results.site))) return { ...offline, ...WAIT, about: site || repo || '' };
    const elsewhere = !isPractice && results.site?.state === 'ok' && !isShipHost(site) ? site : undefined;
    const { word, dot, address } = stateOf(deployFacts(known));
    // A website that answers from another place is online too. A deploy that failed is still said.
    if (elsewhere && !address) return { part: 'deploy', about: elsewhere, ...(app?.status === 'failed' ? { text: word, dot } : { text: 'Online', dot: 'success' }) };
    if (!repo && !address) return { ...offline, text: 'Needs a repository' };
    return { part: 'deploy', about: address ?? (isPractice ? 'Practice gives no real address' : offline.about), text: word, dot };
  };
  const checks = (): Say => {
    if (busy) return WAIT;
    const wanted = [...(site ? ['citable', 'preview', 'mail'] : []), ...(repo ? ['readme', 'gel', 'pins', 'versions'] : [])];
    if (!wanted.some((id) => results[id])) return { text: 'Not checked yet' };
    const wires = readWires(known).filter((s) => s.group === 'Check').map((s) => s.wire);
    const todo = wires.filter((w) => w.state === 'todo').length;
    if (todo) return { text: `To fix: ${todo}`, dot: 'warning' };
    // "All good" is said only when every check answered.
    return wires.some((w) => w.state === 'unknown') || wanted.some((id) => !results[id]) ? { text: 'Some could not be checked' } : { text: 'All good', dot: 'success' };
  };
  const service = (say: () => Say): Say => (isPractice ? { text: 'Not in practice' } : say());
  return [
    deploy(),
    // Counted under the domain above this one, the number is not of this app alone.
    { part: 'visitors', about: visitors.data?.stats && visitors.data.domain !== analyticsDomain(site) ? `All of ${visitors.data.domain}, the last 7 days` : 'The last 7 days', ...service(() => (canCount ? of(visitors, (v) => ({ text: v.stats ? v.stats.visitors.toLocaleString('en') : 'Not counted yet' })) : { text: 'Not counted yet' })) },
    { part: 'keys', about: 'A free AI model for your app', ...service(() => of(keys, (k) => ({ text: k.keys.length ? `Keys: ${k.keys.length}` : 'No keys yet' }))) },
    { part: 'checks', about: 'AI answers, links, README, email', ...checks() },
    { part: 'computers', about: 'Where your agents work', ...service(() => of(computers, (c) => {
      const running = c.computers.filter((x) => !x.isUnsure).length;
      // Fleet did not see these stop, so they can still cost money.
      return running ? { text: `Running: ${running}`, dot: 'success' } : c.computers.length ? { text: `Maybe running: ${c.computers.length}`, dot: 'neutral' } : { text: 'Nothing is running' };
    })) },
  ];
}

/** The services that a line here speaks for already, so the lists below do not say them again. */
export const saidHere = (known: Known) => readWires(known).filter((s) => ['inference', 'fleet'].includes(s.id) || (s.wire.state === 'on' && (['ship', 'analytics'].includes(s.id) || s.group === 'Check'))).map((s) => s.id);

/** `turn` changes when the person asks to check again. */
export function Glance({ p, known, turn }: { p: Project; known: Known; turn: number }) {
  const path = known.isPractice ? '' : visitorsPath(p.site);
  const visitors = useAsked<VisitorsAnswer>(path, turn);
  const keys = useAsked<KeysAnswer>(known.isPractice ? '' : '/api/keys', turn);
  const computers = useAsked<ComputersAnswer>(known.isPractice ? '' : '/api/computers', turn);
  const lines = readGlance({ known, visitors, canCount: Boolean(path), keys, computers });
  return (
    <List hasDividers edge="flush" header={<Heading level={2}>Your app now</Heading>}>
      {lines.map(({ part, about, text, dot }) => {
        const screen = apps.screens.find((s) => s.part === part);
        return screen && (
          <ListItem key={part} href={apps.path(p.id, part)} label={<Text weight="semibold">{screen.label}</Text>} description={<Text type="supporting" color="secondary" wordBreak="break-word">{about}</Text>}
            startContent={<Avatar src={pictureUrl(screen.picture ?? '')} alt="" name={screen.label} shape="rounded" size="md" tooltip={false} aria-hidden="true" />}
            endContent={text === null ? <Spinner size="sm" aria-label={`Loading ${screen.label}`} /> : <HStack gap={2} vAlign="center">{dot && <StatusDot variant={dot} label={text} aria-hidden="true" />}<Text hasTabularNumbers>{text}</Text></HStack>} />
        );
      })}
    </List>
  );
}
