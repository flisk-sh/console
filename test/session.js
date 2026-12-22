// A signed-in person for the tests: the same cookie a sign-in through login.flisk.si gives.
import { fliskSession } from '../kit/server/flisk-session.js';

const auth = fliskSession({ slug: 'platform' });
export const sessionCookie = async (who, now) => (await auth.cookie({ PUBLIC_ORIGIN: 'https://platform.flisk.si', SESSION_SECRET: 'test-only' }, who, now)).split(';')[0];
