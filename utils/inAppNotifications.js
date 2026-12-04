/** Map in-app / push `type` to an Ionicons name for inbox rows. */
export function notificationTypeIcon(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('message')) return 'chatbubble-outline';
  if (t.includes('payout') || t.includes('paid')) return 'business-outline';
  if (t.includes('credit')) return 'gift-outline';
  if (t.includes('review')) return 'star-outline';
  if (t.includes('reply') || t.includes('request') || t.includes('hosting')) return 'key-outline';
  if (t.includes('return') || t.includes('reminder') || t.includes('soon') || t.includes('overdue')) {
    return 'time-outline';
  }
  if (t.includes('extension')) return 'calendar-outline';
  if (t.includes('cancel') || t.includes('declin')) return 'close-circle-outline';
  if (t.includes('confirm') || t.includes('approv') || t.includes('check')) return 'checkmark-circle-outline';
  if (t.includes('listing')) return 'car-outline';
  if (t.includes('payment') || t.includes('card')) return 'card-outline';
  return 'notifications-outline';
}

const HOST_TYPES = new Set([
  'booking_request',
  'request_reply_reminder',
  'requestreplyreminder',
  'extension',
  'inspection_ready',
  'listing_unsnoozed',
  'payout_sent',
  'payoutsent',
  'payout_failed',
  'payoutfailed',
  'payout_requirement',
  'payout_setup',
  'guest_no_show',
]);

/** Build push routing payload from an inbox row. */
export function inAppRowToPushData(row) {
  if (!row || typeof row !== 'object') return null;
  const type = row.type || row.data?.type;
  if (!type) return null;
  const bookingId = row.bookingId || row.data?.bookingId || undefined;
  const listingId = row.listingId || row.data?.listingId || undefined;
  const role =
    row.role ||
    row.data?.role ||
    (HOST_TYPES.has(String(type).toLowerCase()) ? 'host' : undefined);
  const amount = row.amount ?? row.data?.amount;
  return {
    type,
    ...(bookingId ? { bookingId: String(bookingId) } : {}),
    ...(listingId ? { listingId: String(listingId) } : {}),
    ...(role ? { role } : {}),
    ...(amount != null ? { amount } : {}),
  };
}

function startOfLocalDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** Group label: Today vs Earlier (matches 01c). */
export function notificationSectionKey(createdAtMs) {
  const ts = Number(createdAtMs);
  if (!Number.isFinite(ts)) return 'earlier';
  return startOfLocalDay(ts) >= startOfLocalDay(Date.now()) ? 'today' : 'earlier';
}

/** Time column for inbox rows. */
export function formatNotificationTime(createdAtMs) {
  const ts = Number(createdAtMs);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const now = new Date();
  const todayStart = startOfLocalDay(now);
  const yesterdayStart = todayStart - 86400000;
  const dayStart = startOfLocalDay(d);
  if (dayStart >= todayStart) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  if (dayStart >= yesterdayStart) return 'Yesterday';
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function countUnreadNotifications(rows) {
  if (!Array.isArray(rows)) return 0;
  return rows.filter((r) => !r?.readAt).length;
}