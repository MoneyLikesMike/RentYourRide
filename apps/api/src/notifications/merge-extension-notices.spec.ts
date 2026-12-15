import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BookingEntity } from '../entities/booking.entity';
import type { UserEntity } from '../entities/user.entity';
import { BookingNotificationContext } from './booking-context';
import { assertSendCovers } from './email-v2-test-utils';
import { extensionApprovedGuestEmailVars, extensionApprovedHostEmailVars, tripsMergedEmailVars } from './email-vars-trip';
import { extensionNoticeCopy, type ExtensionNoticeKind } from './extension-notice-copy';
import { dispatchEventLabel, dispatchResultLabel } from './guest-notice-copy';
import { presentInboxTitle } from './inbox-copy';
import { mergeGuestCopy, mergeHostCopy } from './merge-notice-copy';
import { NotificationsService } from './notifications.service';
import { TemplateName } from './template-names';

const ORIGIN = 'https://fedev.rentyourride.ca';
const START = Date.UTC(2026, 11, 9, 16, 0);
const END = Date.UTC(2026, 11, 10, 20, 30);
const NEW_END = Date.UTC(2026, 11, 12, 20, 30);

function makeCtx(): BookingNotificationContext {
  const booking = {
    id: '4821abcd-0000-0000-0000-000000000000',
    status: 'confirmed',
    listingId: 'listing-1',
    pickupAddress: '123 Example St, Winnipeg',
    selectedPaymentMethod: { brand: 'visa', last4: '4242' },
    lifecycle: {},
    bookingDates: { start: START, end: NEW_END, startTime: '10:00 AM', endTime: '2:30 PM', timeZone: 'America/Winnipeg' },
    pricing: { tripDays: 4, pricePerDay: 58, baseTripSubtotal: 232, discountedTripSubtotal: 232, subtotal: 232, tripFee: 23.2, grandTotal: 255.2 },
    listingSnapshot: { title: '2017 Ford Escape', coverImageUri: 'https://example.com/car.jpg' },
  } as unknown as BookingEntity;
  return new BookingNotificationContext(
    booking,
    { id: 'g1', firstName: 'Amara', email: 'amara@example.com' } as UserEntity,
    { id: 'h1', firstName: 'Dana', email: 'dana@example.com' } as UserEntity,
  );
}

describe('merge notification copy', () => {
  it('guest: the gap charge, or no extra charge', () => {
    assert.equal(
      mergeGuestCopy({ endWhen: 'Sat, Dec 12, 2:30 PM', gapCents: 6380 }).body,
      'We combined your trips. Your trip now ends Sat, Dec 12, 2:30 PM. Extra charge: $63.80 for the gap.',
    );
    assert.equal(
      mergeGuestCopy({ endWhen: 'Sat, Dec 12, 2:30 PM', gapCents: 0 }).body,
      'We combined your trips. Your trip now ends Sat, Dec 12, 2:30 PM. No extra charge.',
    );
    assert.equal(mergeGuestCopy({ endWhen: 'x', gapCents: 0 }).title, 'We combined your trips');
  });

  it('host: what they earn from the merge', () => {
    assert.equal(
      mergeHostCopy({ guestFirstName: 'Amara', earnMoreCents: 4350 }).body,
      "Amara's two trips are now one; you earn $43.50 more.",
    );
    assert.equal(
      mergeHostCopy({ guestFirstName: 'Amara', earnMoreCents: 0 }).body,
      "Amara's two trips are now one. Your earnings stay the same.",
    );
  });
});

