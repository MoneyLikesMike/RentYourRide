import { formatZoneWhen } from './guestPickupTimes';

/** Inbox preview and the thread use this so a system row is the line for that person. */
export function systemLine(item, booking, conversation, userId) {
  const text = String(item?.text || '');
  const asked = item?.metadata?.event === 'extension_requested' || /Host approval is required/i.test(text);
  if (!asked) return text;
  const isGuest = conversation?.role === 'guest' || conversation?.guestUserId === userId;
  const end = Number(item?.metadata?.newEndMs || booking?.extension?.newEndMs);
  const when = Number.isFinite(end) && end > 0
    ? formatZoneWhen(end, booking?.bookingDates?.timeZone)
    : null;
  const date = when ? `${when.monthShort} ${when.day}` : 'the new return';
  const name = String(conversation?.counterpart?.fullName || '').trim().split(' ')[0];
  if (isGuest) return `You asked to extend to ${date} · waiting for ${name || 'your host'}`;
  return `${name || 'Your guest'} asked to extend to ${date}`;
}
