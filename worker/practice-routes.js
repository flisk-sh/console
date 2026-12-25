// Which of this Worker's signed-in routes a practice session may use (docs/adr/0011, flisk-sh/connectors ADR 0151).
// One table, and the answer for a route that is not in it is "no". A route added to index.ts without a row here is refused in
// practice, and test/practice.test.js fails until someone decides.
//   same     the same handler, on the practice session's own data
//   own      the practice session's own routes
//   ship     Ship's own practice target: Ship shows the steps of a deploy and starts nothing (flisk-sh/ship ADR 0035)
//   refused  touches a person's real data, or another service, or costs something: never in practice
export const ROUTES = [
  ['GET', '/api/projects', 'same'],
  ['POST', '/api/projects', 'same'],
  ['PATCH', '/api/projects/:id', 'same'],
  ['DELETE', '/api/projects/:id', 'same'],
  // Reads a real page and remembers what a real project has.
  ['POST', '/api/projects/:id/look', 'refused'],
  ['GET', '/api/practice', 'own'],
  ['POST', '/api/practice', 'own'],
  ['POST', '/api/practice/reset', 'own'],
  ['DELETE', '/api/practice', 'own'],
  // Ship has a practice target (lane B3). The call carries a practice token for this session, so Ship answers with rows of its own and
  // starts nothing. Platform never sends a GitHub id for it.
  ['GET', '/api/ship', 'ship'],
  ['GET', '/api/ship/deployments', 'ship'],
  ['GET', '/api/ship/deployments/:id', 'ship'],
  ['POST', '/api/ship/deploy', 'ship'],
  ['POST', '/api/ship/stop', 'ship'],
  // Real keys, real visitors and real computers. These services have no practice of their own.
  ['GET', '/api/keys', 'refused'],
  ['POST', '/api/keys', 'refused'],
  ['DELETE', '/api/keys/:id', 'refused'],
  ['GET', '/api/visitors', 'refused'],
  ['GET', '/api/computers', 'refused'],
  ['DELETE', '/api/computers/:id', 'refused'],
  // Deletes the person's real data and signs them out.
  ['DELETE', '/api/me', 'refused'],
];

const regex = (pattern) => new RegExp(`^${pattern.replace(/:id/g, '[^/]+')}$`);
const compiled = ROUTES.map(([method, pattern, kind]) => ({ method, re: regex(pattern), kind }));

/** 'same', 'own', 'ship' or 'refused'. Anything not in the table is refused. */
export const practiceKind = (method, path) => compiled.find((r) => r.method === method && r.re.test(path))?.kind ?? 'refused';
/** The fixed paths of the table, for the error reports of the kit. */
export const PATHS = [...new Set(ROUTES.map(([, p]) => p).filter((p) => !p.includes(':')))];
