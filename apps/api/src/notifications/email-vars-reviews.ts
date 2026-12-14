import { shortVehicleName } from './inbox-copy';
import { tripCodeOf } from './booking-context';
import { messagesLink, tripLink } from './email-links';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';

/** One line for the inbox preview. Empty messages still get a sentence (preheader must not be blank). */
export function messagePreview(message: string, max = 72): string {
  const clean = String(message ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Open the conversation to read it.';
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function nameInitial(name: string): string {
  const t = String(name ?? '').trim();
  return t ? t.charAt(0).toUpperCase() : '';
}

export type ReviewTripInput = {
  hostFirst: string;
  guestFirst: string;
  hostAvatar?: string;
  guestAvatar?: string;
  vehicle: string;
  cover?: string;
  dateRange?: string;
  bookingId: string;
  webOrigin: string;
};

/** WriteAReviewGuest. Keeps Host.Avatar from the legacy send. */
export function reviewReminderGuestVars(t: ReviewTripInput): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', t.hostFirst)
    .setVariable('Host.Avatar', t.hostAvatar ?? '')
    .setVariable('Renter.FirstName', t.guestFirst)
    .setVariable('Vehicle.Model', t.vehicle)
    .setVariable('Vehicle.ShortName', shortVehicleName(t.vehicle))
    .setVariable('Vehicle.CoverImage', t.cover ?? '')
    .setVariable('Booking.TripCode', tripCodeOf(t.bookingId))
    .setVariable('Url.TripReview', tripLink(t.webOrigin, t.bookingId, 'review'))
    .build();
}

/** WriteAReviewForGuestName. Keeps Renter.Avatar from the legacy send. */
export function reviewReminderHostVars(t: ReviewTripInput): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', t.hostFirst)
    .setVariable('Renter.FirstName', t.guestFirst)
    .setVariable('Renter.Avatar', t.guestAvatar ?? '')
    .setVariable('Vehicle.Model', t.vehicle)
    .setVariable('Vehicle.ShortName', shortVehicleName(t.vehicle))
    // A car photo beside the guest's name reads as their picture, so this card stays text-only.
    .setVariable('Vehicle.CoverImage', '')
    .setVariable('Booking.DateRangeShort', t.dateRange ?? '')
    .setVariable('Booking.TripCode', tripCodeOf(t.bookingId))
    .setVariable('Url.TripReview', tripLink(t.webOrigin, t.bookingId, 'review'))
    .build();
}

/** Stars line for preheaders: "5 stars" / "1 star". Rating comes from reviewVars. */
export function starsLabel(ratingRaw: string | undefined): string {
  const rating = Math.min(5, Math.max(0, Math.round(Number(ratingRaw) || 0)));
  if (!rating) return '';
  return `${rating} ${rating === 1 ? 'star' : 'stars'}`;
}

/**
 * Extra variables the redesigned review-received emails read, on top of reviewReceivedVars().
 * Old names (Review.Stars, Review.Rating, Review.Comment, first names, Vehicle.Model) stay.
 */
export function withReviewReceivedV2(
  existing: PinpointSubstitutions,
  t: { vehicle: string; bookingId: string; webOrigin: string },
): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .mergeWith(existing)
    .setVariable('Vehicle.ShortName', shortVehicleName(t.vehicle))
    .setVariable('Booking.TripCode', tripCodeOf(t.bookingId))
    .setVariable('Url.TripReview', tripLink(t.webOrigin, t.bookingId, 'review'))
    .setVariable('Review.StarsLabel', starsLabel(existing['Review.Rating']?.[0]))
    .build();
}

export function newMessageToGuestVars(input: {
  hostFirst: string;
  guestFirst: string;
  vehicle: string;
  cover: string;
  message: string;
  webOrigin: string;
}): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', input.hostFirst)
    .setVariable('Renter.FirstName', input.guestFirst)
    .setVariable('Vehicle.Model', input.vehicle)
    .setVariable('Vehicle.CoverImage', input.cover)
    .setVariable('Host.MessageFromHost', input.message)
    .setVariable('Sender.FirstName', input.hostFirst)
    .setVariable('Sender.Initial', nameInitial(input.hostFirst))
    .setVariable('Message.Text', input.message)
    .setVariable('Message.Preview', messagePreview(input.message))
    .setVariable('Url.Messages', messagesLink(input.webOrigin))
    .build();
}

export function newMessageToHostVars(input: {
  hostFirst: string;
  guestFirst: string;
  vehicle: string;
  cover: string;
  message: string;
  webOrigin: string;
}): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', input.hostFirst)
    .setVariable('Renter.FirstName', input.guestFirst)
    .setVariable('Vehicle.Model', input.vehicle)
    .setVariable('Vehicle.CoverImage', input.cover)
    .setVariable('Renter.MessageFromRenter', input.message)
    .setVariable('Sender.FirstName', input.guestFirst)
    .setVariable('Sender.Initial', nameInitial(input.guestFirst))
    .setVariable('Message.Text', input.message)
    .setVariable('Message.Preview', messagePreview(input.message))
    .setVariable('Url.Messages', messagesLink(input.webOrigin))
    .build();
}
