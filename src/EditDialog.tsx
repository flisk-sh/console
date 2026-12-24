// Edit a project: its name, website, repository and up to eight links. The project keeps its id, so nothing that points to it breaks.
import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TrashIcon } from '@heroicons/react/24/outline';
import { wordsOf } from '../kit/session.tsx';
import { editProject, LINK_KINDS, MAX_LINKS, type Link, type Project } from './api.ts';

interface Props { project: Project; isOpen: boolean; setIsOpen: (o: boolean) => void; onSaved: () => Promise<void> }

export function EditDialog({ project, isOpen, setIsOpen, onSaved }: Props) {
  const [name, setName] = useState(project.name);
  const [site, setSite] = useState(project.site);
  const [repo, setRepo] = useState(project.repo);
  const [links, setLinks] = useState<Link[]>(project.links);
  const [problem, setProblem] = useState('');
  const change = (i: number, part: Partial<Link>) => setLinks((all) => all.map((l, j) => (j === i ? { ...l, ...part } : l)));
  const close = (open: boolean) => {
    setIsOpen(open);
    if (!open) { setName(project.name); setSite(project.site); setRepo(project.repo); setLinks(project.links); setProblem(''); }
  };
  const save = async () => {
    setProblem('');
    try {
      await editProject(project.id, { name, site: site.trim(), repo: repo.trim(), links: links.filter((l) => l.url.trim()).map((l) => ({ ...l, url: l.url.trim() })) });
      await onSaved();
      setIsOpen(false);
    } catch (e) { setProblem(wordsOf(e)); }
  };
  return (
    <Dialog isOpen={isOpen} onOpenChange={close} width={560} purpose="form">
      <Layout header={<DialogHeader title="Edit project" onOpenChange={close} />} content={(
        <LayoutContent>
          <VStack gap={5}>
            {problem && <Banner status="error" title={problem} />}
            <TextInput label="Name" value={name} onChange={setName} width="100%" />
            <TextInput label="Website" description="A project needs a website, a repository, or both" placeholder="example.com" value={site} onChange={setSite} width="100%" isOptional
              autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} inputMode="url" />
            <TextInput label="GitHub repository" placeholder="owner/repo" value={repo} onChange={setRepo} width="100%" isOptional
              autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} />
            <VStack gap={3}>
              <Text weight="medium">Links</Text>
              <Text color="secondary">Where people find this project, for example on X or LinkedIn. Up to {MAX_LINKS}. Other Flisk services can offer them when you set up this project there.</Text>
              {links.map((l, i) => (
                <HStack key={i} gap={2} align="end">
                  <Selector label={`Kind of link ${i + 1}`} isLabelHidden options={[...LINK_KINDS]} value={l.kind} onChange={(v) => change(i, { kind: (v ?? 'other') as Link['kind'] })} width={150} />
                  <TextInput label={`Address of link ${i + 1}`} isLabelHidden placeholder="https://" value={l.url} onChange={(v) => change(i, { url: v })} width="100%"
                    autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} inputMode="url" />
                  <IconButton label={`Remove link ${i + 1}`} variant="ghost" icon={<TrashIcon width={18} />} onClick={() => setLinks((all) => all.filter((_, j) => j !== i))} />
                </HStack>
              ))}
              {links.length < MAX_LINKS && <HStack><Button label="Add a link" onClick={() => setLinks((all) => [...all, { kind: 'other', url: '' }])} /></HStack>}
            </VStack>
            <HStack gap={2} justify="end">
              <Button variant="ghost" label="Cancel" onClick={() => close(false)} />
              <Button variant="primary" label="Save" clickAction={save} />
            </HStack>
          </VStack>
        </LayoutContent>
      )} />
    </Dialog>
  );
}
