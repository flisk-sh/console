# 0002. Sign in with login.flisk.si, keep projects in a Durable Object

Status: Accepted (2026-12-22)

## In short

People sign in at `login.flisk.si`, as on every Flisk site. Their list of projects is stored in one small database per person.

## Decision

1. **Sign-in** follows [connectors ADR 0126](https://github.com/flisk-sh/connectors/tree/main/docs/adr): `login.flisk.si/start` sends the person back to `/auth/done` with a signed token that lives 60 seconds. The Worker checks the signature, the audience and the expiry with login's public key, then sets its own signed `__Host-` cookie. The platform never sees a password or a GitHub token.
2. **A state cookie** ties the return to the browser that started it, so nobody can sign another person in to a wrong account.
3. **Projects** are a name, a site address and an optional repository. Each person has one Durable Object with SQLite, found by their GitHub **id**. A login name can change owner; an id cannot.
4. **Writes** need the session cookie and a request from our own origin. A person can keep 50 projects.
5. `SESSION_SECRET` is made by the deploy when it is missing. No person handles it.

## Considered options

- **D1.** The account is at its limit of databases on the free plan.
- **KV.** Two quick writes can lose one of them. A list that people edit needs one place that orders the writes.
- **Only in the browser.** It works without sign-in, but the list is gone on the next computer. The live check needs no sign-in, so people can try the platform before they have a reason to sign in.

## Consequences

Good: one person's data is in one place, so "delete my data" removes one object.

Bad: there is no list of all projects across people. We do not need one.
