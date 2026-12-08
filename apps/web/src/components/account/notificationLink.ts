import type { InAppNotification } from '../../api/users';
import { tripLinkFor, type NotificationData } from '../../utils/tripLinks';

export function notificationHref(row: InAppNotification): string | null {
  const data = (row.routeData && typeof row.routeData === 'object' ? row.routeData : {}) as NotificationData;
  return tripLinkFor({
    type: typeof data.type === 'string' && data.type ? data.type : row.type,
    bookingId: data.bookingId ?? row.bookingId,
    listingId: data.listingId ?? row.listingId,
    role: data.role,
  });
}

export function isToday(ms: number): boolean {
  const d = new Date(ms);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

export function notificationWhen(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  if (isToday(ms)) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  if (ms >= startToday.getTime() - 86_400_000) return 'Yesterday';
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}
