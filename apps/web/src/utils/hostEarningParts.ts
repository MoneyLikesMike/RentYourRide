/** The host's earnings card for a trip that was extended: the trip and each extension on its own rows. */
import { moneyLabel } from './tripMoney';

export type EarningPart = {
  kind: string;
  label: string;
  rate: number;
  days: number;
  base: number;
  discount: number;
  serviceFee: number;
  net: number;
};

export type EarningRow = { label: string; detail?: string; amount: string };

const plural = (days: number) => `${days} day${days === 1 ? '' : 's'}`;

export function earningParts(booking: Record<string, any> | null | undefined): EarningPart[] | null {
  const parts = booking?.earningParts;
  return Array.isArray(parts) && parts.length > 1 ? (parts as EarningPart[]) : null;
}

/**
 * Rows before the service fee: "$58 × 2 days" for the trip, then the same for each extension. A discount
 * sits under the part it came from. Null when the trip was never extended.
 */
export function earningPartRows(booking: Record<string, any> | null | undefined, discountKind = 'Weekly'): EarningRow[] | null {
  const parts = earningParts(booking);
  if (!parts) return null;
  const rows: EarningRow[] = [];
  for (const part of parts) {
    if (part.days <= 0 && part.base <= 0) continue;
    rows.push({ label: `$${Math.round(part.rate)} × ${plural(part.days)}`, detail: part.label, amount: moneyLabel(part.base) });
    if (part.discount > 0) rows.push({ label: `${discountKind} discount`, detail: part.label, amount: `−${moneyLabel(part.discount)}` });
  }
  return rows;
}

/** The one service fee: every part's fee added together. */
export function earningPartsServiceFee(booking: Record<string, any> | null | undefined): number | null {
  const parts = earningParts(booking);
  return parts ? Math.round(parts.reduce((s, p) => s + p.serviceFee, 0) * 100) / 100 : null;
}
