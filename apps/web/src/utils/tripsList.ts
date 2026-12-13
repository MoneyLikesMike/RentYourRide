/** Trips list sorting, grouping and labels (port of the app's utils/tripsList.js). */
import type { BookingDto } from '../api/bookings';
import { isListingVideo } from '../api/listings';
import { tidyName } from './rideName';
import { getHostNetEarnings, hostAfterTripDollars, hostCancellationEarnings, hostNoShowEarnings } from './hostBookingEarnings';
import { formatTripRangeShort, rideTimeZone, tripWallDate, partsInZone, type Wall } from './tripLocalDate';

// Booking rows carry many optional server fields; read them loosely like the app does.
export type Trip = BookingDto & Record<string, any>;

const PAST = new Set(['completed', 'cancelled', 'declined']);
export const HAPPENING = new Set(['active', 'extended', 'extension_pending', 'extension_declined', 'checkout_pending']);
export const COMING = new Set(['confirmed', 'checkin_pending']);
export const WAITING = new Set(['pending_host', 'awaiting_verification']);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
const REPLY_MS = 8 * 60 * 60 * 1000;

export function isClosedNoShow(booking: Trip): boolean {
  return String(booking?.status || '').toLowerCase() === 'no_show' && Number(booking?.noShow?.chargedAt) > 0;
}

/** The guest finished the return and the host hasn't closed the trip yet. */
export function guestReturned(booking: Trip): boolean {
  if (String(booking?.status || '') !== 'checkout_pending') return false;
  return Number(booking?.guestCheckedOutAt) > 0 || Number(booking?.hostCheckoutTripEndedAt) > 0;
}

export function isPastTrip(booking: Trip): boolean {
  if (isClosedNoShow(booking)) return true;
  return PAST.has(String(booking?.status || '').toLowerCase());
}

export function tripPhoto(booking: Trip): string | null {
  const snap: Record<string, any> | undefined = booking?.listingSnapshot;
  if (!snap) return null;
  if (typeof snap.coverUri === 'string' && snap.coverUri) return snap.coverUri;
  const photos: Array<{ uri?: string; url?: string } | string> = snap.photos || snap.images || [];
  for (const p of photos) {
    if (isListingVideo(p as never)) continue;
    const uri = typeof p === 'string' ? p : p?.uri || p?.url;
    if (typeof uri === 'string' && uri) return uri;
  }
  return null;
}

/** Host-entered titles win. A blank title or "My vehicle" uses the year, make and model. */
export function tripTitle(booking: Trip): string {
  const listing: Record<string, any> = booking?.listingSnapshot || {};
  const title = String(listing.title || '').trim();
  if (title && !/^my vehicle$/i.test(title)) return title;
  const vehicle = listing.vehicleData && typeof listing.vehicleData === 'object' ? listing.vehicleData : {};
  const parts = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).map(String);
  if (!parts.length) return 'Your ride';
  return tidyName(parts.join(' '));
}

/** Listing titles are often stored in capitals. Rows show "Chevrolet Malibu". */
export function displayTitle(booking: Trip): string {
  return tripTitle(booking).replace(/\b[A-Z]{4,}\b/g, (word) => word[0] + word.slice(1).toLowerCase());
}

/** The model after the year and make: "2023 CHEVROLET Malibu" → "Malibu". */
export function modelName(booking: Trip): string {
  const parts = displayTitle(booking).split(/\s+/).filter(Boolean);
  if (/^\d{4}$/.test(parts[0] || '') && parts.length >= 3) return parts.slice(2).join(' ');
  return displayTitle(booking);
}

export function personName(booking: Trip, which: 'host' | 'guest'): string {
  const raw = which === 'host' ? booking?.listingSnapshot?.hostName || booking?.hostName : booking?.guestName;
  const name = String(raw || '').trim();
  if (!name) return which === 'host' ? 'Host' : 'Guest';
  return name.split(' ')[0];
}

export function tripStartMs(booking: Trip): number {
  const n = Number(booking?.bookingDates?.start);
  return Number.isFinite(n) ? n : 0;
}

export function tripEndMs(booking: Trip): number {
  const n = Number(booking?.bookingDates?.end);
  return Number.isFinite(n) ? n : 0;
}

export function tripZone(booking: Trip): string {
  return rideTimeZone(booking?.bookingDates, booking?.listingSnapshot);
}

export function todayWall(now: number, booking: Trip): Wall | null {
  return partsInZone(now, tripZone(booking));
}

export function isSameWall(a: Wall | null, b: Wall | null): boolean {
  return !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d;
}

