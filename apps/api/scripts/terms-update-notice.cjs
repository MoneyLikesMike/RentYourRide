#!/usr/bin/env node
/**
 * One-off "We've updated our Terms" notice: an in-app message and an email to every active user.
 * Wording and dates come from policy/rental-policy.mjs (via the built API), so it matches the Terms pages.
 *
 * DRY RUN BY DEFAULT. It prints the exact in-app title/body and the email subject/text, then the recipient
 * count, and sends nothing.
 * Run it only with Michael's go, on the release day, after the new Terms are live.
 *
 *   cd /home/ec2-user/rentyourride-nest-api
 *   node scripts/terms-update-notice.cjs                 (dry run)
 *   node scripts/terms-update-notice.cjs --apply         (sends)
 *
 * Options:
 *   --apply         Really send (in-app + email). Without it, nothing is written or sent.
 *   --no-email      In-app only
 *   --branded       Send the branded TermsUpdateNotice template (plain text if it fails)
 *   --delay-ms=N    Pause between emails (default 150)
 *   --limit=N       Cap recipients (testing)
 *   --only=EMAIL    One recipient only (testing)
 *
 * In-app rows use dedupe key terms-update:<version>:<userId>, so running twice never double-posts.
 */

/**
 * The notice wording. Pure (no database, no Nest), so it can be printed and tested on its own.
 * The sentence comes from policy/rental-policy.mjs (POLICY_COPY.termsUpdateSummary), the same source as the
 * email template's bullets. In-app body is "See what's new. Applies to bookings from {date}."; the email carries the full summary and the link.
 * `webOrigin` is the customer website (publicWebOrigin), never PUBLIC_BASE_URL (that is the API).
 * Same text for guests and hosts.
 */
function buildNotice(copy, webOrigin, effectiveLabel) {
  const base = String(webOrigin).replace(/\/$/, '');
  const termsUrl = `${base}/terms-conditions`;
  const title = "We've updated our Terms";
  // The effective day follows RENTAL_POLICY_EFFECTIVE_AT (the API's own switch); the policy file's date is the fallback.
  const summary = effectiveLabel ? copy.termsUpdateSummary.replace(copy.termsEffectiveLabel, effectiveLabel) : copy.termsUpdateSummary;
  // The inbox row is short (design/redesign/09-return-states); the email carries the full summary.
  const body = `See what's new. Applies to bookings from ${effectiveLabel || copy.termsEffectiveLabel}.`;
  const emailSubject = title;
  const emailText = `${summary}\n\nRead the full Terms: ${termsUrl}\n\nRent Your Ride`;
  return { title, body, emailSubject, emailText, termsUrl };
}

/**
 * Sends the notice email. With --branded (or BRANDED_EMAILS_V2=1) it uses the branded TermsUpdateNotice
 * Pinpoint template and falls back to the plain text email if that send fails. Plain text is the default.
 */
async function sendTermsUpdateEmail(pinpoint, user, notice, opts = {}) {
  if (opts.branded) {
    try {
      const { termsUpdateEmailVars } = require('../dist/notifications/notice-email-vars');
      const { TemplateName } = require('../dist/notifications/template-names');
      const { publicWebOrigin } = require('../dist/common/public-web-origin');
      const sent = await pinpoint.sendTemplateEmail(
        user.email,
        TemplateName.TermsUpdateNotice,
        termsUpdateEmailVars({ firstName: user.firstName, webOrigin: opts.webOrigin || publicWebOrigin(process.env) }),
      );
      if (sent) return true;
    } catch (err) {
      console.warn(`Branded email failed for ${user.email}: ${err instanceof Error ? err.message : err}`);
    }
  }
  return pinpoint.sendSimpleEmail(user.email, notice.emailSubject, notice.emailText);
}

function parseArgs(argv) {
  const args = { apply: false, branded: process.env.BRANDED_EMAILS_V2 === '1', email: true, delayMs: 150, limit: Infinity, only: '' };
  for (const arg of argv.slice(2)) {
    if (arg === '--apply') args.apply = true;
    else if (arg === '--no-email') args.email = false;
    else if (arg === '--branded') args.branded = true;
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
  const { NestFactory } = require('@nestjs/core');
  const { getRepositoryToken } = require('@nestjs/typeorm');
  const { IsNull } = require('typeorm');
  const { AppModule } = require('../dist/app.module');
  const { UserEntity } = require('../dist/entities/user.entity');
  const { InAppNotificationEntity } = require('../dist/entities/in-app-notification.entity');
  const { PinpointService } = require('../dist/notifications/pinpoint.service');
  const { RENTAL_POLICY, POLICY_COPY } = require('../dist/policy/rental-policy.generated');
  const { publicWebOrigin } = require('../dist/common/public-web-origin');
  const { terms } = RENTAL_POLICY;
  // Requiring app.module above ran ConfigModule.forRoot(), which loads .env into process.env, so this sees
  // PUBLIC_WEB_ORIGIN / WEB_BASE_URL. Never PUBLIC_BASE_URL: that is the API, not the website.
  const webOrigin = publicWebOrigin(process.env);
  const { termsEffectiveLabel } = require('../dist/notifications/notice-email-vars');
  const notice = buildNotice(POLICY_COPY, webOrigin, termsEffectiveLabel(process.env));
  const { title, body } = notice;

  console.log(`Notice for Terms ${terms.version} (effective ${termsEffectiveLabel(process.env)}) | links use ${webOrigin}`);
  console.log('--- In-app notice (type=terms_update, data={ type: "terms_update" }) ---');
  console.log(`Title: ${title}`);
  console.log(`Body: ${body}`);
  console.log('--- Email (plain text) ---');
  console.log(`Subject: ${notice.emailSubject}`);
  console.log(`Text:\n${notice.emailText}`);
  console.log('---');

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
            await sendTermsUpdateEmail(pinpoint, user, notice, { branded: args.branded, webOrigin });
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

module.exports = { buildNotice, sendTermsUpdateEmail };

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
