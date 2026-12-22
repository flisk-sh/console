# 0009. The platform answers download and delete for account.flisk.si

Status: Accepted (2026-12-22)

## In short

A person can download or delete what Flisk keeps about them on one page of account.flisk.si. The platform answers account's two calls for its part: the person's projects.

## Context

flisk-sh/connectors ADR 0136 (accepted) gives each service `GET` and `DELETE /person-data`. The platform already keeps projects under the GitHub number, and could already delete them, but only for the signed-in person.

## Decision

1. The rules of the calls are in `worker/person-data.js`, a copy of the shared file in flisk-sh/gel. `worker/person.js` has only what is special here.
2. Only `account` may call, with a signed token for one person and one action. A session cookie does not open these paths, and account's key opens nothing else.
3. `GET /fs1/check` lets flisk-sh/secrets test account's new key before account gets it.
4. A second Durable Object, one for the whole site, remembers used tokens and counts the people deleted in the last hour. More than 20 are refused. It empties itself an hour after the last deletion.

## Considered options

- **Count in each person's own object.** It cannot see the others, so it cannot stop a mistake that deletes everybody.
- **Cloudflare's rate limit.** It counts per place and for at most a minute, and the limit is per hour.

## Consequences

Good: no session or page is needed, so account can show one result for all services.

Bad: the counter is one object for everybody. If it fails, nobody can delete from account. The button on this site still works.
