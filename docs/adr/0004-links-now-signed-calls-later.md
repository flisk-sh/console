# 0004. One-click actions: links now, signed calls later

Status: Accepted (2026-12-22). Step 2 is done for Ship: [0006](0006-deploy-from-the-console.md).

## In short

A button on the platform first opens the right page of the service, already filled in. Later the platform can do the step itself, in the person's name. That second part waits for a security decision in `flisk-sh/connectors`.

## Context

"Deploy" on the platform should deploy. For that, Ship must trust the platform when it says "this is Ana". A service that trusts another service in this way is a security boundary, and one mistake lets one person act as another. In Flisk such changes get an ADR in `flisk-sh/connectors`, and the owner accepts it before any code.

## Decision

1. **Now: links that carry the context.** Deploy opens `ship.flisk.si/?repo=owner/name`. The analytics tag is shown with the site's own address in it. API samples are ready to copy. The person is already signed in there, because every service uses the same login.
2. **Later: signed calls.** The platform will send a 60-second signed token for one action by one person (connectors ADR 0129). Which actions, for which services, is **connectors ADR 0132**.
3. **The platform never holds a person's API key or cloud password**, in either step.
4. An action that costs money, deletes something or changes what is public always asks the person first.

## Consequences

Good: everything useful can go live today with no new trust between services.

Bad: until 0132 is accepted, deploying takes two clicks, and the platform cannot list your running apps or your visitors.
