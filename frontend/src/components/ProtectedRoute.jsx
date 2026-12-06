import { CurrentUserContext, useSessionCheck } from '../hooks/useCurrentUser';
import ErrorState from './ErrorState';
import LoadingState from './LoadingState';
import Navbar from './Navbar';

/** Renders a view only for a logged-in user; useSessionCheck redirects to /login when there is no session. */
function ProtectedRoute({ children }) {
  const { user, authLoading, authError, retry } = useSessionCheck();

  if (authLoading) {
    return (
      <main className="page">
        <LoadingState message="Sprawdzanie sesji..." />
      </main>
    );
  }
  // The session could not be checked (e.g. the API is down): not a reason to log the user out.
  if (authError) {
    return (
      <main className="page">
        <ErrorState message={authError} onRetry={retry} />
      </main>
    );
  }
  if (!user) return null;

  return (
    <CurrentUserContext.Provider value={user}>
      <Navbar />
      <main className="page">{children}</main>
    </CurrentUserContext.Provider>
  );
}

export default ProtectedRoute;
