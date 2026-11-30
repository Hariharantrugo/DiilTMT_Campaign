import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
});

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
    if (error.response?.status === 401) {
      localStorage.removeItem('diil_token');
      localStorage.removeItem('diil_user');
      if (!window.location.pathname.includes('/sign')) {
        window.location.href = '/signin';
      }
    }
    return Promise.reject(error);
  },
);

export default api;
