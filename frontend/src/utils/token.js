/** Decode JWT payload without verifying signature (client-side expiry check only). */
export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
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

export function isTokenExpired(token) {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return !token;
  // Small skew so we treat near-expiry as expired
  return payload.exp * 1000 <= Date.now() + 1000;
}

export function clearStoredAuth() {
  localStorage.removeItem('diil_token');
  localStorage.removeItem('diil_user');
}

export const SESSION_EXPIRED_EVENT = 'diil:session-expired';
export const SESSION_EXPIRED_QUERY = 'session=expired';