export function dayNumber(wall: Wall | null): number {
  if (!wall) return 0;
  return Date.UTC(wall.y, wall.m - 1, wall.d) / 86400000;
}

export function replyRemainingMs(booking: Trip, now: number): number | null {
  const deadline = Number(booking?.replyDeadline);
  if (Number.isFinite(deadline) && deadline > 0) return deadline - now;
  const created = Number(booking?.createdAt) || Date.parse(String(booking?.createdAt || ''));
  if (!Number.isFinite(created)) return null;
  const pickup = Number(booking?.bookingDates?.start);
  const windowEnd = created + REPLY_MS;
  const end = Number.isFinite(pickup) && pickup > 0 ? Math.min(windowEnd, pickup) : windowEnd;
  return end - now;
}

export function formatReplyLeft(ms: number | null): string {
  if (ms == null) return '';
  if (ms <= 0) return '0 min';
  const hours = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  if (hours >= 1 && mins > 0) return `${hours} h ${mins} min`;
  if (hours >= 1) return `${hours} h`;
  return `${Math.max(1, mins)} min`;
}

export function formatAgo(ms: number): string {
  const hours = Math.floor(ms / 3600000);
  if (hours < 1) return `${Math.max(1, Math.floor(ms / 60000))} min ago`;
  if (hours < 48) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function returnLine(booking: Trip, now: number): { text: string; overdue: boolean } {
  const endMs = tripEndMs(booking);
  if (HAPPENING.has(booking?.status) && endMs && now > endMs) {
    return { text: `Return was due ${formatAgo(now - endMs)}`, overdue: true };
  }
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  const time = booking?.bookingDates?.endTime;
  if (!end) return { text: formatTripRangeShort(booking?.bookingDates, booking?.listingSnapshot), overdue: false };
  const weekday = endMs
    ? new Intl.DateTimeFormat('en-US', { timeZone: tripZone(booking), weekday: 'short' }).format(new Date(endMs))
    : new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(new Date(Date.UTC(end.y, end.m - 1, end.d)));
  const clock = time ? ` · ${time}` : '';
  return { text: `Return by ${weekday}, ${MONTHS_SHORT[end.m - 1]} ${end.d}${clock}`, overdue: false };
}

export function comingDetail(booking: Trip): string {
  const range = formatTripRangeShort(booking?.bookingDates, booking?.listingSnapshot);
  if (booking?.deliveryEnabled) return `${range} · Delivery to your address`;
  const time = booking?.bookingDates?.startTime;
  return time ? `${range} · Pick up ${time}` : range;
}

export function daysUntilLabel(booking: Trip, now: number): string {
  const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  const days = dayNumber(start) - dayNumber(todayWall(now, booking));
  if (days === 1) return 'In 1 day';
  if (days > 1) return `In ${days} days`;
  return 'Confirmed';
}

export function openTripNote(booking: Trip): string {
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  const when = end ? `${MONTHS_SHORT[end.m - 1]} ${end.d}` : 'the return day';
  return `Return was due ${when} · not closed yet`;
}

export function isPickupToday(booking: Trip, now: number): boolean {
  return isSameWall(tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot), todayWall(now, booking));
}

/** Check-in unlocks one hour before pickup. */
export function isCheckInOpen(booking: Trip, now = Date.now()): boolean {
  const startMs = Number(booking?.bookingDates?.start);
  return Number.isFinite(startMs) && now >= startMs - 60 * 60 * 1000;
}

/** Wall-clock label for when check-in unlocks, e.g. "9:00 AM". */
export function checkInOpensAt(booking: Trip): string {
  const startMs = Number(booking?.bookingDates?.start);
  if (!Number.isFinite(startMs)) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: tripZone(booking), hour: 'numeric', minute: '2-digit' }).format(
    new Date(startMs - 60 * 60 * 1000),
  );
}

/** "Moved to extension on RYR-6BFA" for a daily booking folded into an extension, else ''. */
export function mergedNote(booking: Trip): string {
  const note = booking?.mergedInto?.note;
  return typeof note === 'string' ? note : '';
}

export function pastReason(booking: Trip, viewer: 'guest' | 'host' = 'guest'): string {
  const status = String(booking?.status || '').toLowerCase();
  if (isClosedNoShow(booking)) return 'No-show';
  if (status === 'declined') return viewer === 'host' ? 'Declined by you' : 'Declined by host · Not charged';
  if (status !== 'cancelled') return '';
  if (mergedNote(booking)) return mergedNote(booking);
  if (booking.cancelReason === 'reply_timeout') return 'Expired';
  const who = String(booking.cancelledBy || booking.cancelledByRole || '').toLowerCase();
  if (viewer === 'host') {
    if (who === 'host') return 'Cancelled by you';
    return `Cancelled by ${personName(booking, 'guest')} · refunded`;
  }
  if (booking.lateCancel) {
    const kept = Number(booking.lateCancel.guestCents) / 100;
    const amount = Number.isFinite(kept) ? `$${kept.toFixed(2)} kept` : '1 day kept';
    return `Late cancellation · ${amount}`;
  }
  if (who === 'host') return 'Cancelled by the host';
  return 'Cancelled by you · Refunded';
}