describe('extension inbox titles', () => {
  const opts = { hostFirstName: 'Dana', guestFirstName: 'Amara', vehicle: '2017 Ford Escape', previousWhen: 'Thu, Dec 10, 2:30 PM', newWhen: 'Fri, Dec 11, 2:30 PM' };
  const titles = (kind: ExtensionNoticeKind, extra = {}) => extensionNoticeCopy(kind, { ...opts, ...extra }).title;

  it('uses the titles the team asked for and never "Update"', () => {
    assert.equal(titles('requested_guest'), 'Extension request sent');
    assert.equal(titles('approved_guest'), 'Trip extended');
    assert.equal(titles('requested_host'), 'Amara wants to extend');
    assert.equal(titles('approved_host'), 'Extension approved');
    for (const kind of ['requested_guest', 'requested_host', 'approved_guest', 'approved_host', 'declined_guest', 'declined_host'] as const) {
      assert.notEqual(titles(kind), 'Update');
      assert.notEqual(titles(kind), 'Rent Your Ride');
    }
  });

  it('does not promise a reply "within 24 hours": the host has until the return time', () => {
    for (const kind of ['requested_guest', 'requested_host'] as const) {
      const { body } = extensionNoticeCopy(kind, opts);
      assert.doesNotMatch(body, /24 hours/);
    }
    assert.match(extensionNoticeCopy('requested_guest', opts).body, /still ends Thu, Dec 10, 2:30 PM/);
  });

  it('an Instant Book extension says the trip is extended, not that the host approved it', () => {
    const guest = extensionNoticeCopy('approved_guest', { ...opts, instant: true });
    assert.equal(guest.title, 'Trip extended');
    assert.equal(guest.body, 'Your trip now ends Fri, Dec 11, 2:30 PM.');
    assert.doesNotMatch(guest.body, /Dana|approved/);
    assert.equal(extensionNoticeCopy('approved_guest', opts).body, 'Dana approved. Your trip now ends Fri, Dec 11, 2:30 PM.');
  });

  it('old inbox rows with the generic title still get a real one', () => {
    assert.equal(presentInboxTitle('Rent Your Ride', 'extension'), 'Extension request');
    assert.equal(presentInboxTitle('Rent Your Ride', 'extension_approved'), 'Trip extended');
    assert.equal(presentInboxTitle('Rent Your Ride', 'trips_merged'), 'We combined your trips');
  });
});

describe('merge and extension emails', () => {
  it('the merge emails set every variable their templates read', async () => {
    const ctx = makeCtx();
    const mail = { newEndMs: NEW_END, gapCents: 6380, gapDays: 1, movedCents: 3820, movedTripNumber: 'RYR-565F', hostEarnMoreCents: 4350 };
    await assertSendCovers(TemplateName.TripsCombinedGuest, tripsMergedEmailVars(ctx, 'guest', mail, ORIGIN));
    await assertSendCovers(TemplateName.TripsCombinedHost, tripsMergedEmailVars(ctx, 'host', mail, ORIGIN));
  });

  it('merge email values: the gap charge, or "None"', () => {
    const ctx = makeCtx();
    const gap = tripsMergedEmailVars(ctx, 'guest', { newEndMs: NEW_END, gapCents: 6380, gapDays: 1, movedCents: 3820, movedTripNumber: 'RYR-565F', hostEarnMoreCents: 4350 }, ORIGIN);
    assert.equal(gap['Merge.ExtraChargeLabel']?.[0], '$63.80');
    assert.match(gap['Merge.ChargeLine']?.[0] ?? '', /Extra charge: \$63\.80 for the gap, charged to .*4242/);
    assert.equal(gap['Merge.HostEarnLabel']?.[0], '$43.50 more');
    // The earlier payment moved over: say so, not only the extra charge.
    assert.equal(gap['Merge.PaymentMovedLine']?.[0], 'Your $38.20 payment for RYR-565F now counts toward this trip.');
    const none = tripsMergedEmailVars(ctx, 'host', { newEndMs: NEW_END, gapCents: 0, gapDays: 0, movedCents: 0, movedTripNumber: '', hostEarnMoreCents: 0 }, ORIGIN);
    assert.equal(none['Merge.ExtraChargeLabel']?.[0], 'None');
    assert.equal(none['Merge.ChargeLine']?.[0], 'No extra charge.');
    assert.equal(none['Merge.HostEarnLabel']?.[0], 'No change');
  });

  it('an Instant Book extension email says "Your Trip Is Extended", not that the host confirmed it', async () => {
    const ctx = makeCtx();
    const ext = { previousEndMs: END, newEndMs: NEW_END, pricing: ctx.booking.pricing as Record<string, unknown> };
    const normal = extensionApprovedGuestEmailVars(ctx, ext, ORIGIN);
    assert.equal(normal['Extension.GuestSubject']?.[0], 'Dana Confirmed Your Extension ✅');
    const instant = extensionApprovedGuestEmailVars(ctx, ext, ORIGIN, { instant: true });
    assert.equal(instant['Extension.GuestSubject']?.[0], 'Your Trip Is Extended ✅');
    assert.doesNotMatch(instant['Extension.GuestIntro']?.[0] ?? '', /Dana/);
    await assertSendCovers(TemplateName.YourTripExtensionIsConfirmedGuest, instant);
    await assertSendCovers(TemplateName.YouConfirmedATripExtension, extensionApprovedHostEmailVars(ctx, ext, ORIGIN, { instant: true }));
  });
});

