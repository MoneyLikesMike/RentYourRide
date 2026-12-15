import { inboxTripLine, shortVehicleName } from './inbox-copy';

/** The three outcomes a guest must hear about for a request. */
export type GuestNoticeKind = 'booking_approved' | 'booking_denied' | 'request_expired';

export interface GuestNoticeCopy {
  type: GuestNoticeKind;
  title: string;
  pushBody: string;
  inboxBody: string;
}

/**
 * Words for the guest's push and inbox row. Same text in both, short enough for a lock screen.
 * `range` is the short trip dates ("Dec 3 – 5").
 */
export function guestNoticeCopy(
  kind: GuestNoticeKind,
  opts: { hostFirstName: string; vehicle: string; range: string },
): GuestNoticeCopy {
  const host = opts.hostFirstName.trim() || 'Your host';
  const ride = shortVehicleName(opts.vehicle);
  switch (kind) {
    case 'booking_approved':
      return {
        type: kind,
        title: 'Trip confirmed',
        pushBody: `${host} confirmed your trip in the ${ride}. Tap to see pickup details.`,
        inboxBody: inboxTripLine('Confirmed', opts.vehicle, opts.range),
      };
    case 'booking_denied':
      return {
        type: kind,
        title: 'Request declined',
        pushBody: `${host} can't host this trip in the ${ride}. You won't be charged.`,
        inboxBody: inboxTripLine('Declined', opts.vehicle, opts.range),
      };
    case 'request_expired':
      return {
        type: kind,
        title: 'Request expired',
        pushBody: `${host} didn't reply in time for the ${ride}. You won't be charged.`,
        inboxBody: inboxTripLine('Expired', opts.vehicle, opts.range),
      };
  }
}

/** Events that name their audience already. */
const EVENT_LABELS: Record<string, string> = {
  booking_approved: 'Trip confirmed (guest)',
  booking_denied: 'Request declined (guest)',
  request_expired: 'Request expired (guest)',
  host_confirmed_trip_cancelled: 'Host cancelled the trip',
};

/** Events that go to both people: the audience is added from the row. */
const SHARED_EVENT_LABELS: Record<string, string> = {
  booking_created: 'Booking request',
  booking_approved: 'Trip confirmed',
  booking_denied: 'Request declined',
  request_expired: 'Request expired',
  extension_requested: 'Extension requested',
  extension_approved: 'Extension approved',
  extension_declined: 'Extension declined',
  trips_merged: 'Trips combined',
  payout_setup: 'Payout setup needed',
  guest_no_show: 'No-show',
  booking_cancelled_by_host: 'Host cancelled the trip',
  guest_trip_cancelled: 'Guest cancelled the trip',
  after_trip_charges: 'After-trip charges',
  review_reminder: 'Review reminder',
  review_received: 'Review received',
  trip_beginning_soon: 'Trip starting soon',
  trip_ending_soon: 'Trip ending soon',
  return_notice: 'Return time notice',
  host_confirmed_trip_cancelled: 'Trip cancelled',
};

/**
 * Admin-facing label for what a notification row was about. `role` ('guest' | 'host') and the email
 * `template` come from the row's detail; an email row shows its template name too.
 */
export function dispatchEventLabel(event: string, role?: string | null, template?: string | null): string {
  const who = role === 'guest' || role === 'host' ? role : null;
  let label = who ? `${SHARED_EVENT_LABELS[event] ?? ''}${SHARED_EVENT_LABELS[event] ? ` (${who})` : ''}` : '';
  if (!label) label = EVENT_LABELS[event] ?? event.replace(/[_-]+/g, ' ');
  return template ? `${label} · ${template}` : label;
}

/** Admin-facing result for one channel: "Sent", "Not sent: no push token", … */
export function dispatchResultLabel(status: string, reason: string | null | undefined): string {
  if (status === 'sent') return 'Sent';
  const why =
    {
      no_push_token: 'no push token (no app install registered)',
      push_off: 'guest turned push off',
      already_sent: 'already sent once',
      email_off: 'email turned off',
      email_failed: 'the email provider refused it',
      no_email: 'no email address on file',
      address_bounced: 'address bounced',
    }[String(reason ?? '')] ?? String(reason ?? '').replace(/[_-]+/g, ' ');
  if (status === 'failed') return why ? `Failed: ${why}` : 'Failed';
  return why ? `Not sent: ${why}` : 'Not sent';
}
