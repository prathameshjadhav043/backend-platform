import { createHash, randomBytes, randomInt } from 'node:crypto';

/**
 * Deterministic SHA-256 hex digest — use for storing refresh/OTP tokens at rest.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Cryptographically secure numeric OTP of the given length (default 6).
 */
export function generateOtp(length = 6): string {
  if (!Number.isInteger(length) || length < 4 || length > 12) {
    throw new Error('OTP length must be an integer between 4 and 12');
  }

  const max = 10 ** length;
  const min = 10 ** (length - 1);
  return String(randomInt(min, max));
}

/**
 * URL-safe-ish hex token for sessions, password resets, etc.
 */
export function generateSecureToken(byteLength = 32): string {
  if (!Number.isInteger(byteLength) || byteLength < 16) {
    throw new Error('Token byte length must be an integer >= 16');
  }

  return randomBytes(byteLength).toString('hex');
}
