// The address of a screen without an app, such as /deploy: where the shared bar of the other Flisk sites leads (docs/adr/0017).
// They cannot know the app, so the person chooses it here. With one app there is nothing to choose.
import { useEffect } from 'react';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import { List, ListItem } from '@astryxdesign/core/List';
import { Text } from '@astryxdesign/core/Text';
import { FolderIcon } from '@heroicons/react/24/outline';
import { Page } from '../../kit/Page.tsx';
import { go, useRoute } from '../../kit/router.ts';
import { Empty, Failed, LoadingRows } from '../../kit/states.tsx';
import { APP_SCREENS, appPath } from '../app-screens.ts';
import { useProjects } from '../projects.tsx';

export default function Choose() {
  const { path } = useRoute();
  const screen = APP_SCREENS.find((s) => s.part && s.part === path.split('/')[1]) ?? APP_SCREENS[0];
  const { projects, error, load } = useProjects();
  const only = projects?.length === 1 ? projects[0]?.id : undefined;
  useEffect(() => { if (only) go(appPath(only, screen.part), { replace: true }); }, [only, screen.part]);
  const body = () => {
    if (!projects || only) return <LoadingRows label="Loading your projects" />;
    if (error && !projects.length) return <Failed message={error} onRetry={() => { void load(); }} />;
    if (!projects.length) return <Empty icon={FolderIcon} title="No projects yet" message="Start with React, or add a repository or a website that you already have." action={<Button variant="primary" label="Add a project" href="/new" />} />;
    return (
      <List hasDividers edge="flush">
        {projects.map((p) => (
          <ListItem key={p.id} href={appPath(p.id, screen.part)} label={<Text weight="semibold">{p.name}</Text>} description={[p.site, p.repo].filter(Boolean).join(' · ')}
            startContent={<Avatar name={p.name} shape="rounded" size="md" tooltip={false} />} />
        ))}
      </List>
    );
  };
  return <Page title={screen.label} about="Choose a project" width="mixed">{body()}</Page>;
}
