import { useMemo, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { Table } from '@astryxdesign/core/Table';
import { TextInput } from '@astryxdesign/core/TextInput';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { parseRepo, parseSite } from '../../src/hosts.js';
import { addProject, removeProject, signInUrl } from './api.js';
import catalog from './data/catalog.json';
import compare from './data/compare.json';
import { go } from './router.js';
import { samples } from './samples.js';
import { ShipDialog } from './ShipDialog.jsx';
import { useCheck } from './useCheck.js';
import { useShip } from './useShip.js';
import { Wires } from './Wires.jsx';

/** What a person typed: { site, repo } or { error }. `want` is 'site' or 'repo' for a box that takes only one of them. */
export function readTarget(text, want) {
  const t = text.trim();
  const say = { site: 'Type a website, like example.com', repo: 'Type a repository, like owner/repo' };
  if (!t) return { error: say[want || 'site'] };
  if (want === 'repo' || (!want && (/github\.com\/|^git@/i.test(t) || /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(t)))) {
    const repo = parseRepo(t);
    return repo ? { site: '', repo } : { error: say.repo };
  }
  const site = parseSite(t);
  return site ? { site: site.site, repo: '' } : { error: 'That is not a public website address. Try example.com' };
}
export const checkUrl = ({ site, repo }) => `/check?${new URLSearchParams({ ...(site && { site }), ...(repo && { repo }) })}`;

function Field({ label, description, placeholder, button, onTarget, size = 'md', isLabelHidden, want }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const t = readTarget(text, want);
    setError(t.error || '');
    if (!t.error) onTarget(t, () => setText(''));
  };
  return (
    <form className="target" onSubmit={submit} noValidate>
      <TextInput label={label} isLabelHidden={isLabelHidden} description={description} placeholder={placeholder} value={text} size={size} width="100%"
        onChange={(v) => { setText(v); setError(''); }} autoComplete="url" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} inputMode="url" enterKeyHint="go"
        status={error ? { type: 'error', message: error } : undefined} />
      <Button type="submit" variant="primary" size={size} label={button} />
    </form>
  );
}

const Title = ({ children, text }) => <VStack gap={1}><Heading level={1}>{children}</Heading>{text && <Text color="secondary" as="p" display="block">{text}</Text>}</VStack>;

export function Start({ failed }) {
  return (
    <VStack gap={6}>
      {failed && <Banner status="error" title="Sign-in did not finish" description="The sign-in link works for one minute, in the browser that started it. Try again." endContent={<Button size="sm" label="Sign in" href={signInUrl('/')} />} />}
      <div className="hero">
        <Heading level={1} type="display-2" textWrap="balance">Connect your website to everything</Heading>
        <Text type="large" color="secondary" as="p" display="block" textWrap="balance">Deploy, AI, analytics and checks for your site, on one platform. See what is connected now. Free, no sign-in.</Text>
        <Field label="Your website or GitHub repository" isLabelHidden placeholder="example.com or owner/repo" button="Check my site" size="lg" onTarget={(t) => go(checkUrl(t))} />
      </div>
      <Wires />
    </VStack>
  );
}

export function Check({ query, me, onSaved }) {
  const site = parseSite(query.get('site'))?.site ?? '';
  const repo = parseRepo(query.get('repo')) ?? '';
  const check = useCheck({ site, repo });
  const [saving, setSaving] = useState('');
  const save = async () => {
    try { const p = await addProject({ site, repo }); await onSaved(); go(`/p/${p.id}`); } catch (e) { setSaving(e.message); }
  };
  if (!site && !repo) return <EmptyState title="Nothing to check" description="Type a website or a repository on the first page." actions={<Button label="Go to the first page" href="/" />} headingLevel={1} />;
  return (
    <VStack gap={5}>
      <div className="bar">
        <Title text="This is what anyone can see from outside.">{site || repo}</Title>
        <HStack gap={2} wrap="wrap">
          <Button label="Check again" onClick={check.again} isDisabled={check.busy} />
          {me ? <Button variant="primary" label="Save as a project" clickAction={save} /> : <Button variant="primary" label="Sign in to save" href={signInUrl()} />}
        </HStack>
      </div>
      {(check.error || saving) && <Banner status="error" title={check.error || saving} />}
      {!repo && <Field label="Add its GitHub repository" description="Turns on deploy, README and pull request checks" placeholder="owner/repo" button="Add" want="repo" onTarget={(t) => go(checkUrl({ site, repo: t.repo }))} />}
      <Wires site={site} repo={repo} {...check} />
    </VStack>
  );
}

