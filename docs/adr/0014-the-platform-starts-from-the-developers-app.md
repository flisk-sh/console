# 0014. The platform starts from the developer's app, also when there is none yet

Status: Accepted (2026-12-24, by the owner). Changes point 1 of [0001](0001-one-console-for-developers.md): the centre is the developer's app, not a website that already exists.

## In short

Flisk Platform is for a developer who wants their app online. You start with React or bring your own repository, deploy it, and then add AI and checks. The list of Flisk services comes after that, not first.

## Context

The owner opened the platform as a React developer and could not tell who it is for or what to do first (2026-12-24). What was there:

- The first page asked for a website or a repository. Someone with neither had no next step.
- Under it were 15 rows of Flisk services. They said what Flisk has, not what the visitor needs.
- Nothing in the menu said start, template or React.
- For a new Vite app the platform recommended Pages, where it stays blank (corrected in [#50](https://github.com/flisk-sh/platform/pull/50)).
- Flisk CLI can create a React app with an API in one command. The platform did not mention it.

## Decision

1. **One person: a developer with an app, or with an idea for one.** People who only want a page or an answer go to flisk.si. People who sell something go to Flisk Business (.github ADR 0003).
2. **The first page has three parts, in this order:** start something new, bring what you have, what you can add. The third lists only what a new project can use today.
3. **`/start` goes from an empty folder to a public address** in four steps: make it, put it on GitHub, put it online, add what it needs.
4. **Three ways to start:** React (Vite), Next.js, and React with an API (Flisk CLI). We use the tools developers already know and do not wrap them.
5. **It says what does not work, or is not proven.** When this was written, Ship could not deploy the project that Flisk CLI creates. Since [ship ADR 0036](https://github.com/flisk-sh/ship/blob/main/docs/adr/0036-a-website-and-its-api-on-one-address.md) it can. That has not run on a live computer yet, so the page says that it is new. Remove the note after the first real deploy.
6. **Each command is run before it is written in `src/starts.ts`**, and none asks a question, because people paste the whole block.

## Options

| Option | Good | Bad |
| --- | --- | --- |
| **A. Start from the developer's app (chosen)** | A first step for everybody who writes code | Owners of a finished site see their box second |
| B. Stay with a website that exists | Nothing to change | Business already does this for sellers, and a new project has no way in |
| C. Two equal doors on the first page | Serves both | Two messages, and the first one has to explain itself again |

For the way to start:

| Option | Good | Bad |
| --- | --- | --- |
| **Known commands (chosen)** | Always current, nothing for us to maintain | Needs a terminal |
| Our own React template on GitHub | One press, no terminal | A repository to keep current. Next step, see below |
| Our existing example repositories | They exist | They are Flisk CLI projects with several services. Ship would start one API and not the website |

## Order of work

1. The right place for a Vite app (#50).
2. This page: the first screen and `/start`.
3. Ship deploys what Flisk CLI creates (ship ADR 0036, 2026-12-24). A first real deploy is still missing.
4. Finished examples on GitHub that a person can fork, so nobody needs a terminal: Next.js, React and an API, Vue, Angular, AdonisJS (2026-12-24).
5. A few live examples in React, each with its code.

## Consequences

Good: a newcomer has a first step, and the services appear when they are useful.

Bad: the commands belong to other projects and can change. The first deploy still asks for a provider account, which is one more sign-up.
