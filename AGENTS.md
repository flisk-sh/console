# Portal template

Every screen is made of Astryx components. HTML elements, `className`, `style` and other UI libraries are lint errors, and `eslint-disable` does nothing.

- Find a component: `bunx astryx search "<what you need>"`. Read it before you use it: `bunx astryx component <Name>`.
- Start a screen from the Astryx page that answers the same question: `bunx astryx template`. Replace any HTML in it.
- Use `kit/Page.tsx` for every screen and `kit/states.tsx` for loading, empty and failed.
- One primary button on a screen. A count in the menu means "this needs you".
- `kit/` has one source, flisk-sh/portal-template. In a portal, do not edit it. In the template, run `bun run kit stamp` after a change.
- Before you say it is done: `bun run check`, then look at the screen at 390 and 1280 px, in light and dark.
