import type { ContentBlock } from '../pages/legalContentTypes';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';

export const CANCELATION_POLICY_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: `Last updated: ${POLICY_COPY.termsLastUpdated}` },
  {
    type: 'p',
    text: 'Cancel through the Rent Your Ride app or website. Sometimes Rent Your Ride cancels on a guest’s or host’s behalf and notifies both sides.',
  },
  { type: 'section', title: 'Guest cancellation' },
  {
    type: 'p',
    text: 'Guests can cancel any time. Timing uses the vehicle’s local time. The refund depends on when you cancel relative to pickup and how long the trip is.',
  },
  { type: 'section', title: 'Free cancellation' },
  {
    type: 'p',
    text: 'More than 24 hours before pickup is free. If you booked a trip that starts within 24 hours, cancelling within 1 hour of booking is also free. Cancelling a request the host hasn’t answered yet is always free.',
  },
  { type: 'section', title: 'Late guest cancellation or no-show' },
  {
    type: 'p',
    text: 'Less than 24 hours before pickup (or not showing up): you pay one day on a trip of two days or more, or half the trip price on a shorter one, plus half of any delivery fee. Everything else, including the trip fee, is refunded to your card. During an active trip there is no refund for unused days if you return early. If the car breaks down and you can’t continue, message us — we’ll refund the unused days. Travel credit used on the booking comes back.',
  },
  { type: 'section', title: 'Extension holds' },
  {
    type: 'p',
    text: 'When you request an extension, we place a hold for the extra time. If the host declines or doesn’t reply in time, the hold is released. If they accept, the extension is charged to the saved payment method on the trip (card, Apple Pay or Google Pay).',
  },
  {
    type: 'p',
    text: `If your return time has already passed, a late extension fee may apply. ${POLICY_COPY.lateExtensionAgreement} See Late returns and extensions for the full rule.`,
  },
  { type: 'section', title: 'Host cancellation' },
  {
    type: 'p',
    text: 'If the host cancels, the guest gets a full refund. The host may pay a cancellation fee, and the listing may receive an automated review. Rent Your Ride will help the guest find another ride when we can.',
  },
];
