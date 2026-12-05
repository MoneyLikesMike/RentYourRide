import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingEntity } from '../entities/booking.entity';
import { BookingsService } from './bookings.service';
import { dueHostPayoutParts, type StoredHostPayoutPart } from './host-payout-schedule';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse('2026-12-01T16:00:00.000Z');

function pricing(days: number, extras: { delivery?: number; clean?: number } = {}) {
  const daily = 100 * days;
  const delivery = extras.delivery || 0;
  const clean = extras.clean || 0;
  return {
    tripDays: days,
    pricePerDay: 100,
    discountedTripSubtotal: daily,
    selectedDeliveryFee: delivery,
    prepaidCleanFee: clean,
    serviceFeeRate: 0.25,
    serviceFeeBase: 'discounted' as const,
  };
}

function figures(days: number, extras: { delivery?: number; clean?: number } = {}) {
  const dailyCents = 10000 * days;
  const fee = Math.round(dailyCents * 0.25);
  const delivery = Math.round((extras.delivery || 0) * 100);
  const clean = Math.round((extras.clean || 0) * 100);
  return {
    hostNetCents: dailyCents - fee + delivery + clean,
    dailyPortionCents: dailyCents - fee,
    extrasCents: clean,
    deliveryCents: delivery,
  };
}

function input(overrides: Partial<Parameters<typeof dueHostPayoutParts>[0]> = {}) {
  const money = figures(3);
  return {
    tripDays: 3,
    startMs: START,
    endMs: START + 3 * DAY,
    completed: false,
    nowMs: START,
    ...money,
    sent: [] as StoredHostPayoutPart[],
    ...overrides,
  };
}

