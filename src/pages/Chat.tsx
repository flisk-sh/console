// Chat, for the chosen app: Flisk Chat itself, in a window (docs/adr/0017). It is a whole app, so nothing of it is made again here.
// It keeps its own sign-in: this page gives it the name and the addresses of the app, and never a token.
import { useMemo } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Page } from '../../kit/Page.tsx';
import { Window } from '../../kit/Window.tsx';
import type { Project } from '../api.ts';
import { appScreen, trailOf } from '../AppScreen.tsx';
import { say } from '../language.ts';

/** What Chat is told, as one message. `context` goes into every answer; the suggestions fill the box and are not sent.
 * `repo` (`owner/name`) is for the code of the app (connectors ADR 0159). It names what the person chose here, and is no proof that they may change it. */
export function aboutApp({ name, site, repo }: Pick<Project, 'name' | 'site' | 'repo'>) {
  return {
    type: 'chat:context',
    context: [`The person works on their own app "${name}".`, site && `Its website: https://${site}.`, repo && `Its code: https://github.com/${repo}.`].filter(Boolean).join(' '),
    suggestions: [...(site ? [say('What should I improve on my website?')] : []), ...(repo ? [say('Explain what my repository does')] : []), say('What should I build next?')],
    ...(repo ? { repo } : {}),
  };
}

const FROM = { name: 'Flisk Chat', picture: 'chat' };

function One({ one: p }: { one: Project }) {
  const about = useMemo(() => aboutApp(p), [p]);
  return (
    <Page title="Chat" trail={trailOf(p)} from={FROM} isFilled actions={<Button label="Open Flisk Chat" href="https://chat.flisk.si/" target="_blank" rel="noopener" />}>
      <Window title="Flisk Chat" src="https://chat.flisk.si/embed" tell={about} />
    </Page>
  );
}

export default appScreen('Chat', One);
