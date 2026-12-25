// Visitors of the chosen app in the last 7 days, from Flisk Analytics (docs/adr/0017).
import { lazy, Suspense } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { List, ListItem } from '@astryxdesign/core/List';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { ChartBarIcon } from '@heroicons/react/24/outline';
import { analyticsDomain, isSharedHost, isShortHost } from '../../worker/hosts.js';
import { Empty, LoadingRows } from '../../kit/states.tsx';
import { analyticsNew, analyticsSite, type Project, type VisitorsAnswer } from '../api.ts';
import { apps } from '../app-screens.ts';
import { appScreen } from '../AppScreen.tsx';
import { shortDay } from '../days.ts';
import { useProjects } from '../projects.tsx';
import { ServiceScreen, useAsked } from '../ServiceScreen.tsx';
import { TargetInput } from '../TargetInput.tsx';
import { useAddTarget } from '../useAddTarget.ts';

const Chart = lazy(() => import('../../kit/Chart.tsx'));

/** This week next to the one before, in one sentence. */
export function compare(now: number, before: number | null) {
  if (before === null) return '';
  const more = now - before;
  if (!more) return 'As many as in the 7 days before';
  return more > 0 ? `${more} more than in the 7 days before` : `${-more} fewer than in the 7 days before`;
}

const Top = ({ title, rows }: { title: string; rows: { name: string; visitors: number }[] }) => (
  <List hasDividers edge="flush" header={<Heading level={2}>{title}</Heading>}>
    {rows.map((r) => <ListItem key={r.name} label={<Text data-translate={title === 'Pages' ? 'no' : undefined} wordBreak="break-word">{r.name}</Text>} endContent={<Text hasTabularNumbers>{r.visitors}</Text>} />)}
  </List>
);

function Numbers({ domain, stats, isWhole }: { domain: string; stats: NonNullable<VisitorsAnswer['stats']>; isWhole: boolean }) {
  return (
    <>
      <VStack gap={5}>
        <VStack gap={1}>
          <Text type="display-1" hasTabularNumbers>{stats.visitors}</Text>
          <Text color="secondary">{compare(stats.visitors, stats.before)}</Text>
          {isWhole && <Text color="secondary">{`Counted for all of ${domain}`}</Text>}
        </VStack>
        <Suspense fallback={<LoadingRows rows={3} label="Loading" />}>
          <Chart label="Visitors for each day" kind="bar" height={220} rows={stats.series.map((d) => ({ at: shortDay(d.day), visitors: d.visitors }))} series={[{ key: 'visitors', label: 'Visitors' }]} />
        </Suspense>
      </VStack>
      {stats.visitors > 0 && (
        <Grid columns={{ minWidth: 280, max: 2 }} gap={8}>
          <Top title="Pages" rows={stats.pages} />
          <Top title="Where they come from" rows={stats.channels} />
        </Grid>
      )}
    </>
  );
}

function One({ one: p }: { one: Project }) {
  const { practice } = useProjects();
  const { problem, add } = useAddTarget(p);
  const canCount = Boolean(p.site) && !isSharedHost(p.site) && !isShortHost(p.site);
  const asked = useAsked<VisitorsAnswer>(practice && !practice.active && canCount ? `/api/visitors?${new URLSearchParams({ site: p.site })}` : '');
  const domain = analyticsDomain(p.site);
  const service = { name: 'Flisk Analytics', url: 'https://analytics.flisk.si/' };
  // Without a website that can be counted there is nothing to ask, and the screen says what is missing.
  const shown = canCount ? asked : { data: { domain, stats: null }, error: '', load: asked.load };
  return (
    <ServiceScreen p={p} title="Visitors" about={canCount ? `${asked.data?.domain ?? domain}, the last 7 days` : 'The last 7 days'} service={service} asked={shown}
      actions={asked.data?.stats ? <Button label="More in Flisk Analytics" href={analyticsSite(asked.data.domain)} target="_blank" rel="noopener" /> : undefined}>
      {(data) => {
        if (!p.site) return <VStack gap={3}><TargetInput label="Add its website" description="Then its visitors can be counted" placeholder="example.com" button="Add" want="site" onTarget={add} />{problem && <Text>{problem}</Text>}</VStack>;
        if (!canCount) return <Empty icon={ChartBarIcon} title="This address cannot be counted" message={isSharedHost(p.site) ? 'Needs a domain of your own. Many people share this one' : 'Needs the long address of the app, not its short name'} action={<Button label="See the project" href={apps.path(p.id)} />} />;
        if (!data.stats) return <Empty icon={ChartBarIcon} title="Not counted yet" message={`${domain} is not in your Flisk Analytics. Add it there, then put the tag in your page. It is free and sets no cookies.`} action={<Button variant="primary" label="Add it in Flisk Analytics" href={analyticsNew(domain)} target="_blank" rel="noopener" />} />;
        return <Numbers domain={data.domain} stats={data.stats} isWhole={data.domain !== domain} />;
      }}
    </ServiceScreen>
  );
}

export default appScreen('Visitors', One);
