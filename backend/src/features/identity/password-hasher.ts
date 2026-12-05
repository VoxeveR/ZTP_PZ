import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

export const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const DIGEST = 'sha256';

/** PBKDF2-HMAC-SHA256 with a random salt per password. Result: `<salt hex>$<derived key hex>`. */
export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_BYTES).toString('hex');
  const derived = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_BYTES, DIGEST).toString('hex');
  return `${salt}$${derived}`;
}

/** Recomputes the hash with the stored salt and compares in constant time. */
export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expected] = storedHash.split('$', 2);
  if (!salt || !expected) return false;
  const derived = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_BYTES, DIGEST);
  const expectedBuffer = Buffer.from(expected, 'hex');
  return expectedBuffer.length === derived.length && timingSafeEqual(derived, expectedBuffer);
}
