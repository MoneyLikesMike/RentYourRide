import { formatZoneWhen } from './guestPickupTimes';
import { tripWallMoment } from './tripLocalDate';

const BLOCKING = new Set([
  'pending_host',
  'confirmed',
  'checkin_pending',
  'active',
  'extended',
  'extension_pending',
  'checkout_pending',
]);

function firstName(booking) {
  return String(booking?.guestName || 'Another guest').trim().split(' ')[0] || 'Another guest';
}

export function bookingSpan(booking) {
  const dates = booking?.bookingDates || {};
  const startMs = Number(dates.start);
  const endMs = Number(dates.end);
  if (!startMs || !endMs) return null;
  const tz = dates.timeZone;
  const start = tripWallMoment(booking?.bookingDates, 'start', booking?.listingSnapshot) || formatZoneWhen(startMs, tz);
  const end = tripWallMoment(booking?.bookingDates, 'end', booking?.listingSnapshot) || formatZoneWhen(endMs, tz);
  const days = [];
  for (let t = startMs; t <= endMs && days.length < 16; t += 6 * 60 * 60 * 1000) {
    const part = formatZoneWhen(t, tz);
    if (part.monthUp === start.monthUp && !days.includes(part.day)) days.push(part.day);
  }
  if (!days.length) days.push(start.day);
  return { month: start.monthUp, days, start, end };
}

export function blockedChip(span) {
  if (!span) return '';
  const first = span.days[0];
  const last = span.days[span.days.length - 1];
  if (first === last) return `${span.start.monthShort} ${first} blocked`;
  return `${span.start.monthShort} ${first} – ${last} blocked`;
}

export function pickupSentence(booking) {
  const span = bookingSpan(booking);
  if (!span) return '';
  const clock = String(booking?.bookingDates?.startTime || '').trim() || span.start.time;
  const name = firstName(booking);
  return `${name}'s card has been charged. Pickup is on ${span.start.weekdayLong}, ${span.start.monthShort} ${span.start.day} at ${clock}.`;
}

export function calendarFit(booking, others) {
  const start = Number(booking?.bookingDates?.start);
  const end = Number(booking?.bookingDates?.end);
  const tz = booking?.bookingDates?.timeZone;
  if (!start || !end) return { kind: 'free', text: 'Your calendar is free' };
  const rows = (Array.isArray(others) ? others : []).filter((row) => (
    row
    && row.id !== booking.id
    && String(row.listingId) === String(booking.listingId)
    && BLOCKING.has(String(row.status || ''))
  ));
  const conflict = rows.find((row) => {
    const otherStart = Number(row.bookingDates?.start);
    const otherEnd = Number(row.bookingDates?.end);
    return otherStart && otherEnd && start < otherEnd && end > otherStart;
  });
  if (conflict) {
    const span = bookingSpan(conflict);
    const when = span
      ? `${span.start.monthShort} ${span.days[0]}–${span.days[span.days.length - 1]}`
      : 'those dates';
    return {
      kind: 'conflict',
      text: `You can't accept — it overlaps ${firstName(conflict)}'s ${when} trip. Decline, or message ${firstName(booking)} about other dates.`,
    };
  }
  const turnover = rows.find((row) => {
    const otherEnd = Number(row.bookingDates?.end);
    if (!otherEnd || otherEnd > start) return false;
    const back = formatZoneWhen(otherEnd, tz);
    const go = formatZoneWhen(start, tz);
    return back.monthShort === go.monthShort && back.day === go.day;
  });
  if (turnover) {
    const back = formatZoneWhen(Number(turnover.bookingDates.end), tz);
    const hours = Math.max(0, Math.round((start - Number(turnover.bookingDates.end)) / 3600000));
    return { kind: 'turnover', text: `${firstName(turnover)} returns at ${back.time} that day · ${hours} h before` };
  }
  return { kind: 'free', text: 'Your calendar is free' };
}

export function extensionCalendarLine(booking, others) {
  const next = Number(booking?.extension?.newEndMs);
  if (!next) return '';
  const prev = Number(booking?.extension?.previousEndMs) || Number(booking?.bookingDates?.end);
  const when = formatZoneWhen(next, booking?.bookingDates?.timeZone);
  const fit = calendarFit({
    ...booking,
    bookingDates: { ...(booking.bookingDates || {}), start: prev, end: next },
  }, others);
  if (fit.kind !== 'free') return fit.text;
  return `${when.monthShort} ${when.day} is free`;
}