describe('host payout schedule', () => {
  it('does not transfer at check-in', () => {
    const due = dueHostPayoutParts(input({ nowMs: START, completed: false }));
    assert.deepEqual(due, []);
    const long = dueHostPayoutParts(input({
      ...figures(30),
      tripDays: 30,
      endMs: START + 30 * DAY,
      nowMs: START,
      completed: false,
    }));
    assert.deepEqual(long, []);
  });

  it('pays a short trip once, when it is completed', () => {
    const money = figures(3);
    const first = dueHostPayoutParts(input({
      completed: true,
      nowMs: START + 3 * DAY,
      actualEndMs: START + 3 * DAY,
    }));
    assert.equal(first.length, 1);
    assert.equal(first[0].kind, 'final');
    assert.equal(first[0].n, 1);
    assert.equal(first[0].amountCents, money.hostNetCents);
    const sent: StoredHostPayoutPart[] = [{
      ...first[0],
      transferId: 'tr_short',
      sentAt: START + 3 * DAY,
    }];
    const again = dueHostPayoutParts(input({
      completed: true,
      nowMs: START + 3 * DAY + 1000,
      actualEndMs: START + 3 * DAY,
      sent,
    }));
    assert.deepEqual(again, []);
  });

  it('splits a 30-day trip into 4 weekly parts and a final part that match the trip total', () => {
    const money = figures(30, { delivery: 20, clean: 40 });
    const sent: StoredHostPayoutPart[] = [];
    const amounts: number[] = [];
    for (let week = 1; week <= 4; week += 1) {
      const now = START + week * 7 * DAY;
      const due = dueHostPayoutParts(input({
        ...money,
        tripDays: 30,
        endMs: START + 30 * DAY,
        completed: false,
        nowMs: now,
        sent,
      }));
      assert.equal(due.length, 1, `week ${week}`);
      assert.equal(due[0].kind, 'week');
      assert.equal(due[0].week, week);
      assert.equal(due[0].weeks, 5);
      amounts.push(due[0].amountCents);
      sent.push({ ...due[0], transferId: `tr_${week}`, sentAt: now });
    }
    const final = dueHostPayoutParts(input({
      ...money,
      tripDays: 30,
      endMs: START + 30 * DAY,
      completed: true,
      nowMs: START + 30 * DAY,
      actualEndMs: START + 30 * DAY,
      sent,
    }));
    assert.equal(final.length, 1);
    assert.equal(final[0].kind, 'final');
    assert.equal(final[0].week, 5);
    assert.equal(final[0].weeks, 5);
    const total = amounts.reduce((sum, cents) => sum + cents, 0) + final[0].amountCents;
    assert.equal(total, money.hostNetCents);
    assert.ok(final[0].amountCents > money.extrasCents + money.deliveryCents);
  });

  it('pays a 10-day trip returned on day 6 in full, as week 1 plus a final part', () => {
    const money = figures(10);
    const earlyEnd = START + 6 * DAY;
    const due = dueHostPayoutParts(input({
      ...money,
      tripDays: 10,
      endMs: START + 10 * DAY,
      completed: true,
      nowMs: earlyEnd,
      actualEndMs: earlyEnd,
    }));
    assert.equal(due.length, 2);
    assert.equal(due[0].kind, 'week');
    assert.equal(due[0].week, 1);
    assert.equal(due[1].kind, 'final');
    assert.equal(due[0].amountCents + due[1].amountCents, money.hostNetCents);

    const again = dueHostPayoutParts(input({
      ...money,
      tripDays: 10,
      endMs: START + 10 * DAY,
      completed: true,
      nowMs: earlyEnd + 1000,
      actualEndMs: earlyEnd,
      sent: due.map((part) => ({ ...part, transferId: `tr_${part.n}`, sentAt: earlyEnd })),
    }));
    assert.deepEqual(again, []);
  });

  it('folds weeks that never started into the final part and still pays the full trip', () => {
    const money = figures(30);
    const earlyEnd = START + 6 * DAY;
    const due = dueHostPayoutParts(input({
      ...money,
      tripDays: 30,
      endMs: START + 30 * DAY,
      completed: true,
      nowMs: earlyEnd,
      actualEndMs: earlyEnd,
    }));
    assert.equal(due.filter((part) => part.kind === 'week').length, 1);
    assert.equal(due.filter((part) => part.kind === 'final').length, 1);
    const total = due.reduce((sum, part) => sum + part.amountCents, 0);
    assert.equal(total, money.hostNetCents);
  });

  it('takes a breakdown refund off the final part and does not reverse a week already sent', () => {
    const money = figures(10);
    const earlyEnd = START + 6 * DAY;
    const hostShare = Math.round(10000 * 0.75);
    const due = dueHostPayoutParts(input({
      ...money,
      tripDays: 10,
      endMs: START + 10 * DAY,
      completed: true,
      nowMs: earlyEnd,
      actualEndMs: earlyEnd,
      breakdownHostShareCents: hostShare,
    }));
    assert.equal(due.length, 2);
    assert.equal(due[0].kind, 'week');
    const full = dueHostPayoutParts(input({
      ...money,
      tripDays: 10,
      endMs: START + 10 * DAY,
      completed: true,
      nowMs: earlyEnd,
      actualEndMs: earlyEnd,
    }));
    assert.equal(due[0].amountCents, full[0].amountCents);
    assert.equal(due[0].amountCents + due[1].amountCents, money.hostNetCents - hostShare);

    const held = dueHostPayoutParts(input({
      ...money,
      tripDays: 10,
      endMs: START + 10 * DAY,
      completed: true,
      nowMs: earlyEnd,
      actualEndMs: earlyEnd,
      holdFinal: true,
    }));
    assert.equal(held.length, 1);
    assert.equal(held[0].kind, 'week');

    const sent: StoredHostPayoutPart[] = [{
      ...due[0],
      amountCents: money.hostNetCents,
      transferId: 'tr_week',
      sentAt: earlyEnd,
    }];
    const noClawback = dueHostPayoutParts(input({
      ...money,
      tripDays: 10,
      endMs: START + 10 * DAY,
      completed: true,
      nowMs: earlyEnd,
      actualEndMs: earlyEnd,
      breakdownHostShareCents: hostShare,
      sent,
    }));
    assert.deepEqual(noClawback, []);
  });

  it('pays nothing a second time when the job runs again', () => {
    const money = figures(30);
    const now = START + 14 * DAY;
    const first = dueHostPayoutParts(input({
      ...money,
      tripDays: 30,
      endMs: START + 30 * DAY,
      nowMs: now,
    }));
    assert.equal(first.length, 2);
    const sent = first.map((part, index) => ({
      ...part,
      transferId: `tr_${index}`,
      sentAt: now,
    }));
    const second = dueHostPayoutParts(input({
      ...money,
      tripDays: 30,
      endMs: START + 30 * DAY,
      nowMs: now + 1000,
      sent,
    }));
    assert.deepEqual(second, []);
  });
});

