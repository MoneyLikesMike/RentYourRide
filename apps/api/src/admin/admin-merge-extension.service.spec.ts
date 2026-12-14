import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EntityManager } from 'typeorm';
import { bookingTripNumber } from '../bookings/merged-booking';
import { AdminMergeExtensionService } from './admin-merge-extension.service';
import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { AdminAuditLogEntity } from '../entities/admin-audit-log.entity';

const H = 3600000;
const D = 24 * H;
const END = Date.UTC(2026, 11, 20, 15);
const PARENT = 'aaaa1111-0000-4000-8000-000000000001';
const DAILY = 'bbbb2222-0000-4000-8000-000000000002';

function booking(id: string, over: Record<string, unknown>): BookingEntity {
  return {
    id,
    status: 'confirmed',
    guestUserId: 'g1',
    hostUserId: 'h1',
    listingId: 'l1',
    stripePaymentIntentId: null,
    bookingDates: {},
    pricing: {},
    lifecycle: {},
    ...over,
  } as unknown as BookingEntity;
}

function world(
  opts: {
    dailyPaid?: boolean;
    piTaken?: boolean;
    gapHours?: number;
    declineExtra?: boolean;
    failWriteAfterCharge?: boolean;
  } = {},
) {
  const gap = (opts.gapHours ?? 0) * H;
  const parent = booking(PARENT, {
    stripePaymentIntentId: 'pi_parent',
    bookingDates: { start: END - 3 * D, end: END, timeZone: 'America/Winnipeg', endDate: '2026-12-20', endTime: '10:00 AM' },
    pricing: { tripDays: 3, pricePerDay: 50, subtotal: 150, discountedTripSubtotal: 150, baseTripSubtotal: 150, tripFee: 15, grandTotal: 165 },
  });
  const daily = booking(DAILY, {
    stripePaymentIntentId: 'pi_daily',
    bookingDates: { start: END + gap, end: END + gap + D, timeZone: 'America/Winnipeg', endDate: '2026-12-21', endTime: '10:00 AM' },
    pricing: { tripDays: 1, pricePerDay: 50, subtotal: 50, discountedTripSubtotal: 50, baseTripSubtotal: 50, tripFee: 5, grandTotal: 55 },
    selectedPaymentMethod: { id: 'pm_daily_card' },
    lifecycle: { stripeChargeId: 'ch_daily' },
  });
  const saved: Array<{ entity: unknown; row: Record<string, unknown> }> = [];
  const byId = new Map<string, BookingEntity>([[PARENT, parent], [DAILY, daily]]);
  const repoFor = (entity: unknown) => ({
    find: async (q: { where?: Record<string, unknown> }) => {
      if (entity === BookingEntity) {
        const where = q?.where ?? {};
        if (where.stripePaymentIntentId === 'pi_daily') {
          return [daily, ...(opts.piTaken ? [booking('cccc3333-0000-4000-8000-000000000003', { stripePaymentIntentId: 'pi_daily' })] : [])];
        }
        return [];
      }
      return [];
    },
  });
  const manager = {
    findOne: async (_e: unknown, q: { where: { id: string } }) => byId.get(q.where.id) ?? null,
    getRepository: (entity: unknown) => repoFor(entity),
    create: (_e: unknown, row: Record<string, unknown>) => ({ id: extCount++ === 0 ? 'ext-new' : `ext-new-${extCount}`, ...row }),
    save: async (entity: unknown, row: Record<string, unknown>) => {
      if (opts.failWriteAfterCharge && entity === BookingEntity && (row as { id?: string }).id === PARENT) {
        throw new Error('database went away');
      }
      saved.push({ entity, row: JSON.parse(JSON.stringify(row)) });
      return row;
    },
  };
  Object.setPrototypeOf(manager, EntityManager.prototype);
  const dataSource = {
    transaction: async (cb: (m: unknown) => Promise<unknown>) => cb(manager),
  };
  const charges: Array<Record<string, unknown>> = [];
  const refunds: Array<{ pi: string; why?: string }> = [];
  let extCount = 0;
  const payments = {
    isConfigured: () => true,
    defaultCardForGuest: async () => 'pm_default',
    chargeOffSession: async (c: Record<string, unknown>) => {
      charges.push(c);
      if (opts.declineExtra) {
        const err = new Error("Your bank didn't approve this payment. Try another card.");
        (err as { cardDeclined?: boolean }).cardDeclined = true;
        throw err;
      }
      return { paymentIntentId: 'pi_gap', chargeId: 'ch_gap', amountCents: c.amountCents as number, funding: null };
    },
    refundBookingPayment: async (pi: string, why?: string) => {
      refunds.push({ pi, why });
      return { refundId: 're_1' };
    },
    retrievePaymentIntent: async () => ({
      id: 'pi_daily',
      status: opts.dailyPaid === false ? 'requires_capture' : 'succeeded',
      amount: 5500,
      amount_received: 5500,
      currency: 'cad',
      latest_charge: 'ch_daily',
      metadata: { guestId: 'g1' },
    }),
  };
  const bookingsRepo = { findOne: async (q: { where: { id: string } }) => byId.get(q.where.id) ?? null, ...repoFor(BookingEntity) };
  const extRepo = repoFor(BookingExtensionEntity);
  const notices: Array<Record<string, unknown>> = [];
  const notifications = { tripsMerged: (n: Record<string, unknown>) => notices.push(n) };
  const svc = new AdminMergeExtensionService(
    bookingsRepo as never,
    extRepo as never,
    payments as never,
    notifications as never,
    dataSource as never,
  );
  return { svc, saved, parent, daily, charges, refunds, notices };
}

