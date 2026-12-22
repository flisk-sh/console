# 0007. The missing services, and how we stop missing them

Status: Proposed (2026-12-22). Builds on [0001](0001-one-console-for-developers.md) and [0003](0003-live-checks.md).

## In short

- A project page shows 10 services. Flisk has more that can say something true about *your* site or repository.
- **Four join now:** email, pinned actions, supported versions and stars.
- **Five join later.** Each needs one thing first.
- The rest are tools for a person, not for a project. They stay on the Services page only.
- A test makes every Flisk product either a wire or a line that says why not. So a new product cannot be forgotten again.

### Before

![Before: a project page checks a site and a repository with 10 services; email, pinned actions, supported versions and stars exist but nobody finds them from here](0007-before.svg)

### After

![After: four more checks answer on the project page, five wait for one missing piece each, and a test compares the list with the catalog](0007-after.svg)

## Context

Checked on 2026-12-22 by calling each service.

The platform started with the services that were easy to connect. Nothing compared that list with everything Flisk makes. Some products are missing even from the catalog of `flisk-sh/flisk.si`, where our Services page comes from: Email Domain Score, Pin Check, Still Supported, Real Package, Link Preview, Ship, Connectors and Badges.

## Decision

### Now: a public answer for one project exists

| Wire | Service | Asked about | Shows |
| --- | --- | --- | --- |
| Email | mail-score | the site's domain | score, and what to fix so mail does not go to spam |
| Pinned actions | pin-check | the repository | how many GitHub Actions can change under you |
| Supported versions | eol-check | the repository | runtimes past their end of life |
| Stars | ranker | the repository | its stars on Ranker, or a link to add it |

They follow 0003: public data only, no sign-in, and "unknown" when a check fails. The first three are called over service bindings, like Citable.

A site on a shared address, such as `name.vercel.app`, has no email of its own. The Email wire then says so and shows no score.

### Later: one thing is missing first

| Service | Missing |
| --- | --- |
| Real Package | it needs the names in `package.json`, so the platform must read that file first |
| Cilytics (health of CI) | an address on its server that answers for one repository |
| Live Preview | a check for its workflow file, like the one for GEL |
| Pages | a way to know which page belongs to which project |
| Grow | an address that says if a plan exists. Making one costs money, so a check must never do it. Until then: a link |

Helpdock joins the list when its site is running again.

### Not a wire

Code, Chat, Browser, Studio, Run My Agents, Brain, Search, Maps, Translate, Library, Videos, Games, Learn, Host, Websites, Voto, Founder, Jobs and Bot. A person uses them. They have no answer about one site or repository. Badges are about a contributor. Secrets has no running site yet.

### So that none is forgotten

1. Missing products are added in `flisk-sh/flisk.si`, which owns the catalog. They arrive here by the sync that exists.
2. `web/src/data/not-wires.json` holds a name and one reason for each product that is not a wire. A test fails when a hosted product in the catalog is in neither list.

## Options

| Option | Pros | Cons |
| --- | --- | --- |
| **A. Wire what can answer, and a reason for the rest (proposed)** | Every wire says something true. Nothing is forgotten | Someone writes one line for each new product |
| **B. Show all products on every project** | Nothing to decide | About 40 rows, most of them only links. The useful ones drown |
| **C. Let each service register itself** | No change here for a new service | A new interface in each service, for about one new wire a month |
| **D. Leave it** | No work | People do not learn that we can check their email or their actions |

## Consequences

Good: four more useful answers, with no sign-in and no new trust between services.

Bad:

- One check asks 9 places and not 5. Cloudflare allows 50 for one request on the free plan. The bindings do not count against the shared 100,000 requests a day.
- A project page has 14 wires. They stay in the groups Run, Watch and Check, and what needs fixing comes first in its group.
- If a service is slow, its row says "Checking" for longer. The others do not wait.

## Order of work

1. Pin Check and Still Supported stop answering with each other's results ([pin-check#29](https://github.com/flisk-sh/pin-check/pull/29), [eol-check#28](https://github.com/flisk-sh/eol-check/pull/28)). Found while writing this.
2. The missing products in the catalog.
3. The four wires, and the test.
4. The later ones, each when its missing piece is there.
