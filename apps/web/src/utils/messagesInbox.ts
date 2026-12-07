import type { Conversation } from '../api/messaging';

export type InboxSection = {
  title: string;
  kind: 'needs-reply' | 'upcoming' | 'month';
  data: Conversation[];
};

const UPCOMING = new Set([
  'confirmed',
  'checkin_pending',
  'active',
  'extended',
  'extension_pending',
  'extension_declined',
  'checkout_pending',
]);

function monthSectionLabel(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: 'long' }).toUpperCase();
}

/** Match `screens/MessagesScreen.js` `groupConversations`. */
export function groupConversations(rows: Conversation[]): InboxSection[] {
  const needsReply: Conversation[] = [];
  const upcoming: Conversation[] = [];
  const buckets = new Map<string, Conversation[]>();

  for (const c of rows) {
    const status = c.bookingSnapshot?.status;
    if (c.role === 'host' && status === 'pending_host') {
      needsReply.push(c);
      continue;
    }
    if (status && UPCOMING.has(status)) {
      upcoming.push(c);
      continue;
    }
    const ts = c.lastMessage?.createdAt || c.updatedAt;
    const key = monthSectionLabel(ts);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(c);
  }

  const sections: InboxSection[] = [];
  if (needsReply.length) {
    sections.push({ title: 'NEEDS A REPLY', data: needsReply, kind: 'needs-reply' });
  }
  if (upcoming.length) {
    sections.push({ title: 'UPCOMING AND NOW', data: upcoming, kind: 'upcoming' });
  }
  for (const [title, data] of buckets) {
    sections.push({ title, data, kind: 'month' });
  }
  return sections;
}

export function formatInboxTime(ts: number | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return 'Yesterday';
  }
  const weekAgo = now.getTime() - 6 * 24 * 60 * 60 * 1000;
  if (d.getTime() >= weekAgo) {
    return d.toLocaleDateString(undefined, { weekday: 'short' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatReplyBy(ms: number | null | undefined): string {
  if (!ms) return '';
  const t = new Date(ms).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `reply by ${t}`;
}

export function replyUrgent(ms: number | null | undefined, now = Date.now()): boolean {
  if (!ms) return false;
  return ms - now < 60 * 60 * 1000;
}

/** Unread badge label — one cap everywhere (header, tab bar, inbox rows). */
export function formatUnreadBadge(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

export function canBlockCounterpart(status: string | null | undefined): boolean {
  return ['completed', 'cancelled', 'declined', 'no_show'].includes(String(status || ''));
}

export function showQuickReplies(status: string | null | undefined): boolean {
  return [
    'pending_host',
    'confirmed',
    'checkin_pending',
    'active',
    'checkout_pending',
    'extended',
    'extension_pending',
    'extension_declined',
  ].includes(String(status || ''));
}

/** Match `screens/ChatThreadScreen.js` `quickReplies` exactly. */
export function guestQuickReplies(status: string): string[] {
  if (status === 'pending_host') {
    return ['Looking forward to the trip!', 'Is pickup flexible?'];
  }
  return ['On my way!', 'Thanks!'];
}

/** Match `screens/ChatThreadScreen.js` `quickReplies` exactly. */
export function hostQuickReplies(status: string): string[] {
  if (status === 'pending_host') {
    return ['Thanks for your interest!', 'Happy to host you.'];
  }
  return ['See you at pickup!', 'Let me know if you need anything.'];
}

/** Resize image to max 2048 long edge, JPEG 0.85 — SPEC §3. */
export async function resizeChatPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file);
  const max = 2048;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode photo'))),
      'image/jpeg',
      0.85,
    );
  });
}
