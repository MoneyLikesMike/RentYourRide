import { formatZoneWhen } from './guestPickupTimes';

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
  const start = formatZoneWhen(startMs, tz);
  const end = formatZoneWhen(endMs, tz);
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
  if (conflict) return { kind: 'conflict', text: `Conflicts with ${firstName(conflict)}'s trip` };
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
  const guestId = String(booking?.guestUserId || '');
  const rows = (Array.isArray(others) ? others : []).filter((item) => (
    item.guestUserId === guestId && Number(item.hostReview?.rating) > 0
  ));
  if (!rows.length) return { rating: null, trips: null };
  const average = rows.reduce((sum, item) => sum + Number(item.hostReview.rating), 0) / rows.length;
  return { rating: average.toFixed(1), trips: rows.length };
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

export function priceSummary(listing) {
  const prices = listing?.dailyPrices && typeof listing.dailyPrices === 'object'
    ? Object.values(listing.dailyPrices).map(Number).filter((value) => value > 0)
    : [];
  const smart = listing?.smartPricing?.enabled !== false && listing?.smartPricing;
  if (smart && prices.length) {
    const min = Math.round(Math.min(...prices));
    const max = Math.round(Math.max(...prices));
    return min === max ? `Smart pricing · $${min} a day` : `Smart pricing · $${min}–$${max} a day`;
  }
  const bounds = listing?.smartPricing;
  if (smart && Number(bounds?.minDaily) > 0 && Number(bounds?.maxDaily) > 0) {
    return `Smart pricing · $${Math.round(bounds.minDaily)}–$${Math.round(bounds.maxDaily)} a day`;
  }
  const daily = Number(listing?.pricePerDay);
  return daily > 0 ? `$${Math.round(daily)} a day` : 'Set a price';
}
