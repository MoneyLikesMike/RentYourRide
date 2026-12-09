/** Test accounts for admin filters and production signup guard. */
export function isTestAccountEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  const [local = '', domain = ''] = lower.split('@');
  if (domain === 'example.com') return true;
  if (local.includes('+test')) return true;
  if (local.startsWith('qa-')) return true;
  return false;
}
