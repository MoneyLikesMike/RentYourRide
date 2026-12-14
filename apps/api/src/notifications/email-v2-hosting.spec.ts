import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { TemplateName } from './template-names';
import { assertSendCovers } from './email-v2-test-utils';
import {
  dailyPriceLabel,
  listingApprovedVars,
  listingDeniedVars,
  payoutExpectedLabel,
  payoutFailedEmail,
  payoutSentVars,
  payoutSetupNeededVars,
} from './email-vars-hosting';

const ORIGIN = 'https://fedev.rentyourride.ca';
const listing = {
  id: 'ride-1',
  title: '2017 Ford Escape',
  city: 'Winnipeg',
  pricePerDay: '58.00',
  photos: [{ uri: 'https://example/car.jpg' }],
};

describe('listing emails', () => {
  it('approved listing names the ride, price and city', async () => {
    const vars = listingApprovedVars('Dana', listing, ORIGIN);
    assert.equal(vars['Vehicle.Model'][0], '2017 Ford Escape');
    assert.equal(vars['Vehicle.ShortName'][0], 'Escape');
    assert.equal(vars['Listing.PricePerDay'][0], '$58 / day');
    assert.equal(vars['Listing.City'][0], 'Winnipeg');
    assert.equal(vars['Url.Listing'][0], `${ORIGIN}/find-your-car/ride-1`);
    assert.equal(dailyPriceLabel('58.50'), '$58.50 / day');
    assert.equal(dailyPriceLabel(''), '');
    await assertSendCovers('ListingApproved', vars);
  });

  it('denied listing uses the ride when we have it, and a generic line when we do not', async () => {
    const vars = listingDeniedVars('Dana', listing, ORIGIN);
    assert.equal(vars['Vehicle.Model'][0], '2017 Ford Escape');
    assert.equal(vars['Url.ListingEdit'][0], `${ORIGIN}/list-your-ride/ride-1/1`);
    await assertSendCovers('ListingDenied', vars);
    const bare = listingDeniedVars('Dana', null, ORIGIN);
    assert.equal(bare['Vehicle.Model'][0], '');
    assert.equal(bare['Url.ListingEdit'][0], `${ORIGIN}/hosting`);
    await assertSendCovers('ListingDenied', bare);
  });
});

describe('payout emails', () => {
  it('setup needed includes the waiting amount; a requirement due does not invent one', async () => {
    const waiting = payoutSetupNeededVars({
      hostFirst: 'Dana',
      guestFirst: 'Amara',
      hostCents: 11135,
      webOrigin: ORIGIN,
    });
    assert.equal(waiting['Payout.Amount'][0], '$111.35');
    assert.equal(waiting['Url.PayoutSetup'][0], `${ORIGIN}/hosting/payouts/setup`);
    await assertSendCovers('PayoutSetupNeeded', waiting);
    const due = payoutSetupNeededVars({ hostFirst: 'Dana', webOrigin: ORIGIN });
    assert.equal(due['Payout.Amount'][0], '');
    assert.equal(due['Renter.FirstName'][0], '');
    await assertSendCovers('PayoutSetupNeeded', due);
  });

  it('payout sent shows the amount and expected date, and hides bank and trip when absent', async () => {
    const arrival = Date.UTC(2026, 11, 16);
    assert.equal(payoutExpectedLabel(arrival), 'Wed, Dec 16');
    const vars = payoutSentVars({
      hostFirst: 'Dana',
      amountLabel: '$111.35',
      arrivalDateMs: arrival,
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Payout.Amount'][0], '$111.35');
    assert.equal(vars['Payout.Expected'][0], 'Wed, Dec 16');
    assert.equal(vars['Payout.Bank'][0], '');
    assert.equal(vars['Payout.BankLast4'][0], '');
    assert.equal(vars['Payout.For'][0], '');
    assert.equal(vars['Url.Payouts'][0], `${ORIGIN}/hosting/payouts`);
    await assertSendCovers('PayoutSent', vars);
    const withBank = payoutSentVars({
      hostFirst: 'Dana',
      amountLabel: '$111.35',
      bankLast4: '6789',
      tripFor: 'Trip RYR-4821 · Amara',
      webOrigin: ORIGIN,
    });
    assert.equal(withBank['Payout.Bank'][0], 'Bank •••• 6789');
    await assertSendCovers('PayoutSent', withBank);
  });

  it('payoutFailed sends PayoutSentBack when branded emails are on', async () => {
    const email = payoutFailedEmail({
      v2: true,
      firstName: 'Dana',
      amountLabel: '$111.35',
      webOrigin: ORIGIN,
    });
    assert.equal(email.kind, 'template');
    if (email.kind !== 'template') return;
    assert.equal(email.template, TemplateName.PayoutSentBack);
    assert.notEqual(email.template, TemplateName.AccountActivityNewPaymentMethod);
    await assertSendCovers('PayoutSentBack', email.vars);
  });

  it('payoutFailed sends plain text, not the payment-method template, when the flag is off', () => {
    const email = payoutFailedEmail({ v2: false, firstName: 'Dana', amountLabel: '$111.35', webOrigin: ORIGIN });
    assert.equal(email.kind, 'plain');
    if (email.kind !== 'plain') return;
    assert.match(email.text, /\$111\.35/);
    assert.doesNotMatch(email.text, /payment method/i);
    const missing = payoutFailedEmail({ v2: false, firstName: '', webOrigin: ORIGIN });
    if (missing.kind === 'plain') assert.match(missing.text, /Hi there,/);
  });

  it('the service wires payoutFailed through payoutFailedEmail and not AccountActivityNewPaymentMethod', () => {
    const src = readFileSync(join(__dirname, 'notifications.service.ts'), 'utf8');
    const start = src.indexOf('payoutFailed(userId: string');
    const end = src.indexOf('signInConnected', start);
    const fn = src.slice(start, end);
    assert.match(fn, /payoutFailedEmail\(/);
    assert.doesNotMatch(fn, /AccountActivityNewPaymentMethod/);
    assert.doesNotMatch(fn, /Card\.Brand/);
  });
});
