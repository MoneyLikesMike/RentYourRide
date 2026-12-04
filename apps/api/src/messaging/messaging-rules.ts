/** Pure helpers for inbox sections, archive, off-platform tips, and auto-message timing. */

export const ARCHIVE_AFTER_MS = 90 * 24 * 60 * 60 * 1000;

export const OFF_PLATFORM_RE =
  /\b(e[-\s]?transfer|interac|cash|paypal|venmo|wire(?:\s+transfer)?)\b/i;

export type InboxFilter = 'all' | 'unread' | 'hosting' | 'my_trips';

export type BookingLite = {
  status: string;
  guestUserId: string;
  hostUserId: string;
  replyDeadline?: Date | string | number | null;
  bookingDates?: { start?: number; end?: number } | Record<string, unknown> | null;
  listingSnapshot?: Record<string, unknown> | null;
  lifecycle?: Record<string, unknown> | null;
};

export type ConvLite = {
  id: string;
  guestUserId: string;
  hostUserId: string;
  guestArchivedAt?: Date | string | null;
  hostArchivedAt?: Date | string | null;
  lastMessageAt?: Date | string | null;
  booking?: BookingLite | null;
};

export function isOffPlatformText(text: string): boolean {
  return OFF_PLATFORM_RE.test(String(text || ''));
}

export function tripEndMs(booking: BookingLite | null | undefined): number {
  if (!booking) return 0;
  const life = (booking.lifecycle || {}) as Record<string, unknown>;
  const hostReturn = Number(life.hostCheckoutTripEndedAt);
  if (Number.isFinite(hostReturn) && hostReturn > 0) return hostReturn;
  const guestOut = Number(life.guestCheckedOutAt);
  if (Number.isFinite(guestOut) && guestOut > 0) return guestOut;
  const end = Number((booking.bookingDates as { end?: number } | null)?.end);
  return Number.isFinite(end) && end > 0 ? end : 0;
}

/** Auto-archived when trip ended > 90 days ago (and status is terminal). */
export function isAutoArchived(booking: BookingLite | null | undefined, nowMs = Date.now()): boolean {
  if (!booking) return false;
  const terminal = ['completed', 'cancelled', 'declined', 'no_show'];
  if (!terminal.includes(booking.status)) return false;
  const end = tripEndMs(booking);
  if (!end) return false;
  return nowMs - end >= ARCHIVE_AFTER_MS;
}

export function isArchivedForUser(
  conv: ConvLite,
  userId: string,
  nowMs = Date.now(),
): boolean {
  const isGuest = conv.guestUserId === userId;
  const manual = isGuest ? conv.guestArchivedAt : conv.hostArchivedAt;
  if (manual) return true;
  return isAutoArchived(conv.booking, nowMs);
}

export function statusPill(
  booking: BookingLite | null | undefined,
  viewerUserId: string,
): 'Request' | 'Your trip' | 'Booked' | 'Done' | 'Cancelled' | 'Expired' {
  const status = String(booking?.status || '');
  const reason = String((booking?.lifecycle as { cancelReason?: string } | null)?.cancelReason || '');
  if (status === 'pending_host' || status === 'awaiting_verification') return 'Request';
  if (status === 'cancelled' && reason === 'reply_timeout') return 'Expired';
  if (status === 'cancelled' || status === 'declined' || status === 'no_show') return 'Cancelled';
  if (status === 'completed') return 'Done';
  if (
    status === 'active' ||
    status === 'checkin_pending' ||
    status === 'checkout_pending' ||
    status === 'extended' ||
    status === 'extension_pending' ||
    status === 'extension_declined'
  ) {
    return booking?.guestUserId === viewerUserId ? 'Your trip' : 'Booked';
  }
  if (status === 'confirmed') {
    return booking?.guestUserId === viewerUserId ? 'Your trip' : 'Booked';
  }
  return 'Booked';
}

export function needsReplySection(
  booking: BookingLite | null | undefined,
  viewerUserId: string,
): boolean {
  return (
    !!booking &&
    booking.hostUserId === viewerUserId &&
    booking.status === 'pending_host'
  );
}

export function upcomingSection(booking: BookingLite | null | undefined): boolean {
  if (!booking) return false;
  return [
    'confirmed',
    'checkin_pending',
    'active',
    'extended',
    'extension_pending',
    'extension_declined',
    'checkout_pending',
  ].includes(booking.status);
}

export function matchesInboxFilter(
  conv: ConvLite,
  viewerUserId: string,
  filter: InboxFilter,
  unreadCount: number,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'unread') return unreadCount > 0;
  if (filter === 'hosting') return conv.hostUserId === viewerUserId;
  if (filter === 'my_trips') return conv.guestUserId === viewerUserId;
  return true;
}

