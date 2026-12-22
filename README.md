# Flisk Platform

**Connect your website to everything.** Type a website or a GitHub repository at [platform.flisk.si](https://platform.flisk.si) and see what is connected: deploy, AI, analytics and checks. One platform for every Flisk service, free, for developers.

You can check a site without signing in. Sign in with GitHub to save it as a project.

With two GitHub accounts, use **Switch account** in the menu at the bottom left. Each account has its own projects, and Deploy runs as the account you are in.

## What it does

| Part | What you get |
| --- | --- |
| **Connections** | One wire from your site to each service: connected, to do, ready, or not open yet |
| **Live check** | Is the site up and how fast, can AI answers cite it, do shared links look right, is the README good, does GEL guard the repository |
| **Code for this project** | Samples filled in with your own site and repository |
| **SDK** | [`sdk.js`](web/public/sdk.js): one file, no dependencies, for AI, agent computers, checks and events |
| **Compare clouds** | Each Flisk product next to the closest idea in AWS, Google Cloud and Vercel |

## What it does not do yet

- It deploys with Ship, but it does not make API keys for you. For those it opens the service. [ADR 0006](docs/adr/0006-deploy-from-the-console.md) says what it may do in your name.
- Analytics is invite only, and Traces takes reports from Flisk's own apps only. The platform says so.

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
bun run dev    # http://localhost:8787, with a stand-in for sign-in
bun run test
```

| Folder | What is in it |
| --- | --- |
| `src/` | The Cloudflare Worker: sign-in, projects, live checks |
| `web/` | The pages: React with [Astryx](https://astryx.atmeta.com) |
| `web/src/services.js` | The list of wires. To add a service, add an entry here |
| `docs/adr/` | Why it is built this way |

The product list, the icons and the comparison belong to other repositories. Do not edit `web/src/data` or `web/public/icons`; run `bun run sync`.

A merge to `main` deploys the site.

## License

[MIT](LICENSE)
