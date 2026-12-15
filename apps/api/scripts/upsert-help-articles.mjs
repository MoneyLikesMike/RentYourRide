/**
 * Upserts the late-return / extension help articles into the `articles` table, matched on slug.
 * Safe to re-run. The article text is built from the rental policy (`policy/rental-policy.mjs`), so changing
 * the policy changes the articles the next time this runs.
 *
 * Usage (from the repo, or copied next to .env on the API host):
 *   node apps/api/scripts/upsert-help-articles.mjs                      dry run (default): reads the DB, prints, writes nothing
 *   node apps/api/scripts/upsert-help-articles.mjs --apply              writes the six articles
 *   node apps/api/scripts/upsert-help-articles.mjs --no-db              print the articles only, never connect
 *   node apps/api/scripts/upsert-help-articles.mjs --no-db --write-snapshot
 *                                                                        also writes help-articles.snapshot.json next to this script
 *   node upsert-help-articles.mjs --from-snapshot [--apply]             use the snapshot instead of importing the policy file
 *
 * Options:
 *   --env-file <path>   read DATABASE_URL from this file (default: .env in the current directory)
 *
 * Env:
 *   DATABASE_URL        Postgres connection string (never printed)
 *   POLICY_MODULE       path to rental-policy.mjs, relative to this script or absolute
 *                       (default: ../../../policy/rental-policy.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_PATH = path.join(SCRIPT_DIR, 'help-articles.snapshot.json');
const DEFAULT_POLICY_MODULE = '../../../policy/rental-policy.mjs';

const TOPICS = ['booking', 'trips', 'hosting', 'payouts', 'account', 'damage'];
const BANNED_WORDS = /\b(renters?|owners?|drivers?|customers?)\b/gi;

// ---------------------------------------------------------------------------------------------------------
// Arguments and env
// ---------------------------------------------------------------------------------------------------------

function parseArgs(argv) {
  const args = { apply: false, noDb: false, writeSnapshot: false, fromSnapshot: false, envFile: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--apply') args.apply = true;
    else if (a === '--dry-run') args.apply = false;
    else if (a === '--no-db') args.noDb = true;
    else if (a === '--write-snapshot') args.writeSnapshot = true;
    else if (a === '--from-snapshot') args.fromSnapshot = true;
    else if (a === '--env-file') {
      args.envFile = argv[i + 1] || '';
      i += 1;
    } else throw new Error(`Unknown option: ${a}`);
  }
  if (args.apply && args.noDb) throw new Error('--apply needs the database; remove --no-db.');
  if (args.writeSnapshot && args.fromSnapshot) {
    throw new Error('--write-snapshot builds from the policy; remove --from-snapshot.');
  }
  return args;
}

function loadDotEnv(file) {
  if (!file || !fs.existsSync(file)) return false;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    const key = t.slice(0, i).trim().replace(/^export\s+/, '');
    let val = t.slice(i + 1).trim();
    if (/^(['"]).*\1$/.test(val)) val = val.slice(1, -1);
    if (!(key in process.env)) process.env[key] = val;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------
// Article text (built from POLICY and COPY)
// ---------------------------------------------------------------------------------------------------------

const para = (...s) => s.join(' ');
const bullets = (...items) => items.map((i) => `- ${i}`).join('\n');
const body = (...blocks) => blocks.join('\n\n');
const bold = (s) => `**${s}**`;

function duration(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const hours = h ? `${h} hour${h === 1 ? '' : 's'}` : '';
  const minutes = m ? `${m} minute${m === 1 ? '' : 's'}` : '';
  return [hours, minutes].filter(Boolean).join(' ');
}

function joinAnd(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function buildArticles(P, C) {
  const grace = C.graceLabel; // "30 minutes"
  const graceAdj = `${P.graceMinutes}-minute`; // "30-minute"
  const halfRange = `${duration(P.lateReturn.halfDayFromMinutes)} to ${duration(P.lateReturn.fullDayFromMinutes - 1)}`;
  const fullFrom = duration(P.lateReturn.fullDayFromMinutes);
  const inconvenience = C.inconvenienceLabel;
  const lateExtFee = C.lateExtensionFeeLabel;
  const lateExtProcessing = `${Math.round(P.lateExtension.processingRate * 100)}%`;
  const tripFee = C.tripFeeLabel;
  const processing = C.processingLabel;
  const window = C.autoExtendWindowLabel; // "24 hours"
  const chargeWindow = C.chargeWindowLabel; // "24 hours"
  const effective = C.termsEffectiveLabel;
  const remindBefore = joinAnd(P.reminders.beforeReturnMinutes.map(duration));
  const lateNoticeAfter = duration(P.reminders.lateNoticeAfterMinutes);
  const followUpAfter = duration(P.reminders.lateFollowUpAfterMinutes);

  const effectiveNote = para(
    `The late extension fee and the return reminders apply to bookings made on or after ${effective}.`,
    'Earlier bookings keep the rules they were booked under.',
  );
  const effectiveNoteLateExt = para(
    `The late extension fee applies to bookings made on or after ${effective}.`,
    'Earlier bookings keep the rules they were booked under.',
  );
  const paymentGuest = para(
    'Charges go to your saved payment method: a card, Apple Pay or Google Pay.',
    "That includes times when you're not there.",
  );
  const paymentHost = para(
    "Charges go to the guest's saved payment method: a card, Apple Pay or Google Pay.",
    "That includes times when they're not there.",
  );

  return [
    // ----------------------------------------------------------------------------------------- guest: returning late
    {
      slug: 'help-what-if-i-return-the-car-late',
      title: 'Returning late',
      topic: 'trips',
      popular: true,
      expectExisting: true,
      body: body(
        para(
          "Message your host as soon as you know you'll be late.",
          'If you need more time, extend your trip instead. Extending before the return time means no late fees.',
        ),
        bold('The grace period'),
        para(
          C.graceNote,
          `Return the ride within ${grace} of the return time and there's no late charge.`,
          'Extensions in that time don\'t incur late fees either.',
        ),
        bold('What a late return costs'),
        para("After the grace period, if you haven't extended and the ride isn't back, your host may charge you:"),
        bullets(
          `${bold(`${halfRange} late:`)} half of your trip's average daily rate`,
          `${bold(`${fullFrom} or more late:`)} a full day at your trip's average daily rate`,
          `${bold('Each further day:')} another full day`,
        ),
        'On top of that, the charge includes:',
        bullets(
          `a ${tripFee} trip fee`,
          `a ${inconvenience} inconvenience fee, which goes to your host`,
          `a ${processing} processing fee`,
        ),
        bold("How you're charged"),
        para(
          C.lateReturnHostCharges,
          "You're notified when a charge is made, and you can ask for help within 48 hours.",
          paymentGuest,
        ),
        bold('Reminders'),
        para(
          `We remind you ${remindBefore} before the return time, with an Extend button.`,
          `If the ride still isn't back ${lateNoticeAfter} after the return time, we send a late notice to you and your host.`,
          `If you're more than ${followUpAfter} late, we send a follow-up to let you know a full day now applies.`,
        ),
        bold('If you extend instead'),
        para(
          'If you ask for more time after the grace period while you still have the ride, a late extension fee applies instead of a late return charge.',
          "You're never charged both for the same hours.",
          'Read Extending your trip for the details.',
        ),
        effectiveNote,
      ),
    },

    // ----------------------------------------------------------------------------------------- guest: extending
    {
      slug: 'help-extending-a-trip',
      title: 'Extending your trip',
      topic: 'trips',
      popular: false,
      expectExisting: true,
      body: body(
        'Need more time? Ask your host for an extension from your trip, in the app or on the website.',
        bold('How to extend'),
        bullets(
          'Open your trip and tap **Extend**.',
          'Pick your new return time.',
          'Send the request.',
        ),
        para(
          'We hold the extra amount on your card. You are charged only when your host approves.',
          'If the ride has instant book, the extension is approved straight away.',
          "If your host declines, the hold is released and you aren't charged.",
        ),
        bold('Before the return time'),
        para(
          `We remind you ${remindBefore} before the return time, with an Extend button.`,
          'Extending before the return time means no late fees.',
        ),
        bold('Just after the return time'),
        para(
          C.graceNote,
          `If you extend within ${grace} of the return time, no late fee is added.`,
        ),
        bold('Asking for more time after the grace period'),
        para(
          `If your return time has passed, the ${graceAdj} grace period is over and you still have the ride, the extension is priced from your original return time. You pay:`,
        ),
        bullets(
          'the normal extension price, counted from your original return time',
          `a ${lateExtFee} late extension fee, which goes to your host`,
          `a ${lateExtProcessing} processing fee on that fee`,
        ),
        para(
          "You see the full price, including the late extension fee, and confirm it before anything is charged.",
          "You're never charged a late return fee and a late extension fee for the same hours.",
          'This also applies when we add a new booking to your trip as an extension. Read Booking the same ride again.',
        ),
        effectiveNoteLateExt,
        bold("How you're charged"),
        paymentGuest,
      ),
    },

    // ----------------------------------------------------------------------------------------- guest: after-trip charges
    {
      slug: 'help-after-trip-charges',
      title: 'After-trip charges',
      topic: 'damage',
      popular: false,
      expectExisting: true,
      // The first lines match AFTER_TRIP_CHARGES_ARTICLE_BODY in apps/web/src/components/articleMarkdown.ts.
      body: body(
        `Hosts have ${chargeWindow} after a trip ends to add charges, with photos:\n${bullets(
          `${bold('Cleaning:')} $150 + $10`,
          `${bold('Smoking or pets:')} $150 + $10`,
          `${bold('Fuel:')} the refill cost + $10`,
          `${bold('Late return:')} as in *Returning late*`,
        )}`,
        "You'll see each charge and its photos in the app. If something looks wrong, message us from Help.",
        para(
          'Each charge shows how it was worked out, any fee that goes to your host, and the processing fee.',
          'You can ask for help with a charge for 48 hours after it was made.',
        ),
        bold('Late return charges'),
        para(
          C.lateReturnHostCharges,
          "You're notified when a charge is made, and you can ask for help within 48 hours.",
        ),
        para(paymentGuest),
      ),
    },

    // ----------------------------------------------------------------------------------------- guest: booking again
    {
      slug: 'help-booking-the-same-ride-again',
      title: 'Booking the same ride again',
      topic: 'trips',
      popular: false,
      expectExisting: false,
      body: body(
        para(
          'Still on your trip and want to keep the ride a bit longer?',
          "You can book the same ride again. When it fits, we add the new dates to your current trip as an extension, so you don't need a second booking.",
        ),
        bold('When we add it as an extension'),
        bullets(
          "you're the same guest and it's the same ride",
          "you haven't returned the ride yet",
          `the new booking starts up to ${window} after your trip ends, or overlaps it`,
        ),
        bold('What happens'),
        bullets(
          'The extension runs from your current return time to your new return time.',
          'It costs the normal extension price. Days are rounded up to whole days.',
          'Your host approves it. If the ride has instant book, it is approved straight away.',
          'You pay once. There is no second booking.',
          'You see the dates and price and confirm before anything is charged.',
        ),
        para(
          'Your host is paid once, on your original trip.',
          paymentGuest,
        ),
        bold("When it can't be added"),
        para('It stays a normal new booking when:'),
        bullets(
          'the ride has already been returned',
          `the new booking starts more than ${window} after your trip ends`,
          'the dates are blocked or unavailable',
        ),
        para("In that case, checkout tells you it's a new booking."),
        bold('If your return time has passed'),
        para(
          `If you book after the return time and the ${graceAdj} grace period is over while you still have the ride, the late extension fee applies:`,
          `the extension is priced from your original return time, plus ${lateExtFee} to your host and ${lateExtProcessing} processing on that fee.`,
          "You're never charged a late return fee for the same hours.",
        ),
        effectiveNoteLateExt,
      ),
    },

    // ----------------------------------------------------------------------------------------- host: late returns
    {
      slug: 'help-late-returns-and-late-fees-host',
      title: 'Late returns and late fees',
      topic: 'hosting',
      popular: false,
      expectExisting: false,
      body: body(
        "If a guest doesn't bring your ride back on time, we let you know and you can charge for it. Here's how it works.",
        bold('The grace period'),
        para(
          `Guests have a ${graceAdj} grace period after the return time.`,
          'Returns and extensions in that time don\'t incur late fees.',
        ),
        bold("What you'll hear from us"),
        para(
          `If the ride isn't back ${lateNoticeAfter} after the return time, we send a late notice to you and the guest. It says: "${C.lateNoticeHost}"`,
        ),
        bold('What you can charge'),
        para("If the guest is late and hasn't extended, the late return charge is made up of:"),
        bullets(
          `${bold(`${halfRange} late:`)} half of the trip's average daily rate`,
          `${bold(`${fullFrom} or more late:`)} a full day, and another full day for each further day`,
          `a ${tripFee} trip fee and a ${processing} processing fee`,
          `a ${inconvenience} inconvenience fee, which goes to you`,
        ),
        bold('Closing the trip'),
        para(
          "When you close the trip, the late return charge is pre-filled and ticked. You'll see what the guest pays and what you receive.",
          "It's only charged if you send it.",
        ),
        para(
          'Untick it, or close the trip with no charges, and the guest is not charged for the late return.',
          `If you take no action within ${chargeWindow}, nothing is charged for the late return.`,
        ),
        paymentHost,
        bold('If the guest extends instead'),
        para(
          'If a guest asks for more time after the grace period while they still have the ride, a late extension fee applies instead of a late return charge.',
          `The ${lateExtFee} fee goes to you.`,
          'A guest is never charged both for the same hours. Read Extension requests.',
        ),
        bold('If a guest asks about a charge'),
        para(
          'Guests can ask us for help for 48 hours after a charge.',
          'Your check-in and return photos are what we look at first.',
        ),
        effectiveNote,
      ),
    },

    // ----------------------------------------------------------------------------------------- host: extension requests
    {
      slug: 'help-extension-requests-host',
      title: 'Extension requests',
      topic: 'hosting',
      popular: false,
      expectExisting: false,
      body: body(
        'When a guest wants more time, they ask for an extension from their trip, in the app or on the website. You decide whether to say yes.',
        bold('What you see'),
        para(
          'A request with the guest, the new return time and what you will earn for the extra time.',
          "The guest's card is held for the extra amount. They're charged only when you approve.",
        ),
        bold('Approving or declining'),
        bullets(
          `${bold('Approve:')} the guest is charged and the trip is extended.`,
          `${bold('Decline:')} the hold is released and the guest isn't charged. The trip ends at the original return time.`,
          `${bold('Instant book:')} if your ride has instant book, extensions are approved straight away. You don't need to do anything.`,
        ),
        bold('Late extension requests'),
        para(
          `Sometimes a guest asks for more time after the return time and the ${graceAdj} grace period, while they still have the ride.`,
          'You approve these the same way. The extension is priced from the original return time at the normal extension price, plus:',
        ),
        bullets(
          `a ${lateExtFee} late extension fee, which goes to you`,
          `a ${lateExtProcessing} processing fee on that fee, paid by the guest`,
        ),
        para(
          'A guest is never charged a late return fee and a late extension fee for the same hours.',
          effectiveNoteLateExt,
        ),
        bold('Booked while still on their trip'),
        para(
          'A guest may book the same ride again while they still have it.',
          'When it fits, we add it to their trip as an extension instead of a second booking. You see: "Booked while still on their trip, so we added it as an extension."',
        ),
        bullets(
          "it's the same guest and the same ride",
          "the ride hasn't been returned",
          `the new booking starts up to ${window} after the trip ends, or overlaps it`,
        ),
        para(
          'The extension runs from the current return time to the new return time, at the normal extension price, with days rounded up.',
          'You approve it like any other extension, or instant book approves it for you.',
          "The guest pays once, and you're paid once, on the original trip.",
        ),
        para(
          `If it can't be added as an extension (the ride was returned, it starts more than ${window} later, or your dates are blocked), it comes to you as a normal new booking request.`,
        ),
        paymentHost,
      ),
    },
  ].map((a) => ({
    ...a,
    category: 'help',
    author: 'Rent Your Ride',
    summary: `help-topic:${a.topic}${a.popular ? ' · popular' : ''}`,
  }));
}

function validate(articles) {
  const problems = [];
  const slugs = new Set();
  for (const a of articles) {
    if (slugs.has(a.slug)) problems.push(`${a.slug}: duplicate slug`);
    slugs.add(a.slug);
    if (a.slug.length > 200) problems.push(`${a.slug}: slug too long`);
    if (a.title.length > 255) problems.push(`${a.slug}: title too long`);
    if (a.summary.length > 500) problems.push(`${a.slug}: summary too long`);
    if (!TOPICS.includes(a.topic)) problems.push(`${a.slug}: unknown topic ${a.topic}`);
    if (!a.body.trim()) problems.push(`${a.slug}: empty body`);
    if (/undefined|NaN|\$\{|\[object/.test(`${a.title}\n${a.body}`)) {
      problems.push(`${a.slug}: unresolved value in text`);
    }
    const banned = `${a.title}\n${a.body}`.replace(/driver['’]s licen[cs]e/gi, '').match(BANNED_WORDS);
    if (banned) problems.push(`${a.slug}: banned wording (${[...new Set(banned.map((w) => w.toLowerCase()))].join(', ')})`);
  }
  if (problems.length) throw new Error(`Article check failed:\n- ${problems.join('\n- ')}`);
}

// ---------------------------------------------------------------------------------------------------------
// Loading: from the policy module or from the snapshot
// ---------------------------------------------------------------------------------------------------------

async function loadArticles(args) {
  if (args.fromSnapshot) {
    if (!fs.existsSync(SNAPSHOT_PATH)) throw new Error(`Snapshot not found: ${SNAPSHOT_PATH}`);
    const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
    if (!Array.isArray(snap.articles)) throw new Error('Snapshot has no articles.');
    return { articles: snap.articles, source: `snapshot (terms ${snap.termsVersion || 'unknown'})`, termsVersion: snap.termsVersion };
  }
  const spec = process.env.POLICY_MODULE || DEFAULT_POLICY_MODULE;
  const file = path.isAbsolute(spec) ? spec : path.resolve(SCRIPT_DIR, spec);
  if (!fs.existsSync(file)) {
    throw new Error(`Policy module not found: ${file}\nSet POLICY_MODULE, or use --from-snapshot.`);
  }
  const mod = await import(pathToFileURL(file).href);
  if (!mod.POLICY || !mod.COPY) throw new Error('Policy module must export POLICY and COPY.');
  return {
    articles: buildArticles(mod.POLICY, mod.COPY),
    source: `policy (terms ${mod.POLICY.terms?.version || 'unknown'})`,
    termsVersion: mod.POLICY.terms?.version,
  };
}

function writeSnapshot(articles, termsVersion) {
  const snap = {
    note: 'Generated by upsert-help-articles.mjs --write-snapshot. Do not edit by hand.',
    termsVersion: termsVersion || null,
    articles: articles.map(({ slug, title, topic, popular, expectExisting, category, summary, author, body: text }) => ({
      slug, title, topic, popular, expectExisting, category, summary, author, body: text,
    })),
  };
  fs.writeFileSync(SNAPSHOT_PATH, `${JSON.stringify(snap, null, 2)}\n`);
  return SNAPSHOT_PATH;
}

// ---------------------------------------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------------------------------------

async function connect() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (put it in .env or use --env-file).');
  const pg = (await import('pg')).default;
  const raw = process.env.DATABASE_URL;
  const local = /@(localhost|127\.0\.0\.1)\b/.test(raw);
  // RDS presents a chain pg will not verify by default; drop sslmode so the explicit ssl option wins.
  const client = new pg.Client({
    connectionString: raw.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''),
    ssl: local ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

const UPSERT_SQL = `
  INSERT INTO articles
    (id, slug, title, category, summary, body, author, published, published_at, created_at, updated_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, true, now(), now(), now())
  ON CONFLICT (slug) DO UPDATE SET
    title = EXCLUDED.title,
    category = EXCLUDED.category,
    summary = EXCLUDED.summary,
    body = EXCLUDED.body,
    author = EXCLUDED.author,
    published = EXCLUDED.published,
    published_at = COALESCE(articles.published_at, now()),
    updated_at = now()
  RETURNING (xmax = 0) AS inserted`;

// ---------------------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------------------

function printArticle(a, index, total, status) {
  console.log('='.repeat(78));
  console.log(`[${index}/${total}] ${a.slug}  —  ${status}`);
  console.log(`title:    ${a.title}`);
  console.log(`topic:    ${a.topic}${a.popular ? ' (popular)' : ''}`);
  console.log(`summary:  ${a.summary}`);
  console.log('-'.repeat(78));
  console.log(a.body);
  console.log('');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { articles, source, termsVersion } = await loadArticles(args);
  validate(articles);

  console.log(`Help articles: ${articles.length} built from ${source}.`);

  if (args.writeSnapshot) {
    console.log(`Snapshot written: ${path.relative(process.cwd(), writeSnapshot(articles, termsVersion))}`);
  }

  if (args.noDb) {
    articles.forEach((a, i) => printArticle(a, i + 1, articles.length, 'not checked against the database (--no-db)'));
    console.log('--no-db: nothing was read or written.');
    return;
  }

  loadDotEnv(args.envFile ? path.resolve(args.envFile) : path.resolve(process.cwd(), '.env'));
  const client = await connect();
  try {
    const slugs = articles.map((a) => a.slug);
    const { rows } = await client.query('SELECT slug FROM articles WHERE slug = ANY($1::text[])', [slugs]);
    const existing = new Set(rows.map((r) => r.slug));

    if (!args.apply) {
      articles.forEach((a, i) => {
        const has = existing.has(a.slug);
        let status = has ? 'would UPDATE' : 'would INSERT';
        if (!has && a.expectExisting) status += ' (expected to exist already; check the slug)';
        printArticle(a, i + 1, articles.length, status);
      });
      console.log('DRY RUN: nothing was written. Run again with --apply to write.');
      return;
    }

    await client.query('BEGIN');
    try {
      let n = 0;
      for (const a of articles) {
        n += 1;
        const res = await client.query(UPSERT_SQL, [randomUUID(), a.slug, a.title, a.category, a.summary, a.body, a.author]);
        console.log(`[${n}/${articles.length}] ${res.rows[0].inserted ? 'inserted' : 'updated '} ${a.slug}`);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
    console.log('Done.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  let msg = String(err?.message || err);
  const url = process.env.DATABASE_URL;
  if (url) msg = msg.split(url).join('[DATABASE_URL]');
  console.error(msg);
  process.exit(1);
});
