// The code a developer copies, filled in with their own site and repository. test/web.test.js checks that every SDK call here exists.
import { analyticsDomain } from '../worker/hosts.js';
import { analyticsNew, type Target } from './api.ts';
import { LANG } from './language.ts';

/** The course for a person who has nothing to add yet (flisk-sh/learn, course id node-react). */
export const COURSE_URL = `https://learn.flisk.si${LANG === 'uk' ? '/uk' : ''}/courses/node-react`;

export interface Sample { id: string; name: string; text: string; link?: { label: string; href: string }; code: { title: string; language: string; code: string }[] }

/** The line that Flisk Analytics gives on its install page (flisk-sh/analytics, snippets() in src/ui.js). */
export const analyticsTag = (domain: string) => `<script defer data-domain="${domain}" src="https://analytics.flisk.si/a.js"></script>`;

export function samples({ site, repo }: Target): Sample[] {
  const domain = site ? analyticsDomain(site) : 'example.com';
  const url = `https://${site || 'example.com'}`;
  const r = repo || 'owner/repo';
  return [
    {
      id: 'ai', name: 'AI', text: 'A free model behind an OpenAI-style API. The daily limit is shared by everyone, so handle a 429.', link: { label: 'Get a key', href: 'https://inference.flisk.si/' },
      code: [
        { title: 'Download the SDK next to your code', language: 'bash', code: 'curl -O https://platform.flisk.si/sdk.js' },
        { title: 'server.js', language: 'javascript', code: `import { createFlisk } from './sdk.js';\n\nconst flisk = createFlisk({ inferenceKey: process.env.FLISK_API_KEY });\nconsole.log(await flisk.ai.ask('Name three uses for a paperclip'));` },
        { title: 'The same without the SDK', language: 'bash', code: `curl https://inference.flisk.si/v1/chat/completions \\\n  -H "Authorization: Bearer $FLISK_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"model": "flisk-wolf-chat", "messages": [{"role": "user", "content": "Hello"}]}'` },
      ],
    },
    {
      id: 'checks', name: 'Checks', text: 'Score your site and your README, for example after each deploy. No key.',
      code: [
        { title: 'check.js', language: 'javascript', code: `import { createFlisk } from './sdk.js';\n\nconst flisk = createFlisk();\nconst ai = await flisk.check.citable('${url}');\nconst links = await flisk.check.linkPreview('${url}');\nconst readme = await flisk.check.readme('${r}');\nconsole.log({ ai: ai.score, links: links.score, readme: readme.score });` },
        { title: 'Everything at once, one JSON line for each check', language: 'bash', code: `curl "https://platform.flisk.si/api/check?${site || !repo ? `site=${site || 'example.com'}` : ''}${!site && repo ? '' : '&'}repo=${r}"` },
      ],
    },
    {
      id: 'pods', name: 'Agent computers', text: 'A Linux machine for an agent, on a provider account you own. It can cost money there, so always stop it.', link: { label: 'Get a key', href: 'https://fleet.flisk.si/developers' },
      code: [{ title: 'pod.js', language: 'javascript', code: `import { createFlisk } from './sdk.js';\n\nconst flisk = createFlisk({ fleetKey: process.env.FLEET_API_KEY });\nconst pod = await flisk.pods.start({ cpu: 1, ram: 1 });\ntry {\n  console.log(await flisk.pods.run(pod.id, 'uname -a'));\n} finally {\n  await flisk.pods.stop(pod.id);\n}` }],
    },
    {
      id: 'analytics', name: 'Analytics', text: 'Visits without cookies. Free for 3 websites and 1,000 page views a day. Add the website there first.', link: { label: 'Add the website', href: site ? analyticsNew(domain) : 'https://analytics.flisk.si/' },
      code: [
        { title: 'In the <head> of your page', language: 'html', code: analyticsTag(domain) },
        { title: 'Count an event', language: 'html', code: `<script type="module">\n  import { createFlisk } from 'https://platform.flisk.si/sdk.js';\n  document.querySelector('#buy').addEventListener('click', () => createFlisk().track('buy'));\n</script>` },
      ],
    },
    {
      id: 'agents', name: 'For your AI agent', text: 'Let Claude Code check your site and README by itself. Read only, no key.',
      code: [{ title: 'Terminal', language: 'bash', code: 'claude mcp add --transport http citable https://citable.flisk.si/mcp\nclaude mcp add --transport http readme-score https://readme.flisk.si/mcp' }],
    },
  ];
}
