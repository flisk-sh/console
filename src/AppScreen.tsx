// Finds the project of the address for a screen of one app, and says so when it is loading, gone or not readable.
import type { ComponentType } from 'react';
import type { Params } from '../kit/config.ts';
import { Page } from '../kit/Page.tsx';
import { Failed, LoadingRows, Missing } from '../kit/states.tsx';
import type { Project } from './api.ts';
import { appPath } from './app-screens.ts';
import { useProjects } from './projects.tsx';

export const TRAIL = [{ label: 'Your projects', to: '/' }];
export const trailOf = (p: Project) => [...TRAIL, { label: p.name, to: appPath(p.id) }];

export function appScreen(title: string, One: ComponentType<{ p: Project }>) {
  return function AppScreen({ params }: { params: Params }) {
    const { projects, error, load } = useProjects();
    if (!projects) return <Page title={title} trail={TRAIL} width="mixed"><LoadingRows label="Loading the project" /></Page>;
    const p = projects.find((x) => x.id === params.id);
    if (p) return <One key={p.id} p={p} />;
    return error ? <Page title={title} trail={TRAIL}><Failed message={error} onRetry={() => { void load(); }} /></Page> : <Missing />;
  };
}
