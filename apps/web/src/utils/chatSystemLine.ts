/** Inbox preview and the thread use this so a system row is the line for that person. */
export function systemLine(
  item: { text?: string; metadata?: Record<string, unknown> | null } | null | undefined,
  booking: { extension?: { newEndMs?: number }; bookingDates?: { timeZone?: string } } | null | undefined,
  conversation: {
    role?: string;
    guestUserId?: string;
    counterpart?: { fullName?: string };
  } | null | undefined,
  userId: string | undefined,
): string {
  const text = String(item?.text || '');
  const asked =
    item?.metadata?.event === 'extension_requested' || /Host approval is required/i.test(text);
  if (!asked) return text;
  const isGuest =
    conversation?.role === 'guest' || conversation?.guestUserId === userId;
  const end = Number(item?.metadata?.newEndMs || booking?.extension?.newEndMs);
  let date = 'the new return';
  if (Number.isFinite(end) && end > 0) {
    date = new Date(end).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: booking?.bookingDates?.timeZone || undefined,
    });
  }
  const name = String(conversation?.counterpart?.fullName || '')
    .trim()
    .split(' ')[0];
  if (isGuest) return `You asked to extend to ${date} · waiting for ${name || 'your host'}`;
  return `${name || 'Your guest'} asked to extend to ${date}`;
}
