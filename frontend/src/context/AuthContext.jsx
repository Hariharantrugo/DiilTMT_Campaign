import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import api from '../api/client';
import {
  clearStoredAuth,
  decodeJwtPayload,
  isTokenExpired,
  SESSION_EXPIRED_EVENT,
} from '../utils/token';

const AuthContext = createContext(null);

function readInitialAuth() {
  const storedToken = localStorage.getItem('diil_token');
  if (!storedToken || isTokenExpired(storedToken)) {
    clearStoredAuth();
    return { token: null, user: null };
  }
  const raw = localStorage.getItem('diil_user');
  return {
    token: storedToken,
    user: raw ? JSON.parse(raw) : null,
  };
}

function redirectToExpiredLogin() {
  window.location.replace('/signin?session=expired');
}

export function AuthProvider({ children }) {
  const [{ token, user }, setAuth] = useState(readInitialAuth);

  const clearAuth = useCallback(() => {
    setAuth({ token: null, user: null });
    clearStoredAuth();
  }, []);

  const persist = useCallback((nextToken, nextUser) => {
    setAuth({ token: nextToken, user: nextUser });
    localStorage.setItem('diil_token', nextToken);
    localStorage.setItem('diil_user', JSON.stringify(nextUser));
  }, []);

  const signIn = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/signin', { email, password });
      persist(data.accessToken, data.user);
      return data.user;
    },
    [persist],
  );

  const signUp = useCallback(
    async (name, email, password) => {
      const { data } = await api.post('/auth/signup', { name, email, password });
      persist(data.accessToken, data.user);
      return data.user;
    },
    [persist],
  );

  const signOut = useCallback(() => {
    clearAuth();
  }, [clearAuth]);

  useEffect(() => {
    const onSessionExpired = () => clearAuth();
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, [clearAuth]);

  // When JWT expires in an open tab, always send user to the login screen.
  useEffect(() => {
    if (!token) return undefined;

    const payload = decodeJwtPayload(token);
    if (!payload?.exp) {
      clearAuth();
      redirectToExpiredLogin();
      return undefined;
    }

    const msUntilExpiry = payload.exp * 1000 - Date.now();
    if (msUntilExpiry <= 0) {
      clearAuth();
      redirectToExpiredLogin();
      return undefined;
    }

    const timer = window.setTimeout(() => {
      clearAuth();
      redirectToExpiredLogin();
    }, msUntilExpiry + 250);

    return () => window.clearTimeout(timer);
  }, [token, clearAuth]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token) && !isTokenExpired(token),
      signIn,
      signUp,
      signOut,
      clearAuth,
    }),
    [user, token, signIn, signUp, signOut, clearAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
