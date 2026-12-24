# 0015. A project page leads through the setup, one step at a time

Status: Accepted (2026-12-24, by the owner). Builds on [0006](0006-deploy-from-the-console.md), [0010](0010-edit-and-share-projects.md), [0011](0011-practice-session.md), [0012](0012-a-project-is-deployed-where-it-fits.md) and [0014](0014-the-platform-starts-from-the-developers-app.md): the first page and `/start` bring a person to a project, and this page takes over there.

## In short

- One path: the first page, `/start`, a repository, a project, and then the steps on its page.
- A project page starts with **Set up your project**: repository, online, address, visits.
- One step is the current one, and it has the one main button of the page.
- A step is done when the platform saw it, never because somebody pressed "done".
- Analytics is open to everyone, so "Invite only" is gone. Its step has the tag to copy and **Check again**.
- The other services stay below, quieter: what is worth fixing first, then what is connected, the rest folded.

## Before and after

| | Before | After |
| --- | --- | --- |
| No projects yet | **Start a project** and **Add what I have** (0014) | The same two, and a quiet link to the course |
| Add a project | One box | One box, what happens next, and the way to `/start` for a person with no code yet |
| Project page | 15 services of equal weight, "0 of 15 connected" | Four steps, "1 of 4 done", one main button |
| Which place fits | Said in the next window | Said above the button, with the reason: a Vite app has to be built first, so Ship fits |
| Ship needs a provider | A red line and a link | What a provider is, three steps in Ship, and the way back |
| The app is online | Nothing asks for its address | **Use this address** |
| Address of the app | `https://https://…`, a broken link | It opens |
| Analytics | "Invite only for now" | **Connect**, the tag, **Check again** |
| The app is asleep | "Down", in red, and "no tag in the page" | "Asleep or stopped"; the setup stays done |
| **Check again** | Could show an answer up to 5 minutes old | Reads the page now |

## Context

We used the platform as a stranger on 2026-12-24. Every line looked as important as the next, and after a deploy nothing said what to do. The owner's words: it is not usable. On the same day 0014 gave the platform a first page for developers and `/start`, which end where a project begins. A course (flisk-sh/learn, `node-react`) also sends people here to create a project and connect each service themselves.

## Decision

1. **Four steps, worked out by one pure function** (`src/setup.ts`) from what is known: the project, Ship's answer, the live check. While an answer is on its way, no later step is offered.
2. **Online** means on Ship (asleep counts), on Pages, or a website that answers from anywhere. A website that is online needs no repository.
3. **The address is saved with one press.** Not by itself: it may be the person's own domain that they want, and a record does not change without them. An app with a short name (`<name>.flisk.sh`) is offered by its long address: Analytics refuses the short ones, so for a short name that is saved by hand the last step is not needed.
4. **The Analytics step** opens `analytics.flisk.si/new?domain=…` with the domain filled in and gives the tag for the `<head>` of the page. It is done when the tag is in the HTML for this domain or a name above it. A tag for another domain, or one that is commented out, does not count. Whether the website was added in Analytics too, only Analytics knows; the last screen links to its page there.
5. **A look at one project:** `POST /api/projects/<id>/look` reads its page and repository now, for the owner only, 20 a minute. The 5-minute cache of `/api/check` stays for everyone else.
6. **The platform remembers one thing more:** when it last saw the tag (`tag`). An app on Ship sleeps after 30 minutes and cannot be read then. Without this the setup would be undone every half hour. A page that is read without the tag clears it, and so does a new address. It is in the person's download and in PRIVACY.md. Ship and Analytics do not get it.
7. **A check never wakes an app.** Waking costs the owner's free hours and Ship allows 8 a day. The page says to open the app first.
8. **What the dialog says depends on what Ship runs.** An app with a server sleeps after 30 minutes and can have secrets. An app that is only built, such as a Vite app, is kept by Ship as finished files: it does not sleep, Ship cannot stop it but can delete it, and a secret in it would be public. Ship says which one it is (`static`); before the first deploy the files of the repository do.
9. **Secrets and providers stay in Ship.** Its page has no address for one app's secrets, so the dialog says where to press. The five actions of ADR 0006 do not change. A return to the tab asks Ship again (after 10 seconds, or a minute when the app is up), so a deploy started there shows here. A new version over one that is online does not take the setup back: the step says what Ship is doing, or why it failed.
10. **In practice** a step is "practised", never done. There is no address to save, no look at a real page, and the end says that nothing was put online. A page that still shows practice after it was left in another tab says so with each deploy and stop, and the Worker then refuses: nothing real starts.
11. **The README score is not a step.** It stays in the list below.
12. **A step that is not needed is not counted.** "2 of 3 done" for a website without a repository.
13. **A website that refuses the check** (403, for example) stops at the second step. Analytics is then in the list below, with the same **Connect**.

## Considered options

- **A checklist the person ticks.** Simple, and wrong as soon as something breaks. ADR 0001 says we show only what is true.
- **A separate wizard before the project exists.** A person who leaves in the middle would lose it. A step on the page is still there tomorrow.
- **Add the website in Analytics from here,** with a signed call. One press less, but a new right for the platform, and the owner wants people to configure each service themselves. It can come later with a row in connectors ADR 0132.

## Consequences

Good: a new person always sees one next thing to do, and the same page serves someone who has everything.

Bad: a tag that a script or a tag manager adds later is not seen, as in ADR 0003. The page says so. A pushed change that Ship deploys by itself shows here after a return to the tab or **Check again**.

The check knows a sleeping app by the words in Ship's answer ("This site is not online"). If Ship changes them, a sleeping app reads as "could not be read" again.
