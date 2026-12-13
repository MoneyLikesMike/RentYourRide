import { getHostNetEarnings, hostAfterTripDollars, hostCancellationEarnings, hostNoShowEarnings } from './hostBookingEarnings';
import { formatZoneWhen } from './guestPickupTimes';
import { rideLabel } from './rideLabel';
import { listingCoverUri } from './listingPhotos';
import { formatTripRangeShort, rideTimeZone, tripWallDate } from './tripLocalDate';
import { COMING, HAPPENING, dayNumber, isClosedNoShow, isPastTrip, isSameWall, todayWall, tripEndMs, tripStartMs } from './tripBuckets';

export {
  hostCheckInChip,
  hostTodayKind,
  isClosedNoShow,
  isPastTrip,
  isSameWall,
  splitHostUpcoming,
  todayWall,
  tripEndMs,
  tripStartMs,
} from './tripBuckets';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REPLY_MS = 8 * 60 * 60 * 1000;

export function tripPhoto(booking) {
  const photos = booking?.listingSnapshot?.photos || booking?.listingSnapshot?.images || [];
  return listingCoverUri(photos) || null;
}

export function tripTitle(booking) {
  return rideLabel(booking?.listingSnapshot);
}

/** Listing titles are often stored in capitals. Rows show "Chevrolet Malibu". */
export function displayTitle(booking) {
  return tripTitle(booking).replace(/\b[A-Z]{4,}\b/g, (word) => word[0] + word.slice(1).toLowerCase());
}

/** The model after the year and make: "2023 CHEVROLET Malibu" → "Malibu". */
export function modelName(booking) {
  const parts = displayTitle(booking).split(/\s+/).filter(Boolean);
  if (/^\d{4}$/.test(parts[0] || '') && parts.length >= 3) return parts.slice(2).join(' ');
  return displayTitle(booking);
}

export function personName(booking, which) {
  const raw = which === 'host'
    ? booking?.listingSnapshot?.hostName || booking?.hostName
    : booking?.guestName;
  const name = String(raw || '').trim();
  if (!name) return which === 'host' ? 'Host' : 'Guest';
  return name.split(' ')[0];
}

function wallKey(wall) {
  if (!wall) return '';
  return `${wall.y}-${String(wall.m).padStart(2, '0')}-${String(wall.d).padStart(2, '0')}`;
}

export function replyRemainingMs(booking, now) {
  const deadline = Number(booking?.replyDeadline);
  if (Number.isFinite(deadline) && deadline > 0) return deadline - now;
  const created = Number(booking?.createdAt);
  if (!Number.isFinite(created)) return null;
  const pickup = Number(booking?.bookingDates?.start);
  const windowEnd = created + REPLY_MS;
  const end = Number.isFinite(pickup) && pickup > 0 ? Math.min(windowEnd, pickup) : windowEnd;
  return end - now;
}

export function formatReplyLeft(ms) {
  if (ms == null) return '';
  if (ms <= 0) return '0 min';
  const hours = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  if (hours >= 1 && mins > 0) return `${hours} h ${mins} min`;
  if (hours >= 1) return `${hours} h`;
  return `${Math.max(1, mins)} min`;
}

