# 0008. Flisk Platform is made from the portal template

Status: Accepted (2026-12-22)

## In short

Flisk Platform now has the same frame, menu, search and sign-in as every other Flisk portal. They come from [flisk-sh/portal-template](https://github.com/flisk-sh/portal-template). The screens are made of Astryx components only, and the lint refuses HTML.

## Context

Flisk Business comes next, and the two should not look like products of two companies. The first version of the Platform had its own frame, 67 lines of CSS and a picture of wires drawn by hand. Building the second portal would have meant copying all of that.

## Decision

1. `kit/` comes from the template and is never edited here. `bun run kit update` takes a new version, and a weekly check fails when this copy is behind.
2. The folders follow the template: `src/` has the screens, `worker/` has the Worker, `portal.config.tsx` has the menu.
3. **The picture of wires is now a list**, in three groups: Run, Watch and Check. Each line has the service, what the check saw, a status and a button. Astryx has no part for the picture, and on a phone it was hidden anyway.
4. Projects are lines in a list and not cards, so ten of them fit on one screen. Adding one has its own page and the main button in the menu.
5. The code changes, the behaviour does not: the same API, the same cookie, the same stored projects. Nobody is signed out.

This changes parts of ADR 0001 (the picture) and ADR 0005 (the folders). The rest of both stays.

## Considered options

- **Keep the picture and allow SVG in one file.** It was the most special thing on the page. It also said less than the list next to it, and one exception to "no HTML" soon becomes ten.
- **Change only the colors and the menu.** Fast, but the two portals would be one only on the outside, and each fix would be made twice.

## Consequences

Good: a better menu or a security fix in sign-in is made once. Phones, dark mode and keyboards work because Astryx did them.

Bad: the first page is plainer than before. A person's choice of light or dark is forgotten once, because the name it is stored under changed.
