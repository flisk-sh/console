# 0016. The platform speaks Ukrainian when you choose it

Status: Accepted (2026-12-25, by the owner). Goes with Learn's ADRs 0023, 0024 and 0025, which do the same for its site, its course and its certificate.

## In short

- **Language** is a part of the menu with one link: **Українська** in English, **English** in Ukrainian.
- The first visit follows the browser. After that the person's own choice wins.
- The addresses stay the same. `?lang=uk` or `?lang=en` in a link opens the platform in that language.
- The code stays in English. One file, `src/uk-words.ts`, has the Ukrainian for each text, and a test fails when a text has none.
- An English reader does not download any of it.

## Context

The course on Learn sends people here to press buttons. The owner asked for the platform, Learn, the course and the certificate in Ukrainian, as a choice. A lesson in Ukrainian that says "press **Деплой**" is no help if the button is in English.

The texts are in about 40 files: the screens, the pure functions behind them, the Worker's answers, the product list that comes from flisk-sh/tools, and `kit/`, which every Flisk portal shares and nobody edits here.

## Decision

1. **The words are put over the English after React wrote it.** `src/uk.ts` watches the page and replaces each text it knows before the browser paints. React compares with what it wrote itself, so it does not notice, and a changed text is translated again.
2. **`src/translate.ts` finds the words** and is pure. It knows a whole text, a text with a part that changes (`{}` for words, `{n}` for a number with the right Ukrainian ending), and a line made of several sentences. A text it does not know stays in English. It never guesses.
3. **Astryx brings its own Ukrainian** for its close buttons, hints and menus. `src/Ukrainian.tsx` turns it on.
4. **What people wrote is not translated:** names of projects, addresses, code, commands, anything typed. A product keeps its name, also one that is a normal word, such as Pages or Search. Those are marked with `data-translate="no"`.
5. **The choice is kept in the browser** as `platform_lang` (PRIVACY.md). It is not in the account and not sent to anyone.
6. **The tone is "ти"**, short, and says nothing that depends on whether the reader is a he or a she. Button names are the same words as in the Ukrainian course. A test checks the first; the course has to be read when a button changes its name.
7. **`test/uk.test.ts` reads the source** with the TypeScript parser and collects each text that a person can see. A new text without Ukrainian fails the checks, with its file.

## What stays in English

- The reason that Ship gives when a build fails. It comes from the build itself. Above it stands an explanation in the language of the page ([0018](0018-say-why-a-deploy-failed.md)).
- Code, commands, and names of products and companies.
- The page for a reader without JavaScript, `llms.txt`, the preview of a shared link and the Flisk bar at the top, which other repositories own.
- The product pages that open from here. Learn is the one that has Ukrainian too, and the link goes to it.

## Considered options

- **A function around each text, `t('…')`, with a library.** The usual way. It would change every screen, most tests and `kit/`, which is shared with portals that have one language, and each new screen would have to remember it. If the platform gets a third language, look at this again.
- **A second address, `/uk/…`, as Learn has.** Learn is made of pages that search engines read, so each language needs its own. Here most screens are behind a sign-in, and a second set of addresses would go through the sign-in, Ship's way back and every link.
- **Leave it to the translator in the browser.** It is free, but it translates code, names and project names, and its button names would not be those in the course.

## Consequences

Good: the screens stay simple to read, and `kit/` stays the same as in the other portals. They can get this later from flisk-sh/portal-template.

Bad: who changes an English text has to change its key in `src/uk-words.ts` too. The test says which one. A sentence that is put together from pieces in a new way has to be written once more in the test, as a person reads it.
