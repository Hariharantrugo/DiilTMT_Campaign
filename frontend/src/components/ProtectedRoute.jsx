import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isTokenExpired } from '../utils/token';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, token, clearAuth } = useAuth();
  const expired = Boolean(token && isTokenExpired(token));

  useEffect(() => {
    if (expired) clearAuth();
  }, [expired, clearAuth]);

  if (expired) {
    return <Navigate to="/signin?session=expired" replace />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/signin" replace />;
  }

  return children;
}
