// Why a deploy failed (docs/adr/0018). The lines on the left are written by flisk-sh/ship: src/app-kinds.js, src/deploy.js, src/pod.js.
import { expect, test } from 'bun:test';
import { whyFailed } from '../src/deploy-reason.ts';
import { translator } from '../src/translate.ts';
import { words } from '../src/uk-words.ts';

const uk = translator(words);
test.each([
  ["clone failed: fatal: could not read Username for 'https://github.com'", 'from GitHub'],
  ['nothing to run: ship starts a repo with a package.json start script, or builds one with a build script and an index.html, and this repo has neither', 'nothing to start'],
  ['the API in api has no package.json with a start script: Ship runs JavaScript and TypeScript APIs only, for now', 'has no start script'],
  ['the website in web has no build script and index.html: Ship runs a website together with its API only when Vite builds it, for now', 'needs a build script'],
  ['build made no dist, build or out folder with an index.html', 'result was not found'],
  ['build failed: npm error `npm ci` can only install packages when your package.json and package-lock.json are in sync.', 'does not match package.json'],
  ['build failed: sh: 1: vite: not found', 'not installed'],
  ["build failed: Error: Cannot find module './App.jsx'", 'did not find a file'],
  ['build failed: FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory', 'more memory'],
  ['build failed: exit 1', 'ended with an error'],
  ['jekyll build failed: Liquid Exception', 'ended with an error'],
  ['build did not finish in time', 'took too long'],
  ['build failed to start: fleet answered 524', 'a step of Ship'],
  ['start failed: error: the api uses port 3000, which the website needs; give it another port in api/service.json and vite.config.ts', 'same port'],
  ['start failed: error: the api did not answer on port 4000/ in time', 'did not answer in time'],
  ['start failed: Error: APP_PASSWORD is missing', 'did not start'],
  ['health check timed out after 40 tries', 'PORT variable'],
  ['start pod failed: fleet answered 402', 'did not start a computer'],
  ['this provider cannot give a public link', 'Choose another provider'],
  ['share failed: no url', 'a step of Ship'],
  ['writing app secrets failed: exit 1', 'a step of Ship'],
])('%s', (line, says) => {
  const why = whyFailed(line);
  expect(why).toContain(says);
  expect(uk(why ?? '')).toMatch(/\p{Script=Cyrillic}/u);
});

test('an error that is not known gets no explanation', () => {
  for (const line of [undefined, null, '', 'Sevalla returned no public domain', 'something new']) expect(whyFailed(line)).toBeUndefined();
});
