import { BOOKING_SAMPLE } from '../samples.mjs';
import { button, buttonPair, callout, infoCard, row, steps, text, tripCard, whenEmpty, whenSet } from '../layout.mjs';

const HOST = { 'Host.FirstName': 'Dana' };
const LISTING = {
  ...HOST,
  'Vehicle.Model': '2017 Ford Escape',
  'Vehicle.ShortName': 'Escape',
  'Vehicle.CoverImage': BOOKING_SAMPLE['Vehicle.CoverImage'],
  'Listing.PricePerDay': '$58 / day',
  'Listing.City': 'Winnipeg',
  'Url.Listing': 'https://fedev.rentyourride.ca/find-your-car/escape',
  'Url.ListingEdit': 'https://fedev.rentyourride.ca/list-your-ride/escape/1',
};

export default [
  {
    name: 'ListingApproved',
    audience: 'host',
    subject: 'We Approved Your Listing! ✅',
    preheader: 'Your {{Vehicle.ShortName}} is live. Guests can book it now.',
    title: { image: 'ListingApproved', alt: 'You’re Good To Go!' },
    body: [
      text('Hi {{Host.FirstName}}, your {{Vehicle.Model}} is live. Guests can find and book it now.'),
      tripCard({
        header: { sub: '' },
        rows: [
          row('Price', '{{Listing.PricePerDay}}', { optional: 'Listing.PricePerDay' }),
          row('City', '{{Listing.City}}', { optional: 'Listing.City' }),
        ],
      }),
      steps([
        'Set up payouts so you get paid.',
        'Keep your calendar up to date.',
        'Turn on Instant Book to get more trips.',
      ]),
      buttonPair(['View your listing', '{{Url.Listing}}'], ['Read the host guidelines', '{{Url.HostGuidelines}}']),
    ],
    policy: null,
    sample: LISTING,
  },
  {
    name: 'ListingDenied',
    audience: 'host',
    subject: 'Your Listing Needs Changes',
    preheader: 'Here’s what to fix before it can go live.',
    title: { image: 'ListingDenied', alt: 'Your Listing Needs Changes' },
    body: [
      whenSet(
        'Vehicle.Model',
        text('Hi {{Host.FirstName}}, we couldn’t approve your {{Vehicle.Model}} yet.'),
      ),
      whenEmpty(
        'Vehicle.Model',
        text('Hi {{Host.FirstName}}, we couldn’t approve your listing yet.'),
      ),
      callout(
        'warn',
        'Please make sure your ride fits our guidelines, then update the listing and send it again.',
      ),
      buttonPair(['Edit your listing', '{{Url.ListingEdit}}'], ['Contact support', '{{Url.Contact}}']),
    ],
    policy: null,
    sample: LISTING,
  },
  {
    name: 'PayoutSetupNeeded',
    audience: 'host',
    subject: 'Set Up Payouts To Get Paid',
    preheader:
      "{{#eq Payout.Amount ''}}Stripe needs one more thing before it can send your earnings.{{else}}{{Payout.Amount}} is waiting for you.{{/eq}}",
    title: { image: 'PayoutSetupNeeded', alt: 'Set Up Payouts' },
    body: [
      whenSet(
        'Payout.Amount',
        text(
          'Hi {{Host.FirstName}}, you have {{Payout.Amount}} waiting from {{Renter.FirstName}}’s trip, but we don’t have your payout details yet.',
        ),
      ),
      whenEmpty(
        'Payout.Amount',
        text('Hi {{Host.FirstName}}, Stripe needs a bit more before we can send your earnings.'),
      ),
      button('Set up payouts', '{{Url.PayoutSetup}}'),
      text('It takes about 3 minutes. Your bank details are handled securely by Stripe.'),
    ],
    policy: null,
    sample: {
      ...HOST,
      'Renter.FirstName': 'Amara',
      'Payout.Amount': '$102.00',
      'Url.PayoutSetup': 'https://fedev.rentyourride.ca/hosting/payouts/setup',
    },
  },
  {
    name: 'PayoutSent',
    audience: 'host',
    subject: 'Your Payout Is On Its Way 💸',
    preheader:
      "{{#eq Payout.BankLast4 ''}}{{Payout.Amount}} is on its way to your bank.{{else}}{{Payout.Amount}} to your bank account ending {{Payout.BankLast4}}.{{/eq}}",
    title: { image: 'PayoutSent', alt: 'Your Payout Is On Its Way' },
    body: [
      text('Hi {{Host.FirstName}}, we sent your earnings to your bank.'),
      infoCard([
        row('Amount', '{{Payout.Amount}}'),
        row('To', '{{Payout.Bank}}', { optional: 'Payout.Bank' }),
        row('Expected', '{{Payout.Expected}}', { optional: 'Payout.Expected' }),
        row('For', '{{Payout.For}}', { optional: 'Payout.For' }),
      ]),
      button('See your earnings', '{{Url.Payouts}}'),
    ],
    policy: null,
    sample: {
      ...HOST,
      'Payout.Amount': '$102.00',
      'Payout.Bank': 'Bank •••• 6789',
      'Payout.BankLast4': '6789',
      'Payout.Expected': 'Wed, Dec 16',
      'Payout.For': 'Trip RYR-4821 · Amara',
      'Url.Payouts': 'https://fedev.rentyourride.ca/hosting/payouts',
    },
  },
  {
    name: 'PayoutSentBack',
    audience: 'host',
    subject: 'Your Payout Was Sent Back',
    preheader:
      "{{#eq Payout.Amount ''}}Update your bank details so we can send your payout again.{{else}}Update your bank details to get your {{Payout.Amount}}.{{/eq}}",
    title: { image: 'PayoutReturned', alt: 'Your Payout Was Sent Back' },
    body: [
      whenSet(
        'Payout.Amount',
        text(
          'Hi {{Host.FirstName}}, your bank returned a payout of {{Payout.Amount}}. This usually means the account details are wrong or the account is closed.',
        ),
      ),
      whenEmpty(
        'Payout.Amount',
        text(
          'Hi {{Host.FirstName}}, your bank returned a payout. This usually means the account details are wrong or the account is closed.',
        ),
      ),
      callout('warn', 'Update your payout details and we’ll send it again.'),
      button('Update payout details', '{{Url.PayoutBank}}'),
    ],
    policy: null,
    sample: {
      ...HOST,
      'Payout.Amount': '$102.00',
      'Url.PayoutBank': 'https://fedev.rentyourride.ca/hosting/payouts/bank',
    },
  },
];