describe('admin "Notifications sent" labels', () => {
  it('an email row names its template and who got it', () => {
    assert.equal(dispatchEventLabel('trips_merged', 'guest', 'TripsCombinedGuest'), 'Trips combined (guest) · TripsCombinedGuest');
    assert.equal(dispatchEventLabel('extension_approved', 'host'), 'Extension approved (host)');
    assert.equal(dispatchEventLabel('booking_approved'), 'Trip confirmed (guest)');
    assert.equal(dispatchResultLabel('sent', null), 'Sent');
    assert.equal(dispatchResultLabel('failed', 'email_failed'), 'Failed: the email provider refused it');
    assert.equal(dispatchResultLabel('skipped', 'email_off'), 'Not sent: email turned off');
  });
});

/** A NotificationsService with fakes for everything outside it, to read what it logged. */
function service(ctx: BookingNotificationContext, opts: { emailOk?: boolean } = {}) {
  const logs: Array<Record<string, unknown>> = [];
  const inbox: Array<Record<string, unknown>> = [];
  const emails: Array<{ to: string; template: string }> = [];
  const pushes: Array<Record<string, unknown>> = [];
  const pinpoint = {
    sendTemplateEmail: async (to: string, template: string) => {
      emails.push({ to, template });
      return opts.emailOk !== false;
    },
    sendSms: async () => true,
    sendSimpleEmail: async () => true,
  };
  const expo = {
    send: async (msgs: Array<Record<string, unknown>>) => {
      pushes.push(...msgs);
      return { sent: true, deadTokens: [] };
    },
  };
  const tokens = { tokensForUser: async () => ['ExponentPushToken[x]'], unregisterToken: async () => undefined };
  const config = { get: () => '1' };
  const bookings = { findOne: async () => ({ ...ctx.booking, guest: ctx.guest, host: ctx.host }) };
  const inAppRepo = { insert: async (row: Record<string, unknown>) => void inbox.push(row) };
  const extension = {
    id: 'ext-1',
    bookingId: ctx.booking.id,
    previousEndMs: String(END),
    newEndMs: String(NEW_END),
    pricing: ctx.booking.pricing,
    booking: { ...ctx.booking, guest: ctx.guest, host: ctx.host },
  };
  const extRepo = { findOne: async () => extension };
  const logRepo = { create: (row: Record<string, unknown>) => row, save: async (row: Record<string, unknown>) => void logs.push(row) };
  const svc = new NotificationsService(
    pinpoint as never,
    expo as never,
    tokens as never,
    config as never,
    bookings as never,
    extRepo as never,
    {} as never,
    {} as never,
    inAppRepo as never,
    logRepo as never,
    {} as never,
    {} as never,
  );
  return { svc, logs, inbox, emails, pushes };
}

const settle = () => new Promise((r) => setTimeout(r, 30));

