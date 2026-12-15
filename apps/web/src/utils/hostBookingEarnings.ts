/** Host earnings per booking (port of the app's utils/hostBookingEarnings.js). */
import type { Trip } from './tripsList';
import {
  bookingServiceFeeRate,
  DEFAULT_SERVICE_FEE_RATE,
  resolveServiceFeeRate,
  serviceFeeOfDailyRateDetail,
} from './serviceFeeRateLabel';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export type EarnLine = { label: string; detail?: string; amount: string; strong?: boolean };

function cents(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function stamp(value: unknown): number {
  if (typeof value === 'string' && Number.isNaN(Number(value))) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function money(value: number): string {
  const n = Math.round(Number(value) * 100) / 100;
  return `$${Math.abs(n).toFixed(2)}`;
}

/** Uses the values the API saved on pricing when present; otherwise 25% of the discounted trip subtotal. */
export function getHostEarningsBreakdown(booking: Trip): { serviceFee: number; net: number } {
  const p: Record<string, any> = booking?.pricing || {};
  if (p.serviceFeeRate != null && p.serviceFee != null && p.hostReceiveTotal != null) {
    return { serviceFee: Number(p.serviceFee), net: Number(p.hostReceiveTotal) };
  }
  const tripCents = Math.max(0, cents(p.discountedTripSubtotal));
  const extras: Array<{ amount?: unknown }> = Array.isArray(booking?.extras) ? booking.extras : [];
  const extrasCents = extras.reduce((acc, e) => acc + Math.max(0, cents(e?.amount)), 0);
  const feeCents = Math.round(tripCents * resolveServiceFeeRate(p.serviceFeeRate));
  return { serviceFee: feeCents / 100, net: Math.max(0, tripCents - feeCents + extrasCents) / 100 };
}

export function getHostNetEarnings(booking: Trip): number {
  return getHostEarningsBreakdown(booking).net;
}

/** Host share of after-trip charges, in dollars. A full refund counts as nothing. */
export function hostAfterTripDollars(booking: Trip): number {
  const charges = booking?.afterTripCharges;
  const status = String(charges?.status || '');
  if (!charges || status === 'none' || status === 'refunded' || status === 'declined') return 0;
  const direct = Number(charges.hostCents);
  if (Number.isFinite(direct) && direct > 0) return direct / 100;
  const items: Array<{ hostCents?: unknown }> = Array.isArray(charges.items) ? charges.items : [];
  return items.reduce((sum, item) => sum + Math.max(0, Number(item?.hostCents) || 0), 0) / 100;
}

/** A charge and its inconvenience fee as separate rows when the charge bundled them. */
export function hostAfterTripRows(booking: Trip): Array<{ label: string; amount: number }> {
  const items: Array<Record<string, unknown>> = Array.isArray(booking?.afterTripCharges?.items)
    ? booking.afterTripCharges.items
    : [];
  const rows: Array<{ label: string; amount: number }> = [];
  for (const item of items) {
    const hostCents = Number(item?.hostCents ?? item?.guestCents ?? 0);
    if (!(hostCents > 0)) continue;
    const match = String(item?.detail || '').match(/\+\s*\$(\d+(?:\.\d+)?)/);
    const fee = match ? Math.round(Number(match[1]) * 100) : 0;
    const label = String(item.label || 'Charge');
    if (fee > 0 && hostCents > fee) {
      rows.push({ label, amount: (hostCents - fee) / 100 });
      rows.push({ label: 'Inconvenience fee', amount: fee / 100 });
    } else {
      rows.push({ label, amount: hostCents / 100 });
    }
  }
  return rows;
}

function deliveryDollars(booking: Trip): number {
  const pricing: Record<string, any> = booking?.pricing || {};
  const fromPricing = Number(pricing.selectedDeliveryFee || booking?.deliveryFee || pricing.deliveryFee || 0);
  if (fromPricing > 0) return fromPricing;
  const extras: Array<Record<string, unknown>> = [
    ...(Array.isArray(pricing.selectedExtras) ? pricing.selectedExtras : []),
    ...(Array.isArray(booking?.extras) ? booking.extras : []),
  ];
  const match = extras.find((extra) => /deliver/i.test(`${extra?.key || ''} ${extra?.label || ''} ${extra?.name || ''}`));
  return Number(match?.amount) > 0 ? Number(match?.amount) : 0;
}

function keptLines(
  keptBase: number,
  fee: number,
  delivery: number,
  payout: number,
  days: number,
  daily: number,
  feeRate: number = DEFAULT_SERVICE_FEE_RATE,
) {
  const lines: EarnLine[] = [
    { label: days >= 2 ? `${money(daily)} × 1 day` : '50% of the trip', amount: money(keptBase) },
    { label: 'Service fee', detail: serviceFeeOfDailyRateDetail(feeRate), amount: `−${money(fee)}` },
  ];
  if (delivery > 0) lines.push({ label: 'Delivery', amount: money(delivery) });
  lines.push({ label: 'You earn', amount: money(payout), strong: true });
  return { payout, lines };
}

/** Host share when the guest never started the trip. Same amounts as a late cancellation. */
export function hostNoShowEarnings(booking: Trip): { payout: number; lines: EarnLine[] } {
  const feeRate = bookingServiceFeeRate(booking);
  const saved = booking?.noShow;
  if (saved && Number(saved.hostCents) > 0) {
    const base = Number(saved.keptBaseCents) / 100;
    return keptLines(
      base,
      Number(saved.feeCents) / 100,
      Number(saved.deliveryCents) / 100,
      Number(saved.hostCents) / 100,
      Number(saved.days) || 1,
      base,
      feeRate,
    );
  }
  const pricing: Record<string, any> = booking?.pricing || {};
  const days = Number(pricing.tripDays || pricing.days || 1);
  const rate = Number(pricing.pricePerDay || 0);
  const tripSubtotal = Number(pricing.discountedTripSubtotal ?? pricing.subtotal ?? pricing.baseTripSubtotal ?? rate * days);
  const daily = days > 0 && tripSubtotal > 0 ? tripSubtotal / days : rate;
  const keptBase = days >= 2 ? daily : tripSubtotal * 0.5;
  const fee = keptBase * feeRate;
  const keptDelivery = deliveryDollars(booking) * 0.5;
  const payout = Math.round((keptBase - fee + keptDelivery) * 100) / 100;
  if (!(payout > 0)) return { payout: 0, lines: [] };
  return keptLines(keptBase, fee, keptDelivery, payout, days, keptBase, feeRate);
}

/** What a cancellation pays the host: nothing for a free cancel, a host cancel or a decline. */
export function hostCancellationEarnings(booking: Trip): { payout: number; lines: EarnLine[] } {
  const status = String(booking?.status || '').toLowerCase();
  const who = String(booking?.cancelledBy || booking?.cancelledByRole || '').toLowerCase();
  const pricing: Record<string, any> = booking?.pricing || {};
  const days = Number(pricing.tripDays || 1);
  const rate = Number(pricing.pricePerDay || booking?.listingSnapshot?.pricePerDay || 0);
  const tripSubtotal = Number(pricing.discountedTripSubtotal ?? pricing.baseTripSubtotal ?? rate * days);
  const daily = days > 0 && tripSubtotal > 0 ? tripSubtotal / days : rate;
  const start = stamp(booking?.bookingDates?.start);
  const cancelled = stamp(booking?.cancelledAt || booking?.paymentRefundedAt);
  const created = stamp(booking?.createdAt);
  const free =
    status === 'declined' ||
    who === 'host' ||
    !cancelled ||
    !start ||
    cancelled <= start - DAY ||
    (created > 0 && start - created <= DAY && cancelled - created <= HOUR);
  if (free) return { payout: 0, lines: [] };
  const feeRate = bookingServiceFeeRate(booking);
  const keptBase = days >= 2 ? daily : tripSubtotal * 0.5;
  const fee = keptBase * feeRate;
  const keptDelivery = deliveryDollars(booking) * 0.5;
  const payout = Math.round((keptBase - fee + keptDelivery) * 100) / 100;
  if (!(payout > 0)) return { payout: 0, lines: [] };
  return keptLines(keptBase, fee, keptDelivery, payout, days, daily, feeRate);
}
