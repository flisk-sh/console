# 0012. A project is deployed where it fits: Pages for files, Ship for an app with a server

Status: Accepted (2026-12-24, by the owner). Builds on [0006](0006-deploy-from-the-console.md), [0010](0010-edit-and-share-projects.md) and connectors [ADR 0151](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0151-one-project-a-practice-account-and-switching.md).

## In short

You make a project, press Deploy, and choose where it goes. The platform recommends one place. Pages needs no new permission and no key.

![Deploy asks where. Ship is called as today; for Pages the person adds a workflow file to the repository](0012-after.svg)

## Context

Deploy means Ship today, for every project. Ship starts a computer, which costs money, stops after 30 minutes and wakes on a visit. A design system, a documentation page or a report has no server. For those, Flisk Pages is free and always on, but the platform does not mention it. The Flisk design system was the first case: it went to Pages by hand (flisk-themes ADR 0004).

What Pages already does: a job in GitHub Actions publishes a folder to `pages.flisk.si/@<owner>/<name>/`. GitHub's own token says which repository it is.

## Decision

1. **Deploy asks where.** Two places, each with one line on what it is for, what it costs and that the result is public.
2. **One is recommended, with the reason.** A start script, a Dockerfile or a Flisk project means Ship. So does a root `index.html` that loads source files and a build script, such as a Vite app: Pages would publish its source, a blank page (added 2026-12-24). Any other `index.html` or `index.md` and none of those means Pages. When it is not clear, nothing is recommended.
3. **Pages works through a file in the repository.** The platform opens GitHub's "new file" page with the workflow filled in. The person commits it. From then on each merge publishes.
4. **The platform holds no right to publish.** It reads the workflow file and the public address to see if the page is online, as it does for a website. It stores neither.
5. **A project can be in both places:** an app on Ship and its docs on Pages.
6. **A place is one module** with the same parts: does it fit, start, state, address, and how to take it down. Ship did this for its own targets (ship ADR 0007). A third place is then one more module.

## Limits to say in the dialog

- Pages takes at most 300 files and 10 MB, and nothing private.
- Pages does not host a page made mainly to sell something. A shop's website goes to Ship, or stays where it is.

## Considered options

- **A signed call to Pages, as for Ship.** One press instead of a commit. But the platform could then publish public pages in anyone's name, and for a repository of an organisation Pages could not tell whether this person may do that. The workflow file answers both. It can be added later with a row in connectors ADR 0132.
- **Let Ship serve static files.** One place less to choose. Ship would become a second Pages.
- **Choose for the person.** Wrong too often: many repositories have both a server and a folder of docs.

## Order of work

All three came in the pull request of this page:

1. The Pages line on the project page: online or not, and the prefilled workflow.
2. The "where" step in the Deploy dialog, with the recommendation.
3. The two places in one list (`src/places.ts`).

## Consequences

Good: a static project is free and always on, and nothing new has to be trusted.

Bad: the first Pages deploy needs a commit, so it takes a minute, not one press. For a private repository the platform cannot see whether the page is there.

## Decided by the owner

A commit for the first Pages deploy is fine. The platform gets no new right (2026-12-24).
