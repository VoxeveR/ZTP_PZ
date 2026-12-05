import { IdentityValidationError } from './identity.errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPPERCASE_PATTERN = /\p{Lu}/u;
const DIGIT_PATTERN = /\d/;
const SPECIAL_CHARACTER_PATTERN = /[!@#$%^&*()_\-+=[{\]};:'",<.>/?\\|`~]/;
const NAME_PATTERN = /^[\p{L}][\p{L}' -]*$/u;

/** Trims and lower-cases the address, then checks its format. */
export function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    throw new IdentityValidationError('E-mail address has an invalid format');
  }
  return normalized;
}

export function validatePasswordStrength(password: string): void {
  if (password.length < 8) throw new IdentityValidationError('Password must have at least 8 characters');
  if (password.length > 128) throw new IdentityValidationError('Password must have at most 128 characters');
  if (!UPPERCASE_PATTERN.test(password)) {
    throw new IdentityValidationError('Password must contain at least one uppercase letter');
  }
  if (!DIGIT_PATTERN.test(password)) throw new IdentityValidationError('Password must contain at least one digit');
  if (!SPECIAL_CHARACTER_PATTERN.test(password)) {
    throw new IdentityValidationError('Password must contain at least one special character');
  }
}

export function validatePasswordConfirmation(password: string, confirmPassword: string): void {
  if (password !== confirmPassword) {
    throw new IdentityValidationError('Password and password confirmation must be identical');
  }
}

/** Returns the trimmed name: 2-50 letters, spaces, hyphens or apostrophes. */
export function normalizeName(name: string, field: 'First name' | 'Last name'): string {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 50) {
    throw new IdentityValidationError(`${field} must have 2-50 characters`);
  }
  if (!NAME_PATTERN.test(trimmed)) {
    throw new IdentityValidationError(`${field} may contain only letters, spaces, hyphens and apostrophes`);
  }
  return trimmed;
}
