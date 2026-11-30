import { createContext, useContext, useMemo, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('diil_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('diil_token'));

  const persist = (nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem('diil_token', nextToken);
    localStorage.setItem('diil_user', JSON.stringify(nextUser));
  };

  const signIn = async (email, password) => {
    const { data } = await api.post('/auth/signin', { email, password });
    persist(data.accessToken, data.user);
    return data.user;
  };

  const signUp = async (name, email, password) => {
    const { data } = await api.post('/auth/signup', { name, email, password });
    persist(data.accessToken, data.user);
    return data.user;
  };

  const signOut = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('diil_token');
    localStorage.removeItem('diil_user');
  };

  const value = useMemo(
    () => ({ user, token, isAuthenticated: Boolean(token), signIn, signUp, signOut }),
    [user, token],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