describe('AdminMergeExtensionService.merge', () => {
  it('creates the extension, extends the parent, cancels the daily with the marker, and audits', async () => {
    const { svc, saved, parent, daily, notices } = world();
    const out = await svc.merge(DAILY, PARENT, { id: 'admin-1' });
    assert.equal(out.ok, true);
    assert.equal(out.daysAdded, 1);
    // Both people are told once, after the merge: no gap charge, host earnings unchanged.
    assert.ok(Number(notices[0]?.movedCents) > 0, "the folded trip's own payment is passed on for the email");
    assert.deepEqual(notices, [{ bookingId: PARENT, newEndMs: END + D, gapCents: 0, gapDays: 0, movedCents: notices[0]?.movedCents, movedTripNumber: bookingTripNumber(DAILY), hostEarnMoreCents: 0 }]);

    const ext = saved.find((s) => s.entity === BookingExtensionEntity)!.row;
    assert.equal(ext.status, 'approved');
    assert.equal(ext.stripePaymentIntentId, 'pi_daily');
    assert.equal(ext.stripeChargeId, 'ch_daily');
    assert.equal(ext.hostPayoutStatus, 'scheduled');
    assert.equal(ext.newEndMs, String(END + D));

    assert.equal((parent.bookingDates as { end: number }).end, END + D);
    assert.equal((parent.bookingDates as { endDate: string }).endDate, '2026-12-21');
    assert.equal((parent.pricing as { grandTotal: number }).grandTotal, 220);
    assert.equal((parent.pricing as { tripDays: number }).tripDays, 4);
    assert.equal(parent.status, 'confirmed');

    assert.equal(daily.status, 'cancelled');
    const life = daily.lifecycle as Record<string, unknown>;
    assert.equal(life.mergedIntoBookingId, PARENT);
    assert.equal(life.extensionId, 'ext-new');
    assert.deepEqual(life.mergedBy, { type: 'admin', userId: 'admin-1' });
    assert.equal(life.cancelledReason, 'merged_as_extension');
    assert.equal(life.paymentRefundedAt, undefined);

    const audit = saved.find((s) => s.entity === AdminAuditLogEntity)!.row;
    assert.equal(audit.action, 'merge_into_extension');
    assert.equal(audit.adminUserId, 'admin-1');
  });

  it('writes nothing when a rule fails (payment not captured)', async () => {
    const { svc, saved, parent, daily } = world({ dailyPaid: false });
    await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /not paid/);
    assert.equal(saved.length, 0);
    assert.equal(daily.status, 'confirmed');
    assert.equal((parent.bookingDates as { end: number }).end, END);
  });

  it('writes nothing when the payment is already used elsewhere', async () => {
    const { svc, saved, notices } = world({ piTaken: true });
    await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /already used/);
    assert.equal(saved.length, 0);
    assert.equal(notices.length, 0);
  });

  it('merging the same pair twice is refused the second time', async () => {
    const { svc } = world();
    await svc.merge(DAILY, PARENT, { id: 'admin-1' });
    await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /already merged|confirmed trip/);
  });

  describe('gap hours are charged', () => {
    it('gap 0h: no charge, one extension on the daily payment', async () => {
      const { svc, saved, charges } = world({ gapHours: 0 });
      const out = await svc.merge(DAILY, PARENT, { id: 'admin-1' });
      assert.equal(charges.length, 0);
      assert.equal(out.extraCharge, null);
      assert.equal(saved.filter((s) => s.entity === BookingExtensionEntity).length, 1);
    });

    it('gap 3h: charges the extra day to the saved card and records it as its own extension', async () => {
      const { svc, saved, parent, charges, daily, notices } = world({ gapHours: 3 });
      const out = await svc.merge(DAILY, PARENT, { id: 'admin-1' });
      assert.equal(out.daysAdded, 2);
      // The guest hears the gap charge; the host hears what they earn from the gap days.
      assert.equal(notices.length, 1);
      assert.equal(notices[0].gapCents, 5500);
      assert.equal(notices[0].gapDays, 1);
      assert.equal(notices[0].hostEarnMoreCents, 3750);
      assert.equal(charges.length, 1);
      assert.equal(charges[0].amountCents, 5500);
      assert.equal(charges[0].paymentMethodId, 'pm_daily_card');
      assert.equal(charges[0].guestUserId, 'g1');
      assert.equal((charges[0].metadata as Record<string, string>).purpose, 'merge_gap_extension');
      assert.deepEqual(out.extraCharge, { paymentIntentId: 'pi_gap', amountCents: 5500, days: 1 });

      const exts = saved.filter((s) => s.entity === BookingExtensionEntity).map((s) => s.row);
      assert.equal(exts.length, 2);
      const [gapExt, dailyExt] = exts;
      assert.equal(gapExt.stripePaymentIntentId, 'pi_gap');
      assert.equal(gapExt.stripeChargeId, 'ch_gap');
      assert.equal(gapExt.previousEndMs, String(END));
      assert.equal(gapExt.newEndMs, String(END + 3 * H));
      assert.equal(gapExt.hostPayoutCents, 3750);
      assert.equal(gapExt.hostPayoutStatus, 'scheduled');
      assert.equal(dailyExt.stripePaymentIntentId, 'pi_daily');
      assert.equal(dailyExt.previousEndMs, String(END + 3 * H));
      assert.equal(dailyExt.newEndMs, String(END + 3 * H + D));
      assert.equal(dailyExt.hostPayoutCents, 3750);

      assert.equal((parent.bookingDates as { end: number }).end, END + 3 * H + D);
      assert.equal((parent.pricing as { grandTotal: number }).grandTotal, 165 + 110);
      assert.equal((parent.pricing as { tripDays: number }).tripDays, 5);
      assert.equal(daily.status, 'cancelled');
    });

    it('gap 23h charges one extra day', async () => {
      const { svc, charges } = world({ gapHours: 23 });
      const out = await svc.merge(DAILY, PARENT, { id: 'admin-1' });
      assert.equal(out.daysAdded, 2);
      assert.equal(charges.length, 1);
    });

    it('gap 25h is refused and nothing is charged or written', async () => {
      const { svc, saved, charges, daily } = world({ gapHours: 25 });
      await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /25 hours after .* ends/);
      assert.equal(charges.length, 0);
      assert.equal(saved.length, 0);
      assert.equal(daily.status, 'confirmed');
    });

    it('card decline on the extra charge: no merge, the admin is told why', async () => {
      const { svc, saved, parent, daily, charges, refunds } = world({ gapHours: 3, declineExtra: true });
      await assert.rejects(
        () => svc.merge(DAILY, PARENT, { id: 'admin-1' }),
        (err: { message?: string; response?: { problems?: string[] } }) => {
          assert.match(String(err.message), /not charged \$55\.00 for the extra 1 day/);
          assert.match(String(err.message), /Your bank didn't approve this payment/);
          assert.match(String(err.message), /Nothing was merged/);
          assert.equal(err.response?.problems?.length, 1);
          return true;
        },
      );
      assert.equal(charges.length, 1);
      assert.equal(refunds.length, 0);
      assert.equal(saved.length, 0);
      assert.equal(daily.status, 'confirmed');
      assert.equal((parent.bookingDates as { end: number }).end, END);
    });

    it('if writing the merge fails after the charge, the extra charge is refunded', async () => {
      const { svc, refunds, daily } = world({ gapHours: 3, failWriteAfterCharge: true });
      await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /database went away/);
      assert.deepEqual(refunds.map((r) => r.pi), ['pi_gap']);
      assert.equal(daily.status, 'confirmed');
    });

    it('preview shows the days, the price, the extra charge and the host extra earnings', async () => {
      const { svc } = world({ gapHours: 3 });
      const out = await svc.preview(DAILY, PARENT);
      assert.equal(out.ok, true);
      assert.equal(out.plan!.daysAdded, 2);
      assert.equal(out.plan!.totalCents, 11000);
      assert.equal(out.plan!.amountCents, 5500);
      assert.equal(out.plan!.extra!.cents, 5500);
      assert.equal(out.plan!.extra!.hostShareCents, 3750);
      assert.equal(out.plan!.extra!.serviceFeeCents, 1250);
    });
  });
});
