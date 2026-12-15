/**
 * "Guest paid" on the admin trip page, built from the records that were actually charged:
 * the original trip, each approved extension, and the merge gap charge. Every piece shows its own
 * rate × days, discount, trip fee and total. The pieces always add up to the trip's grand total,
 * because the original trip is what is left after the extensions are taken out.
 */
import { getTripBillingDays } from '../bookings/trip-billing-days';
import { hostNetCentsForPricing } from '../bookings/host-earnings';
import { bookingTripNumber } from '../bookings/merged-booking';
import { guestPaidSplit, toEpochMs, type GuestPaidChargeLine } from './admin-booking-detail';

export type PaidExtension = {
  id: string;
  status: string;
  previousEndMs: unknown;
  newEndMs: unknown;
  pricing: Record<string, unknown> | null;
  stripePaymentIntentId?: string | null;
  hostPayoutCents?: number | null;
  createdAt?: Date | string | null;
};

export type GuestPaidLine = GuestPaidChargeLine & {
  discount: number;
  lateFee: number;
  /** Extras, delivery and prepaid options: what is left after rate, discount, fees. */
  other: number;
  extensionId?: string;
};

const money2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const usd = (n: number) => `$${n.toFixed(2)}`;

export function isMergeGap(ext: { pricing: Record<string, unknown> | null }): boolean {
  return typeof ext.pricing?.gapBeforeBookingId === 'string' && !!ext.pricing.gapBeforeBookingId;
}

function isMergedDaily(ext: { pricing: Record<string, unknown> | null }): boolean {
  return typeof ext.pricing?.mergedFromBookingId === 'string' && !!ext.pricing.mergedFromBookingId;
}

function summarize(line: Omit<GuestPaidLine, 'summary'>): string {
  return [
    line.pricePerDay ? `${usd(line.pricePerDay)} × ${line.days} = ${usd(line.rateTimesDays)}` : usd(line.rateTimesDays),
    line.discount ? `discount −${usd(line.discount)}` : null,
    line.tripFee ? `trip fee ${usd(line.tripFee)}` : null,
    line.lateFee ? `late extension fee ${usd(line.lateFee)}` : null,
    line.other ? `extras and delivery ${line.other < 0 ? '−' : ''}${usd(Math.abs(line.other))}` : null,
    line.credits ? `credits −${usd(line.credits)}` : null,
    `= ${usd(line.total)}`,
  ]
    .filter(Boolean)
    .join(', ');
}

function build(line: Omit<GuestPaidLine, 'summary'>): GuestPaidLine {
  return { ...line, summary: summarize(line) };
}

/** What one extension charged the guest, with its own rate, days, fee and total. */
function extensionLine(
  ext: PaidExtension,
  label: string,
  kind: GuestPaidLine['kind'],
  fallbackRate: number,
): GuestPaidLine {
  const p = ext.pricing ?? {};
  const pricePerDay = num(p.pricePerDay) || fallbackRate;
  const days = Math.max(
    0,
    Math.round(num(p.tripDays) || getTripBillingDays(toEpochMs(ext.previousEndMs) ?? 0, toEpochMs(ext.newEndMs) ?? 0)),
  );
  const rateTimesDays = money2(pricePerDay * days);
  const discount = money2(num(p.tripDiscountSavings));
  const tripFee = money2(num(p.tripFee));
  const lateFee = money2(num(p.lateExtensionTotal));
  const total = money2(num(p.grandTotal) || rateTimesDays - discount + tripFee + lateFee);
  const other = money2(total - (rateTimesDays - discount) - tripFee - lateFee);
  return build({
    kind,
    label,
    pricePerDay,
    days,
    rateTimesDays,
    discount,
    tripFee,
    lateFee,
    other: Math.abs(other) < 0.005 ? 0 : other,
    credits: 0,
    total,
    extensionId: ext.id,
  });
}

