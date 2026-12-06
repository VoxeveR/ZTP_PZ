import { toast } from 'react-toastify';

/** Error toast for a failed operation; an expired session already has its own message and redirect. */
export function showError(err) {
  if (!err.sessionExpired) toast.error(err.message);
}
