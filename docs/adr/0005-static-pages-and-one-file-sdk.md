# 0005. Static pages, and an SDK that is one file

Status: Accepted (2026-12-22)

## In short

The pages are static files, so visits are free. The SDK is one file you can read in a minute.

## Context

All Flisk Workers share 100,000 free requests a day. Requests for static files are not counted. The console has to work inside that.

## Decision

1. **Pages, styles and the SDK are static assets.** The Worker runs for the API and sign-in, and since [0007](0007-the-name-is-flisk-console.md) once for each page load.
2. **The interface is React with [Astryx](https://astryx.atmeta.com)**, the same components as chat.flisk.si, so the two feel like one product.
3. **The SDK is `https://console.flisk.si/sdk.js`**: one ES module with no dependencies. It is a thin layer over public APIs that already exist (AI, pods, checks, events). You can leave it out and call the APIs yourself.
4. **Keys stay on the server.** The SDK refuses to send a secret key from a web page.
5. It is not on npm yet. A package is a promise to keep versions working, and we make it when people use the file. A breaking change gets a new file name (`/sdk-2.js`).

## Consequences

Good: no visit to the console can use up the daily limit. Nothing to install.

Bad: a page needs JavaScript to show more than its title and summary. `/llms.txt` carries the same facts for agents.
