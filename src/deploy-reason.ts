// Why a deploy failed, in plain words and with the next step (docs/adr/0018). Ship gives the first error line of its log, which is often the
// output of npm or Vite. The names before "failed" are Ship's own (flisk-sh/ship src/app-kinds.js, src/deploy.js, src/pod.js). An error that is
// not known here gets no explanation: Ship's line is then all we say.
const WHY: [RegExp, string][] = [
  [/^clone failed/, 'Ship could not get the code from GitHub. Check that the repository is public and its name is right.'],
  [/^nothing to run/, 'Ship found nothing to start. It needs a start script in package.json, or a build script and an index.html.'],
  [/^the API in .+ has no package\.json with a start script/, 'The API has no start script. Add one to its package.json.'],
  [/^the website in .+ has no build script and index\.html/, 'Ship runs a website together with its API only when Vite builds it. The website needs a build script and an index.html.'],
  [/^build made no dist/, 'The build ended without an error, but its result was not found. Ship looks for an index.html in dist, build or out.'],
  [/^build failed: [\s\S]*(?:can only install packages when|package-lock\.json.*(?:sync|not match))/i, 'package-lock.json does not match package.json. Run npm install, commit both files and deploy again.'],
  [/^build failed: [\s\S]*(?:heap out of memory|\bKilled\b)/, 'The build needed more memory than the computer has.'],
  [/^build failed: [\s\S]*(?:Cannot find module|ERR_MODULE_NOT_FOUND|Could not resolve|Failed to resolve import|Module not found)/, 'The build did not find a file or a package. Check that it is in the repository or in package.json, and that the capital letters in its name match.'],
  [/^build failed: [\s\S]*(?:: not found|command not found)/, 'The build uses a program that is not installed. Add it to package.json, commit and deploy again.'],
  [/^(?:jekyll build|build|upload|start) failed to start/, 'The app was not the problem: a step of Ship or of your provider failed. Try again.'],
  [/^(?:jekyll )?build failed/, 'The build ended with an error. Run the same build on your computer: the error usually shows there too.'],
  [/the api uses port \d+, which the website needs/, 'The API and the website use the same port. Give the API another one in its service.json and in vite.config.ts.'],
  [/^health check timed out|the api did not answer on port/, 'The app started, but did not answer in time. It has to listen on the port from the PORT variable.'],
  [/^(?:start|flisk up) failed/, 'The app was built, but it did not start. Run npm start on your computer, and check that its secrets are saved in Ship.'],
  [/did not finish in time/, 'It took too long, so Ship stopped waiting. Try again. If it happens again, the log says where it stopped.'],
  [/^start pod failed/, 'Your provider did not start a computer. Try again. If it happens again, check your account and its limits at the provider.'],
  [/^this provider cannot give a public link/, 'This provider cannot give your app a public address. Choose another provider in Ship.'],
  [/^(?:writing app secrets|share|upload|serve) failed/, 'The app was not the problem: a step of Ship or of your provider failed. Try again.'],
];

/** The explanation in English, a key of src/uk-words.ts. undefined for an error that we do not know. */
export const whyFailed = (reason?: string | null) => WHY.find(([is]) => is.test(reason ?? ''))?.[1];
