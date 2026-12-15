/** Late notices use the orange tile (design/redesign/09-return-states); everything else is mint. */
export function notificationTone(type) {
  const t = String(type || '').toLowerCase();
  return t.includes('overdue') || t.includes('late') ? 'late' : 'mint';
}

/** Map in-app / push `type` to an Ionicons name for inbox rows (01c categories). */
export function notificationTypeIcon(type) {
  const t = String(type || '').toLowerCase();
  // Message
  if (t.includes('message')) return 'chatbubble-outline';
  // Payout
  if (t.includes('payout') || t.includes('paid')) return 'wallet-outline';
  // Credit
  if (t.includes('credit')) return 'gift-outline';
  // Review
  if (t.includes('review')) return 'star-outline';
  // Late notice (orange tile) and Terms update, before the generic reminder match
  if (t.includes('overdue') || t.includes('late')) return 'warning-outline';
  if (t.includes('terms')) return 'document-text-outline';
  // Reminder
  if (
    t.includes('reminder') ||
    t.includes('soon') ||
    t.includes('overdue') ||
    t.includes('return')
  ) {
    return 'time-outline';
  }
  // Account
  if (
    t.includes('license') ||
    t.includes('licence') ||
    t.includes('password') ||
    t.includes('email') ||
    t.includes('phone') ||
    t.includes('payment_method') ||
    t.includes('card') ||
    t.includes('account')
  ) {
    return 'person-outline';
  }
  // Booking / trip (default for cancel, approve, check-in, extension, listing)
  if (
    t.includes('booking') ||
    t.includes('trip') ||
    t.includes('cancel') ||
    t.includes('declin') ||
    t.includes('approv') ||
    t.includes('confirm') ||
    t.includes('check') ||
    t.includes('extension') ||
    t.includes('listing') ||
    t.includes('request') ||
    t.includes('hosting') ||
    t.includes('no_show') ||
    t.includes('inspection')
  ) {
    return 'car-outline';
  }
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
  'payout_arrived',
  'payoutarrived',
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

/** Time column for inbox rows — "Dec 3" for older days. */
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