export function hostQuote(booking, others) {
  const guestId = String(booking?.guestUserId || '');
  if (!guestId) return '';
  const row = (Array.isArray(others) ? others : []).find((item) => (
    item.guestUserId === guestId
    && item.id !== booking.id
    && String(item.hostReview?.text || '').trim()
  ));
  return row ? String(row.hostReview.text).trim() : '';
}

export function guestStats(booking, others) {
  // The server counts these for the host, so the request page and the trip page always agree.
  const served = booking?.guestStats;
  if (served && typeof served === 'object') {
    return { rating: served.rating ? String(served.rating) : null, trips: Number(served.trips) > 0 ? Number(served.trips) : null };
  }
  const guestId = String(booking?.guestUserId || '');
  if (!guestId) return { rating: null, trips: null };
  const guestRows = (Array.isArray(others) ? others : []).filter((item) => (
    String(item.guestUserId || '') === guestId && item.id !== booking?.id
  ));
  const completed = guestRows.filter((item) => String(item.status || '') === 'completed');
  const rated = guestRows.filter((item) => {
    const score = Number(item.hostReview?.rating ?? item.hostReviewOfGuestRating);
    return Number.isFinite(score) && score > 0;
  });
  const average = rated.length
    ? rated.reduce(
      (sum, item) => sum + Number(item.hostReview?.rating ?? item.hostReviewOfGuestRating),
      0,
    ) / rated.length
    : null;
  return {
    rating: average != null ? average.toFixed(1) : null,
    trips: completed.length > 0 ? completed.length : null,
  };
}

export function verifiedChips(booking) {
  const chips = [];
  if (booking?.guestLicenseVerified) chips.push('Licence verified');
  if (booking?.guestPhoneVerified) chips.push('Phone');
  if (booking?.guestEmailVerified) chips.push('Email');
  return chips;
}

function extraHostNote(extra) {
  const key = String(extra?.key || extra?.id || extra?.label || extra?.name || '').toLowerCase();
  if (key.includes('fuel')) return 'She can return it at any fuel level. You refuel after.';
  if (key.includes('clean')) return 'She can return it without cleaning. You clean it after.';
  if (key.includes('km') || key.includes('mile') || key.includes('unlimited')) {
    return 'No daily kilometre limit, no extra-km charges.';
  }
  if (key.includes('deliver')) return 'You drop it off and pick it up.';
  return 'Paid to you in full.';
}

export function extraRows(booking) {
  return (Array.isArray(booking?.extras) ? booking.extras : []).map((extra) => ({
    label: extra.label || extra.name || 'Extra',
    note: extraHostNote(extra),
    amount: Number(extra.amount) > 0 ? `$${Number(extra.amount).toFixed(2)}` : '',
  })).filter((row) => row.label);
}

function clockLabel(value) {
  const [hourRaw, minuteRaw] = String(value || '').split(':');
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw || 0);
  if (!Number.isFinite(hour)) return '';
  const hour12 = hour % 12 || 12;
  const suffix = hour < 12 ? 'AM' : 'PM';
  return minute ? `${hour12}:${String(minute).padStart(2, '0')} ${suffix}` : `${hour12} ${suffix}`;
}

export function pickupHoursLine(listing) {
  const notice = Number(listing?.noticeMinutes);
  const noticeBit = notice > 0 ? `book up to ${notice} minutes before` : 'book up to the start time';
  const hours = listing?.hours;
  const from = clockLabel(hours?.pickup?.from || hours?.from);
  const until = clockLabel(hours?.pickup?.until || hours?.until);
  const always = !hours || hours.mode === '24h' || hours.mode === 'always' || !from || !until;
  if (always) return `Open 24 hours · ${noticeBit}`;
  const noticeShort = notice > 0 ? `${notice} min notice` : '';
  return [`${from} – ${until}`, noticeShort].filter(Boolean).join(' · ');
}

export function extraChips(listing) {
  const extras = listing?.extras && typeof listing.extras === 'object' ? listing.extras : {};
  const named = [
    ['fuel', 'Prepaid fuel'],
    ['cleaning', 'Prepaid cleaning'],
    ['unlimitedKm', 'Unlimited kilometres'],
  ];
  const chips = named.flatMap(([key, label]) => {
    const item = extras[key];
    const price = Number(item?.price);
    if (!item || item.enabled === false || !(price > 0)) return [];
    return [{ label, price }];
  });
  const delivery = Number(listing?.deliveryPrice);
  if (delivery > 0) chips.push({ label: 'Delivery', price: delivery });
  return chips;
}

export { listingPriceSummary as priceSummary } from './listingStatus';
