// Checks a login.flisk.si token: "<payload>.<signature>", Ed25519, made for this site only. The rules are login's
// (flisk-sh/login src/token.js); only its public key is needed here.
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export interface SignedIn { login: string; id: number }

/** The person when the token is genuine, for this audience and not expired; otherwise null. */
export async function verifyToken(token: string | null, publicKey: string, audience: string, now = Date.now()): Promise<SignedIn | null> {
  try {
    const [payload, sig, extra] = String(token).split('.');
    if (!payload || !sig || extra !== undefined) return null;
    const key = await crypto.subtle.importKey('raw', bytes(publicKey), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, bytes(sig), new TextEncoder().encode(payload)))) return null;
    const p = JSON.parse(new TextDecoder().decode(bytes(payload)));
    if (p.aud !== audience || !(p.exp * 1000 > now) || !/^[A-Za-z0-9-]{1,39}$/.test(p.login) || !Number.isSafeInteger(p.id)) return null;
    return { login: p.login, id: p.id };
  } catch {
    return null;
  }
}