export function guestPaidFromRecords(
  pricing: Record<string, unknown>,
  extensions: PaidExtension[],
  opts: { creditsDollars?: number } = {},
) {
  const approved = extensions.filter((e) => e.status === 'approved');
  if (!approved.length) return guestPaidSplit(pricing, { creditsDollars: opts.creditsDollars });

  const pricePerDay = num(pricing.pricePerDay);
  const grandTotal = money2(num(pricing.grandTotal ?? pricing.guestTotal ?? pricing.total));
  const credits = money2(opts.creditsDollars ?? num(pricing.creditsApplied ?? pricing.travelCreditApplied ?? pricing.travelCredit));

  let n = 0;
  const extLines = approved.map((ext) => {
    if (isMergeGap(ext)) {
      return extensionLine(
        ext,
        `Merge gap charge (${bookingTripNumber(String(ext.pricing?.gapBeforeBookingId))})`,
        'merge_gap',
        pricePerDay,
      );
    }
    if (isMergedDaily(ext)) {
      return extensionLine(
        ext,
        `Extension: merged ${bookingTripNumber(String(ext.pricing?.mergedFromBookingId))}`,
        'merged',
        pricePerDay,
      );
    }
    n += 1;
    return extensionLine(ext, approved.filter((e) => !isMergeGap(e) && !isMergedDaily(e)).length > 1 ? `Extension ${n}` : 'Extension', 'extension', pricePerDay);
  });

  const sum = (pick: (l: GuestPaidLine) => number) => money2(extLines.reduce((s, l) => s + pick(l), 0));
  const extTotal = sum((l) => l.total);
  const extDays = extLines.reduce((s, l) => s + l.days, 0);

  // The original trip is the trip's totals with every extension taken out.
  const originalDays = Math.max(0, Math.round(num(pricing.tripDays)) - extDays);
  const originalRate = money2(pricePerDay * originalDays);
  const originalTotal = money2(grandTotal - extTotal);
  const originalDiscount = Math.max(0, money2(num(pricing.tripDiscountSavings) - sum((l) => l.discount)));
  const originalFee = Math.max(0, money2(num(pricing.tripFee ?? pricing.serviceFee) - sum((l) => l.tripFee)));
  const originalLate = Math.max(0, money2(num(pricing.lateExtensionTotal) - sum((l) => l.lateFee)));
  const originalOther = money2(originalTotal + credits - (originalRate - originalDiscount) - originalFee - originalLate);
  const original = build({
    kind: 'original',
    label: 'Original trip',
    pricePerDay,
    days: originalDays,
    rateTimesDays: originalRate,
    discount: originalDiscount,
    tripFee: originalFee,
    lateFee: originalLate,
    other: Math.abs(originalOther) < 0.005 ? 0 : originalOther,
    credits,
    total: originalTotal,
  });

  const lines = [original, ...extLines];
  return {
    hasExtension: true,
    pricePerDay,
    originalDays,
    extensionDays: extDays,
    originalRateTimesDays: originalRate,
    originalTotal,
    extensionTotal: extTotal,
    grandTotal,
    lines: lines as unknown as GuestPaidChargeLine[],
    linesSum: money2(lines.reduce((s, l) => s + l.total, 0)),
  };
}

/** The gap days of a merge are their own charge; list them with the trip's other charges. */
export function mergeGapCharges(extensions: PaidExtension[]) {
  return extensions
    .filter((e) => e.status === 'approved' && isMergeGap(e) && e.stripePaymentIntentId)
    .map((e) => {
      const p = e.pricing ?? {};
      return {
        id: `ext-${e.id}`,
        chargeKey: null as string | null,
        chargeLabel: `Merge gap charge (${bookingTripNumber(String(p.gapBeforeBookingId))}): ${Math.round(num(p.tripDays))} day${Math.round(num(p.tripDays)) === 1 ? '' : 's'}`,
        status: 'succeeded',
        amountCents: Math.round(num(p.grandTotal) * 100),
        attemptCount: 1,
        paymentIntentId: e.stripePaymentIntentId ?? null,
        createdAt: e.createdAt ?? null,
        updatedAt: e.createdAt ?? null,
        canRefund: false,
      };
    });
}

/** Host earnings on an extension: what was scheduled for it, else what its pricing says. */
export function extensionHostNetCents(ext: PaidExtension): number {
  const stored = Number(ext.hostPayoutCents);
  if (Number.isFinite(stored) && stored > 0) return Math.round(stored);
  return hostNetCentsForPricing(ext.pricing);
}