export function formatAgo(ms) {
  const hours = Math.floor(ms / 3600000);
  if (hours < 1) return `${Math.max(1, Math.floor(ms / 60000))} min ago`;
  if (hours < 48) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function returnLine(booking, now) {
  const endMs = tripEndMs(booking);
  if (HAPPENING.has(booking?.status) && endMs && now > endMs) {
    return { text: `Return was due ${formatAgo(now - endMs)}`, overdue: true };
  }
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  const time = booking?.bookingDates?.endTime;
  if (!end) return { text: formatTripRangeShort(booking?.bookingDates, booking?.listingSnapshot), overdue: false };
  const weekday = endMs
    ? new Intl.DateTimeFormat('en-US', {
      timeZone: rideTimeZone(booking?.bookingDates, booking?.listingSnapshot),
      weekday: 'short',
    }).format(new Date(endMs))
    : WEEKDAYS[new Date(Date.UTC(end.y, end.m - 1, end.d)).getUTCDay()];
  const clock = time ? ` · ${time}` : '';
  return { text: `Return by ${weekday}, ${MONTHS_SHORT[end.m - 1]} ${end.d}${clock}`, overdue: false };
}

export function comingDetail(booking, now) {
  const range = formatTripRangeShort(booking?.bookingDates, booking?.listingSnapshot);
  if (booking?.deliveryEnabled) return `${range} · Delivery to your address`;
  const time = booking?.bookingDates?.startTime;
  return time ? `${range} · Pick up ${time}` : range;
}

export function daysUntilLabel(booking, now) {
  const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  const today = todayWall(now, booking);
  const days = dayNumber(start) - dayNumber(today);
  if (days === 1) return 'In 1 day';
  if (days > 1) return `In ${days} days`;
  return 'Confirmed';
}

export function openTripNote(booking) {
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  const when = end ? `${MONTHS_SHORT[end.m - 1]} ${end.d}` : 'the return day';
  return `Return was due ${when} · not closed yet`;
}

export function isPickupToday(booking, now) {
  return isSameWall(tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot), todayWall(now, booking));
}

/** Check-in CTA unlocks one hour before pickup. */
export function isCheckInOpen(booking, now = Date.now()) {
  const startMs = Number(booking?.bookingDates?.start);
  return Number.isFinite(startMs) && now >= startMs - 60 * 60 * 1000;
}

/** Wall-clock label for when check-in unlocks, e.g. "9:00 AM". */
export function checkInOpensAt(booking) {
  const startMs = Number(booking?.bookingDates?.start);
  if (!Number.isFinite(startMs)) return '';
  const when = formatZoneWhen(startMs - 60 * 60 * 1000, booking?.bookingDates?.timeZone || rideTimeZone(booking?.bookingDates, booking?.listingSnapshot));
  if (!when?.time) return '';
  // Keep minutes so "9:00 AM" matches pickup clocks like "10:00 AM".
  return /\d:\d{2}\s/.test(when.time) ? when.time : when.time.replace(/(\d+)\s/, '$1:00 ');
}

/** "Moved to extension on RYR-6BFA" for a daily booking folded into an extension, else ''. */
export function mergedNote(booking) {
  const note = booking?.mergedInto?.note;
  return typeof note === 'string' ? note : '';
}

export function pastReason(booking, viewer = 'guest') {
  const status = String(booking?.status || '').toLowerCase();
  if (isClosedNoShow(booking)) return 'No-show';
  if (status === 'declined') {
    return viewer === 'host' ? 'Declined by you' : 'Declined by host · Not charged';
  }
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

/** Year of the trip's return, in the ride's time zone. */
export function tripEndYear(booking) {
  const wall = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot)
    || tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  if (wall?.y) return wall.y;
  const end = Number(booking?.bookingDates?.end) || Number(booking?.createdAt) || Date.now();
  return new Date(end).getFullYear();
}

export function guestReviewRating(booking) {
  const rating = Number(booking?.guestReview?.rating ?? booking?.guestReviewRating);
  return Number.isFinite(rating) && rating > 0 ? rating : null;
}

export function guestNeedsReview(booking) {
  if (booking?.status !== 'completed') return false;
  if (booking?.guestReviewSubmittedAt) return false;
  return !guestReviewRating(booking);
}

