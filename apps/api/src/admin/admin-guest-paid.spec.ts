import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hostPayoutSlices } from './admin-booking-detail';
import { extensionHostNetCents, guestPaidFromRecords, mergeGapCharges, type PaidExtension } from './admin-guest-paid';
import { hostNetCentsForPricing } from '../bookings/host-earnings';
import { mergeExtensionIntoTrip, quoteExtensionStay } from '../bookings/extension-quote';

const DAY = 24 * 3600 * 1000;
const quote = (days: number, totalDays: number) =>
  quoteExtensionStay({ pricePerDay: 58, extraDays: days, totalDays, weeklyDiscount: 0, monthlyDiscount: 0, dailyKm: null, unlimitedKm: true }) as Record<string, unknown>;

/** RYR-099C shape: 1 day trip, then a 1 day gap charge and a merged 2 day daily. */
function mergedTrip() {
  const original = quote(1, 1);
  const gap = { ...quote(1, 2), gapBeforeBookingId: 'aaaa1111-0000-0000-0000-000000000000' };
  const daily = { ...quote(2, 4), mergedFromBookingId: 'aaaa1111-0000-0000-0000-000000000000' };
  let trip = original;
  trip = mergeExtensionIntoTrip(trip, { ...gap, totalTripDays: 2 });
  trip = mergeExtensionIntoTrip(trip, { ...daily, totalTripDays: 4 });
  const extensions: PaidExtension[] = [
    { id: 'e-gap', status: 'approved', previousEndMs: 10 * DAY, newEndMs: 11 * DAY, pricing: gap, stripePaymentIntentId: 'pi_gap' },
    { id: 'e-daily', status: 'approved', previousEndMs: 11 * DAY, newEndMs: 13 * DAY, pricing: daily, stripePaymentIntentId: 'pi_daily' },
  ];
  return { trip, extensions };
}

describe('admin guest paid (merged trip)', () => {
  it('lists the original trip, the gap charge and the merged daily, each with its own rate × days', () => {
    const { trip, extensions } = mergedTrip();
    const split = guestPaidFromRecords(trip, extensions);
    assert.deepEqual(split.lines.map((l) => [l.kind, l.days, l.rateTimesDays, l.tripFee, l.total]), [
      ['original', 1, 58, 5.8, 63.8],
      ['merge_gap', 1, 58, 5.8, 63.8],
      ['merged', 2, 116, 11.6, 127.6],
    ]);
    assert.match(split.lines[1]!.label, /^Merge gap charge \(RYR-AAAA\)/);
    assert.equal(split.linesSum, 255.2);
    assert.equal(split.linesSum, split.grandTotal);
    assert.match(split.lines[2]!.summary, /\$58\.00 × 2 = \$116\.00, trip fee \$11\.60, = \$127\.60/);
  });

  it('two plain extensions are numbered and still add up, with credits on the original only', () => {
    const e1 = quote(1, 2);
    const e2 = quote(2, 4);
    let trip = { ...quote(2, 2), creditsApplied: 25 } as Record<string, unknown>;
    const orig = { ...trip };
    trip = mergeExtensionIntoTrip(trip, { ...e1, totalTripDays: 3 });
    trip = mergeExtensionIntoTrip(trip, { ...e2, totalTripDays: 5 });
    trip = { ...trip, grandTotal: Math.round((Number(trip.grandTotal) - 25) * 100) / 100 };
    const split = guestPaidFromRecords(
      trip,
      [
        { id: 'a', status: 'approved', previousEndMs: 0, newEndMs: 0, pricing: e1 },
        { id: 'b', status: 'approved', previousEndMs: 0, newEndMs: 0, pricing: e2 },
        { id: 'c', status: 'declined', previousEndMs: 0, newEndMs: 0, pricing: quote(9, 11) },
      ],
      { creditsDollars: 25 },
    );
    assert.deepEqual(split.lines.map((l) => l.label), ['Original trip', 'Extension 1', 'Extension 2']);
    assert.equal(split.lines[0]!.days, 2);
    assert.equal(split.lines[0]!.credits, 25);
    assert.equal(split.lines[0]!.total, Math.round((Number(orig.grandTotal) - 25) * 100) / 100);
    assert.equal(split.linesSum, split.grandTotal);
  });

  it('a trip with no extension keeps the single Trip line', () => {
    const split = guestPaidFromRecords(quote(3, 3), []);
    assert.equal(split.hasExtension, false);
    assert.equal(split.lines.length, 1);
    assert.equal(split.linesSum, split.grandTotal);
  });

  it('lists the gap charge under Charges', () => {
    const { extensions } = mergedTrip();
    const rows = mergeGapCharges(extensions);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.amountCents, 6380);
    assert.equal(rows[0]!.paymentIntentId, 'pi_gap');
    assert.equal(rows[0]!.canRefund, false);
    assert.match(rows[0]!.chargeLabel, /Merge gap charge \(RYR-AAAA\): 1 day/);
  });

  it('host parts add up to the host total: Trip + each extension = $174.00', () => {
    const { trip, extensions } = mergedTrip();
    const hostTotal = hostNetCentsForPricing(trip);
    assert.equal(hostTotal, 17400);
    const extNet = extensions.reduce((s, e) => s + extensionHostNetCents(e), 0);
    assert.equal(extNet, 13050);
    const { slices, summaryLabel } = hostPayoutSlices({
      lifecycle: {},
      tripAmountCents: hostTotal - extNet,
      extensions: extensions.map((e) => ({ ...e, hostPayoutCents: extensionHostNetCents(e), hostPayoutStatus: 'scheduled' })),
    });
    assert.deepEqual(slices.map((s) => [s.label, s.amountCents]), [
      ['Trip', 4350],
      ['Merge gap days', 4350],
      ['Extension', 8700],
    ]);
    assert.equal(summaryLabel, 'Trip $43.50 + Merge gap days $43.50 + Extension $87.00 = $174.00');
  });
});
