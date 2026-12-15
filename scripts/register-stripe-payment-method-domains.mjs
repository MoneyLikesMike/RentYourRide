#!/usr/bin/env node
/**
 * Register Stripe Payment Method Domains for Apple Pay / Google Pay on the web.
 *
 * TEST (run):
 *   STRIPE_SECRET_KEY=sk_test_… node scripts/register-stripe-payment-method-domains.mjs --env=test
 *
 * LIVE (prepare only — do not run until Michael OK):
 *   STRIPE_SECRET_KEY=sk_live_… node scripts/register-stripe-payment-method-domains.mjs --env=live --dry-run
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Stripe = require(path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../apps/api/node_modules/stripe',
));

const TEST_DOMAINS = ['fedev.rentyourride.ca'];
// Only hosts that serve the customer web app (and the Apple merchant file) belong here.
const LIVE_DOMAINS = ['www.rentyourride.ca', 'app.rentyourride.ca'];

const args = new Set(process.argv.slice(2));
const env = args.has('--env=live') ? 'live' : 'test';
const dryRun = args.has('--dry-run') || (env === 'live' && !args.has('--force'));
const domains = env === 'live' ? LIVE_DOMAINS : TEST_DOMAINS;

const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error('Set STRIPE_SECRET_KEY');
  process.exit(1);
}
if (env === 'test' && !key.startsWith('sk_test_')) {
  console.error('TEST registration requires sk_test_…');
  process.exit(1);
}
if (env === 'live' && !key.startsWith('sk_live_')) {
  console.error('LIVE registration requires sk_live_…');
  process.exit(1);
}

const stripe = new Stripe(key, { apiVersion: '2024-11-20.acacia' });

async function main() {
  console.log(`Stripe payment method domains · ${env}${dryRun ? ' (dry-run)' : ''}`);
  const existing = await stripe.paymentMethodDomains.list({ limit: 100 });
  const have = new Set(existing.data.map((d) => d.domain_name));
  for (const domain of domains) {
    if (have.has(domain)) {
      console.log(`  already registered: ${domain}`);
      continue;
    }
    if (dryRun) {
      console.log(`  would register: ${domain}`);
      continue;
    }
    const row = await stripe.paymentMethodDomains.create({ domain_name: domain });
    console.log(
      `  registered: ${row.domain_name} (${row.id}) applePay=${row.apple_pay?.status}`,
    );
  }
  if (env === 'live' && dryRun) {
    console.log('\nLIVE not applied. Re-run with --force when Michael OK.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
