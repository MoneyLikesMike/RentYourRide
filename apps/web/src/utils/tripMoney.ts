/** Receipt rows and trip facts shared by the trip pages (port of the app's tripQuote.js / extraName.js). */
import type { Trip } from './tripsList';

function dollars(value: unknown): number {
  const amount = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(amount) ? amount : 0;
}

export function moneyLabel(value: unknown): string {
  const amount = dollars(value);
  const sign = amount < 0 ? '−' : '';
  return `${sign}$${Math.abs(amount).toFixed(2)}`;
}

/** The amounts saved when the trip was charged. A saved booking is never re-priced on screen. */
export function tripCharge(booking: Trip) {
  const pricing: Record<string, any> = booking?.pricing || {};
  const days = Math.max(1, Math.round(Number(pricing.tripDays) || 1));
  const rate = Number(pricing.pricePerDay || booking?.listingSnapshot?.pricePerDay || 0);
  const base = dollars(pricing.baseTripSubtotal ?? rate * days);
  const savings = Math.max(0, dollars(pricing.tripDiscountSavings || 0));
  const discountKind = pricing.appliesMonthlyDiscount ? 'Monthly' : 'Weekly';
  const sub = dollars(pricing.discountedTripSubtotal ?? base - savings);
  const fee = dollars(pricing.tripFee || 0);
  const hostFee = dollars(pricing.serviceFee || 0);
  const hostNet = dollars(pricing.hostReceiveTotal || 0);
  const guestTotal = dollars(pricing.grandTotal ?? sub + fee);
  return { days, rate, base, savings, discountKind, sub, fee, hostFee, hostNet, guestTotal };
}

export type MoneyLine = { label: string; amount: string; detail?: string };

/** Guest receipt rows for the trip itself. */
export function guestTripLines(booking: Trip): { lines: MoneyLine[]; total: number; days: number } {
  const c = tripCharge(booking);
  const lines: MoneyLine[] = [{ label: `${moneyLabel(c.rate)} × ${c.days} day${c.days === 1 ? '' : 's'}`, amount: moneyLabel(c.base) }];
  if (c.savings > 0) lines.push({ label: `${c.discountKind} discount`, amount: `−${moneyLabel(c.savings)}` });
  if (c.fee > 0) lines.push({ label: 'Trip fee (10%)', amount: moneyLabel(c.fee) });
  return { lines, total: c.guestTotal, days: c.days };
}

/** Guest-facing extra names, matching Review and request. */
export function extraName(source: string | Record<string, any>): string {
  const text = typeof source === 'string' ? source : `${source?.key || ''} ${source?.label || ''} ${source?.name || ''}`;
  const key = text.toLowerCase();
  if (/deliver/.test(key)) return 'Delivery';
  if (/clean/.test(key)) return 'Prepaid cleaning';
  if (/fuel/.test(key)) return 'Prepaid fuel';
  if (/unlimited|\bkms\b|kilomet/.test(key)) return 'Unlimited kilometres';
  if (source && typeof source === 'object') return source.label || source.name || 'Extra';
  return 'Extra';
}

export function extraHint(extra: Record<string, any>): string {
  const key = `${extra.key || ''} ${extra.label || ''}`.toLowerCase();
  if (key.includes('fuel')) return 'Return it at any level';
  if (key.includes('clean')) return 'No need to clean it';
  if (/unlimited|\bkms\b/.test(key)) return 'Drive as far as you like';
  if (key.includes('deliver')) return 'Brought to you and picked up';
  return extra.description || '';
}

/** One row per paid extra: the booking's extras, then any priced extras saved on the quote. */
export function extraLines(booking: Trip): MoneyLine[] {
  const pricing: Record<string, any> = booking?.pricing || {};
  const lines: MoneyLine[] = [];
  const seen = new Set<string>();
  const extras: Array<Record<string, any>> = [
    ...(Array.isArray(pricing.selectedExtras) ? pricing.selectedExtras : []),
    ...(Array.isArray(booking?.extras) ? booking.extras : []),
  ];
  for (const extra of extras) {
    const amount = Number(extra.amount);
    if (!(amount > 0)) continue;
    const label = extraName(extra);
    if (seen.has(label)) continue;
    seen.add(label);
    lines.push({ label, amount: moneyLabel(amount) });
  }
  for (const [field, key] of [
    ['unlimitedKmFee', 'kms'],
    ['prepaidFuelFee', 'fuel'],
    ['prepaidCleanFee', 'clean'],
    ['selectedDeliveryFee', 'delivery'],
  ] as const) {
    const label = extraName(key);
    const amount = Number(pricing[field]);
    if (!(amount > 0) || seen.has(label)) continue;
    seen.add(label);
    lines.push({ label, amount: moneyLabel(amount) });
  }
  return lines;
}

/** The trip's extras for the "What's included" and "Extras" cards. */
export function tripExtras(booking: Trip): Array<{ key: string; label: string; hint: string }> {
  const extras: Array<Record<string, any>> = Array.isArray(booking?.extras) ? booking.extras : [];
  const seen = new Set<string>();
  const out: Array<{ key: string; label: string; hint: string }> = [];
  for (const extra of extras) {
    const label = extraName(extra);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ key: String(extra.key || label), label, hint: extraHint(extra) });
  }
  return out;
}

