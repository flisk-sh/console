# 0013. A project can have a design system: files in its repository

Status: Accepted (2026-12-24, by the owner). Needs nothing from [0012](0012-a-project-is-deployed-where-it-fits.md), and is easier to share with it.

## In short

If a project's repository has `docs/design/`, the platform shows its colours and typefaces, and gives one line to paste into an agent so that what it builds looks right.

## Context

People build with several agents: Chat, Flisk Code, Claude Code. Each one guesses the look again. Flisk had the same problem with itself: old icons and three different greens, copied from one product to the next. It now keeps its design system as files in flisk-themes (ADR 0004 there), which any person or agent can read.

## Decision

1. **The place is `docs/design/` in the repository:** `README.md` with the rules, and `tokens.json` with the values. `components/` and `icons/` are optional.
2. **The format of `tokens.json` is the one in flisk-themes,** until the standard [design tokens format](https://www.designtokens.org/) can be read by our tools. Then we move to that and do not keep our own.
3. **The platform only reads it.** The project page gets a Design tab with the colours, the typefaces and a link to the files. Icons are not shown: listing a folder needs GitHub's API, which has an hourly limit that all visitors would share. It stores no copy.
4. **One line for agents:** "Follow the design system in docs/design/README.md". The person can copy it.
5. **No file, no nagging.** The project page says nothing, and "Start a design system" in its menu opens a small first file on GitHub.

## Considered options

- **Keep the design system in the platform's database.** Then only the platform has it. An agent in the repository, a contributor and a review could not see it.
- **A new product for design systems.** Too much for a folder with two files.
- **The standard token format from the start.** Better in the long run. Today the Claude design system page cannot read it, and that is where people look at and comment on it.

## Consequences

Good: a contributor sees the look in the repository, and every agent reads the same rules.

Bad: nothing forces an agent to follow them. A check that finds colours outside the tokens could be a GEL guard later.

## Decided by the owner

Build it, together with 0012 (2026-12-24).
