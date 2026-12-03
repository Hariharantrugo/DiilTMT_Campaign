/** Decode JWT payload without verifying signature (client-side expiry check only). */
export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    let base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    if (pad) base64 += '='.repeat(4 - pad);
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join(''),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Expiry in milliseconds, or null when the token has no readable exp claim. */
export function tokenExpiryMs(token) {
  const exp = decodeJwtPayload(token)?.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return null;
  return exp > 1e12 ? exp : exp * 1000;
}

export function isTokenExpired(token) {
  if (!token) return true;
  const expMs = tokenExpiryMs(token);
  // Keep the session when expiry cannot be read; the API rejects a bad token.
  if (expMs == null) return false;
  return expMs <= Date.now() + 5000;
}

export function clearStoredAuth() {
  localStorage.removeItem('diil_token');
  localStorage.removeItem('diil_user');
}

export const SESSION_EXPIRED_EVENT = 'diil:session-expired';
export const SESSION_EXPIRED_QUERY = 'session=expired';
