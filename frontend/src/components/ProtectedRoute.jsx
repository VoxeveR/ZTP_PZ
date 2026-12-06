import { CurrentUserContext, useSessionCheck } from '../hooks/useCurrentUser';
import LoadingState from './LoadingState';
import Navbar from './Navbar';

/** Renders a view only for a logged-in user; useSessionCheck redirects to /login otherwise. */
function ProtectedRoute({ children }) {
  const { user, authLoading, authError } = useSessionCheck();

  if (authLoading) {
    return (
      <main className="page">
        <LoadingState message="Sprawdzanie sesji..." />
      </main>
    );
  }
  if (authError || !user) return null;

  return (
    <CurrentUserContext.Provider value={user}>
      <Navbar />
      <main className="page">{children}</main>
    </CurrentUserContext.Provider>
  );
}

export default ProtectedRoute;