export function tripEndYear(booking: Trip): number {
  const wall =
    tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot) ||
    tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  if (wall?.y) return wall.y;
  const end = Number(booking?.bookingDates?.end) || Number(booking?.createdAt) || Date.now();
  return new Date(end).getFullYear();
}

export function guestReviewRating(booking: Trip): number | null {
  const rating = Number(booking?.guestReview?.rating ?? booking?.guestReviewRating);
  return Number.isFinite(rating) && rating > 0 ? rating : null;
}

export function guestNeedsReview(booking: Trip): boolean {
  if (booking?.status !== 'completed') return false;
  if (booking?.guestReviewSubmittedAt) return false;
  return !guestReviewRating(booking);
}

export function hostEarnedDollars(booking: Trip): number | null {
  if (isClosedNoShow(booking)) return hostNoShowEarnings(booking).payout || null;
  if (booking?.status !== 'completed') return null;
  const trip =
    booking?.hostReceiveCents != null && Number.isFinite(Number(booking.hostReceiveCents))
      ? Number(booking.hostReceiveCents) / 100
      : getHostNetEarnings(booking);
  if (!Number.isFinite(trip)) return null;
  return trip + hostAfterTripDollars(booking);
}

/** Completed trips, no-shows, and late guest cancellations, including after-trip charges. */
export function countedHostDollars(booking: Trip): number {
  if (isClosedNoShow(booking)) {
    const saved = Number(booking?.noShow?.hostCents);
    if (saved > 0) return saved / 100;
    return hostNoShowEarnings(booking).payout || 0;
  }
  const status = String(booking?.status || '').toLowerCase();
  if (status === 'completed') return hostEarnedDollars(booking) || 0;
  if (status === 'cancelled') {
    const saved = Number(booking?.lateCancel?.hostCents);
    if (saved > 0) return saved / 100;
    return hostCancellationEarnings(booking).payout || 0;
  }
  return 0;
}

/** The return instant has passed and the host never closed the trip. */
export function returnWasDue(booking: Trip, now = Date.now()): boolean {
  if (isPastTrip(booking)) return false;
  const endMs = tripEndMs(booking);
  if (endMs > 0) return now > endMs;
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  return !!(end && dayNumber(end) < dayNumber(todayWall(now, booking)));
}

