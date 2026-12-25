// AI and keys: the keys of Flisk Inference, a free AI model (docs/adr/0017). A new key is shown once and kept nowhere here.
import { useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Link } from '@astryxdesign/core/Link';
import { List, ListItem } from '@astryxdesign/core/List';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading, Text } from '@astryxdesign/core/Text';
import { KeyIcon } from '@heroicons/react/24/outline';
import { Empty } from '../../kit/states.tsx';
import { createKey, removeKey, type AiKey, type KeysAnswer, type Project } from '../api.ts';
import { appScreen } from '../AppScreen.tsx';
import { agoOf } from '../days.ts';
import { useProjects } from '../projects.tsx';
import { Problem, ServiceScreen, useAsked, useSure } from '../ServiceScreen.tsx';

const SERVICE = { name: 'Flisk Inference', url: 'https://inference.flisk.si/', picture: 'flisk-inference' };

/** Inference counts a day in UTC. */
const today = () => new Date().toISOString().slice(0, 10);

/** The project's name, with a number when a key has it already. */
export function nextName(project: string, taken: string[]) {
  const base = project.trim().slice(0, 36).trim();
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base} ${n}`;
  return name;
}

function One({ one: p }: { one: Project }) {
  const { practice } = useProjects();
  const asked = useAsked<KeysAnswer>(practice && !practice.active ? '/api/keys' : '');
  const [fresh, setFresh] = useState<{ id: string; name: string; key: string } | null>(null);
  const { going, problem, setProblem, ask, dialog } = useSure(async (k: AiKey) => {
    await removeKey(k.id);
    if (fresh?.id === k.id) setFresh(null);
    await asked.load();
  });
  const create = async () => {
    setProblem(null);
    try { setFresh(await createKey(nextName(p.name, (asked.data?.keys ?? []).map((k) => k.name)))); await asked.load(); } catch (e) { setProblem(e); }
  };
  const make = (isPrimary: boolean) => <Button variant={isPrimary ? 'primary' : 'secondary'} label="Create a key" clickAction={create} />;
  return (
    <ServiceScreen p={p} title="AI and keys" about="A free AI model for your app. Keys are yours, for all your projects" service={SERVICE} asked={asked} actions={asked.data?.keys.length ? make(!fresh) : undefined}>
      {({ keys, usage }) => (
        <>
          <Problem of={problem} />
          {fresh && (
            <Banner status="success" title="Your new key. Copy it now: it is not shown again" description="Keep it on your server, in an environment variable. Never put it in the code of a page." collapsible={false}>
              <CodeBlock width="100%" isWrapped hasLanguageLabel={false} code={fresh.key} />
            </Banner>
          )}
          {!keys.length && <Empty icon={KeyIcon} title="No keys yet" message="With a key, your app can ask an AI model. It is free, with a daily limit that everyone shares." action={make(true)} />}
          {keys.length > 0 && (
            <List hasDividers edge="flush" header={<Heading level={2}>Keys</Heading>}>
              {keys.map((k) => (
                <ListItem key={k.id} label={<Text weight="semibold" data-translate="no">{k.name}</Text>}
                  description={<VStack gap={0.5}><Text type="supporting" color="secondary" data-translate="no" hasTabularNumbers>{`${k.prefix}…${k.last4}`}</Text><Text type="supporting" color="secondary">{k.lastUsed ? `Last used ${agoOf(k.lastUsed)}` : 'Not used yet'}</Text></VStack>}
                  endContent={<Button size="sm" label="Revoke" aria-label={`Revoke ${k.name}`} onClick={() => ask(k)} />} />
              ))}
            </List>
          )}
          {usage && keys.length > 0 && <VStack gap={0.5}><Text hasTabularNumbers>{`Requests today: ${usage.daily.find((d) => d.date === today())?.requests ?? 0}`}</Text><Text color="secondary" hasTabularNumbers>{`Requests in the last 30 days: ${usage.daily.reduce((sum, d) => sum + d.requests, 0)}`}</Text></VStack>}
          <Text color="secondary">How to call the model is in <Link href="/connect">SDK and API</Link>. Models, limits and usage of each key are in <Link href={SERVICE.url} isExternalLink>Flisk Inference</Link>.</Text>
          <AlertDialog {...dialog} title="Revoke this key?" cancelLabel="Keep it" actionLabel="Revoke"
            description={`Apps that use ${going?.name ?? ''} stop getting answers at once. It cannot be undone.`} />
        </>
      )}
    </ServiceScreen>
  );
}

export default appScreen('AI and keys', One);
