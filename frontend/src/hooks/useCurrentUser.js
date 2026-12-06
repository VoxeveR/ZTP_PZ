import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiGet } from '../api/client';

/**
 * Asks the backend who is logged in (GET /auth/me). Only 401 means "no session" and redirects to /login;
 * any other failure (no connection, 5xx) is returned as authError, so the view can offer a retry.
 */
export function useSessionCheck() {
  const navigate = useNavigate();
  const [state, setState] = useState({ user: null, authLoading: true, authError: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    apiGet('/auth/me').then(
      (user) => active && setState({ user, authLoading: false, authError: '' }),
      (err) => {
        if (!active) return;
        if (err.status === 401) {
          navigate('/login', { replace: true });
          return;
        }
        setState({ user: null, authLoading: false, authError: err.message });
      },
    );
    return () => {
      active = false;
    };
  }, [navigate, attempt]);

  const retry = useCallback(() => {
    setState({ user: null, authLoading: true, authError: '' });
    setAttempt((current) => current + 1);
  }, []);

  return { ...state, retry };
}

/** The logged-in user, provided by ProtectedRoute to every protected view. */
export const CurrentUserContext = createContext(null);

export function useCurrentUser() {
  return useContext(CurrentUserContext);
}
