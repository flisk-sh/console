// The session is a cookie "<login>.<id>.<expiry seconds>.<hmac>". The signature is the proof; nothing is stored.
// __Host- cookies can only be set by this host, so another flisk.si site cannot plant one.
import type { SignedIn } from './token.ts';

export const SESSION_SECONDS = 30 * 24 * 3600;
export const cookieNames = (slug: string) => ({ session: `__Host-flisk_${slug}`, state: `__Host-flisk_${slug}_state` });

const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = (secret: string) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export const setCookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export const readCookie = (req: Request, name: string) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;

export async function makeSession(secret: string, { login, id }: SignedIn, now = Date.now()) {
  const body = `${login}.${id}.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return `${body}.${b64u(await crypto.subtle.sign('HMAC', await keyOf(secret), enc.encode(body)))}`;
}

/** Who a person is, and when they signed in (ms). An action in another service can ask for a fresh sign-in. */
export interface User extends SignedIn { since: number }

/** The person when the cookie is genuine and not expired; otherwise null. */
export async function readSession(secret: string | undefined, req: Request, cookie: string, now = Date.now()): Promise<User | null> {
  const raw = readCookie(req, cookie);
  if (!raw || !secret) return null;
  try {
    const at = raw.lastIndexOf('.');
    const body = raw.slice(0, at);
    if (!(await crypto.subtle.verify('HMAC', await keyOf(secret), unb64u(raw.slice(at + 1)), enc.encode(body)))) return null;
    const [login = '', id, exp] = body.split('.');
    return Number(exp) * 1000 > now ? { login, id: Number(id), since: (Number(exp) - SESSION_SECONDS) * 1000 } : null;
  } catch {
    return null;
  }
}
