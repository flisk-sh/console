# Flisk Platform

**Put your app online, then connect what it needs.** For developers. Start with React at [platform.flisk.si/start](https://platform.flisk.si/start), or bring a repository or a website you already have. Deploy it, then add analytics, AI and checks.

You can check a site without signing in. Sign in with GitHub to save it as a project.

With two GitHub accounts, use **Switch account** in the menu at the bottom left. Each account has its own projects, and Deploy runs as the account you are in.

No app yet? [Start a project](https://platform.flisk.si/start) shows how to make one and put it on GitHub. Then you add the repository as a project, and its page takes you through the rest: put it online, save its address, count its visits. To learn it lesson by lesson, take the free [Node.js and React course](https://learn.flisk.si/courses/node-react).

## What it does

| Part | What you get |
| --- | --- |
| **Start** | Commands for React, Next.js, and React with an API, from an empty folder to a public address ([ADR 0014](docs/adr/0014-the-platform-starts-from-the-developers-app.md)) |
| **Setup** | Four steps from a repository to a live website with visits. A step is done when Ship, GitHub or the page says so, never because you pressed "done" ([ADR 0015](docs/adr/0015-a-project-sets-itself-up-step-by-step.md)) |
| **Connections** | One line for each service: connected, to do, ready, or not open yet |
| **Deploy** | An app that is built first or has a server goes to Ship, and files that are ready go to Pages. The platform says which fits ([ADR 0012](docs/adr/0012-a-project-is-deployed-where-it-fits.md)) |
| **Design** | The colours and typefaces in the repository's `docs/design/`, and one line that makes an agent follow them ([ADR 0013](docs/adr/0013-a-project-can-have-a-design-system.md)) |
| **Live check** | Is the site up and how fast, can AI answers cite it, do shared links look right, is the README good, does GEL guard the repository |
| **Code for this project** | Samples filled in with your own site and repository |
| **SDK** | [`sdk.js`](public/sdk.js): one file, no dependencies, for AI, agent computers, checks and events |
| **Ukrainian** | The whole console in Ukrainian or English. Choose under **Language** in the menu ([ADR 0016](docs/adr/0016-the-platform-speaks-ukrainian-when-you-choose-it.md)) |
| **One menu** | Choose an app on top of the menu. Its Overview, Chat, Deploy, AI and keys, Visitors, Checks and Computers open right here, and changing the app keeps the screen ([ADR 0017](docs/adr/0017-one-menu-the-screens-move-in-the-services-stay.md)) |
| **Compare clouds** | Each Flisk product next to the closest idea in AWS, Google Cloud and Vercel |

## What it does not do yet

- It deploys with Ship, but it does not make API keys for you. For those it opens the service. [ADR 0006](docs/adr/0006-deploy-from-the-console.md) says what it may do in your name.
- Analytics is open to everyone who signs in: 3 websites and 1,000 page views a day for each person. You add the website there yourself; the platform gives you the tag and sees when it is in your page.
- Secrets and providers live in Ship. The platform says where to press there.
- Traces takes reports from Flisk's own apps only. The platform says so.

## Use the SDK

```sh
curl -O https://platform.flisk.si/sdk.js
```

```js
import { createFlisk } from './sdk.js';

const flisk = createFlisk({ inferenceKey: process.env.FLISK_API_KEY }); // a key from inference.flisk.si
console.log(await flisk.ai.ask('Name three uses for a paperclip'));
```

## Work on it

You need [Bun](https://bun.sh).

```sh
bun install
bun run dev    # with a stand-in for sign-in, for Ship and for the apps it puts online
bun run check  # lint, types, tests and build
```

| Folder | What is in it |
| --- | --- |
| `portal.config.tsx` | The menu, the screens and the links |
| `src/` | The screens, made of [Astryx](https://astryx.atmeta.com) only. The lint refuses HTML |
| `src/starts.ts` | The ways to start a project. Run a command before you write it here |
| `src/app-screens.ts` | The screens of a chosen app. To add one, add a line here |
| `kit/things.ts`, `kit/ThingScreen.tsx` | The menu about one chosen app, its addresses and the page to choose one. The same in every Flisk portal |
| `src/services.ts` | The list of services. To add one, add an entry here |
| `src/setup.ts` | Which step of the setup is done and which one is next, as one pure function |
| `src/deploy-reason.ts` | What a failed deploy means, from the line that Ship gives ([ADR 0018](docs/adr/0018-say-why-a-deploy-failed.md)) |
| `src/uk-words.ts` | The Ukrainian for each text. A test names the texts that have none |
| `worker/` | The Cloudflare Worker: projects, live checks, calls to Ship |
| `kit/` | The frame, the menu, search and sign-in, the same in every Flisk portal. Never edit it here |
| `docs/adr/` | Why it is built this way |

The product list, the icons and the comparison belong to other repositories. Do not edit `src/data` or `public/icons`; run `bun run sync`.

`kit/` belongs to [flisk-sh/portal-template](https://github.com/flisk-sh/portal-template). Change it there, then run `bun run kit update` here.

A merge to `main` deploys the site.

## License

[MIT](LICENSE)
