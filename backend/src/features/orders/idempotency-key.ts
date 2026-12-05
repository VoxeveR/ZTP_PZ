import { BadRequestException } from '@nestjs/common';

/** Validates the required Idempotency-Key header: 1-255 visible ASCII characters without spaces. */
export function parseRequiredIdempotencyKey(value: string | undefined): string {
  if (value === undefined || value === '') throw new BadRequestException('Idempotency-Key header is required');
  if (!/^[\x21-\x7E]{1,255}$/.test(value)) {
    throw new BadRequestException('Idempotency-Key must be 1-255 visible ASCII characters without spaces');
  }
  return value;
}
