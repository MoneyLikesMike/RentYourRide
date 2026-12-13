/** A 6-digit code is dead after this many wrong tries. A new code is needed. */
export const MAX_OTP_ATTEMPTS = 5;

export const OTP_LOCKED_MESSAGE =
  'Too many incorrect codes. Request a new code and try again.';

/**
 * Records one wrong try. Returns the new count and whether the code is now
 * locked (and must be thrown away by the caller).
 */
export function recordWrongOtpTry(current: number | null | undefined): {
  attempts: number;
  locked: boolean;
} {
  const attempts = (Number(current) || 0) + 1;
  return { attempts, locked: attempts >= MAX_OTP_ATTEMPTS };
}
