import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiGet } from '../api/client';

/** Asks the backend who is logged in (GET /auth/me); without a session it redirects to /login. */
export function useSessionCheck() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    let active = true;
    apiGet('/auth/me')
      .then((data) => active && setUser(data))
      .catch((err) => {
        if (!active) return;
        setAuthError(err.message);
        navigate('/login', { replace: true });
      })
      .finally(() => active && setAuthLoading(false));
    return () => {
      active = false;
    };
  }, [navigate]);

  return { user, authLoading, authError };
}

/** The logged-in user, provided by ProtectedRoute to every protected view. */
export const CurrentUserContext = createContext(null);

export function useCurrentUser() {
  return useContext(CurrentUserContext);
}
