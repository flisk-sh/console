// The places a project can be deployed to (docs/adr/0012). To add one, add an entry here, its part in DeployDialog.tsx and its line in
// services.ts. `fits` in the live check (worker/repo-files.js) says which one to recommend.
import type { PlaceId, Result } from './api.ts';

export interface Place { id: PlaceId; name: string; about: string }
export const PLACES: Place[] = [
  { id: 'ship', name: 'Ship', about: 'An app that is built first, such as React, or has a server. It uses a computer in your own provider account, which can cost money. A server sleeps after 30 minutes.' },
  { id: 'pages', name: 'Pages', about: 'Files that are ready as they are, such as docs, a report or a design system. Free and always on.' },
];
/** The line above the Deploy button of the setup: which place fits, and why. What it costs is in the dialog, where the person decides. */
export function whereItGoes(place?: Result): string {
  if (place?.needsBuild) return 'It has to be built first, so Ship fits: it builds your app and gives it an address.';
  if (place?.fits === 'ship') return `${place.why ?? 'It has a server'}, so Ship fits: it runs your app and gives it an address.`;
  if (place?.fits === 'pages') return `${place.why ?? 'It has no server'}, so Pages fits: free and always on.`;
  return 'Ship is for an app that is built first or has a server. Pages is for files that are ready as they are. You choose in the next window.';
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const FOLDER = /^(\.|[A-Za-z0-9_][\w.-]*(\/[A-Za-z0-9_][\w.-]*)*)$/;
export const slugOf = (repo: string) => {
  const slug = (repo.split('/')[1] ?? '').toLowerCase().split(/[^a-z0-9]/).filter(Boolean).join('-').slice(0, 63);
  return (slug.endsWith('-') ? slug.slice(0, -1) : slug) || 'page'; // the cut can end on a dash, and there is never more than one
};
export const pageAddress = (repo: string, slug: string) => `https://pages.flisk.si/@${(repo.split('/')[0] ?? '').toLowerCase()}/${slug}/`;
export const slugProblem = (slug: string) => (SLUG.test(slug) ? '' : 'Use small letters, numbers and dashes.');
export const folderProblem = (folder: string) => (FOLDER.test(folder) ? '' : 'Write a folder of the repository, such as docs, or a dot for all of it.');

/** The workflow that publishes a folder on every change. GitHub proves which repository it is, so there is no key. */
export const pagesWorkflow = (folder: string, slug: string) => `# Publishes this repository's page on Flisk Pages, on every change of the default branch.
# Made on platform.flisk.si. No key is needed: GitHub tells Pages which repository this is.
name: Flisk Pages
on:
  push:
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: flisk-pages-${"$"}{{ github.ref }}
jobs:
  page:
    if: github.ref_name == github.event.repository.default_branch
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      # If your page has to be built first, build it here and copy the result instead.
      - name: Take the files a page can have
        working-directory: "${folder}"
        run: |
          mkdir "$GITHUB_WORKSPACE/.flisk-page"
          git ls-files -z -- '*.html' '*.md' '*.css' '*.js' '*.mjs' '*.json' '*.csv' '*.txt' '*.xml' '*.svg' '*.png' '*.jpg' '*.jpeg' '*.gif' '*.webp' '*.ico' '*.woff' '*.woff2' '*.mp4' '*.webm' '*.pdf' ':(exclude,glob).*/**' ':(exclude,glob)**/.*/**' ':(exclude,glob)**/.*' \\
            | tar --null -T - -cf - | tar -xf - -C "$GITHUB_WORKSPACE/.flisk-page"
      - uses: flisk-sh/pages@c1fd27b9ab0c82f42e70dfe1e1b8ad811933b127 # v1.2.4
        with:
          path: .flisk-page
          command: publish
          slug: ${slug}
`;

const newFile = (repo: string, branch: string, filename: string, value: string) => `https://github.com/${repo}/new/${branch}?${new URLSearchParams({ filename, value })}`;
/** GitHub's "new file" page with the workflow in it. The person reads it there and commits it. */
export const newPageUrl = (repo: string, place?: Result, folder = place?.folder ?? '.', slug = slugOf(repo)) =>
  newFile(repo, place?.branch ?? 'main', '.github/workflows/flisk-pages.yml', pagesWorkflow(folder, slug));
export const takeDownUrl = (url: string) => `https://github.com/flisk-sh/pages/issues/new?${new URLSearchParams({ title: `Remove ${url.replace('https://pages.flisk.si/', '').replace(/\/$/, '')}` })}`;

const STARTER = {
  name: 'My project', version: 1,
  color: { themes: [{ id: 'light', name: 'Light' }, { id: 'dark', name: 'Dark' }], tokens: [
    { name: 'page', value: { light: '#ffffff', dark: '#111113' }, usage: 'Page background.' },
    { name: 'ink', value: { light: '#1b1b1f', dark: '#ecedee' }, usage: 'Text.' },
    { name: 'accent', value: { light: '#137a52', dark: '#6ee7a0' }, usage: 'Links and the main button.' },
  ] },
  type: { families: { sans: 'system-ui, sans-serif' } },
};
/** A first design system for a repository without one (docs/adr/0013). */
export const newDesignUrl = (repo: string, branch = 'main') => newFile(repo, branch, 'docs/design/tokens.json', `${JSON.stringify(STARTER, null, 2)}\n`);
