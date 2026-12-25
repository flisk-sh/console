# 0017. One menu: the screens move in, the services stay

Status: Accepted (2026-12-25, by the owner, who saw it as a clickable mock). Built step by step, see "Order of work". The project page and the look of the screens: [0019](0019-the-project-page-says-how-the-app-is-now.md). Builds on [0001](0001-one-console-for-developers.md), [0010](0010-edit-and-share-projects.md) and [0014](0014-the-platform-starts-from-the-developers-app.md), and on the calls that [connectors ADR 0132](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0132-platform-acts-for-a-person.md) already allows.

## In short

- Platform gets one menu for the app you chose: Overview, Chat, Deploy, AI and keys, Visitors, Checks, Computers. Pressing one changes the screen, not the website. The screens are in the menu for everyone: with no app chosen, or signed out, pressing one asks which app.
- The services do not move. Ship, Inference, Analytics and Fleet keep their own server, data and site. Platform shows a screen and asks the service.
- Chat is a whole app, so it opens in a window inside Platform. Its `/embed` page exists already, for Grow.
- The header that every Flisk site shares stays as it was, and Platform shows it too, above its own menu.

## Context

The owner, 2026-12-25: the shared menu is heavy and hard to manage, because it only throws you from one website to another.

What we found that day:

- The menu of [bar.js](https://github.com/flisk-sh/flisk.si/blob/main/assets/bar.js) has 41 links in 12 groups. Each opens another website, with another menu, and forgets which app you were working on. Ship is not in it.
- Platform's own Services page also opens every product in a new tab.
- Deploy on a project page is the exception: it works without leaving (0006). That is the pattern to repeat.

## Decision

1. **The chosen app is in the address.** `/p/<id>/deploy`, `/p/<id>/ai`, `/p/<id>/visits` and so on. A link opens the right screen, and two tabs can show two apps. Changing the app keeps the screen.
2. **Each product has one of three ways to appear:**

   | Way | For | Which |
   | --- | --- | --- |
   | Screen | work on your app that is a list, a number or a button | Deploy, AI and keys, Visitors, Checks, Computers |
   | Window | a whole app of its own | Chat |
   | Link | everything that is not about your app | Learn, Search, Studio and the rest, under "Other Flisk sites" |

3. **A screen uses a signed call** for one person and one action (connectors ADR 0129). The browser never gets a token. The actions are the ones in the table of 0132 and no others.
4. **The window has its own rules.** Chat lets exactly `https://platform.flisk.si` frame `/embed`, and Platform's policy lets it frame exactly `https://chat.flisk.si`. Platform sends Chat no token and stays impossible to frame. GitHub refuses to be shown in a frame, so signing in to Chat happens in the full page and comes back.
5. **One list.** The screens of an app are one list in `src/app-screens.ts`. `/deploy`, `/keys` and the like open a screen without naming the app, so another site can link to it.
6. **The shared bar stays as it is** (changed 2026-12-25, after the owner missed it: [flisk.si ADR 0005](https://github.com/flisk-sh/flisk.si/blob/main/docs/adr/0005-the-full-bar-comes-back.md)). Every Flisk site shows it, Platform included. For half a day it was a short list of six jobs, and Platform had none.
7. **One failure stays one failure.** If a service does not answer, its screen says so and links to the service's site. The other screens work. If Platform is down, every service still works on its own site.

This keeps rule 4 of 0001. Only the screens come together.

## Considered options

Scored 1 to 10 for impact, confidence and ease. The scores are our judgement, not a measurement.

| Option | I | C | E | Score | Why |
| --- | --- | --- | --- | --- | --- |
| **A. Screens in Platform, services stay, Chat in a window (chosen)** | 9 | 8 | 5 | 360 | One place, one look, and each service can still fail alone |
| B. Only a shorter menu | 4 | 9 | 9 | 324 | Quick, but it still throws you to another website. It is step 1 of A |
| C. Every service in a window | 6 | 4 | 7 | 168 | Two menus and two scrollbars on one page, a separate sign-in in each, and no knowledge of the chosen app |
| D. Every site under `platform.flisk.si/…` through a proxy | 6 | 3 | 3 | 54 | All sites would share one origin, so a hole in one opens all of them |
| E. One big app | 8 | 3 | 1 | 24 | Already rejected in 0001 |

## Order of work

Each step is its own pull request and useful alone.

1. The menu, the addresses, and the two screens whose calls exist: Deploy and Checks.
2. Chat in a window.
3. AI and keys. Inference does not accept calls from Platform yet.
4. Visitors. Analytics accepts such calls from Connectors and Business, not from Platform yet.
5. Computers. Fleet does not accept Platform yet: list and stop only.

Steps 3 to 5 each add Platform to the service's caller list, with a key from flisk-sh/secrets.

## Consequences

Good: you choose the app once and stay in one place. A new service is one line in the catalog, and a screen only when it earns one.

Bad:

- Platform becomes a better target. Whoever takes it over can do every action in the table of 0132 as any person, until its keys are removed. Today that is true for Ship only.
- A screen can lag behind its service. It shows the everyday part and links to the rest.
- Two menus on one page: the shared header leads to other sites, the menu on the left stays with your app.

## To check before step 2

- That Chat's session cookie works inside the window in Safari, Firefox and Chrome. It is `SameSite=Lax` and both sites are under `flisk.si`, so it should. This has not been tried.
