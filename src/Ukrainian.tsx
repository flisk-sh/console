import type { ReactNode } from 'react';
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import ukUA from '@astryxdesign/core/locales/uk-UA.generated.js';
import { ProjectsProvider } from './projects.tsx';

const MESSAGES = { 'uk-UA': ukUA };

/** What stands around the Ukrainian portal: Astryx has its own Ukrainian for its buttons, hints and labels. */
export function Ukrainian({ children }: { children: ReactNode }) {
  return <InternationalizationProvider locale="uk-UA" messages={MESSAGES}><ProjectsProvider>{children}</ProjectsProvider></InternationalizationProvider>;
}
