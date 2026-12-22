import { portalVite } from './kit/vite.ts';
import { devEnv } from './scripts/dev-env.ts';
import { handle } from './worker/index.ts';

export default portalVite({ handle, env: await devEnv() });
