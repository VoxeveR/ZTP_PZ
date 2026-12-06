// Shared REST client: every request to the backend goes through apiRequest().

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1';

/** HTTP error from the API, with the status code and the message from the response body. */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Called on 401 outside /auth (an expired session); App sets it to redirect to /login.
let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      // Sends the auth_token cookie with the request (the backend allows it with CORS credentials).
      credentials: 'include',
      headers: {
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, 'Brak połączenia z serwerem. Sprawdź, czy backend działa.');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new ApiError(response.status, readErrorMessage(body, response.status));
    if (response.status === 401 && !path.startsWith('/auth/') && unauthorizedHandler) {
      // The handler already tells the user and redirects; views skip their own error toast (showError).
      error.sessionExpired = true;
      unauthorizedHandler(error);
    }
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

/** NestJS returns { message } as a string or, for DTO validation errors, as a list of strings. */
function readErrorMessage(body, status) {
  const message = body?.message ?? body?.detail;
  if (Array.isArray(message)) return message.join('; ');
  if (typeof message === 'string' && message) return message;
  return `Błąd requestu (HTTP ${status}).`;
}

export function apiGet(path) {
  return apiRequest(path, { method: 'GET' });
}

export function apiPost(path, data, headers) {
  return apiRequest(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data), headers });
}

export function apiPatch(path, data) {
  return apiRequest(path, { method: 'PATCH', body: JSON.stringify(data) });
}

export function apiDelete(path) {
  return apiRequest(path, { method: 'DELETE' });
}
