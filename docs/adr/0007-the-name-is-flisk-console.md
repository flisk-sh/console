# 0007. The name is Flisk Console, at console.flisk.si

Status: Accepted (2026-12-22). Changes the name and address in [0001](0001-one-console-for-developers.md), and one line of [0005](0005-static-pages-and-one-file-sdk.md).

## In short

Flisk Platform is now **Flisk Console**, at `console.flisk.si`. The old address, `platform.flisk.si`, sends you to the same page.

## Context

The site is an admin panel: you see your services and act on them. We looked at 16 companies. 9 call that a console, among them AWS, Google Cloud, Hetzner and Anthropic. Only OpenAI calls it a platform. The site was one day old, so changing now is cheap.

## Decision

1. The name people see is Flisk Console, and every link uses `console.flisk.si`.
2. `platform.flisk.si` redirects (308) to the same path. It still serves `/sdk.js` itself, because a page may load the SDK from there.
3. **Pages now go through the Worker**, because a static file would be served before the redirect. That is one Worker request for each page load, not for each click. Scripts, icons and the SDK stay free. This changes point 1 of 0005.
4. The word platform is not used anywhere else, also not in cookies or in the name this site signs its calls with (`console`). One exception: the Worker is still called `flisk-platform`, because its saved projects belong to that name. Nobody sees it.

## Consequences

People sign in once more, because a cookie belongs to one address. Saved projects are kept: they are stored under the GitHub number.
