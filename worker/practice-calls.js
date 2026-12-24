// How Learn starts and ends a practice session, with no person (flisk-sh/connectors ADR 0151, lane B2). Inside a session Learn
// uses the same /service/projects as Ship does, with a practice token (project-calls.js).
import { firstUse, forgetPractice, PRACTICE_ID, practiceOf, startPractice } from './practice.js';
import { actionOf, PRACTICE_PATH, serviceCall } from './service-callers.js';

const answer = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** The answer to /service/practice, or null for every other path. */
export async function practiceCalls(req, env, now) {
  if (new URL(req.url).pathname !== PRACTICE_PATH) return null;
  if (!actionOf(req.method, PRACTICE_PATH)) return answer({ error: 'Use POST or DELETE.' }, 405);
  const who = await serviceCall(env, req, now);
  // A browser or a stranger sees nothing about what is here.
  if (!who || who.refused) return answer({ error: 'This token is not accepted here.' }, 401);
  // Both change something, so a token works once.
  if (!(await firstUse(env, who, now))) return answer({ error: 'This token is not accepted here.' }, 401);
  if (who.action === 'practice_start') {
    const made = await startPractice(env, { person: null, now });
    if ('error' in made) return answer({ error: made.error }, made.status);
    const { id, expires, calls, callsLeft } = made.session;
    return answer({ id, expires, callsLeft, calls }, 201);
  }
  if (!PRACTICE_ID.test(who.practice)) return answer({ error: 'This token is not accepted here.' }, 401);
  const res = await practiceOf(env, who.practice, null, now).fetch('https://practice/_end', { method: 'POST' });
  if (res.ok) await forgetPractice(env, who.practice, now);
  return res.ok ? answer({ ended: true }) : answer({ error: 'This token is not accepted here.' }, 401);
}