describe('NotificationsService.tripsMerged', () => {
  it('tells the guest and the host by email, push and inbox, and logs each', async () => {
    const ctx = makeCtx();
    const { svc, logs, inbox, emails, pushes } = service(ctx);
    svc.tripsMerged({ bookingId: ctx.booking.id, newEndMs: NEW_END, gapCents: 6380, gapDays: 1, movedCents: 3820, movedTripNumber: 'RYR-565F', hostEarnMoreCents: 4350 });
    await settle();

    assert.deepEqual(emails.map((e) => [e.to, e.template]), [
      ['amara@example.com', 'TripsCombinedGuest'],
      ['dana@example.com', 'TripsCombinedHost'],
    ]);
    assert.equal(pushes.length, 2);
    assert.match(String(pushes[0].body), /^We combined your trips\. Your trip now ends .*Extra charge: \$63\.80 for the gap\.$/);
    assert.equal(pushes[1].body, "Amara's two trips are now one; you earn $43.50 more.");
    assert.deepEqual(inbox.map((r) => [r.userId, r.type, r.title]), [
      ['g1', 'trips_merged', 'We combined your trips'],
      ['h1', 'trips_merged', "Amara's trips are now one"],
    ]);

    // Dispatch log: email + inbox + push for each person, all under the trip that kept going.
    const rows = logs.map((l) => `${(l.detail as { role: string }).role}:${l.channel}:${l.status}`);
    assert.deepEqual(rows, [
      'guest:email:sent', 'guest:in_app:sent', 'guest:push:sent',
      'host:email:sent', 'host:in_app:sent', 'host:push:sent',
    ]);
    assert.ok(logs.every((l) => l.event === 'trips_merged' && l.bookingId === ctx.booking.id));
    assert.equal((logs[0].detail as { template: string }).template, 'TripsCombinedGuest');
  });

  it('logs a failed email as failed', async () => {
    const ctx = makeCtx();
    const { svc, logs } = service(ctx, { emailOk: false });
    svc.tripsMerged({ bookingId: ctx.booking.id, newEndMs: NEW_END, gapCents: 0, gapDays: 0, movedCents: 0, movedTripNumber: '', hostEarnMoreCents: 0 });
    await settle();
    const email = logs.find((l) => l.channel === 'email')!;
    assert.equal(email.status, 'failed');
    assert.equal(email.reason, 'email_failed');
  });
});

describe('NotificationsService.extensionApproved', () => {
  it('host approval: guest "Trip extended", host "Extension approved", both logged with the email template', async () => {
    const ctx = makeCtx();
    const { svc, logs, inbox } = service(ctx);
    svc.extensionApproved('ext-1');
    await settle();
    assert.deepEqual(inbox.map((r) => [r.userId, r.title]), [['g1', 'Trip extended'], ['h1', 'Extension approved']]);
    assert.match(String(inbox[0].body), /^Dana approved\. Your trip now ends /);
    assert.ok(String(inbox[0].dedupeKey).includes('ext-1'));
    const emailRows = logs.filter((l) => l.channel === 'email').map((l) => (l.detail as { template: string }).template);
    assert.deepEqual(emailRows, ['YourTripExtensionIsConfirmedGuest', 'YouConfirmedATripExtension']);
  });

  it('Instant Book: the guest is told the trip is extended, with no host name', async () => {
    const ctx = makeCtx();
    const { svc, inbox, emails } = service(ctx);
    svc.extensionApproved('ext-1', { instant: true });
    await settle();
    assert.equal(inbox[0].title, 'Trip extended');
    assert.doesNotMatch(String(inbox[0].body), /Dana|approved/);
    assert.equal(emails[0].template, 'YourTripExtensionIsConfirmedGuest');
  });

  it('a request: guest "Extension request sent", host "Amara wants to extend"', async () => {
    const ctx = makeCtx();
    const { svc, inbox } = service(ctx);
    svc.extensionCreated('ext-1');
    await settle();
    assert.deepEqual(inbox.map((r) => r.title), ['Extension request sent', 'Amara wants to extend']);
    assert.ok(inbox.every((r) => !/24 hours/.test(String(r.body))));
  });
});

