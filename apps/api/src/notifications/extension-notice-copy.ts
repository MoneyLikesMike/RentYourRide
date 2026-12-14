import { shortVehicleName } from './inbox-copy';

/** Who gets the notice, and what happened to the extension. */
export type ExtensionNoticeKind =
  | 'requested_guest'
  | 'requested_host'
  | 'approved_guest'
  | 'approved_host'
  | 'declined_guest'
  | 'declined_host';

export interface ExtensionNoticeCopy {
  /** `data.type` on the push and `type` on the inbox row. */
  type: 'extension' | 'extension_approved' | 'extension_declined';
  title: string;
  /** Push and inbox use the same line. */
  body: string;
}

/**
 * Words for the extension push and inbox row. Titles never fall back to "Update", and nothing says the host
 * answers "within 24 hours": the host has until the trip's return time.
 * `previousWhen` / `newWhen` are short dates with the time ("Fri, Dec 11, 2:30 PM").
 * `instant` is an Instant Book ride: nobody approved it, it was extended on the spot.
 */
export function extensionNoticeCopy(
  kind: ExtensionNoticeKind,
  opts: {
    hostFirstName: string;
    guestFirstName: string;
    vehicle: string;
    previousWhen: string;
    newWhen: string;
    instant?: boolean;
  },
): ExtensionNoticeCopy {
  const host = opts.hostFirstName.trim() || 'Your host';
  const guest = opts.guestFirstName.trim() || 'Your guest';
  const ride = shortVehicleName(opts.vehicle);
  switch (kind) {
    case 'requested_guest':
      return {
        type: 'extension',
        title: 'Extension request sent',
        body: `Waiting for ${host}. Your trip still ends ${opts.previousWhen}.`,
      };
    case 'requested_host':
      return {
        type: 'extension',
        title: `${guest} wants to extend`,
        body: `They'd like the ${ride} until ${opts.newWhen}. Reply before ${opts.previousWhen}.`,
      };
    case 'approved_guest':
      return {
        type: 'extension_approved',
        title: 'Trip extended',
        body: opts.instant
          ? `Your trip now ends ${opts.newWhen}.`
          : `${host} approved. Your trip now ends ${opts.newWhen}.`,
      };
    case 'approved_host':
      return {
        type: 'extension_approved',
        title: opts.instant ? 'Trip extended' : 'Extension approved',
        body: opts.instant
          ? `${guest} extended their trip. It now ends ${opts.newWhen}.`
          : `${guest}'s trip now ends ${opts.newWhen}.`,
      };
    case 'declined_guest':
      return {
        type: 'extension_declined',
        title: 'Extension declined',
        body: `${host} can't extend this time. Return by ${opts.previousWhen}.`,
      };
    case 'declined_host':
      return {
        type: 'extension_declined',
        title: 'Extension declined',
        body: `You declined ${guest}'s extension. They return ${opts.previousWhen}.`,
      };
  }
}
