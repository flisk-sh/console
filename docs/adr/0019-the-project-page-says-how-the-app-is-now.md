# 0019. The project page says how the app is now

Status: Accepted (2026-12-25, by the owner, as part of the approved mock of [0017](0017-one-menu-the-screens-move-in-the-services-stay.md)). Changes the lists below the setup of [0015](0015-a-project-sets-itself-up-step-by-step.md), and what [0006](0006-deploy-from-the-console.md) shows of a deploy.

## In short

- Below the setup, a project page has **Your app now**: Deploy, Visitors, AI and keys, Checks and Computers, each with its picture and one fact. Pressing a line opens its screen in Platform.
- Each screen names the service that does its work, with its picture.
- The log of a deploy opens on the Deploy screen. Nobody has to go to Ship to read why a deploy failed.
- The look follows the mock that the owner approved, made of Astryx components.

## Context

0017 was built as a menu and screens. On 2026-12-25 we put every screen next to the approved mock, signed out and in, on a computer and a phone. The menu was right, and three things had been left out: the overview with one fact for each screen, the name of the service on a screen, and the log inside Platform. The project page still listed services, and most of its buttons opened another website, which was the complaint that started 0017.

## Decision

1. **Five lines, worked out by one pure function** (`readGlance` in `src/Glance.tsx`) from what the services said. While one is asked, its line waits. If one does not answer, only its line says "Did not load".
2. **A thing is said once.** What a line speaks for leaves the lists below. What needs fixing stays there, because it says what to do.
3. **"Online" is about the address, not about Ship.** A website that answers from another place is online too.
4. **The setup stays on top** (0015). A person who is not done sees the next step first.
5. **The log is asked for by a press,** with the action that Platform has already, `deployment_read`. It is the end of the log, as Ship shows it to the same person. It is not stored, and it does not come with the calls that follow a running deploy.
6. **The last deploys are on the Deploy screen too:** when, if a push or a visit started it, which commit, why one failed, and its log on a press. Ship gives them with a new action, `deployment_list` ([ship ADR 0043](https://github.com/flisk-sh/ship/blob/main/docs/adr/0043-the-platform-may-list-the-last-deploys.md)). If they do not load, the rest of the screen works.
7. **In practice** the three lines about real data say "Not in practice", and nothing is asked.

## Considered options

- **Put the overview in place of the setup.** Closer to the mock, which had no unfinished project. A new person would lose the one next step.
- **One call that collects all five.** Fewer requests. The slowest service would hold back the other lines, and one failure would be harder to keep apart.

## Consequences

Good: one look says if the app is well, and each line leads to a screen in the same place.

Bad: opening a project page makes three more calls. PRIVACY.md says so. Secrets, providers and settings are still only in Ship.
