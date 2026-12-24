// Practice: a session with projects of its own, to try Platform without touching anything real (flisk-sh/connectors ADR 0151).
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Page } from '../../kit/Page.tsx';
import { wordsOf } from '../../kit/session.tsx';
import { endDay } from '../PracticeBanner.tsx';
import { useProjects } from '../projects.tsx';

export default function Practice() {
  const { practice, practise } = useProjects();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (what: 'start' | 'reset' | 'leave') => {
    setProblem('');
    setBusy(true);
    try { await practise(what); } catch (e) { setProblem(wordsOf(e)); } finally { setBusy(false); }
  };
  const active = practice?.active;
  return (
    <Page title="Practice" about="Try Platform with projects of your own that are not real." width="text">
      <VStack gap={5}>
        {problem && <Banner status="error" title={problem} />}
        <Banner status={active ? 'warning' : 'info'} title="Nothing in practice is real"
          description={active
            ? `It ends on ${endDay(practice.expires ?? 0)}. Using it keeps it going for 7 more days, and it never lasts more than 30 days.`
            : 'Practice has its own projects, apart from yours. Nothing is deployed, nothing is public, no key is needed and nothing costs money. It ends by itself after 7 days without use.'} />
        <Text>
          {active
            ? 'Your own projects are hidden while you practise, and are exactly as you left them when you leave. A deploy shows its steps here and starts nothing.'
            : 'Start practice, add a website or a repository, and look around. Your real projects do not change.'}
        </Text>
        <HStack gap={3}>
          {active ? (
            <>
              <Button variant="primary" label="Open my practice projects" href="/" />
              <Button label="Reset practice" isDisabled={busy} onClick={() => { void run('reset'); }} />
              <Button label="Leave practice" isDisabled={busy} onClick={() => { void run('leave'); }} />
            </>
          ) : (
            <Button variant="primary" label="Start practice" isDisabled={busy || !practice} onClick={() => { void run('start'); }} />
          )}
        </HStack>
        {active && <Text type="supporting" color="secondary">Reset practice empties it and starts the 7 days again. Leave practice deletes it now.</Text>}
      </VStack>
    </Page>
  );
}
