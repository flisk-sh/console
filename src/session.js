// The session is a cookie "<login>.<id>.<expiry seconds>.<hmac>". The signature is the proof; nothing is stored.
// __Host- cookies can only be set by this host, so another flisk.si site cannot plant one.
export const COOKIE = '__Host-flisk_platform';
export const STATE_COOKIE = '__Host-flisk_platform_state';
export const SESSION_SECONDS = 30 * 24 * 3600;
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = (secret) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export const setCookie = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export const readCookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;

export async function makeSession(secret, { login, id }, now = Date.now()) {
  const body = `${login}.${id}.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return `${body}.${b64u(await crypto.subtle.sign('HMAC', await keyOf(secret), enc.encode(body)))}`;
}

/** { login, id, since } when the cookie is genuine and not expired; otherwise null. `since` is when the person signed in, in ms. */
export async function readSession(secret, req, now = Date.now()) {
  const raw = readCookie(req, COOKIE);
  if (!raw || !secret) return null;
  try {
    const at = raw.lastIndexOf('.');
    const body = raw.slice(0, at);
    if (!(await crypto.subtle.verify('HMAC', await keyOf(secret), unb64u(raw.slice(at + 1)), enc.encode(body)))) return null;
    const [login, id, exp] = body.split('.');
    return Number(exp) * 1000 > now ? { login, id: Number(id), since: (Number(exp) - SESSION_SECONDS) * 1000 } : null;
  } catch {
    return null;
  }
}
