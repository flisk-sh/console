// Which of this Worker's signed-in routes a practice session may use (docs/adr/0011, flisk-sh/connectors ADR 0151).
// One table, and the answer for a route that is not in it is "no". A route added to index.ts without a row here is refused in
// practice, and test/practice.test.js fails until someone decides.
//   same     the same handler, on the practice session's own data
//   own      the practice session's own routes
//   refused  touches a person's real data, or another service, or costs something: never in practice
export const ROUTES = [
  ['GET', '/api/projects', 'same'],
  ['POST', '/api/projects', 'same'],
  ['PATCH', '/api/projects/:id', 'same'],
  ['DELETE', '/api/projects/:id', 'same'],
  ['GET', '/api/practice', 'own'],
  ['POST', '/api/practice', 'own'],
  ['POST', '/api/practice/reset', 'own'],
  ['DELETE', '/api/practice', 'own'],
  // Ship has no practice target yet (flisk-sh/connectors ADR 0151 lane B3). Until it has, nothing here reaches it.
  ['GET', '/api/ship', 'refused'],
  ['GET', '/api/ship/deployments/:id', 'refused'],
  ['POST', '/api/ship/deploy', 'refused'],
  ['POST', '/api/ship/stop', 'refused'],
  // Deletes the person's real data and signs them out.
  ['DELETE', '/api/me', 'refused'],
];

const regex = (pattern) => new RegExp(`^${pattern.replace(/:id/g, '[^/]+')}$`);
const compiled = ROUTES.map(([method, pattern, kind]) => ({ method, re: regex(pattern), kind }));

/** 'same', 'own' or 'refused'. Anything not in the table is refused. */
export const practiceKind = (method, path) => compiled.find((r) => r.method === method && r.re.test(path))?.kind ?? 'refused';
/** The fixed paths of the table, for the error reports of the kit. */
export const PATHS = [...new Set(ROUTES.map(([, p]) => p).filter((p) => !p.includes(':')))];