export function formatMoney(dollars: number | null | undefined): string {
  if (dollars == null || !Number.isFinite(dollars)) return '';
  const rounded = Math.round(dollars * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

const byStart = (a: Trip, b: Trip) => tripStartMs(a) - tripStartMs(b);

export function splitGuestUpcoming(bookings: Trip[]) {
  const happening: Trip[] = [];
  const waiting: Trip[] = [];
  const coming: Trip[] = [];
  for (const booking of bookings) {
    if (isPastTrip(booking)) continue;
    if (HAPPENING.has(booking.status)) happening.push(booking);
    else if (WAITING.has(booking.status)) waiting.push(booking);
    else if (COMING.has(booking.status)) coming.push(booking);
  }
  happening.sort(byStart);
  waiting.sort(byStart);
  coming.sort(byStart);
  return { happening, waiting, coming, count: happening.length + waiting.length + coming.length };
}

const UNDERWAY = new Set(['active', 'extended', 'extension_declined']);
const CHECK_IN_WINDOW_MS = 2 * 60 * 60 * 1000;

function hostCheckInDone(booking: Trip): boolean {
  const photos = Array.isArray(booking?.hostCheckInPhotos) ? booking.hostCheckInPhotos.filter(Boolean) : [];
  return photos.length > 0 || booking?.hostCheckInReadings != null;
}

/** The later of the booked and the actual start. */
function startedAt(booking: Trip): number | null {
  const times = [Number(booking?.bookingDates?.start), Number(booking?.guestTripStartedAt || booking?.tripStartedAt || booking?.hostTripStartedAt)]
    .filter((ms) => Number.isFinite(ms) && ms > 0);
  return times.length ? Math.max(...times) : null;
}

/** Today's row for a host: a pickup that hasn't started, or a return due today. */
export function hostTodayKind(booking: Trip): 'pickup' | 'return' {
  return COMING.has(booking?.status) ? 'pickup' : 'return';
}

/** "Check in with guest" until the host's check-in is done, and for 2 hours once the trip is active (same rule as the app). */
export function hostCheckInChip(booking: Trip, now: number): string | null {
  if (hostCheckInDone(booking)) return null;
  if (COMING.has(booking?.status)) return 'Check in with guest';
  if (!UNDERWAY.has(booking?.status) || booking?.guestCheckedOutAt != null || booking?.hostCheckoutTripEndedAt != null) return null;
  const start = startedAt(booking);
  return start == null || now < start + CHECK_IN_WINDOW_MS ? 'Check in with guest' : null;
}

const HOST_BUCKETS = ['reply', 'inspect', 'missed', 'today', 'road', 'week', 'later', 'open'] as const;
export type HostBuckets = Record<(typeof HOST_BUCKETS)[number], Trip[]> & { count: number };

export function splitHostUpcoming(bookings: Trip[], now: number): HostBuckets {
  const out: HostBuckets = { reply: [], inspect: [], missed: [], today: [], road: [], week: [], later: [], open: [], count: 0 };
  for (const booking of bookings) {
    if (isPastTrip(booking)) continue;
    if (booking.status === 'pending_host') {
      out.reply.push(booking);
      continue;
    }
    if (booking.status === 'checkout_pending') {
      out.inspect.push(booking);
      continue;
    }
    const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
    const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
    const today = todayWall(now, booking);
    const startMs = tripStartMs(booking);
    const endMs = tripEndMs(booking);
    const waitingToStart = COMING.has(booking.status);
    if (waitingToStart && ((startMs && startMs < now) || (start && dayNumber(start) < dayNumber(today)))) {
      out.missed.push(booking);
      continue;
    }
    if (HAPPENING.has(booking.status) && endMs && now > endMs) {
      out.open.push(booking);
      continue;
    }
    const pickupToday = waitingToStart && isSameWall(start, today);
    const returnToday = HAPPENING.has(booking.status) && isSameWall(end, today);
    if (pickupToday || returnToday) {
      out.today.push(booking);
      continue;
    }
    if (HAPPENING.has(booking.status)) {
      out.road.push(booking);
      continue;
    }
    if (end && dayNumber(end) < dayNumber(today)) {
      out.open.push(booking);
      continue;
    }
    const days = dayNumber(start) - dayNumber(today);
    if (days >= 0 && days <= 7) out.week.push(booking);
    else out.later.push(booking);
  }
  for (const key of HOST_BUCKETS) out[key].sort(byStart);
  out.count = HOST_BUCKETS.reduce((n, key) => n + out[key].length, 0);
  return out;
}

function monthOf(booking: Trip): { y: number; m: number } {
  const wall =
    tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot) ||
    tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  return wall ? { y: wall.y, m: wall.m } : { y: 0, m: 0 };
}

export type MonthGroup = { key: string; y: number; m: number; trips: Trip[] };

export function groupPast(bookings: Trip[], now: number) {
  const past = bookings.filter(isPastTrip).sort((a, b) => tripEndMs(b) - tripEndMs(a));
  const sample = past[0];
  const today = sample ? todayWall(now, sample) : null;
  const buckets = new Map<string, MonthGroup>();
  for (const booking of past) {
    const month = monthOf(booking);
    const key = `${month.y}-${month.m}`;
    const group = buckets.get(key) || { key, y: month.y, m: month.m, trips: [] };
    group.trips.push(booking);
    buckets.set(key, group);
  }
  const ordered = [...buckets.values()].sort((a, b) => b.y - a.y || b.m - a.m);
  const olderMonths: Trip[] = [];
  const years = new Map<number, Trip[]>();
  for (const group of ordered.slice(3)) {
    if (today && group.y === today.y) olderMonths.push(...group.trips);
    else years.set(group.y, [...(years.get(group.y) || []), ...group.trips]);
  }
  return {
    months: ordered.slice(0, 3),
    earlierThisYear: olderMonths,
    years: [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, trips]) => ({ year, trips })),
    count: past.length,
    earlierYear: today?.y || new Date(now).getFullYear(),
  };
}

export function monthTitle(group: { y: number; m: number }): string {
  if (!group?.y) return 'Earlier';
  return `${MONTHS[(group.m || 1) - 1]} ${group.y}`;
}

