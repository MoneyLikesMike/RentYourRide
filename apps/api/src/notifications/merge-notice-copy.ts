import { moneyLabel } from './inbox-copy';

export interface MergeNoticeCopy {
  type: 'trips_merged';
  title: string;
  /** Push and inbox use the same line. */
  body: string;
}

/**
 * "We combined your trips…" for the guest. `gapCents` is what was charged for the days between the two trips
 * (0 when nothing was). `endWhen` is the new return as a short date with the time.
 */
export function mergeGuestCopy(opts: { endWhen: string; gapCents: number }): MergeNoticeCopy {
  const charge = opts.gapCents > 0 ? `Extra charge: ${moneyLabel(opts.gapCents)} for the gap.` : 'No extra charge.';
  return {
    type: 'trips_merged',
    title: 'We combined your trips',
    body: `We combined your trips. Your trip now ends ${opts.endWhen}. ${charge}`,
  };
}

/**
 * For the host: "{Guest}'s two trips are now one; you earn $X more." `earnMoreCents` is the host's extra
 * earnings from the gap days, after the service fee. With no gap the earnings are unchanged.
 */
export function mergeHostCopy(opts: { guestFirstName: string; earnMoreCents: number }): MergeNoticeCopy {
  const guest = opts.guestFirstName.trim() || 'Your guest';
  return {
    type: 'trips_merged',
    title: `${guest}'s trips are now one`,
    body:
      opts.earnMoreCents > 0
        ? `${guest}'s two trips are now one; you earn ${moneyLabel(opts.earnMoreCents)} more.`
        : `${guest}'s two trips are now one. Your earnings stay the same.`,
  };
}
