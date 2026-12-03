import axios from 'axios';
import {
  clearStoredAuth,
  SESSION_EXPIRED_EVENT,
  SESSION_EXPIRED_QUERY,
} from '../utils/token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

const AUTH_PUBLIC_PATHS = ['/auth/signin', '/auth/signup'];

function isPublicAuthRequest(config) {
  const url = config?.url || '';
  return AUTH_PUBLIC_PATHS.some((path) => url.includes(path));
}

function redirectToLoginOnSessionExpire(config) {
  const sent = config?.headers?.Authorization || config?.headers?.authorization;
  const current = localStorage.getItem('diil_token');
  if (current && sent && !String(sent).includes(current)) return;

  clearStoredAuth();
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));

  const onAuthScreen = window.location.pathname.includes('/sign');
  if (onAuthScreen) {
    const target = `/signin?${SESSION_EXPIRED_QUERY}`;
    if (`${window.location.pathname}${window.location.search}` !== target) {
      window.location.replace(target);
    }
    return;
  }

  window.location.replace(`/signin?${SESSION_EXPIRED_QUERY}`);
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('diil_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && !isPublicAuthRequest(error.config)) {
      redirectToLoginOnSessionExpire(error.config);
    }
    return Promise.reject(error);
  },
);

export default api;
