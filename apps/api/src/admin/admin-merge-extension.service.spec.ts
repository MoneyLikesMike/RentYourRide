import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EntityManager } from 'typeorm';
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

function world(opts: { dailyPaid?: boolean; piTaken?: boolean } = {}) {
  const parent = booking(PARENT, {
    stripePaymentIntentId: 'pi_parent',
    bookingDates: { start: END - 3 * D, end: END, timeZone: 'America/Winnipeg', endDate: '2026-12-20', endTime: '10:00 AM' },
    pricing: { tripDays: 3, pricePerDay: 50, subtotal: 150, discountedTripSubtotal: 150, baseTripSubtotal: 150, tripFee: 15, grandTotal: 165 },
  });
  const daily = booking(DAILY, {
    stripePaymentIntentId: 'pi_daily',
    bookingDates: { start: END, end: END + D, timeZone: 'America/Winnipeg', endDate: '2026-12-21', endTime: '10:00 AM' },
    pricing: { tripDays: 1, pricePerDay: 50, subtotal: 50, discountedTripSubtotal: 50, baseTripSubtotal: 50, tripFee: 5, grandTotal: 55 },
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
    create: (_e: unknown, row: Record<string, unknown>) => ({ id: 'ext-new', ...row }),
    save: async (entity: unknown, row: Record<string, unknown>) => {
      saved.push({ entity, row: JSON.parse(JSON.stringify(row)) });
      return row;
    },
  };
  Object.setPrototypeOf(manager, EntityManager.prototype);
  const dataSource = {
    transaction: async (cb: (m: unknown) => Promise<unknown>) => cb(manager),
  };
  const payments = {
    isConfigured: () => true,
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
  const svc = new AdminMergeExtensionService(bookingsRepo as never, extRepo as never, payments as never, dataSource as never);
  return { svc, saved, parent, daily };
}

describe('AdminMergeExtensionService.merge', () => {
  it('creates the extension, extends the parent, cancels the daily with the marker, and audits', async () => {
    const { svc, saved, parent, daily } = world();
    const out = await svc.merge(DAILY, PARENT, { id: 'admin-1' });
    assert.equal(out.ok, true);
    assert.equal(out.daysAdded, 1);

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
    const { svc, saved } = world({ piTaken: true });
    await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /already used/);
    assert.equal(saved.length, 0);
  });

  it('merging the same pair twice is refused the second time', async () => {
    const { svc } = world();
    await svc.merge(DAILY, PARENT, { id: 'admin-1' });
    await assert.rejects(() => svc.merge(DAILY, PARENT, { id: 'admin-1' }), /already merged|confirmed trip/);
  });
});