export function earlierTitle(trips: Trip[], year: number): string {
  const months = [...new Set(trips.map((b) => monthOf(b).m).filter(Boolean))].sort((a, b) => a - b);
  if (!months.length) return String(year);
  if (months.length === 1) return `${MONTHS[months[0] - 1]} ${year}`;
  return `${MONTHS[months[0] - 1]} – ${MONTHS[months[months.length - 1] - 1]} ${year}`;
}

export function guestPastStats(bookings: Trip[]) {
  const done = bookings.filter((b) => b.status === 'completed');
  const rides = new Set(done.map((b) => String(b.listingSnapshot?.id || tripTitle(b))));
  let days = 0;
  for (const b of done) {
    const start = tripWallDate(b.bookingDates, 'start', b.listingSnapshot);
    const end = tripWallDate(b.bookingDates, 'end', b.listingSnapshot);
    if (start && end) days += Math.max(1, dayNumber(end) - dayNumber(start));
  }
  return { trips: done.length, days, rides: rides.size };
}

export function reviewCandidate(bookings: Trip[]): Trip | null {
  return bookings.filter(guestNeedsReview).sort((a, b) => tripEndMs(b) - tripEndMs(a))[0] || null;
}

/** Lifecycle fields read like top-level fields, as in the app. */
export function withLifecycle(rows: BookingDto[] | null | undefined): Trip[] {
  return (rows || []).map((booking) => {
    const life = booking.lifecycle && typeof booking.lifecycle === 'object' ? (booking.lifecycle as object) : {};
    const created =
      typeof booking.createdAt === 'number' ? booking.createdAt : new Date(String(booking.createdAt || Date.now())).getTime();
    return { ...booking, ...life, status: booking.status, createdAt: created } as Trip;
  });
}

function visibleTrip(booking: Trip): boolean {
  return String(booking?.qaLetter || '').length <= 1;
}

/** Bookings where the signed-in person is the guest. */
export function filterBookingsForGuest(bookings: Trip[], userId?: string | null): Trip[] {
  return bookings.filter((b) => {
    if (!visibleTrip(b)) return false;
    if (!userId) return true;
    if (b.hostUserId && String(b.hostUserId) === String(userId)) return false;
    if (b.guestUserId) return String(b.guestUserId) === String(userId);
    return true;
  });
}

/** Bookings where the signed-in person is the host. A saved request isn't shown to the host yet. */
export function filterBookingsForHost(bookings: Trip[], userId?: string | null): Trip[] {
  return bookings.filter((b) => {
    if (!visibleTrip(b)) return false;
    if (b.status === 'awaiting_verification') return false;
    if (userId && b.guestUserId && String(b.guestUserId) === String(userId)) return false;
    if (userId && b.hostUserId) return String(b.hostUserId) === String(userId);
    return false;
  });
}

export function countPhrase(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function earningsCount(trips: number, noShows: number): string {
  const parts: string[] = [];
  if (trips) parts.push(countPhrase(trips, 'trip'));
  if (noShows) parts.push(countPhrase(noShows, 'no-show'));
  return parts.join(' · ') || '0 trips';
}

export function guestMonthCount(trips: Trip[]): string {
  const closed = trips.filter((b) => b.status === 'cancelled' || b.status === 'declined').length;
  const noShows = trips.filter(isClosedNoShow).length;
  const kept = trips.length - closed - noShows;
  const parts: string[] = [];
  if (kept) parts.push(countPhrase(kept, 'trip'));
  if (closed) parts.push(`${closed} cancelled`);
  if (noShows) parts.push(countPhrase(noShows, 'no-show'));
  return parts.join(' · ') || '0 trips';
}

export function countsTowardHostEarnings(booking: Trip): boolean {
  return countedHostDollars(booking) > 0 || String(booking?.status || '').toLowerCase() === 'completed';
}

export function hostMonthCount(trips: Trip[]): string {
  const counted = trips.filter(countsTowardHostEarnings);
  if (!counted.length) {
    const closed = trips.filter((b) => ['cancelled', 'declined'].includes(String(b.status || '').toLowerCase())).length;
    return closed ? `${closed} cancelled` : '0 trips';
  }
  const noShows = counted.filter(isClosedNoShow).length;
  const total = formatMoney(counted.reduce((sum, b) => sum + countedHostDollars(b), 0));
  return `${total} · ${earningsCount(counted.length - noShows, noShows)}`;
}

/** "RYR-4821": the first four hex characters of the booking id. */
export function tripNumber(booking: Pick<Trip, 'id'> | string): string {
  const id = typeof booking === 'string' ? booking : booking?.id;
  const hex = String(id || '').replace(/[^0-9a-f]/gi, '').slice(0, 4).toUpperCase();
  return `RYR-${hex || '0000'}`;
}
