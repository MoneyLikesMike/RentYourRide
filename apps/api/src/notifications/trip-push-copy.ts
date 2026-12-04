const DEFAULT_TZ = 'America/Winnipeg';

function parts(ms: number, tz: string) {
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
  return { date, time };
}

/** "Sat, Dec 5, 10:30 PM" */
export function pushWhen(ms: number, tz = DEFAULT_TZ): string {
  const { date, time } = parts(ms, tz);
  return `${date}, ${time}`;
}

/** "10:30 PM" */
export function pushClock(ms: number, tz = DEFAULT_TZ): string {
  return parts(ms, tz).time;
}

export function moneyLabel(cents: number): string {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

export function afterTripChargesBody(hostFirst: string, guestCents: number): string {
  return `${hostFirst || 'Your host'} added ${moneyLabel(guestCents)} in after-trip charges`;
}

export function extensionApprovedBody(hostFirst: string, returnWhen: string): string {
  return `${hostFirst || 'Your host'} approved: your trip now ends ${returnWhen}`;
}

export function extensionDeclinedBody(hostFirst: string, returnWhen: string): string {
  return `${hostFirst || 'Your host'} can't extend this time. Return by ${returnWhen}`;
}

export function hostCancelledBody(hostFirst: string, ride: string): string {
  return `${hostFirst || 'Your host'} had to cancel your ${ride || 'ride'} trip. You'll get a full refund`;
}

export function returnSoonBody(endMs: number, tz = DEFAULT_TZ): string {
  return `Your trip ends at ${pushClock(endMs, tz)}. Start your return when you're there`;
}

export function inspectionReadyBody(guestFirst: string, ride: string): string {
  return `${guestFirst || 'Your guest'} returned your ${ride || 'ride'}. Anything to charge?`;
}

export function payoutSetupBody(guestFirst: string, hostCents: number): string {
  return `Finish payout setup to receive ${moneyLabel(hostCents)} from ${guestFirst || 'your guest'}'s trip`;
}

export const NO_SHOW_DISPUTE_LINE = "Were you there? Message us within 24 hours and we'll look into it.";

export function guestNoShowBody(amountCents: number): string {
  return `You didn't show up for this trip. You were charged ${moneyLabel(amountCents)}, the same as a late cancellation. ${NO_SHOW_DISPUTE_LINE}`;
}
