# 0010. A project can be edited, has links, and Ship and Analytics may read it

Status: Accepted (2026-12-24). Builds lane A of flisk-sh/connectors ADR 0151, which the owner accepted on 2026-12-24 with its recommendations: Ship first, then Analytics. Uses the token of connectors ADR 0129 and the caller lists of 0132 and 0136.

## In short

- A project keeps its id when it is edited. Adding the missing website or repository edits the project and does not make a second one.
- A project can have up to 8 links (X, LinkedIn, YouTube, Instagram, Mastodon, other).
- A website is unique in one person's list, and so is a repository.
- Ship and Analytics may ask for a person's list (`project_list`) and add one the person pressed "Save to my projects" for (`project_add`). They cannot edit or delete.

## Decision

1. **Edit.** `PATCH /api/projects/<id>` changes the name, website, repository and links that are sent. `''` clears a website or a repository, but one of the two must stay. The id and the created time never change. Only the person's own page can edit or delete.
2. **No duplicates.** A site and a repo are each unique inside one list, ignoring case. `POST` of a site or a repo the person already has returns that project; if it has the site and the new request brings the repository (or the reverse), the project gets it. Another repository for the same website is refused, with the name of the project to open. Old lists that already hold two projects with one site are kept as they are: only a field that is being changed is checked.
3. **Links.** Up to 8 of `{kind, url}`. `kind` is `x`, `linkedin`, `youtube`, `instagram`, `mastodon` or `other`. A url is a public https page: no port, no password, no private name, no fragment. The same page twice is kept once.
4. **The table grows by two columns**, `links` (JSON, default `[]`) and `updated`. They are added on the first use of an old list, so nothing is copied and every id stays.
5. **Signed calls.** `GET` and `POST /service/projects`, with a 60-second token (0129) for one person and one action. The caller list is `worker/service-callers.js`: `ship` and `analytics`, actions `project_list` and `project_add`, reason `person`. The person is found by the GitHub id in `sub_id`; a token without it is refused (0136). A browser page, a caller not on the list, another action and any other path get a plain 401. Each answer says nothing about why.
6. **What a service sees.** `id`, `name`, `site`, `repo`, `links`, nothing else. `project_add` takes a `site` or a `repo` and nothing more: the name is made here, and a project the person already has is returned unchanged (`added: false`). A repeated token adds nothing new, so the token is not remembered.
7. **Keys.** The public keys are Worker secrets `FS1_PUB_SHIP_<time>` and `FS1_PUB_ANALYTICS_<time>`, set by flisk-sh/secrets. Without one the caller is refused. `GET /fs1/check` tests a new key of `account`, `ship` or `analytics` before the caller gets it.

## Considered options

- **Let a service edit.** Rejected by 0151: a bad service must not be able to damage the list.
- **Remember each token of `project_add`.** One more request for each add. The call is safe to repeat, so it is not needed.
- **A unique index in the table.** Old lists may already hold a duplicate, and an index would refuse to be made. The rule is kept in the object, which serves one request at a time.

## Consequences

Good: the same project is typed once. Ship and Analytics can offer it, and work as before when the platform or a key is missing.

Bad: a new, small door into the platform. It lists and adds one person's website and repository, nothing secret. Removing a public key cuts a caller off at once.