function ProjectCard({ p }) {
  const { results, busy } = useCheck({ site: p.site, repo: p.repo });
  const s = results.site;
  const status = !p.site ? null : !s ? (busy ? ['neutral', 'Checking'] : null) : s.state === 'ok' ? ['success', 'Up'] : s.state === 'bad' ? ['error', 'Down'] : ['neutral', 'Unknown'];
  const scores = [['AI', results.citable], ['Links', results.preview], ['README', results.readme]].filter(([, r]) => r?.score !== undefined);
  return (
    <ClickableCard label={`Open ${p.name}`} href={`/p/${p.id}`} height="100%">
      <VStack gap={2}>
        <HStack hAlign="between" vAlign="center" gap={2}><Heading level={3} maxLines={1}>{p.name}</Heading>{status && <Badge variant={status[0]} label={status[1]} />}</HStack>
        <Text type="supporting" color="secondary" maxLines={1}>{[p.site, p.repo].filter(Boolean).join(' · ')}</Text>
        <Text type="supporting" color="secondary" hasTabularNumbers>{scores.length ? scores.map(([n, r]) => `${n} ${Math.round(r.score)}`).join(' · ') : busy ? 'Reading scores…' : 'No scores yet'}</Text>
      </VStack>
    </ClickableCard>
  );
}

export function Overview({ me, projects, error, onSaved }) {
  const [problem, setProblem] = useState('');
  const add = async (t, clear) => {
    setProblem('');
    try { const p = await addProject(t); clear(); await onSaved(); go(`/p/${p.id}`); } catch (e) { setProblem(e.message); }
  };
  return (
    <VStack gap={6}>
      <Title text="Each project is a website, a repository, or both.">{`Hello, ${me}`}</Title>
      {(problem || error) && <Banner status="error" title={problem || error} />}
      <Field label="Add a project" placeholder="example.com or owner/repo" button="Add project" onTarget={add} />
      {projects?.length === 0 && <EmptyState title="No projects yet" description="Add your website above. You then see what is connected and what to connect next." />}
      {projects?.length > 0 && <Grid columns={{ minWidth: 280, max: 3 }} gap={3}>{projects.map((p) => <ProjectCard key={p.id} p={p} />)}</Grid>}
    </VStack>
  );
}

export function Project({ p, onChanged }) {
  const check = useCheck({ site: p.site, repo: p.repo });
  const ship = useShip(p.repo);
  const [deploying, setDeploying] = useState(false);
  const [tab, setTab] = useState('wires');
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const addOther = async (t) => {
    const next = { name: p.name, site: p.site || t.site, repo: p.repo || t.repo };
    // The new entry is saved before the old one goes, so a failure in between loses nothing.
    try { const made = await addProject(next); await removeProject(p.id); await onChanged(); go(`/p/${made.id}`, { replace: true }); } catch (e) { setProblem(e.message); }
  };
  const remove = async () => { try { await removeProject(p.id); await onChanged(); go('/'); } catch (e) { setProblem(e.message); } };
  return (
    <VStack gap={5}>
      <div className="bar">
        <Title text={[p.site, p.repo].filter((x) => x && x !== p.name).join(' · ')}>{p.name}</Title>
        <HStack gap={2} wrap="wrap">
          {p.site && <Button label="Open site" href={`https://${p.site}`} target="_blank" rel="noopener" />}
          <Button label="Check again" onClick={check.again} isDisabled={check.busy} />
          {sure ? <><Button variant="destructive" label="Yes, remove" clickAction={remove} /><Button label="Keep" onClick={() => setSure(false)} /></> : <Button variant="ghost" label="Remove" onClick={() => setSure(true)} />}
        </HStack>
      </div>
      {(problem || check.error) && <Banner status="error" title={problem || check.error} />}
      {!(p.site && p.repo) && <Field label={p.site ? 'Add its GitHub repository' : 'Add its website'} description={p.site ? 'Turns on deploy, README and pull request checks' : 'Turns on analytics, AI and link checks'} placeholder={p.site ? 'owner/repo' : 'example.com'} button="Add" want={p.site ? 'repo' : 'site'} onTarget={addOther} />}
      <TabList value={tab} onChange={setTab} hasDivider><Tab value="wires" label="Connections" /><Tab value="code" label="Code for this project" /></TabList>
      {tab === 'wires' ? <Wires site={p.site} repo={p.repo} {...check} ship={ship} onOpen={() => setDeploying(true)} /> : <Samples site={p.site} repo={p.repo} />}
      {ship && <ShipDialog repo={p.repo} app={ship.app} isOpen={deploying} setOpen={setDeploying} onDone={ship.again} />}
    </VStack>
  );
}

