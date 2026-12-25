# 0018. Say why a deploy failed, in plain words

Status: Accepted (2026-12-25, by the owner, as item 2 of the list in flisk-sh/learn ADR 0029).

## In short

- When a deploy fails, the platform says what that usually means and what to do next, in the language of the page.
- Ship's own line stands below it, unchanged and in English.
- An error that we do not know gets no explanation.

## Context

Ship gives the first error line of its log. For a build that is the output of npm or Vite, such as `build failed: sh: 1: vite: not found`. A person who deploys for the first time cannot use that, and a person who reads in Ukrainian meets the only English sentence on the screen at the worst moment.

## Decision

1. **One pure function**, `src/deploy-reason.ts`, goes from Ship's line to a sentence. It knows the names that Ship gives its steps (`clone failed`, `build failed`, `health check timed out`) and the five most usual reasons inside a failed build.
2. **English is the source** and `src/uk-words.ts` has the Ukrainian, as for every text ([0016](0016-the-platform-speaks-ukrainian-when-you-choose-it.md)). Readers of English get the explanation too.
3. **Ship's line stays** on the two places with a banner, so that a person can search for it or give it to an AI. In a list there is room for one sentence, so there the explanation stands alone.
4. **No guess.** An unknown line is shown as it is. A sentence that is often but not always true says "check".

## Considered options

- **Ship explains it itself.** Then its own page would have it too. Ship speaks one language and does not know the reader's. If the list grows, move it there and send a code with the line.
- **Ask a model.** It reads any error, but it can be wrong with confidence, takes seconds and uses the free budget that everybody shares.

## Consequences

If Ship renames a step, its explanation is gone and its line stays. `test/deploy-reason.test.ts` has the lines as Ship writes them today.
