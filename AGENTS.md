# Portal template

Every screen is made of Astryx components. HTML elements, `className`, `style` and other UI libraries are lint errors, and `eslint-disable` does nothing.

- Find a component: `bunx astryx search "<what you need>"`. Read it before you use it: `bunx astryx component <Name>`.
- Start a screen from the Astryx page that answers the same question: `bunx astryx template`. Replace any HTML in it.
- Use `kit/Page.tsx` for every screen and `kit/states.tsx` for loading, empty and failed.
- One primary button on a screen. A count in the menu means "this needs you".
- `kit/` has one source, flisk-sh/portal-template. In a portal, do not edit it. In the template, run `bun run kit stamp` after a change.
- Before you say it is done: `bun run check`, then look at the screen at 390 and 1280 px, in light and dark.

<!-- gel:principles:start -->
## Flisk principles

These hold for every Flisk repository. This repository's own documents win where they differ.

- Before you change what a person sees, or decide what to build: [product principles](https://github.com/flisk-sh/.github/blob/main/docs/PRODUCT.md) and [design principles](https://github.com/flisk-sh/.github/blob/main/docs/DESIGN.md).
- Before you add or judge a security measure: the [threat model](https://github.com/flisk-sh/.github/blob/main/docs/SECURITY.md). It says what we accept, too.
- Before you open a pull request: run `/code-review` on the change and check the result in the running product ([why](https://github.com/flisk-sh/.github/blob/main/docs/adr/0009-claude-reviews-and-the-merge-job-approves.md)).

GEL writes this block. Change it [in flisk-sh/gel](https://github.com/flisk-sh/gel/blob/main/lib/batch/principles.mjs).
<!-- gel:principles:end -->