function Samples({ site, repo }) {
  const all = samples({ site, repo });
  const [id, setId] = useState(all[0].id);
  const s = all.find((x) => x.id === id) ?? all[0];
  return (
    <VStack gap={3}>
      <TabList value={s.id} onChange={setId}>{all.map((x) => <Tab key={x.id} value={x.id} label={x.name} />)}</TabList>
      <Text as="p" display="block" color="secondary">{s.text}{s.link && <> <Link href={s.link.href} isExternalLink>{s.link.label}</Link></>}</Text>
      {s.code.map((c) => <CodeBlock key={c.title} width="100%" title={c.title} language={c.language} code={c.code} />)}
    </VStack>
  );
}

export function Connect() {
  return (
    <VStack gap={5}>
      <Title text="One small file with no dependencies, or the plain APIs under it. Your keys stay on your server.">SDK and API</Title>
      <Samples site="" repo="" />
    </VStack>
  );
}

export function Services() {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return catalog.map((g) => ({ ...g, items: g.items.filter((i) => words.every((w) => `${i.name} ${i.text}`.toLowerCase().includes(w))) })).filter((g) => g.items.length);
  }, [q]);
  return (
    <VStack gap={6}>
      <Title text="Every Flisk product. Each one also works alone.">Services</Title>
      <TextInput label="Search services" isLabelHidden type="search" placeholder="Search services" startIcon="search" value={q} onChange={setQ} hasClear width="100%" />
      {groups.length === 0 && <EmptyState title="No service matches" description="Try one word, like deploy or README." actions={<Button label="Show all" onClick={() => setQ('')} />} />}
      {groups.map((g) => (
        <VStack as="section" gap={3} key={g.id}>
          <VStack gap={0.5}><Heading level={2}>{g.title}</Heading><Text color="secondary">{g.text}</Text></VStack>
          <Grid columns={{ minWidth: 260, max: 3 }} gap={3}>
            {g.items.map((i) => (
              <ClickableCard key={i.name + i.url} label={`Open ${i.name}`} href={i.url} target="_blank" padding={3} height="100%">
                <HStack gap={3} vAlign="start">
                  <img src={`/icons/${i.icon}.svg`} alt="" width="36" height="36" loading="lazy" />
                  <VStack gap={0.5}>
                    <HStack gap={2} vAlign="center" wrap="wrap"><Text weight="semibold">{i.name}</Text>{i.status === 'experimental' && <Badge label="Experimental" />}</HStack>
                    <Text type="supporting" color="secondary">{i.text}</Text>
                  </VStack>
                </HStack>
              </ClickableCard>
            ))}
          </Grid>
        </VStack>
      ))}
    </VStack>
  );
}

const CLOUDS = [['aws', 'AWS'], ['google', 'Google Cloud'], ['vercel', 'Vercel']];
export function Compare() {
  const narrow = useMediaQuery('(max-width: 720px)');
  const [cloud, setCloud] = useState('aws');
  const shown = narrow ? CLOUDS.filter(([k]) => k === cloud) : CLOUDS;
  const columns = [
    { key: 'name', header: 'Flisk', renderCell: (r) => <VStack gap={0}><Text weight="semibold">{r.name}</Text><Text type="supporting" color="secondary">{r.use}</Text></VStack> },
    ...shown.map(([key, header]) => ({ key, header, renderCell: (r) => (r[key] ? <Text>{r[key]}</Text> : <Text color="secondary">No match found</Text>) })),
  ];
  return (
    <VStack gap={5}>
      <Title text={`The closest idea in each cloud, not an equal product. Names checked on ${compare.checked}.`}>Flisk next to other clouds</Title>
      {narrow && <SegmentedControl label="Cloud to compare" value={cloud} onChange={setCloud} layout="fill">{CLOUDS.map(([value, label]) => <SegmentedControlItem key={value} value={value} label={label.split(' ')[0]} />)}</SegmentedControl>}
      <Table data={compare.rows} columns={columns} idKey="id" />
      <VStack gap={2}>
        <Heading level={2}>When to choose another cloud</Heading>
        <Text as="p" display="block">You need an uptime promise in a contract, or a database that someone else looks after. Flisk has neither. You can still build and check the app here, and deploy it there.</Text>
        <Text as="p" display="block">The same table is in <Link href="https://learn.flisk.si/flisk-handbook.pdf" isExternalLink>The Flisk Handbook</Link>.</Text>
      </VStack>
    </VStack>
  );
}

export const NotFound = () => <EmptyState headingLevel={1} title="There is no page here" description="The address may be old, or the project may belong to another account." actions={<Button variant="primary" label="Go to the first page" href="/" />} />;
