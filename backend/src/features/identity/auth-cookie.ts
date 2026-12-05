/** Name of the cookie that carries the session token. */
export const AUTH_COOKIE = 'auth_token';

/** The parts of the Express request and response used for the session cookie. */
export interface CookieRequest {
  headers: { cookie?: string };
}

interface CookieOptions {
  httpOnly: boolean;
  sameSite: 'lax';
  secure: boolean;
  path: string;
  maxAge?: number;
}

export interface CookieResponse {
  cookie(name: string, value: string, options: CookieOptions): unknown;
  clearCookie(name: string, options: CookieOptions): unknown;
}

// httpOnly: not readable from JavaScript; lax: not sent on cross-site sub-requests; secure is off for local HTTP.
const BASE_OPTIONS = { httpOnly: true, sameSite: 'lax', secure: false, path: '/' } as const;

export function readAuthCookie(request: CookieRequest): string | undefined {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === AUTH_COOKIE) {
      const value = part.slice(separator + 1).trim();
      try {
        return decodeURIComponent(value) || undefined;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** Sets (or refreshes) the cookie; its lifetime starts again from now. */
export function setAuthCookie(response: CookieResponse, sessionToken: string, ttlSeconds: number): void {
  response.cookie(AUTH_COOKIE, sessionToken, { ...BASE_OPTIONS, maxAge: ttlSeconds * 1000 });
}

export function clearAuthCookie(response: CookieResponse): void {
  response.clearCookie(AUTH_COOKIE, { ...BASE_OPTIONS });
}
