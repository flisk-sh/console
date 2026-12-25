// The pages around the chosen app: finding it for a screen, and choosing one when the address names none, such as /deploy from the
// shared bar of the other Flisk sites (docs/adr/0017).
import { Button } from '@astryxdesign/core/Button';
import { FolderIcon } from '@heroicons/react/24/outline';
import { Empty } from '../kit/states.tsx';
import { thingPages } from '../kit/ThingScreen.tsx';
import type { Project } from './api.ts';
import { apps } from './app-screens.ts';
import { useProjects } from './projects.tsx';

const list = { label: 'Your projects', to: '/' };
export const TRAIL = [list];
export const { screen: appScreen, Choose, trailOf } = thingPages<Project>({
  things: apps, list, nameOf: (p) => p.name, aboutOf: (p) => [p.site, p.repo].filter(Boolean).join(' · '),
  useAll: () => { const { projects, error, load } = useProjects(); return { all: projects, error, load }; },
  words: { loading: 'Loading the project', loadingAll: 'Loading your projects', choose: 'Choose a project' },
  empty: <Empty icon={FolderIcon} title="No projects yet" message="Start with React, or add a repository or a website that you already have." action={<Button variant="primary" label="Add a project" href="/new" />} />,
});
