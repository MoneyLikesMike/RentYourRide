import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ADMIN_STATUS_TABS,
  ALL_BOOKING_STATUSES,
  isReturnOverdueRow,
  resolveAdminStatusFilter,
} from './admin-status-filter';

describe('admin trips status filter', () => {
  it('"On the road" is active, extended, extension and check-in pending', () => {
    const want = ['checkin_pending', 'active', 'extended', 'extension_pending', 'extension_declined'];
    for (const key of ['on_road', 'on_the_road', 'on-the-road', 'On The Road', 'onroad']) {
      assert.deepEqual(resolveAdminStatusFilter(key)?.statuses, want, key);
    }
  });

  it('every booking status belongs to exactly one tab, so no tab is missing trips or showing extras', () => {
    const tabs = ADMIN_STATUS_TABS.filter((t) => t !== 'all');
    for (const status of ALL_BOOKING_STATUSES) {
      const owners = tabs.filter((t) => resolveAdminStatusFilter(t)?.statuses?.includes(status));
      assert.equal(owners.length, 1, `${status} is on ${owners.join(', ') || 'no tab'}`);
    }
    const tabbed = new Set(tabs.flatMap((t) => resolveAdminStatusFilter(t)?.statuses ?? []));
    assert.equal(tabbed.size, ALL_BOOKING_STATUSES.length);
  });

  it('each tab filters to its own statuses', () => {
    assert.deepEqual(resolveAdminStatusFilter('requests')?.statuses, ['pending_host', 'awaiting_verification']);
    assert.deepEqual(resolveAdminStatusFilter('upcoming')?.statuses, ['confirmed']);
    assert.deepEqual(resolveAdminStatusFilter('returning')?.statuses, ['checkout_pending']);
    assert.deepEqual(resolveAdminStatusFilter('completed')?.statuses, ['completed']);
    assert.deepEqual(resolveAdminStatusFilter('cancelled')?.statuses, ['cancelled']);
    assert.deepEqual(resolveAdminStatusFilter('declined')?.statuses, ['declined']);
    assert.deepEqual(resolveAdminStatusFilter('no_show')?.statuses, ['no_show']);
    assert.deepEqual(resolveAdminStatusFilter('no-show')?.statuses, ['no_show']);
    assert.equal(resolveAdminStatusFilter('all')?.statuses, null);
    assert.equal(resolveAdminStatusFilter('')?.statuses, null);
  });

  it('accepts one exact booking status', () => {
    assert.deepEqual(resolveAdminStatusFilter('extension_pending'), { tab: null, statuses: ['extension_pending'] });
  });

  it('rejects an unknown value instead of showing every trip', () => {
    assert.equal(resolveAdminStatusFilter('on_the_rode'), null);
    assert.equal(resolveAdminStatusFilter('ongoing'), null);
  });

  it('returns overdue = still out and past the booked end (matches the Overview card)', () => {
    const now = 2_000;
    assert.equal(isReturnOverdueRow({ status: 'active', bookingDates: { end: 1_000 } }, now), true);
    assert.equal(isReturnOverdueRow({ status: 'extended', bookingDates: { end: 3_000 } }, now), false);
    assert.equal(isReturnOverdueRow({ status: 'checkout_pending', bookingDates: { end: 1_000 } }, now), false);
    assert.equal(isReturnOverdueRow({ status: 'completed', bookingDates: { end: 1_000 } }, now), false);
  });
});
