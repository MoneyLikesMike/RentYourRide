import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BOOKING_END_MS_SQL,
  bookingHasPayoutSignalSql,
  HOST_PAYOUT_PARTS_NONEMPTY_SQL,
  licenceExpiringWindowSql,
  licenceTripAfterExpirySql,
  sqlHasTypeOrmUnsafeCast,
} from './admin-list-queries';
import { toAdminListingRow, toAdminLicenceRow, listingAdminStatus } from './admin.mapper';
import { guestPaidSplit } from './admin-booking-detail';
import {
  bookingAppearsOnPayoutsTab,
  classifyAdminPayout,
} from './admin-payout-status';
import { collapseStripeEvents, plainStripeEventLabel } from './admin-stripe-events';
import { plainRequirementLabel, requirementRows } from '../payouts/payout-requirements';
import { ListingEntity } from '../entities/listing.entity';
import { UserEntity } from '../entities/user.entity';
import { ymdInZone } from '../bookings/booking-time';

describe('admin A2.3 list query safety (bedev-shaped)', () => {
  it('never uses bare jsonb_array_length on hostPayoutParts', () => {
    assert.match(HOST_PAYOUT_PARTS_NONEMPTY_SQL, /CASE/);
    assert.match(HOST_PAYOUT_PARTS_NONEMPTY_SQL, /jsonb_typeof/);
    assert.doesNotMatch(
      bookingHasPayoutSignalSql('booking'),
      /jsonb_typeof\([^)]+\) = 'array'\s+AND\s+jsonb_array_length/,
    );
  });

  it('guards booking-end and licence-expiry casts (bedev decimal epochs + TypeORM ::date)', () => {
    // Real bedev shape that blows bare CAST(... AS BIGINT): "1791817200000.000000"
    assert.match(BOOKING_END_MS_SQL, /\^\[0-9\]\+\(\[\.\]\[0-9\]\+\)\?\$/);
    assert.match(BOOKING_END_MS_SQL, /FLOOR\(CAST/);
    assert.match(BOOKING_END_MS_SQL, /ELSE NULL/);
    const tripAfter = licenceTripAfterExpirySql('member');
    const expiring = licenceExpiringWindowSql('member');
    assert.equal(sqlHasTypeOrmUnsafeCast(BOOKING_END_MS_SQL), false);
    assert.equal(sqlHasTypeOrmUnsafeCast(tripAfter), false);
    assert.equal(sqlHasTypeOrmUnsafeCast(expiring), false);
    assert.match(tripAfter, /CAST\(LEFT\(member\.license_expires_at, 10\) AS date\)/);
    assert.match(expiring, /CAST\(LEFT\(member\.license_expires_at, 10\) AS date\)/);
    assert.doesNotMatch(tripAfter, /\buser\./);
  });

  it('maps a bedev-shaped listing row without throwing', () => {
    const listing = {
      id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      hostUserId: '11111111-2222-3333-4444-555555555555',
      title: 'Section 3 QA Ride',
      city: 'Winnipeg',
      vehicleType: 'SUV',
      pricePerDay: '58.00',
      published: true,
      active: true,
      draftStep: null,
      snoozedUntil: null,
      hostTrips: 2,
      guestReviews: [{ rating: 5 }],
      smartPricing: { enabled: false, belowPct: 10, minDaily: null, maxDaily: null },
      instantBooking: true,
      photos: [{ uri: 'https://cdn.example/car.jpg' }],
      vehicleData: { year: 2019, make: 'Ford', model: 'Escape' },
      createdAt: new Date('2026-11-01T12:00:00.000Z'),
      host: {
        id: '11111111-2222-3333-4444-555555555555',
        firstName: 'Dana',
        lastName: 'Host',
        email: 'dana@example.com',
      },
    } as unknown as ListingEntity;
    assert.equal(listingAdminStatus(listing).status, 'listed');
    const row = toAdminListingRow(listing, { viewsThisWeek: 7, tripsCount: 40 });
    assert.equal(row.status, 'listed');
    assert.equal(row.viewsThisWeek, 7);
    assert.equal(row.trips, 40);
    assert.match(row.name, /Ford Escape/);
    assert.equal(row.hostName, 'Dana Host');
  });

  it('maps a bedev-shaped licence row without throwing', () => {
    const user = {
      id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      firstName: 'Bea',
      lastName: 'Guest',
      email: 'bea@example.com',
      licenseVerified: false,
      licenseVerificationStatus: 'pending_review',
      licenseVerificationUpdatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      licenseExpiresAt: '2027-06-01',
      licenseDeclineReason: null,
      diditSessionId: 'sess_test',
      updatedAt: new Date(),
    } as unknown as UserEntity;
    const row = toAdminLicenceRow(user, null);
    assert.equal(row.status, 'In review');
    assert.ok(row.ageInStatusMs > 0);
    assert.ok(row.diditUrl);
    assert.equal(row.hasDiditSession, true);
  });

  it('licence rows fall back without Didit; calendar days use Winnipeg not UTC', () => {
    const bare = {
      id: 'bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee',
      firstName: 'No',
      lastName: 'Session',
      email: 'nosession@example.com',
      licenseVerified: false,
      licenseVerificationStatus: 'declined',
      licenseVerificationUpdatedAt: null,
      licenseExpiresAt: null,
      licenseDeclineReason: 'Blurry photo',
      diditSessionId: null,
      updatedAt: new Date('2026-12-01T12:00:00.000Z'),
    } as unknown as UserEntity;
    const row = toAdminLicenceRow(bare, null);
    assert.equal(row.hasDiditSession, false);
    assert.equal(row.diditUrl, null);
    assert.equal(row.lastDiditUpdate, null);
    // RYR-5DB6-shaped: UTC midnight "Dec 28" is still Dec 27 in Winnipeg —
    // admin calendar must emit the Winnipeg day, then format as a calendar date.
    const utcMidnight = Date.parse('2026-12-28T00:00:00.000Z');
    assert.equal(ymdInZone(utcMidnight, 'America/Winnipeg'), '2026-12-27');
    const localMorning = Date.parse('2026-12-28T16:00:00.000Z'); // 10 AM Winnipeg
    assert.equal(ymdInZone(localMorning, 'America/Winnipeg'), '2026-12-28');
  });

  it('hides cancelled no-owe payouts; transfer wins over held; no Connect → no_account', () => {
    assert.equal(
      bookingAppearsOnPayoutsTab({
        bookingStatus: 'cancelled',
        hostPayoutStatus: null,
        amountCents: 0,
      }),
      false,
    );
    assert.equal(
      classifyAdminPayout({
        status: 'scheduled',
        scheduledAt: '2025-12-03T03:00:00.000Z',
        nowMs: Date.parse('2025-12-09T12:00:00.000Z'),
      }),
      'overdue',
    );
    assert.equal(
      classifyAdminPayout({
        status: 'pending',
        payoutsPaused: true,
        transferId: 'tr_matched',
      }),
      'sent',
    );
    assert.equal(
      classifyAdminPayout({
        status: 'pending',
        noPayoutAccount: true,
        payoutsPaused: true,
      }),
      'no_account',
    );
  });

  it('plain Stripe event labels and collapses redundant payout.updated', () => {
    assert.equal(plainStripeEventLabel('transfer.created'), 'Transfer sent');
    assert.equal(plainStripeEventLabel('payout.created'), 'Bank payout created');
    assert.equal(plainStripeEventLabel('payout.paid'), 'Bank payout paid');
    assert.equal(
      plainStripeEventLabel('account.updated', null, { pastDue: ['individual.ssn_last_4'] }),
      'Account needs info: past due',
    );
    const collapsed = collapseStripeEvents([
      {
        type: 'payout.updated',
        status: 'paid',
        createdAt: '2026-12-09T00:43:07.000Z',
        payload: { payoutId: 'po_1', status: 'paid' },
      },
      {
        type: 'payout.paid',
        status: 'paid',
        createdAt: '2026-12-09T00:43:07.000Z',
        payload: { payoutId: 'po_1', status: 'paid' },
      },
      {
        type: 'payout.created',
        status: 'in_transit',
        createdAt: '2026-12-09T00:38:07.000Z',
        payload: { payoutId: 'po_1' },
      },
    ]);
    assert.equal(collapsed.length, 2);
    assert.ok(!collapsed.some((row) => row.type === 'payout.updated'));
  });

  it('guest paid lines expose fields for multi-row UI and still sum', () => {
    const split = guestPaidSplit(
      {
        pricePerDay: 58,
        tripDays: 3,
        tripFee: 17.4,
        extensionTotal: 63.8,
        grandTotal: 166.4,
        creditsApplied: 25,
      },
      { extensionDays: 1, creditsDollars: 25 },
    );
    assert.equal(split.linesSum, 166.4);
    for (const line of split.lines) {
      assert.ok(line.label);
      assert.equal(typeof line.rateTimesDays, 'number');
      assert.equal(typeof line.tripFee, 'number');
      assert.equal(typeof line.total, 'number');
    }
  });
});

