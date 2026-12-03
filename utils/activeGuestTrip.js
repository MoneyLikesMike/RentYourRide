const LIVE_STATUSES = new Set([
  'confirmed',
  'checkin_pending',
  'active',
  'extended',
  'extension_declined',
  'checkout_pending',
]);

export function pickLiveGuestTrip(bookings) {
  const rows = Array.isArray(bookings) ? bookings : [];
  const live = rows.filter((b) => LIVE_STATUSES.has(String(b.status || '')));
  if (!live.length) return null;
  const rank = (s) => (s === 'active' || s === 'extended' ? 0 : 1);
  live.sort((a, b) => rank(a.status) - rank(b.status));
  return live[0];
}

export function tripCardTitle(booking) {
  const snap = booking?.listingSnapshot || {};
  return snap.title || booking?.listingTitle || 'Your trip';
}