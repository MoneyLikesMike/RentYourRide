#!/usr/bin/env node
/**
 * One-off "We've updated our Terms" notice: an in-app message and an email to every active user.
 * Wording and dates come from policy/rental-policy.mjs (via the built API), so it matches the Terms pages.
 *
 * DRY RUN BY DEFAULT. It prints the wording and the recipient count and sends nothing.
 * Run it only with Michael's go, on the release day, after the new Terms are live.
 *
 *   cd /home/ec2-user/rentyourride-nest-api
 *   node scripts/terms-update-notice.cjs                 (dry run)
 *   node scripts/terms-update-notice.cjs --apply         (sends)
 *
 * Options:
 *   --apply         Really send (in-app + email). Without it, nothing is written or sent.
 *   --no-email      In-app only
 *   --delay-ms=N    Pause between emails (default 150)
 *   --limit=N       Cap recipients (testing)
 *   --only=EMAIL    One recipient only (testing)
 *
 * In-app rows use dedupe key terms-update:<version>:<userId>, so running twice never double-posts.
 */
const { NestFactory } = require('@nestjs/core');
const { getRepositoryToken } = require('@nestjs/typeorm');
const { IsNull } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { UserEntity } = require('../dist/entities/user.entity');
const { InAppNotificationEntity } = require('../dist/entities/in-app-notification.entity');
const { PinpointService } = require('../dist/notifications/pinpoint.service');
const { RENTAL_POLICY } = require('../dist/policy/rental-policy.generated');

function parseArgs(argv) {
  const args = { apply: false, email: true, delayMs: 150, limit: Infinity, only: '' };
  for (const arg of argv.slice(2)) {
    if (arg === '--apply') args.apply = true;
    else if (arg === '--no-email') args.email = false;
    else if (arg.startsWith('--delay-ms=')) args.delayMs = Number(arg.slice(11)) || 150;
    else if (arg.startsWith('--limit=')) args.limit = Number(arg.slice(8)) || Infinity;
    else if (arg.startsWith('--only=')) args.only = arg.slice(7).trim().toLowerCase();
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(1);
    }
  }
  return args;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const args = parseArgs(process.argv);
  const { terms } = RENTAL_POLICY;
  const base = String(process.env.PUBLIC_WEB_URL || process.env.PUBLIC_BASE_URL || 'https://app.rentyourride.ca').replace(/\/$/, '');
  const title = "We've updated our Terms";
  const body =
    `We've updated our Terms of Service and rental agreement. The changes take effect on ${terms.effectiveLabel}. ` +
    'They cover returning and extending a trip, the late extension fee, automatic late-return charges, booking the same ride again, ' +
    'and paying with Apple Pay or Google Pay. Bookings made before then keep the current rules.';
  const emailText = `${body}\n\nRead the full Terms: ${base}/terms-conditions\n\nRent Your Ride`;

  console.log(`Notice for Terms ${terms.version} (effective ${terms.effectiveLabel})`);
  console.log(`Title: ${title}`);
  console.log(`Body: ${body}`);

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const users = app.get(getRepositoryToken(UserEntity));
    const inApp = app.get(getRepositoryToken(InAppNotificationEntity));
    const pinpoint = app.get(PinpointService);

    let rows = await users.find({ where: { isActive: true, deletedAt: IsNull() }, order: { createdAt: 'ASC' } });
    if (args.only) rows = rows.filter((u) => String(u.email || '').toLowerCase() === args.only);
    if (Number.isFinite(args.limit)) rows = rows.slice(0, args.limit);
    const withEmail = rows.filter((u) => String(u.email || '').trim());
    console.log(`Recipients: ${rows.length} (${withEmail.length} with an email) | mode=${args.apply ? 'LIVE' : 'dry run'}`);
    if (!args.apply) {
      console.log('Dry run: nothing was written or sent. Add --apply to send.');
      return;
    }

    let posted = 0;
    let emailed = 0;
    for (const user of rows) {
      const dedupeKey = `terms-update:${terms.version}:${user.id}`;
      try {
        const exists = await inApp.findOne({ where: { dedupeKey } });
        if (!exists) {
          await inApp.insert({
            userId: user.id,
            type: 'terms_update',
            title,
            body,
            bookingId: null,
            listingId: null,
            routeData: { type: 'terms_update' },
            dedupeKey,
            readAt: null,
          });
          posted += 1;
          if (args.email && user.email) {
            await pinpoint.sendSimpleEmail(user.email, title, emailText);
            emailed += 1;
            await sleep(args.delayMs);
          }
        }
      } catch (err) {
        console.error(`Failed for user ${user.id}: ${err instanceof Error ? err.message : err}`);
      }
    }
    console.log(`Posted ${posted} in-app notice(s), sent ${emailed} email(s).`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
