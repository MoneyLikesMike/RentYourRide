/**
 * A4 production: transfer write-back and after-trip help→case import must not
 * write existing rows. Set ADMIN_BOOTSTRAP_DRY_RUN=1 on prod (deploy-prod-ec2).
 * Bedev leaves it unset so write-backs still apply.
 */
export function adminBootstrapDryRun(
  getEnv: (key: string) => string | undefined = (key) => process.env[key],
): boolean {
  const flag = (getEnv('ADMIN_BOOTSTRAP_DRY_RUN') || '').trim().toLowerCase();
  if (flag === '1' || flag === 'true') return true;
  if (flag === '0' || flag === 'false') return false;
  const pub = (getEnv('PUBLIC_BASE_URL') || '').toLowerCase();
  return pub.includes('backend.rentyourride.ca');
}