export function carLabel(booking: BookingLite | null | undefined): string {
  const snap = (booking?.listingSnapshot || {}) as {
    make?: string;
    model?: string;
    year?: number | string;
    title?: string;
  };
  const title = String(snap.title || '').trim();
  if (title) return title;
  const ymm = [snap.year, snap.make, snap.model]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join(' ');
  if (!ymm) return 'Ride';
  if (/[()]/.test(ymm)) return ymm;
  const m = ymm.match(/^(\d{4})\s+(\S+)\s+(.+)$/);
  if (m) {
    const bits = m[3].trim().split(/\s+/).filter(Boolean);
    return bits[bits.length - 1] || m[3].trim();
  }
  const modelOnly = [snap.make, snap.model].filter(Boolean).join(' ').trim();
  if (modelOnly) return modelOnly.split(/\s+/).slice(-1)[0] || modelOnly;
  return ymm;
}

export function dateRangeLabel(booking: BookingLite | null | undefined): string {
  const dates = booking?.bookingDates as { start?: number; end?: number } | null;
  const start = Number(dates?.start);
  const end = Number(dates?.end);
  if (!start || !end) return '';
  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${fmt(start)} – ${fmt(end)}`;
}

export type AutoMessageKind = 'booked' | 'day_before' | 'before_return' | 'after_checkout';

export const DEFAULT_AUTO_MESSAGES: Record<
  AutoMessageKind,
  { enabled: boolean; text: string }
> = {
  booked: {
    enabled: true,
    text: "Hi {guest}! Thanks for booking my {car}. I'll send pickup details the day before.",
  },
  day_before: {
    enabled: true,
    text: 'Pickup is at {pickup_time} at {address}. {check_in_instructions}',
  },
  before_return: {
    enabled: true,
    text: 'Quick reminder: return by {return_time}. Please top up the fuel and take your check-out photos.',
  },
  after_checkout: {
    enabled: false,
    text: 'Thanks for taking care of the {car}, {guest}! A review would mean a lot.',
  },
};

export function fillAutoPlaceholders(
  template: string,
  vars: Record<string, string>,
): string {
  return String(template || '').replace(/\{([a-z_]+)\}/gi, (_, key: string) => {
    const v = vars[key];
    return v != null && v !== '' ? v : '';
  }).replace(/\s{2,}/g, ' ').trim();
}

/** Format a trip instant in the listing timezone for auto-message placeholders. */
export function formatTripClockInZone(ms: number, timeZone?: string): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const tz = timeZone || 'America/Winnipeg';
  try {
    return new Date(ms).toLocaleTimeString('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
}

/** True when a booking should be considered by the auto-message scheduler window. */
export function bookingInAutoMessageWindow(opts: {
  nowMs: number;
  startMs: number;
  endMs: number;
  checkoutMs?: number | null;
  windowMs?: number;
}): boolean {
  const windowMs = opts.windowMs ?? 2 * 24 * 60 * 60 * 1000;
  const { nowMs, startMs, endMs } = opts;
  if (Number.isFinite(startMs) && startMs >= nowMs && startMs <= nowMs + windowMs) return true;
  if (Number.isFinite(endMs) && endMs >= nowMs - windowMs && endMs <= nowMs + windowMs) return true;
  const checkout = Number(opts.checkoutMs);
  if (Number.isFinite(checkout) && checkout >= nowMs - windowMs && checkout <= nowMs) return true;
  return false;
}

/** Local 6 PM the calendar day before pickup (listing timezone). */
export function dayBeforePickupSendMs(pickupMs: number, timeZone?: string): number {
  if (!Number.isFinite(pickupMs) || pickupMs <= 0) return 0;
  try {
    const tz = timeZone || 'America/Winnipeg';
    const d = new Date(pickupMs);
    // Previous calendar day at 18:00 in tz
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    const y = Number(parts.year);
    const m = Number(parts.month);
    const day = Number(parts.day);
    // Build a date one day earlier at 18:00 local by iterating
    const probe = new Date(Date.UTC(y, m - 1, day - 1, 18, 0, 0));
    // Adjust with timezone offset approximation via formatter
    const localAsUtc = new Date(
      new Date(probe.toLocaleString('en-US', { timeZone: tz })).getTime(),
    );
    // Simpler: use pickup minus 1 day, set hours via UTC of formatted date
    const dayBefore = pickupMs - 24 * 60 * 60 * 1000;
    const asLocal = new Date(dayBefore);
    // Set to 18:00 in that timezone by constructing ISO with offset unknown — use noon UTC then shift
    const ymd = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(asLocal);
    // Parse YMD and find UTC instant for 18:00 in tz via binary search
    const [yy, mm, dd] = ymd.split('-').map(Number);
    let lo = Date.UTC(yy, mm - 1, dd - 1, 0, 0, 0);
    let hi = Date.UTC(yy, mm - 1, dd + 1, 0, 0, 0);
    for (let i = 0; i < 40; i++) {
      const mid = Math.floor((lo + hi) / 2);
      const h = Number(
        new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          hour: 'numeric',
          hour12: false,
          day: 'numeric',
        })
          .formatToParts(new Date(mid))
          .find((p) => p.type === 'hour')?.value || 0,
      );
      const dayNum = Number(
        new Intl.DateTimeFormat('en-US', { timeZone: tz, day: 'numeric' }).format(new Date(mid)),
      );
      if (dayNum < dd - 0 && false) {
        /* keep loop simple */
      }
      if (h < 18) lo = mid;
      else hi = mid;
    }
    void localAsUtc;
    return hi;
  } catch {
    return pickupMs - 24 * 60 * 60 * 1000;
  }
}

export function beforeReturnSendMs(returnMs: number): number {
  return Number.isFinite(returnMs) && returnMs > 0 ? returnMs - 2 * 60 * 60 * 1000 : 0;
}

export function afterCheckoutSendMs(checkoutMs: number): number {
  return Number.isFinite(checkoutMs) && checkoutMs > 0 ? checkoutMs + 60 * 60 * 1000 : 0;
}

/**
 * Auto messages must not fire after their moment has passed:
 * - day_before: [send time, pickup)
 * - before_return: [send time, return)
 * - after_checkout: [send time, checkout + 24h]
 */
export function autoMessageStillInWindow(
  kind: AutoMessageKind,
  opts: { nowMs: number; dueMs: number; endMs: number },
): boolean {
  const { nowMs, dueMs, endMs } = opts;
  if (!Number.isFinite(dueMs) || dueMs <= 0) return false;
  if (nowMs < dueMs) return false;
  if (kind === 'day_before' || kind === 'before_return') {
    return Number.isFinite(endMs) && endMs > 0 && nowMs < endMs;
  }
  if (kind === 'after_checkout') {
    // endMs here is the checkout instant; window is 24h after checkout.
    return Number.isFinite(endMs) && endMs > 0 && nowMs <= endMs + 24 * 60 * 60 * 1000;
  }
  return true;
}

const TRIP_ENDED_FOR_BLOCK = new Set(['completed', 'cancelled', 'declined', 'no_show']);

const QUICK_REPLY_STATUSES = new Set([
  'pending_host',
  'confirmed',
  'checkin_pending',
  'active',
  'checkout_pending',
  'extended',
  'extension_pending',
  'extension_declined',
]);

export function canBlockCounterpart(booking: BookingLite | null | undefined): boolean {
  if (!booking) return false;
  return TRIP_ENDED_FOR_BLOCK.has(booking.status);
}

/** Quick replies only while the trip is upcoming or active — not after it ends. */
export function showQuickReplies(status: string | null | undefined): boolean {
  return !!status && QUICK_REPLY_STATUSES.has(status);
}

/** Snippet around the first case-insensitive match for search results. */
export function buildSearchHighlight(text: string, query: string, maxLen = 160): string {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  const q = String(query || '').trim();
  if (!raw) return '';
  if (!q) return raw.length <= maxLen ? raw : `${raw.slice(0, maxLen - 1)}…`;
  const lower = raw.toLowerCase();
  const needle = q.toLowerCase();
  const idx = lower.indexOf(needle);
  if (idx < 0) {
    return raw.length <= maxLen ? raw : `${raw.slice(0, maxLen - 1)}…`;
  }
  const pad = Math.floor((maxLen - needle.length) / 2);
  const start = Math.max(0, idx - pad);
  const end = Math.min(raw.length, idx + needle.length + pad);
  let snippet = raw.slice(start, end);
  if (start > 0) snippet = `…${snippet}`;
  if (end < raw.length) snippet = `${snippet}…`;
  return snippet;
}

export type InboxSortItem = {
  replyDeadlineMs: number | null;
  lastActivityMs: number;
  bookingStatus: string | null;
  viewerIsHost: boolean;
};

export function inboxSortKey(item: InboxSortItem): [number, number, number] {
  const needsReply =
    item.viewerIsHost && item.bookingStatus === 'pending_host' ? 0 : 1;
  const deadline =
    needsReply === 0 && item.replyDeadlineMs != null
      ? item.replyDeadlineMs
      : Number.MAX_SAFE_INTEGER;
  return [needsReply, deadline, -item.lastActivityMs];
}
