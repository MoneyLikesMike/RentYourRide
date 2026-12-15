import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeHostEarnings, SERVICE_FEE_RATE } from '../bookings/host-earnings';
import { hostBreakdownVars } from './booking-context';
import { loadV2 } from './email-v2-test-utils';

const dollars = (text: string) => Math.round(Number(text.replace(/[^0-9.]/g, '')) * 100);

/**
 * The fee numbers the previews and the test sends show come from the real host-earnings calculation
 * (booking and extension alike: both go through hostBreakdownVars), never from a typed-in percentage.
 */
describe('host fee rows in the sample data', async () => {
  const { emails, commonSample } = await loadV2();
  const sampleOf = (name: string) => ({ ...commonSample, ...emails.find((e) => e.name === name)!.sample });

  const check = (name: string, pricing: Record<string, unknown>, days: number) =>
    it(`${name} shows what the real calculation gives`, () => {
      const real = computeHostEarnings(pricing);
      assert.equal(real.serviceFeeRate, SERVICE_FEE_RATE);
      const vars = hostBreakdownVars(pricing, days);
      const sample = sampleOf(name);
      for (const key of ['Booking.ServiceFeeLabel', 'Booking.ServiceFeeDeduction', 'Booking.ServiceFeeMinus', 'Booking.HostRecieveTotal']) {
        assert.equal(sample[key], vars[key][0], `${name} ${key}`);
      }
      assert.equal(dollars(sample['Booking.ServiceFeeMinus']), real.serviceFeeCents);
      assert.equal(dollars(sample['Booking.HostRecieveTotal']), real.hostNetCents);
    });

  // 2 days at $58 with Unlimited kms ($15): fee 25% of $116.
  check('BookingRequest', { tripDays: 2, pricePerDay: 58, baseTripSubtotal: 116, discountedTripSubtotal: 116, unlimitedKmFee: 15, subtotal: 131 }, 2);
  // One extra day at $58: fee 25% of $58, the same rate as a booking.
  check('TripExtensionRequestHost', { tripDays: 1, pricePerDay: 58, baseTripSubtotal: 58, discountedTripSubtotal: 58, unlimitedKmFee: 0, subtotal: 58 }, 1);
});