export function hasPrepaidClean(booking: Trip): boolean {
  return tripExtras(booking).some((e) => e.label === 'Prepaid cleaning') || Number(booking?.pricing?.prepaidCleanFee) > 0;
}

/** Split a bundled after-trip item and add the processing and trip fees so the rows sum to the charge. */
export function afterTripGuestLines(charges: Record<string, any> | null | undefined): Array<{ label: string; amount: number; detail?: string }> {
  const items: Array<Record<string, any>> = Array.isArray(charges?.items) ? charges.items : [];
  const lines: Array<{ label: string; amount: number; detail?: string }> = [];
  for (const item of items) {
    const detail = String(item?.detail || '');
    const split = detail.match(/\$(\d+(?:\.\d+)?)\s*\+\s*\$(\d+(?:\.\d+)?)/);
    if (split) {
      lines.push({ label: item.label || 'Charge', amount: Number(split[1]), detail: detail.replace(/\s*\+\s*\$\d+(?:\.\d+)?\s*$/, '') });
      lines.push({ label: 'Inconvenience fee', amount: Number(split[2]) });
      continue;
    }
    const cents = Number(item?.guestCents);
    if (cents > 0) lines.push({ label: item.label || 'Charge', amount: cents / 100, detail });
  }
  const processing = Number(charges?.processingCents) || 0;
  if (processing > 0) lines.push({ label: 'Processing fee', amount: processing / 100, detail: '10% of after-trip charges' });
  const tripFee = Number(charges?.tripFeeCents) || 0;
  if (tripFee > 0) lines.push({ label: 'Trip fee', amount: tripFee / 100 });
  return lines;
}

export function kmCount(value: unknown): number {
  const n = Number(String(value ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Kilometres the trip includes, or null for unlimited. */
export function includedKm(booking: Trip): number | null {
  const days = Math.max(1, Math.round(Number(booking?.pricing?.tripDays) || 1));
  const extras: Array<Record<string, any>> = Array.isArray(booking?.extras) ? booking.extras : [];
  const unlimited =
    extras.some((e) => /unlimited/i.test(`${e.key || ''} ${e.label || e.name || ''}`)) ||
    /unlimited/i.test(String(booking?.listingSnapshot?.dailyKm || booking?.pricing?.kmIncludedLabel || ''));
  if (unlimited) return null;
  // The ride's own allowance times the days the trip runs now. The saved label is the figure at booking time
  // and goes stale after an extension or a merge ("600 km" on a 5-day trip reads as 120 km a day).
  const daily = kmCount(booking?.listingSnapshot?.dailyKm || (booking?.pricing as Record<string, any> | undefined)?.dailyKm);
  if (daily) return daily * days;
  const fromLabel = String(booking?.pricing?.kmIncludedLabel || '').match(/(\d[\d,]*)/);
  return fromLabel ? Number(fromLabel[1].replace(/,/g, '')) : null;
}

export function includedLine(booking: Trip): string {
  const km = includedKm(booking);
  if (km) return `${km.toLocaleString('en-CA')} km included`;
  const label = booking?.pricing?.kmIncludedLabel;
  if (label) return /included/i.test(label) ? label : `${label} included`;
  return 'Unlimited kilometres';
}

export function kmRate(booking: Trip): number {
  return Number(booking?.listingSnapshot?.kmOverageFee ?? (booking?.pricing as Record<string, any> | undefined)?.kmOverageFee ?? 0.25);
}

export const FUEL_LABEL: Record<string, string> = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'Full' };

export function cardName(booking: Trip): string {
  const card: Record<string, any> = booking?.selectedPaymentMethod || {};
  const last4 = card.last4 || card.card?.last4;
  const brand = String(card.brand || card.card?.brand || 'Card');
  const pretty = `${brand.charAt(0).toUpperCase()}${brand.slice(1)}`;
  const cardBit = last4 ? `${pretty} •••• ${last4}` : pretty;
  const wallet = String(card.walletType || card.wallet || '')
    .toLowerCase()
    .replace(/-/g, '_');
  if (wallet === 'apple_pay' || wallet === 'applepay') return `Apple Pay · ${cardBit}`;
  if (wallet === 'google_pay' || wallet === 'googlepay') return `Google Pay · ${cardBit}`;
  return last4 ? `${pretty} ending ${last4}` : 'your card';
}

export function cardLast4(booking: Trip): string {
  const card: Record<string, any> = booking?.selectedPaymentMethod || {};
  return String(card.last4 || card.card?.last4 || '');
}

/** Guest and host readings merged: the guest's first, the host's when the guest skipped a step. */
export function mergedReading(guest: unknown, host: unknown): { at?: number; odometerKm?: number; fuel?: string; photoCount?: number } {
  const primary = guest && typeof guest === 'object' ? (guest as Record<string, any>) : {};
  const fallback = host && typeof host === 'object' ? (host as Record<string, any>) : {};
  return {
    ...fallback,
    ...primary,
    at: primary.at || fallback.at,
    odometerKm: primary.odometerKm ?? fallback.odometerKm,
    fuel: primary.fuel || fallback.fuel,
  };
}

export function photoList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((p) => (typeof p === 'string' ? p : p && typeof p === 'object' ? (p as Record<string, any>).uri || (p as Record<string, any>).url : ''))
    .filter((u): u is string => typeof u === 'string' && !!u);
}