describe('requirementRows plain labels (A2.1)', () => {
  it('does not repeat a generic Stripe needs more information line', () => {
    const keys = [
      'individual.dob.day',
      'individual.dob.month',
      'individual.dob.year',
      'individual.address.line1',
      'individual.address.city',
      'individual.address.state',
      'individual.address.postal_code',
      'individual.verification.document',
      'individual.ssn_last_4',
      'individual.verification.proof_of_liveness',
      'business_profile.url',
      'tos_acceptance.date',
      'external_account',
    ];
    const rows = requirementRows(keys, keys);
    const labels = rows.map((row) => row.label);
    assert.ok(!labels.includes('Stripe needs more information'));
    assert.equal(new Set(labels).size, labels.length);
    assert.ok(labels.includes('Date of birth'));
    assert.ok(labels.includes('Home address'));
    assert.ok(labels.includes('SIN last digits') || labels.includes('Social Insurance Number'));
  });

  it('tidies unknown keys instead of a repeated generic', () => {
    assert.equal(plainRequirementLabel('individual.unknown_widget'), 'Unknown widget');
    const rows = requirementRows(
      ['individual.unknown_widget', 'individual.unknown_widget', 'foo.bar_baz'],
      [],
    );
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((row) => row.label).sort(),
      ['Bar baz', 'Unknown widget'],
    );
  });
});