describe('settleHostTripPayout', () => {
  function harness(booking: BookingEntity) {
    const calls: { amountCents: number; idempotencyKey?: string }[] = [];
    const service = new BookingsService(
      { findOne: async () => booking, save: async (row: BookingEntity) => row } as never,
      {} as never,
      {} as never,
      {} as never,
      { findOne: async () => ({ stripeConnectAccountId: 'acct_host' }) } as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      {
        payoutSetupNeeded: () => undefined,
        breakdownPayoutHeld: () => undefined,
        breakdownPayoutReleased: () => undefined,
      } as never,
      {
        isConfigured: () => true,
        transferToHost: async (opts: { amountCents: number; idempotencyKey?: string }) => {
          calls.push({ amountCents: opts.amountCents, idempotencyKey: opts.idempotencyKey });
          return { id: `tr_${calls.length}` };
        },
      } as never,
      {} as never,
    );
    return { service, calls, booking };
  }

  it('does not transfer when check-in makes a short trip active', async () => {
    const booking = {
      id: 'book-short',
      status: 'active',
      hostUserId: 'host-1',
      bookingDates: { start: START, end: START + 3 * DAY },
      pricing: pricing(3),
      lifecycle: { stripeChargeId: 'ch_1' },
    } as unknown as BookingEntity;
    const { service, calls } = harness(booking);
    await service.settleHostTripPayout(booking, START);
    assert.equal(calls.length, 0);
  });

  it('transfers a completed short trip once', async () => {
    const booking = {
      id: 'book-short',
      status: 'completed',
      hostUserId: 'host-1',
      bookingDates: { start: START, end: START + 3 * DAY },
      pricing: pricing(3),
      lifecycle: { stripeChargeId: 'ch_1', hostCheckoutTripEndedAt: START + 3 * DAY },
    } as unknown as BookingEntity;
    const { service, calls } = harness(booking);
    await service.settleHostTripPayout(booking, START + 3 * DAY);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].idempotencyKey, 'book-short_part_1');
    assert.equal(calls[0].amountCents, figures(3).hostNetCents);
    await service.settleHostTripPayout(booking, START + 3 * DAY + 60_000);
    assert.equal(calls.length, 1);
  });

  it('refunds unused daily-rate days after a breakdown and stores it on the booking', async () => {
    const booking = {
      id: 'book-long',
      status: 'completed',
      hostUserId: 'host-1',
      stripePaymentIntentId: 'pi_1',
      bookingDates: { start: START, end: START + 10 * DAY },
      pricing: pricing(10),
      lifecycle: { stripeChargeId: 'ch_1', hostCheckoutTripEndedAt: START + 6 * DAY },
    } as unknown as BookingEntity;
    const refunds: number[] = [];
    const service = new BookingsService(
      { findOne: async () => booking, save: async (row: BookingEntity) => row } as never,
      {} as never,
      {} as never,
      {} as never,
      { findOne: async () => ({ stripeConnectAccountId: 'acct_host' }) } as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      {
        payoutSetupNeeded: () => undefined,
        breakdownPayoutHeld: () => undefined,
        breakdownPayoutReleased: () => undefined,
      } as never,
      {
        isConfigured: () => true,
        refundBookingPayment: async (_id: string, _description: string, amountCents: number) => {
          refunds.push(amountCents);
          return { refundId: 're_1' };
        },
        transferToHost: async () => ({ id: 'tr_final' }),
      } as never,
      {} as never,
    );
    const record = await service.refundUnusedDaysForBreakdown(booking.id, 'breakdown');
    const daily = 10000 * 10;
    const unused = 4;
    assert.equal(refunds[0], Math.round((daily * unused) / 10));
    assert.equal(record.dailyRateCents, refunds[0]);
    assert.equal(record.hostShareCents, Math.round(refunds[0] * 0.75));
    assert.equal(record.unusedDays, unused);
    assert.equal(record.stripeRefundId, 're_1');
    const stored = (booking.lifecycle as { breakdownRefund?: { reason: string } }).breakdownRefund;
    assert.equal(stored?.reason, 'breakdown');
    const again = await service.refundUnusedDaysForBreakdown(booking.id, 'breakdown');
    assert.equal(refunds.length, 1);
    assert.equal(again.stripeRefundId, 're_1');
  });

  function heldBooking(days: number, endOffsetDays: number, extra: Record<string, unknown> = {}) {
    return {
      id: 'book-held',
      status: 'completed',
      hostUserId: 'host-1',
      stripePaymentIntentId: 'pi_1',
      bookingDates: { start: START, end: START + days * DAY },
      pricing: pricing(days),
      lifecycle: {
        stripeChargeId: 'ch_1',
        hostCheckoutTripEndedAt: START + endOffsetDays * DAY,
        breakdownHold: { reportedAt: START, caseId: 'case-1' },
        ...extra,
      },
    } as unknown as BookingEntity;
  }

  it('does not send a held final part when the trip is completed', async () => {
    const booking = heldBooking(3, 3);
    const { service, calls } = harness(booking);
    await service.settleHostTripPayout(booking, START + 3 * DAY);
    assert.equal(calls.length, 0);
    const hold = (booking.lifecycle as { breakdownHold: { decision?: string; completedAt?: number } }).breakdownHold;
    assert.equal(hold.decision ?? null, null);
    assert.equal(hold.completedAt, START + 3 * DAY);
  });

  it('sends the final part minus the host share when support refunds', async () => {
    const booking = heldBooking(3, 1);
    const calls: { amountCents: number }[] = [];
    const service = new BookingsService(
      { findOne: async () => booking, save: async (row: BookingEntity) => row } as never,
      {} as never,
      {} as never,
      {} as never,
      { findOne: async () => ({ stripeConnectAccountId: 'acct_host' }) } as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      { payoutSetupNeeded: () => undefined, breakdownPayoutHeld: () => undefined, breakdownPayoutReleased: () => undefined } as never,
      {
        isConfigured: () => true,
        refundBookingPayment: async () => ({ refundId: 're_hold' }),
        transferToHost: async (opts: { amountCents: number }) => {
          calls.push({ amountCents: opts.amountCents });
          return { id: `tr_${calls.length}` };
        },
      } as never,
      {} as never,
    );
    const result = await service.refundUnusedDaysForBreakdown(booking.id, 'breakdown');
    const refundCents = Math.round((10000 * 3 * 2) / 3);
    const share = Math.round(refundCents * 0.75);
    const paid = calls.reduce((sum, call) => sum + call.amountCents, 0);
    assert.equal(calls.length, 1);
    assert.equal(paid, figures(3).hostNetCents - share);
    assert.equal(result.hostShareRecovered, share);
    assert.equal((booking.lifecycle as { breakdownHold: { decision: string } }).breakdownHold.decision, 'refund');
  });

  it('sends the final part in full when support chooses no refund', async () => {
    const booking = heldBooking(3, 3);
    const { service, calls } = harness(booking);
    const result = await service.declineBreakdownRefund(booking.id);
    assert.equal(result.decision, 'declined');
    assert.equal(calls.reduce((sum, call) => sum + call.amountCents, 0), figures(3).hostNetCents);
  });

  it('sends the final part in full 72 hours after completion', async () => {
    const completedAt = START + 3 * DAY;
    const booking = heldBooking(3, 3, {
      breakdownHold: { reportedAt: START, caseId: 'case-1', completedAt },
    });
    const { service, calls } = harness(booking);
    await service.settleHostTripPayout(booking, completedAt + 73 * 60 * 60 * 1000);
    assert.equal(calls.reduce((sum, call) => sum + call.amountCents, 0), figures(3).hostNetCents);
    assert.equal((booking.lifecycle as { breakdownHold: { decision: string } }).breakdownHold.decision, 'timeout');
  });

  it('reports hostShareRecovered 0 when the final part was already sent', async () => {
    const booking = heldBooking(10, 6, { hostTransferId: 'tr_done' });
    const calls: { amountCents: number }[] = [];
    const service = new BookingsService(
      { findOne: async () => booking, save: async (row: BookingEntity) => row } as never,
      {} as never,
      {} as never,
      {} as never,
      { findOne: async () => ({ stripeConnectAccountId: 'acct_host' }) } as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      { payoutSetupNeeded: () => undefined, breakdownPayoutReleased: () => undefined } as never,
      {
        isConfigured: () => true,
        refundBookingPayment: async () => ({ refundId: 're_late' }),
        transferToHost: async (opts: { amountCents: number }) => {
          calls.push({ amountCents: opts.amountCents });
          return { id: 'tr_new' };
        },
      } as never,
      {} as never,
    );
    const result = await service.refundUnusedDaysForBreakdown(booking.id, 'breakdown');
    assert.equal(calls.length, 0);
    assert.equal(result.hostShareRecovered, 0);
    assert.equal((booking.lifecycle as { hostTransferId: string }).hostTransferId, 'tr_done');
  });
});
