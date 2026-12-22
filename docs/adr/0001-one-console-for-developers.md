# 0001. One platform over the separate Flisk services

Status: Accepted (2026-12-22). The picture of wires in it became a list: ADR 0008

## In short

`platform.flisk.si` is one place to connect a website or an app to everything Flisk has: deploy, AI, analytics, checks, agents. The services stay separate. The platform holds no copy of them.

## Context

Flisk has about 40 products, each with its own site. Each does one job and works alone. That is good for the products and bad for a newcomer: nobody can see which ones fit their website, or which are already connected.

Large clouds solve this with a console. Theirs starts from a list of services. Ours starts from what the person has: **a website, and maybe a repository**.

## Decision

1. **The website is the centre.** You add a site. The platform shows each service as a wire to it: connected, ready to connect, or not open yet.
2. **Developers first.** This platform has deploys, API keys, code samples and an SDK. A second platform for businesses (ads, listings, customers) comes later, with its own ADR.
3. **It shows only what is true.** A wire is "connected" only when the platform saw it: the analytics tag in the page, the workflow file in the repository. A service that is invite only or not open to outside apps says so.
4. **No service moves in here.** Each service keeps its own site, data and API. If the platform is down, every service still works.
5. The list of products and their icons is synced from `flisk-sh/flisk.si`, and the comparison with other clouds from `flisk-sh/learn`. Neither is edited here.

## Considered options

- **Join all products into one app.** Rejected: one failure would stop everything, and each product would lose the ability to work alone.
- **A page of links.** flisk.si is that already. It cannot say what is connected to *your* site.
- **Build on an older private set of packages with the same name.** Rejected: it has other users. It was renamed on 2026-12-22, and this repository, first called `flisk-sh/console`, became `flisk-sh/platform`.

## Consequences

Good: a newcomer sees the whole set in terms of their own site. A new service joins with one entry in `web/src/services.js`.

Bad: some actions still open the service's own page until [0004](0004-links-now-signed-calls-later.md) is complete.
