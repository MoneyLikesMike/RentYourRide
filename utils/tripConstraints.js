import { startOfDay } from './bookingDatesDefaults';
import { selectionBillingDays } from './rentalTripDays';

/** Parse host trip-length labels ("1 day", "2 weeks", 3) into whole days. */
export function parseTripConstraintDays(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.max(1, Math.floor(value));
  }
  if (typeof value !== 'string') return null;
  const normalized = value.toLowerCase().trim();
  if (!normalized) return null;
  const numberMatch = normalized.match(/(\d+(\.\d+)?)/);
  const amount = numberMatch ? Number(numberMatch[1]) : null;
  if (!amount || !Number.isFinite(amount)) return null;
  if (normalized.includes('month')) return Math.max(1, Math.round(amount * 30));
  if (normalized.includes('week')) return Math.max(1, Math.round(amount * 7));
  if (normalized.includes('year')) return Math.max(1, Math.round(amount * 365));
  return Math.max(1, Math.round(amount));
}

/** Min/max trip days from public listing fields or legacy extras labels. */
export function listingTripConstraints(listing) {
  if (!listing || typeof listing !== 'object') {
    return { min: null, max: null, minLabel: '', maxLabel: '' };
  }
  const extras = listing.extras && typeof listing.extras === 'object' ? listing.extras : {};
  const minLabel = listing.shortestTrip || extras.shortestTrip || '';
  const maxLabel = listing.longestTrip || extras.longestTrip || '';
  const min =
    parseTripConstraintDays(listing.minTripDays) ??
    parseTripConstraintDays(minLabel);
  const max =
    parseTripConstraintDays(listing.maxTripDays) ??
    parseTripConstraintDays(maxLabel);
  return { min, max, minLabel: String(minLabel || ''), maxLabel: String(maxLabel || '') };
}

/**
 * Shorten or lengthen a guest range so it fits the listing's min/max trip days.
 * Returns the same object when nothing changes (stable reference for React).
 */
export function clampBookingDatesToTripLimits(bookingDates, listingOrConstraints) {
  if (!bookingDates || bookingDates.start == null || bookingDates.end == null) {
    return bookingDates;
  }
  const bounds =
    listingOrConstraints && typeof listingOrConstraints === 'object' && 'min' in listingOrConstraints
      ? listingOrConstraints
      : listingTripConstraints(listingOrConstraints);
  const { min, max } = bounds || {};
  if (min == null && max == null) return bookingDates;

  const startTime = bookingDates.startTime || '10:00 AM';
  const endTime = bookingDates.endTime || startTime;
  let end = Number(bookingDates.end);
  let length = selectionBillingDays(bookingDates.start, end, startTime, endTime);
  if (!Number.isFinite(length) || length < 1) return bookingDates;

  let changed = false;
  if (max != null && length > max) {
    // Billing days ≈ calendar span when start/end clocks match: end = start + (max - 1) days.
    const next = startOfDay(bookingDates.start);
    next.setDate(next.getDate() + Math.max(0, max - 1));
    end = next.getTime();
    length = selectionBillingDays(bookingDates.start, end, startTime, endTime);
    // If clocks still bill over max (e.g. later return time), pull end back one more day.
    if (length > max && max >= 1) {
      const tighter = startOfDay(bookingDates.start);
      tighter.setDate(tighter.getDate() + Math.max(0, max - 2));
      end = Math.max(startOfDay(bookingDates.start).getTime(), tighter.getTime());
      length = selectionBillingDays(bookingDates.start, end, startTime, endTime);
    }
    changed = true;
  }
  if (min != null && length < min) {
    const next = startOfDay(bookingDates.start);
    next.setDate(next.getDate() + Math.max(0, min - 1));
    end = next.getTime();
    changed = true;
  }
  if (!changed || end === Number(bookingDates.end)) return bookingDates;
  return {
    ...bookingDates,
    end,
    endTime,
    startTime,
  };
}

/** Human message when a range breaks the listing's trip-length rules, or null. */
export function tripLengthRejectionMessage(bookingDates, listing) {
  if (!bookingDates || bookingDates.start == null || bookingDates.end == null) return null;
  const { min, max } = listingTripConstraints(listing);
  if (min == null && max == null) return null;
  const length = selectionBillingDays(
    bookingDates.start,
    bookingDates.end,
    bookingDates.startTime,
    bookingDates.endTime,
  );
  if (min != null && length < min) {
    return `Trips must be at least ${min} day${min === 1 ? '' : 's'}`;
  }
  if (max != null && length > max) {
    return `Trips can't be longer than ${max} day${max === 1 ? '' : 's'}`;
  }
  return null;
}
