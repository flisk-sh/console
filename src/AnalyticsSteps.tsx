// Connect Flisk Analytics: add the domain there, put the tag in the page, put the page online, and look (docs/adr/0015).
// The platform cannot do the first two for the person, so it opens the right place and gives the exact line.
import { useEffect, useState, type ReactNode } from 'react';
import { Banner, type BannerProps } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { useAnnounce } from '@astryxdesign/core/hooks';
import { analyticsDomain } from '../worker/hosts.js';
import { analyticsNew } from './api.ts';
import { analyticsTag } from './samples.ts';
import type { Tag } from './setup.ts';

export interface AnalyticsProps {
  site: string; tag: Tag; tagFor?: string | null;
  /** On Ship: how a new version goes online, and that the app sleeps. */
  isOnShip?: boolean;
  /** On Ship as finished files, which do not sleep. */
  isAlwaysOn?: boolean;
  /** The step of a new version that Ship is putting online now. */
  deploying?: string;
  /** Why the last new version did not go online. The one before it is what people see. */
  failed?: string;
  /** Looks at the page now. Gives '' or why it could not. */
  onLook: () => Promise<string>;
  onDeploy?: () => void;
}

const Part = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <VStack gap={2}>
    <VStack gap={0.5}><Text weight="medium">{title}</Text><Text color="secondary">{text}</Text></VStack>
    {children}
  </VStack>
);

export function AnalyticsSteps({ site, tag, tagFor, isOnShip, isAlwaysOn, deploying, failed, onLook, onDeploy }: AnalyticsProps) {
  // Which button is the main one, and nothing else: only the page itself turns the step green.
  const [isOpened, setIsOpened] = useState(false);
  // How the last press of "Check again" ended: null before the first one, '' when the page was read, or why it could not be.
  const [looked, setLooked] = useState<string | null>(null);
  const [presses, setPresses] = useState(0);
  const domain = analyticsDomain(site);
  const openSite = <Button size="sm" label="Open the website" href={`https://${site}`} target="_blank" rel="noopener" />;
  const seen: Pick<BannerProps, 'status' | 'title' | 'description' | 'endContent'> | null = looked ? { status: 'error', title: looked }
    : tag === 'asleep' ? { status: 'info', title: 'Your app is asleep, so its page could not be read', description: 'Open it and wait until you see it. Waking takes a few minutes. Then press Check again.', endContent: openSite }
      : tag === 'unread' ? { status: 'warning', title: 'The page could not be read', description: 'Open the website to see if it answers. Then press Check again.', endContent: openSite }
        : tag === 'missing' && looked === '' ? { status: 'info', title: 'The page was read just now, and the tag is not in it yet', description: 'Is the change pushed, and is the new version online? A tag that a script adds later is not seen: it has to be in the HTML.' } : null;
  const announce = useAnnounce();
  const title = seen?.title;
  useEffect(() => { if (presses && typeof title === 'string') announce(title); }, [presses, title, announce]);
  return (
    <VStack gap={5}>
      {tag === 'other' && <Banner status="warning" title={tagFor ? `The tag in your page is for ${tagFor}` : 'The tag in your page has no domain'} description={`Its visits are not counted. Change data-domain to ${domain}.`} />}
      <Part title="Add the website in Flisk Analytics" text={`The form opens with ${domain} in it. Press Add website there, then come back. It is free for 3 websites and 1,000 page views a day.`}>
        <HStack><Button variant={isOpened ? 'secondary' : 'primary'} label="Connect" href={analyticsNew(domain)} target="_blank" rel="noopener" onClick={() => setIsOpened(true)} /></HStack>
      </Part>
      <Part title="Put this tag in your page" text="Inside <head>. In a React app made with Vite that is index.html, and not a component. In Next.js it is app/layout.tsx, with a <head> above <body>.">
        <CodeBlock width="100%" isWrapped title="In the <head>" language="html" code={analyticsTag(domain)} />
      </Part>
      <Part title="Put the new version online" text={isOnShip ? `Commit and push. ${isAlwaysOn ? 'Ship' : 'While the app is awake, Ship'} deploys a push by itself within a few minutes. You can also deploy it yourself.` : 'Commit the change and publish the website as you always do.'}>
        {deploying ? <HStack gap={3} vAlign="center"><Spinner size="sm" aria-label="Ship is working" /><Text>{`Ship is putting the new version online: ${deploying}`}</Text></HStack> : (
          <>
            {failed && <Banner status="error" title="The last deploy failed" description={`${failed} The version before it is still online.`} />}
            {isOnShip && onDeploy && <HStack><Button label="Deploy again" onClick={onDeploy} /></HStack>}
          </>
        )}
      </Part>
      <Part title="Look at the page" text="Flisk Platform opens your page and looks for the tag.">
        <HStack><Button variant={isOpened ? 'primary' : 'secondary'} label="Check again" clickAction={async () => { setLooked(await onLook()); setPresses((n) => n + 1); }} /></HStack>
        {seen && <Banner {...seen} />}
      </Part>
    </VStack>
  );
}

export function AnalyticsDialog({ isOpen, setIsOpen, ...props }: AnalyticsProps & { isOpen: boolean; setIsOpen: (o: boolean) => void }) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={setIsOpen} width={600} purpose="info">
      <Layout header={<DialogHeader title="Connect Flisk Analytics" onOpenChange={setIsOpen} />} content={(
        <LayoutContent>
          {props.tag === 'on' ? <Banner status="success" title="The tag is in your page" description="Open Flisk Analytics to see the visits." /> : <AnalyticsSteps {...props} />}
        </LayoutContent>
      )} />
    </Dialog>
  );
}
