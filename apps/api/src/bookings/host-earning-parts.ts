/**
 * The host's earnings card on a trip that was extended or merged: one row for the trip and one for each
 * extension (or merged gap), each with its own rate × days. The parts always add up to the trip's totals,
 * because the trip's own part is what is left after the extensions are taken out.
 */
import { bookingTripNumber } from './merged-booking';

export type EarningExtension = {
  id: string;
  status: string;
  previousEndMs?: unknown;
  newEndMs?: unknown;
  pricing: Record<string, unknown> | null;
};

export type HostEarningPart = {
  kind: 'trip' | 'extension' | 'merge_gap' | 'merged';
  label: string;
  rate: number;
  days: number;
  /** Rate × days before any discount. */
  base: number;
  discount: number;
  serviceFee: number;
  /** What the host keeps from this part, extras included. */
  net: number;
};

const money = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const text = (v: unknown) => (typeof v === 'string' && v ? v : '');

/** Parts for a trip with approved extensions, oldest first. Null when there is nothing to split. */
export function hostEarningParts(
  pricing: Record<string, unknown> | null | undefined,
  extensions: EarningExtension[],
): HostEarningPart[] | null {
  const p = pricing ?? {};
  const approved = extensions
    .filter((e) => e.status === 'approved')
    .sort((a, b) => num(a.newEndMs) - num(b.newEndMs));
  if (!approved.length) return null;

  const rate = num(p.pricePerDay);
  const ordinary = approved.filter((e) => !text(e.pricing?.gapBeforeBookingId) && !text(e.pricing?.mergedFromBookingId)).length;
  let n = 0;
  const extParts = approved.map((e): HostEarningPart => {
    const x = e.pricing ?? {};
    const gap = text(x.gapBeforeBookingId);
    const merged = text(x.mergedFromBookingId);
    const days = Math.max(0, Math.round(num(x.tripDays)));
    const xRate = num(x.pricePerDay) || rate;
    let kind: HostEarningPart['kind'] = 'extension';
    let label = 'Extension';
    if (gap) {
      kind = 'merge_gap';
      label = `Gap days before ${bookingTripNumber(gap)}`;
    } else if (merged) {
      kind = 'merged';
      label = `Merged trip ${bookingTripNumber(merged)}`;
    } else {
      n += 1;
      label = ordinary > 1 ? `Extension ${n}` : 'Extension';
    }
    return {
      kind,
      label,
      rate: xRate,
      days,
      base: money(num(x.baseTripSubtotal) || xRate * days),
      discount: money(num(x.tripDiscountSavings)),
      serviceFee: money(num(x.serviceFee)),
      net: money(num(x.hostReceiveTotal)),
    };
  });

  const sum = (pick: (part: HostEarningPart) => number) => money(extParts.reduce((s, part) => s + pick(part), 0));
  const days = Math.max(0, Math.round(num(p.tripDays)) - sum((x) => x.days));
  const trip: HostEarningPart = {
    kind: 'trip',
    label: 'Trip',
    rate,
    days,
    base: money(Math.max(0, num(p.baseTripSubtotal) - sum((x) => x.base))),
    discount: money(Math.max(0, num(p.tripDiscountSavings) - sum((x) => x.discount))),
    serviceFee: money(Math.max(0, num(p.serviceFee) - sum((x) => x.serviceFee))),
    net: money(Math.max(0, num(p.hostReceiveTotal) - sum((x) => x.net))),
  };
  return [trip, ...extParts];
}
