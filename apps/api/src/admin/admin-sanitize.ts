const SENSITIVE_KEYS = new Set([
  'passwordHash',
  'password_hash',
  'phoneOtpHash',
  'phone_otp_hash',
  'expoPushToken',
  'expo_push_token',
  'refreshToken',
  'accessToken',
  'token',
  'otp',
  'sin',
  'bankAccount',
  'routingNumber',
  'accountNumber',
  'account_number',
  'routing_number',
  'licenseNumber',
  'license_number',
  'document_number',
  'documentNumber',
]);

export function sanitizeForAdminAudit(value: unknown): unknown {
  if (value == null || typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeForAdminAudit);
  const row = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(row)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    out[key] = sanitizeForAdminAudit(v);
  }
  return out;
}

export function stripUserSecrets<T extends Record<string, unknown>>(user: T): T {
  const copy = { ...user };
  delete copy.passwordHash;
  delete copy.phoneOtpHash;
  return copy;
}