describe('emails that skip notifyUser are logged too', () => {
  const emailRows = (logs: Array<Record<string, unknown>>) =>
    logs.filter((l) => l.channel === 'email').map((l) => [l.event, (l.detail as { role: string; template: string }).role, (l.detail as { template: string }).template, l.status]);

  it('the host gets in-app, push, and email when a guest cancels an unconfirmed trip', async () => {
    const ctx = makeCtx();
    const { svc, logs, emails, inbox, pushes } = service(ctx);
    svc.guestCancelledUnconfirmedHost(ctx.booking.id);
    await settle();
    assert.deepEqual(emails.map((e) => e.template), ['GuestCancelledTripHost']);
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].userId, 'h1');
    assert.equal(inbox[0].title, 'Trip cancelled');
    assert.equal(pushes.length, 1);
    assert.match(String(pushes[0].body), /Amara cancelled a trip request/);
    assert.ok(emailRows(logs).some((r) => r[0] === 'guest_trip_cancelled' && r[1] === 'host' && r[2] === 'GuestCancelledTripHost' && r[3] === 'sent'));
    assert.ok(logs.some((l) => l.channel === 'in_app' && l.status === 'sent'));
    assert.ok(logs.some((l) => l.channel === 'push' && l.status === 'sent'));
    assert.equal(dispatchEventLabel('guest_trip_cancelled', 'host', 'GuestCancelledTripHost'), 'Guest cancelled the trip (host) · GuestCancelledTripHost');
  });

  it('skips email and logs address bounced when the host is undeliverable', async () => {
    const ctx = makeCtx();
    (ctx.host as { emailUndeliverable?: boolean }).emailUndeliverable = true;
    const { svc, logs, emails } = service(ctx);
    svc.guestCancelledUnconfirmedHost(ctx.booking.id);
    await settle();
    assert.equal(emails.length, 0);
    assert.ok(
      logs.some(
        (l) =>
          l.channel === 'email' &&
          l.status === 'skipped' &&
          l.reason === 'address_bounced' &&
          (l.detail as { role: string }).role === 'host',
      ),
      JSON.stringify(logs),
    );
    assert.equal(dispatchResultLabel('skipped', 'address_bounced'), 'Not sent: address bounced');
  });

  it('the host expiry email, and a failed send shows as failed', async () => {
    const ctx = makeCtx();
    const { svc, logs } = service(ctx, { emailOk: false });
    svc.bookingRequestExpired(ctx.booking.id);
    await settle();
    const rows = emailRows(logs);
    assert.ok(rows.some((r) => r[0] === 'request_expired' && r[1] === 'host' && r[2] === 'BookingRequestExpiredHost' && r[3] === 'failed'), JSON.stringify(rows));
  });

  it('the guest cancel emails (branded or plain) and the after-trip email', async () => {
    const ctx = makeCtx();
    const a = service(ctx);
    a.svc.guestTripCancelled(ctx.booking.id, 5000);
    a.svc.bookingCancelledByHost(ctx.booking.id);
    await settle();
    const rows = emailRows(a.logs);
    assert.ok(rows.some((r) => r[0] === 'guest_trip_cancelled' && r[1] === 'guest' && r[2] === 'YouCancelledYourTripGuest' && r[3] === 'sent'));
    assert.ok(rows.some((r) => r[0] === 'booking_cancelled_by_host' && r[1] === 'guest' && r[2] === 'HostCancelledYourTripGuest' && r[3] === 'sent'));

    const b = service(ctx);
    b.svc.afterTripCharges(ctx.booking.id, 4200, false);
    await settle();
    assert.ok(emailRows(b.logs).some((r) => r[0] === 'after_trip_charges' && r[1] === 'guest' && r[3] === 'sent'), JSON.stringify(emailRows(b.logs)));
  });
});
