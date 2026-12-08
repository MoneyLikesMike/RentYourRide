import { useEffect, useState } from 'react';
import type { ChatMessage, Conversation, InboxFilter, StatusPill } from '../../api/messaging';
import { systemLine } from '../../utils/chatSystemLine';
import { clockOf, tripWallDate, tripWallMoment } from '../../utils/tripLocalDate';

export const INBOX_POLL_MS = 20_000;
export const THREAD_POLL_MS = 6_000;
export const SEARCH_DEBOUNCE_MS = 300;

export const REPORT_REASONS = [
  'Rude or unsafe messages',
  'Asked to pay outside Rent Your Ride',
  'Spam or scam',
  'Something else',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function parseInboxFilter(raw: string | null): InboxFilter {
  if (raw === 'unread' || raw === 'hosting' || raw === 'my_trips') return raw;
  return 'all';
}

export function inboxQuery(opts: { filter: InboxFilter; archived: boolean }): string {
  const qs = new URLSearchParams();
  if (opts.filter !== 'all') qs.set('filter', opts.filter);
  if (opts.archived) qs.set('archived', '1');
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatBubbleTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export type ThreadItem<T extends ChatMessage = ChatMessage> =
  | { kind: 'day'; id: string; label: string }
  | { kind: 'message'; message: T };

export function withDaySeparators<T extends ChatMessage>(messages: T[]): ThreadItem<T>[] {
  if (!messages.length) return [];
  const out: ThreadItem<T>[] = [];
  let lastDay = '';
  for (const msg of messages) {
    const label = dayLabel(msg.createdAt);
    if (label !== lastDay) {
      out.push({ kind: 'day', id: `sep-${msg.id}`, label });
      lastDay = label;
    }
    out.push({ kind: 'message', message: msg });
  }
  return out;
}

export function previewLine(
  c: Conversation,
  currentUserId: string | undefined,
): string {
  const last = c.lastMessage;
  if (!last) return 'Start the conversation';
  if (last.type === 'system') {
    return systemLine(
      last,
      c.bookingSnapshot
        ? {
            bookingDates: c.bookingSnapshot.bookingDates || undefined,
          }
        : null,
      {
        role: c.role,
        guestUserId: c.bookingSnapshot?.guestUserId,
        counterpart: c.counterpart,
      },
      currentUserId,
    );
  }
  if (last.type === 'image') {
    return last.senderUserId === currentUserId ? 'You: Photo' : 'Photo';
  }
  if (last.type === 'location') {
    return last.senderUserId === currentUserId ? 'You: Location' : 'Location';
  }
  const text = last.text || '';
  return last.senderUserId === currentUserId ? `You: ${text}` : text;
}

export function pillTone(pill: StatusPill | string | null | undefined): string {
  if (pill === 'Request') return 'request';
  if (pill === 'Cancelled' || pill === 'Expired') return 'cancelled';
  if (pill === 'Done') return 'done';
  if (pill === 'Your trip') return 'yours';
  return 'booked';
}

/**
 * Trip-card status line under the pill. W3-style copy, never a raw status string.
 * Uses booking dates from the conversation snapshot.
 */
export function tripCardStatusLine(c: Conversation | null | undefined): string {
  const snap = c?.bookingSnapshot;
  if (!snap) return '';
  const status = String(snap.status || '');
  const dates = snap.bookingDates || undefined;
  const role = c?.role;

  if (status === 'pending_host' || status === 'awaiting_verification') {
    return role === 'host' ? 'Needs your reply' : 'Waiting for a reply';
  }
  if (status === 'confirmed' || status === 'checkin_pending') {
    const m = tripWallMoment(dates, 'start', null);
    const clock = clockOf(dates, null, 'start') || m?.time || '';
    if (m && clock) return `Pickup ${m.weekday} ${clock}`;
    if (clock) return `Pickup ${clock}`;
    return 'Pickup soon';
  }
  if (
    status === 'active' ||
    status === 'extended' ||
    status === 'extension_declined'
  ) {
    const m = tripWallMoment(dates, 'end', null);
    const clock = clockOf(dates, null, 'end') || m?.time || '';
    if (m && clock) return `Return by ${m.weekday} ${clock}`;
    if (clock) return `Return by ${clock}`;
    return 'Return soon';
  }
  if (status === 'extension_pending') return 'Extension requested';
  if (status === 'checkout_pending') {
    return role === 'host' ? 'Returned · inspect the car' : 'Returned · host is inspecting';
  }
  if (status === 'completed') {
    const wall = tripWallDate(dates, 'end', null) || tripWallDate(dates, 'start', null);
    if (wall) {
      const label = new Date(Date.UTC(wall.y, wall.m - 1, wall.d)).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      return `Ended ${label}`;
    }
    return 'Ended';
  }
  if (status === 'declined') return 'Declined';
  if (status === 'no_show') return 'No-show';
  if (status === 'cancelled') {
    if (c?.statusPill === 'Expired') return 'Expired';
    return 'Cancelled';
  }
  return '';
}

export function firstName(full: string | null | undefined): string {
  return String(full || '')
    .trim()
    .split(/\s+/)[0] || 'them';
}

export function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

/** Static Maps thumbnail when the browser key allows it; null otherwise. */
export function staticMapUrl(lat: number, lng: number, width = 600, height = 220): string | null {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return null;
  const qs = new URLSearchParams({
    center: `${lat},${lng}`,
    zoom: '15',
    size: `${width}x${height}`,
    scale: '2',
    maptype: 'roadmap',
    markers: `color:0x3AAFA9|${lat},${lng}`,
    key,
  });
  return `https://maps.googleapis.com/maps/api/staticmap?${qs.toString()}`;
}

export function messageImageUrl(msg: ChatMessage): string | null {
  if (msg.type !== 'image') return null;
  const meta = msg.metadata;
  if (!meta) return null;
  for (const key of ['imageUrl', 'url', 'uri', 'photoUrl']) {
    const v = meta[key];
    if (typeof v === 'string' && v) return v;
  }
  return null;
}

export function locationMeta(msg: ChatMessage): {
  lat: number;
  lng: number;
  label: string;
  address: string;
} | null {
  if (msg.type !== 'location') return null;
  const meta = msg.metadata || {};
  const lat = Number(meta.lat ?? meta.latitude);
  const lng = Number(meta.lng ?? meta.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    label: String(meta.label || 'Pickup spot'),
    address: String(meta.address || msg.text || ''),
  };
}

/** Build report body: Reason + optional note (API min 10 chars). */
export function formatReportMessage(reason: string, note: string): string {
  const n = note.trim();
  if (!n) return reason;
  return `${reason}\n\n${n}`;
}
