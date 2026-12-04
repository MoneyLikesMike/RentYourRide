import { hostNetCentsForPricing } from '../bookings/host-earnings';

export type PayoutInterval = 'daily' | 'weekly';

export function payoutScheduleUpdate(interval: PayoutInterval) {
  if (interval === 'weekly') {
    return { interval: 'weekly' as const, weekly_anchor: 'monday' as const };
  }
  return { interval: 'daily' as const };
}

type DatedEarning = {
  endMs: number;
  hostNetCents: number;
};

/** Last six months, current month last. Each month sums trips that ended in it. */
export function earningsByMonth(rows: DatedEarning[], now = new Date()) {
  const months: {
    key: string;
    label: string;
    year: number;
    month: number;
    amountCents: number;
    trips: number;
    current: boolean;
  }[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      year: d.getFullYear(),
      month: d.getMonth(),
      amountCents: 0,
      trips: 0,
      current: offset === 0,
    });
  }
  for (const row of rows) {
    if (!Number.isFinite(row.endMs) || row.endMs <= 0) continue;
    const end = new Date(row.endMs);
    const bucket = months.find((m) => m.year === end.getFullYear() && m.month === end.getMonth());
    if (!bucket) continue;
    bucket.amountCents += Math.max(0, Math.round(row.hostNetCents));
    bucket.trips += 1;
  }
  return months;
}

export function hostEarningFromBooking(booking: {
  bookingDates?: { end?: number } | null;
  pricing?: Record<string, unknown> | null;
}): DatedEarning | null {
  const endMs = Number(booking.bookingDates?.end);
  if (!Number.isFinite(endMs)) return null;
  return { endMs, hostNetCents: hostNetCentsForPricing(booking.pricing) };
}
