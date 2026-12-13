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

/** Admin-facing label for what a notification row was about. */
export function dispatchEventLabel(event: string): string {
  return (
    {
      booking_approved: 'Trip confirmed (guest)',
      booking_denied: 'Request declined (guest)',
      request_expired: 'Request expired (guest)',
      host_confirmed_trip_cancelled: 'Host cancelled the trip',
    }[event] ?? event.replace(/[_-]+/g, ' ')
  );
}

/** Admin-facing result for one channel: "Sent", "Not sent: no push token", … */
export function dispatchResultLabel(status: string, reason: string | null | undefined): string {
  if (status === 'sent') return 'Sent';
  const why =
    {
      no_push_token: 'no push token (no app install registered)',
      push_off: 'guest turned push off',
      already_sent: 'already sent once',
    }[String(reason ?? '')] ?? String(reason ?? '').replace(/[_-]+/g, ' ');
  if (status === 'failed') return why ? `Failed: ${why}` : 'Failed';
  return why ? `Not sent: ${why}` : 'Not sent';
}
