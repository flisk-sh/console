# 0003. Live checks read only public pages

Status: Accepted (2026-12-22)

## In short

You type a website and see its state in a few seconds, with no sign-in. The platform reads only what any visitor can read.

## Decision

1. `GET /api/check?site=…&repo=…` answers with one JSON line per finished check, so a slow check never holds up a fast one.

   | Check | Where it comes from |
   | --- | --- |
   | Is it up, how fast, where is it hosted | one request to the site |
   | Is Flisk Analytics installed | the tag in the page's HTML |
   | Can AI answers cite it | Citable |
   | Does a shared link look right | Link Preview |
   | Is the README good, does GEL guard the repository | README Score, one public file on GitHub |

2. **It cannot be used to reach private places.** Only public host names on the normal `https` port. No IP addresses, ports, user names or local names. Every redirect is checked by the same rule. Each answer has a time limit, and at most 512 KB of a page is read.
3. **It is polite.** A result is kept for 5 minutes, so a refresh does not reach the site again. One visitor can start 20 checks a minute.
4. **"Unknown" is an answer.** When a check fails, the platform says it could not check. It never shows a guess or an old number as new.
5. Flisk's own services are called through Worker service bindings: faster, and not counted against the shared daily request limit.

## Consequences

Good: the first useful screen comes before any sign-in.

Bad: a page that adds its analytics tag with a script or a tag manager is reported as "not found in the page", because the platform does not run the page's JavaScript. The message says that.
