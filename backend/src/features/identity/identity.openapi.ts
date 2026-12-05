import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { RegisterDto } from './register.dto';
import { LoginDto } from './login.dto';
import { LoginResponseDto, UserResponseDto } from './user-response.dto';
import { AUTH_COOKIE } from './auth-cookie';

/** For endpoints of any feature that need a logged-in user. */
export function ApiSession() {
  return applyDecorators(
    ApiCookieAuth(AUTH_COOKIE),
    ApiUnauthorizedResponse({ description: 'No auth_token cookie, unknown session, or the session expired' }),
  );
}

export function ApiIdentity() {
  return applyDecorators(ApiTags('identity'));
}

export function ApiRegister() {
  return applyDecorators(
    ApiOperation({
      summary: 'Register a user',
      description:
        'The password is stored as a PBKDF2-HMAC-SHA256 hash with a random salt. It needs at least 8 characters, ' +
        'an uppercase letter, a digit and a special character, and must match confirmPassword.',
    }),
    ApiBody({ type: RegisterDto }),
    ApiCreatedResponse({ type: UserResponseDto }),
    ApiBadRequestResponse({ description: 'Missing fields or wrong types' }),
    ApiConflictResponse({ description: 'An account with this e-mail already exists' }),
    ApiUnprocessableEntityResponse({
      description: 'Invalid e-mail, weak password, passwords differ, or invalid first/last name',
    }),
  );
}

export function ApiLogin() {
  return applyDecorators(
    ApiOperation({
      summary: 'Log in',
      description:
        'Creates a session in user_sessions and sets the httpOnly auth_token cookie. A session the browser still ' +
        'holds is deleted first, so a new login replaces it. The session expires after SESSION_TTL_SECONDS ' +
        '(default 1800 s) without activity.',
    }),
    ApiBody({ type: LoginDto }),
    ApiOkResponse({ type: LoginResponseDto, description: 'Logged in; Set-Cookie: auth_token=...' }),
    ApiBadRequestResponse({ description: 'Missing fields or wrong types' }),
    ApiUnauthorizedResponse({ description: 'Invalid e-mail or password' }),
    ApiForbiddenResponse({ description: 'The account is inactive' }),
  );
}

export function ApiMe() {
  return applyDecorators(
    ApiOperation({
      summary: 'Current user',
      description: 'Returns the logged-in user and extends the session: last_used_at and the cookie lifetime restart.',
    }),
    ApiSession(),
    ApiOkResponse({ type: UserResponseDto }),
  );
}

export function ApiLogout() {
  return applyDecorators(
    ApiOperation({ summary: 'Log out', description: 'Deletes the session from the database and clears the cookie.' }),
    ApiNoContentResponse({ description: 'Logged out (also when there was no session)' }),
  );
}
