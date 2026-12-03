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
  isTokenExpired,
  SESSION_EXPIRED_EVENT,
  tokenExpiryMs,
} from '../utils/token';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem('diil_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readInitialAuth() {
  try {
    const storedToken = localStorage.getItem('diil_token');
    if (!storedToken || isTokenExpired(storedToken)) {
      clearStoredAuth();
      return { token: null, user: null };
    }
    return { token: storedToken, user: readStoredUser() };
  } catch {
    return { token: null, user: null };
  }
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
  // Browsers run setTimeout immediately if the delay exceeds 2^31-1 ms, so a
  // long-lived session is rechecked in chunks instead of logging the user out.
  useEffect(() => {
    if (!token) return undefined;

    const expMs = tokenExpiryMs(token);
    if (expMs == null) return undefined;

    const maxDelay = 2147483647;
    let timer = 0;

    const arm = () => {
      const remaining = expMs - Date.now();
      if (remaining <= 0) {
        clearAuth();
        redirectToExpiredLogin();
        return;
      }
      timer = window.setTimeout(() => {
        if (expMs - Date.now() <= 0) {
          clearAuth();
          redirectToExpiredLogin();
        } else {
          arm();
        }
      }, Math.min(remaining + 250, maxDelay));
    };

    arm();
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
