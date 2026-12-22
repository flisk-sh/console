# 0006. Deploy from the platform, with a signed call to Ship

Status: Accepted (2026-12-22). This is step 2 of [0004](0004-links-now-signed-calls-later.md), for Ship only.

## In short

On a saved project, Deploy now deploys. You stay on the platform, see each step, and get the address at the end. You can also stop the app or deploy it again.

## Context

The owner accepted [connectors ADR 0132](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0132-platform-acts-for-a-person.md) on 2026-12-22: the platform may act for a person, in a fixed list of actions, starting with Ship.

## Decision

1. **One token for one call.** The Worker signs a JWT for this person and one action, good for 60 seconds. Ship checks it and decides what the person owns. The browser never sees a token.
2. **Five actions:** list, add, deploy, stop, read a deploy. The list is in flisk-sh/ship, not here. The platform cannot delete an app or read its settings.
3. **It asks once.** A dialog says that the app will be public, where it runs and that this can cost money. Nothing deploys without that press.
4. **Deploy and stop need a sign-in from the last 24 hours.** Looking does not. A GitHub name can change owner, and an old session must not act for the new one.
5. **The browser names a repository, not a Ship project.** The Worker finds the project itself.
6. **The link stays as the way out.** Signed out, or when Ship cannot be asked, Deploy opens Ship as before.
7. **While a deploy runs, the page asks every 4 seconds,** only for that deploy and only while it is in view. Calls to Ship use a service binding, which adds no Worker request on the free plan.

The key is made and replaced by flisk-sh/secrets. `src/service-jwt.js` is a copy from flisk-sh/connectors; a weekly check fails when it differs.

## Consequences

Good: one place and one press for the most used step.

Bad: whoever takes over this Worker can deploy and stop apps as any person until its key is removed. That is why the list is short.

Not in here: settings, short names and provider keys stay on ship.flisk.si. The dialog links there.