/** Completed trips, no-shows, and late guest cancellations, including after-trip charges. */
export function countedHostDollars(booking) {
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

export function countsTowardHostEarnings(booking) {
  return countedHostDollars(booking) > 0 || String(booking?.status || '').toLowerCase() === 'completed';
}

export function hostEarnedDollars(booking) {
  if (isClosedNoShow(booking)) return hostNoShowEarnings(booking).payout || null;
  if (booking?.status !== 'completed') return null;
  const trip = booking?.hostReceiveCents != null && Number.isFinite(Number(booking.hostReceiveCents))
    ? Number(booking.hostReceiveCents) / 100
    : getHostNetEarnings(booking);
  if (!Number.isFinite(trip)) return null;
  return trip + hostAfterTripDollars(booking);
}

/** The return instant has passed and the host never closed the trip. */
export function returnWasDue(booking, now = Date.now()) {
  if (isPastTrip(booking)) return false;
  const endMs = tripEndMs(booking);
  if (endMs > 0) return now > endMs;
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  const today = todayWall(now, booking);
  return !!(end && dayNumber(end) < dayNumber(today));
}

export function formatMoney(dollars) {
  if (dollars == null || !Number.isFinite(dollars)) return '';
  const rounded = Math.round(dollars * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

export function splitGuestUpcoming(bookings, now) {
  const happening = [];
  const waiting = [];
  const coming = [];
  for (const booking of bookings) {
    if (isPastTrip(booking)) continue;
    if (HAPPENING.has(booking.status)) happening.push(booking);
    else if (booking.status === 'pending_host' || booking.status === 'awaiting_verification') waiting.push(booking);
    else if (COMING.has(booking.status)) coming.push(booking);
  }
  const byStart = (a, b) => tripStartMs(a) - tripStartMs(b);
  happening.sort(byStart);
  waiting.sort(byStart);
  coming.sort(byStart);
  return { happening, waiting, coming, count: happening.length + waiting.length + coming.length };
}

function monthOf(booking) {
  const wall = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot)
    || tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  if (!wall) return { y: 0, m: 0 };
  return { y: wall.y, m: wall.m };
}

export function groupPast(bookings, now) {
  const past = bookings.filter(isPastTrip).sort((a, b) => tripEndMs(b) - tripEndMs(a));
  const sample = past[0];
  const today = sample ? todayWall(now, sample) : null;
  const buckets = new Map();
  for (const booking of past) {
    const month = monthOf(booking);
    const key = `${month.y}-${month.m}`;
    const group = buckets.get(key) || { key, y: month.y, m: month.m, trips: [] };
    group.trips.push(booking);
    buckets.set(key, group);
  }
  const ordered = [...buckets.values()].sort((a, b) => (b.y - a.y) || (b.m - a.m));
  const olderMonths = [];
  const years = new Map();
  for (const group of ordered.slice(3)) {
    if (today && group.y === today.y) olderMonths.push(...group.trips);
    else {
      const list = years.get(group.y) || [];
      list.push(...group.trips);
      years.set(group.y, list);
    }
  }
  return {
    months: ordered.slice(0, 3),
    earlierThisYear: olderMonths,
    years: [...years.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, trips]) => ({ year, trips })),
    count: past.length,
    earlierYear: today?.y || new Date(now).getFullYear(),
  };
}

export function monthTitle(group) {
  if (!group?.y) return 'Earlier';
  return `${MONTHS[(group.m || 1) - 1]} ${group.y}`;
}

export function earlierTitle(trips, year) {
  const months = [...new Set(trips.map((booking) => monthOf(booking).m).filter(Boolean))].sort((a, b) => a - b);
  if (!months.length) return String(year);
  if (months.length === 1) return `${MONTHS[months[0] - 1]} ${year}`;
  return `${MONTHS[months[0] - 1]} – ${MONTHS[months[months.length - 1] - 1]} ${year}`;
}

export function guestPastStats(bookings) {
  const done = bookings.filter((booking) => booking.status === 'completed');
  const rides = new Set(done.map((booking) => String(booking.listingSnapshot?.id || tripTitle(booking))));
  let days = 0;
  for (const booking of done) {
    const start = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
    const end = tripWallDate(booking.bookingDates, 'end', booking.listingSnapshot);
    if (start && end) days += Math.max(1, dayNumber(end) - dayNumber(start));
  }
  return { trips: done.length, days, rides: rides.size };
}

export function reviewCandidate(bookings) {
  return bookings
    .filter(guestNeedsReview)
    .sort((a, b) => tripEndMs(b) - tripEndMs(a))[0] || null;
}
