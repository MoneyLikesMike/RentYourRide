import { RENTAL_POLICY } from '../policy/rental-policy.generated';

/** After-trip charge maths. Amounts are integer cents. The server is the only place prices are computed. */

export const CHARGE_TYPES = [
  'extra_km',
  'fuel',
  'cleaning',
  'smoking',
  'late',
  'improper_return',
] as const;

export type ChargeType = (typeof CHARGE_TYPES)[number];

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const CHARGE_WINDOW_MS = RENTAL_POLICY.afterTrip.windowHours * HOUR;
const CLEAN_CENTS = 15000;
const INCONVENIENCE_CENTS = 1000;
const LATE = RENTAL_POLICY.lateReturn;
const LATE_INCONVENIENCE_CENTS = LATE.inconvenienceCents;
const IMPROPER_CENTS = 5000;
const HOST_FEE = 0.25;

export interface ChargeFacts {
  now: number;
  /** When the 24-hour window opened: host return, else guest end, else the booked return. */
  windowStartMs: number;
  /** Last approved return time. A pending extension does not move this. */
  returnDueMs: number;
  guestEndedAt?: number | null;
  pickupKm?: number | null;
  returnKm?: number | null;
  pickupFuel?: string | null;
  returnFuel?: string | null;
  /** Null means unlimited kilometres. */
  includedKm?: number | null;
  kmOverageFeeCents?: number;
  /** Full-tank prepaid-fuel price. Null when the ride has no price. */
  prepaidFuelPriceCents?: number | null;
  prepaidFuelBought?: boolean;
  prepaidCleanBought?: boolean;
  dailyRateCents: number;
  /** Share of a late-return day RYR keeps. Defaults to 25%. */
  hostFeeRate?: number;
}

export interface ChargeSelection {
  type: ChargeType;
  photoUris?: string[];
  /** Typed refuel total, only when the ride has no prepaid-fuel price. */
  amountCents?: number;
  note?: string;
}

export interface PricedCharge {
  type: ChargeType;
  label: string;
  detail: string;
  guestCents: number;
  hostCents: number;
  tripFeeCents: number;
  available: boolean;
  defaultOn: boolean;
  needsPhoto: boolean;
  needsNote: boolean;
  needsAmount: boolean;
  photoUris?: string[];
  note?: string;
}

export interface ChargeQuote {
  windowOpen: boolean;
  windowClosesAt: number;
  lateMinutes: number;
  items: PricedCharge[];
  hostCents: number;
  guestCents: number;
  processingCents: number;
  tripFeeCents: number;
}

const FUEL_QUARTERS: Record<string, number> = { E: 0, '1/4': 1, '1/2': 2, '3/4': 3, F: 4 };

export function lateMinutes(guestEndedAt: number | null | undefined, dueMs: number): number {
  if (!guestEndedAt || !Number.isFinite(guestEndedAt)) return 0;
  return Math.max(0, Math.round((guestEndedAt - dueMs) / MINUTE));
}

/** Under 30 min is free. 30 min–1 h 59 min is half a day. Then each started day. */
export function lateDayUnits(lateMs: number): { days: number; half: boolean } {
  if (lateMs < LATE.halfDayFromMinutes * MINUTE) return { days: 0, half: false };
  if (lateMs < LATE.fullDayFromMinutes * MINUTE) return { days: 0, half: true };
  if (lateMs <= DAY) return { days: 1, half: false };
  return { days: 1 + Math.ceil((lateMs - DAY) / DAY), half: false };
}

function dayAmountCents(facts: ChargeFacts): number {
  const lateMs = facts.guestEndedAt ? Math.max(0, facts.guestEndedAt - facts.returnDueMs) : 0;
  const units = lateDayUnits(lateMs);
  if (units.half) return Math.round(facts.dailyRateCents / 2);
  return units.days * facts.dailyRateCents;
}

function fuelQuarters(facts: ChargeFacts): number {
  const out = FUEL_QUARTERS[String(facts.pickupFuel || '')];
  const back = FUEL_QUARTERS[String(facts.returnFuel || '')];
  if (out == null || back == null) return 0;
  return Math.max(0, out - back);
}

function extraKm(facts: ChargeFacts): number {
  if (facts.includedKm == null) return 0;
  const start = Number(facts.pickupKm);
  const end = Number(facts.returnKm);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round(end - start) - facts.includedKm);
}

/** Host's return end, otherwise the guest's end, otherwise the booked return. */
export function chargeWindowStartMs(input: {
  hostReturnEndedAt?: number | null;
  guestEndedAt?: number | null;
  bookedReturnMs?: number | null;
}): number {
  const host = Number(input.hostReturnEndedAt);
  if (Number.isFinite(host) && host > 0) return host;
  const guest = Number(input.guestEndedAt);
  if (Number.isFinite(guest) && guest > 0) return guest;
  const due = Number(input.bookedReturnMs);
  return Number.isFinite(due) && due > 0 ? due : 0;
}

export function windowOpen(facts: ChargeFacts): boolean {
  return facts.now <= facts.windowStartMs + CHARGE_WINDOW_MS;
}

function baseItem(type: ChargeType, label: string): PricedCharge {
  return {
    type,
    label,
    detail: '',
    guestCents: 0,
    hostCents: 0,
    tripFeeCents: 0,
    available: false,
    defaultOn: false,
    needsPhoto: false,
    needsNote: false,
    needsAmount: false,
  };
}

/** Every charge the host could send, with the amount the readings imply. */
export function applicableCharges(facts: ChargeFacts): PricedCharge[] {
  const km = extraKm(facts);
  const kmFee = facts.kmOverageFeeCents ?? 25;
  const kmItem = baseItem('extra_km', 'Extra kilometres');
  if (facts.includedKm != null && km > 0) {
    const cents = km * kmFee;
    kmItem.available = true;
    kmItem.defaultOn = true;
    kmItem.guestCents = cents;
    kmItem.hostCents = cents;
    kmItem.detail = `${km} km × $${(kmFee / 100).toFixed(2)}`;
  }

  const fuel = baseItem('fuel', 'Fuel');
  if (!facts.prepaidFuelBought) {
    const missing = fuelQuarters(facts);
    if (facts.prepaidFuelPriceCents && facts.prepaidFuelPriceCents > 0 && missing > 0) {
      const refuel = Math.round((facts.prepaidFuelPriceCents / 4) * missing);
      fuel.available = true;
      fuel.defaultOn = true;
      fuel.guestCents = refuel + INCONVENIENCE_CENTS;
      fuel.hostCents = fuel.guestCents;
      fuel.detail = `${missing} quarter${missing === 1 ? '' : 's'} · refuel $${(refuel / 100).toFixed(2)} + $10.00`;
    } else if (!facts.prepaidFuelPriceCents) {
      fuel.available = true;
      fuel.defaultOn = false;
      fuel.needsAmount = true;
      fuel.needsPhoto = true;
      fuel.detail = 'Type the refuel total from the receipt ($1 to $200) and add the receipt photo';
    }
  }

  const cleaning = baseItem('cleaning', 'Cleaning');
  if (!facts.prepaidCleanBought) {
    cleaning.available = true;
    cleaning.guestCents = CLEAN_CENTS + INCONVENIENCE_CENTS;
    cleaning.hostCents = cleaning.guestCents;
    cleaning.needsPhoto = true;
    cleaning.detail = '$150.00 + $10.00 inconvenience';
  }

  const smoking = baseItem('smoking', 'Smoking or pets');
  smoking.available = true;
  smoking.guestCents = CLEAN_CENTS + INCONVENIENCE_CENTS;
  smoking.hostCents = smoking.guestCents;
  smoking.needsPhoto = true;
  smoking.detail = '$150.00 + $10.00 inconvenience';

  const late = baseItem('late', 'Late return');
  const amount = dayAmountCents(facts);
  if (amount > 0) {
    late.available = true;
    late.defaultOn = true;
    late.guestCents = amount + LATE_INCONVENIENCE_CENTS;
    const hostFee = Number.isFinite(facts.hostFeeRate) ? Number(facts.hostFeeRate) : HOST_FEE;
    late.hostCents = Math.round(amount * (1 - hostFee)) + LATE_INCONVENIENCE_CENTS;
    late.tripFeeCents = Math.round(amount * LATE.tripFeeRate);
    const mins = lateMinutes(facts.guestEndedAt, facts.returnDueMs);
    late.detail = `${mins} min late · $${(amount / 100).toFixed(2)} + $${(LATE_INCONVENIENCE_CENTS / 100).toFixed(2)}`;
  }

  const improper = baseItem('improper_return', 'Improper return');
  improper.available = true;
  improper.guestCents = IMPROPER_CENTS;
  improper.hostCents = IMPROPER_CENTS;
  improper.needsNote = true;
  improper.detail = '$50.00';

  return [kmItem, fuel, cleaning, smoking, late, improper].filter((item) => item.available);
}

export function quoteCharges(facts: ChargeFacts, selected?: ChargeSelection[]): ChargeQuote {
  const catalog = applicableCharges(facts);
  const chosen = selected
    ? catalog.filter((item) => selected.some((pick) => pick.type === item.type))
    : catalog.filter((item) => item.defaultOn);
  const byType = new Map((selected || []).map((pick) => [pick.type, pick]));
  const items = chosen.map((item) => applySelection(facts, item, byType.get(item.type)));
  return totals(facts, items);
}

/**
 * The preview: the default selection and its totals, exactly as `quoteCharges(facts)`, with every other
 * charge the host can turn on appended after it (off by default). Totals still cover the defaults only.
 */
export function previewCharges(facts: ChargeFacts): ChargeQuote {
  const quote = quoteCharges(facts);
  const shown = new Set(quote.items.map((item) => item.type));
  const extra = applicableCharges(facts).filter((item) => !shown.has(item.type));
  return { ...quote, items: [...quote.items, ...extra] };
}

export type MissingNeed = 'photo' | 'note' | 'amount';

/**
 * Totals for the host's current selection while they are still choosing. A missing photo, note or
 * receipt amount is reported instead of thrown; a fuel row without a valid amount counts as $0.
 */
export function quoteSelection(
  facts: ChargeFacts,
  selected: ChargeSelection[],
): ChargeQuote & { missing: Array<{ type: ChargeType; need: MissingNeed }> } {
  const byType = new Map(selected.map((pick) => [pick.type, pick]));
  const missing: Array<{ type: ChargeType; need: MissingNeed }> = [];
  const items = applicableCharges(facts)
    .filter((item) => byType.has(item.type))
    .map((item) => {
      const pick = byType.get(item.type);
      const next: PricedCharge = { ...item, photoUris: pick?.photoUris, note: pick?.note?.trim() };
      if (item.needsAmount) {
        const typed = Number(pick?.amountCents);
        if (Number.isFinite(typed) && typed >= 100 && typed <= 20000) {
          next.guestCents = Math.round(typed) + INCONVENIENCE_CENTS;
          next.hostCents = next.guestCents;
          next.detail = `Receipt $${(typed / 100).toFixed(2)} + $10.00`;
        } else {
          next.guestCents = 0;
          next.hostCents = 0;
          missing.push({ type: item.type, need: 'amount' });
        }
      }
      if (item.needsPhoto && !pick?.photoUris?.length) missing.push({ type: item.type, need: 'photo' });
      if (item.needsNote && !pick?.note?.trim()) missing.push({ type: item.type, need: 'note' });
      return next;
    });
  return { ...totals(facts, items), missing };
}

function applySelection(facts: ChargeFacts, item: PricedCharge, pick?: ChargeSelection): PricedCharge {
  const next = { ...item, photoUris: pick?.photoUris, note: pick?.note?.trim() };
  if (item.type === 'fuel' && item.needsAmount) {
    const typed = Number(pick?.amountCents);
    if (!Number.isFinite(typed) || typed < 100 || typed > 20000) {
      throw new Error('Fuel receipt amount must be between $1 and $200');
    }
    if (!pick?.photoUris?.length) throw new Error('Fuel needs a receipt photo');
    next.guestCents = Math.round(typed) + INCONVENIENCE_CENTS;
    next.hostCents = next.guestCents;
    next.detail = `Receipt $${(typed / 100).toFixed(2)} + $10.00`;
  }
  if (item.needsPhoto && item.type !== 'fuel' && !pick?.photoUris?.length) {
    throw new Error(`${item.label} needs a photo`);
  }
  if (item.needsNote && !pick?.note?.trim()) {
    throw new Error(`${item.label} needs a short note`);
  }
  return next;
}

function totals(facts: ChargeFacts, items: PricedCharge[]): ChargeQuote {
  const guestBase = items.reduce((sum, item) => sum + item.guestCents, 0);
  const hostCents = items.reduce((sum, item) => sum + item.hostCents, 0);
  const tripFeeCents = items.reduce((sum, item) => sum + item.tripFeeCents, 0);
  const processingCents = guestBase > 0 ? Math.max(LATE.processingMinCents, Math.round(guestBase * LATE.processingRate)) : 0;
  return {
    windowOpen: windowOpen(facts),
    windowClosesAt: facts.windowStartMs + CHARGE_WINDOW_MS,
    lateMinutes: lateMinutes(facts.guestEndedAt, facts.returnDueMs),
    items,
    hostCents,
    guestCents: guestBase + processingCents + tripFeeCents,
    processingCents,
    tripFeeCents,
  };
}

/** The worked example: 38 km, half a tank, 2 h 12 min late, $58 a day. */
export function exampleFacts(now = Date.parse('2026-12-06T18:12:00Z')): ChargeFacts {
  const due = Date.parse('2026-12-06T16:00:00Z');
  return {
    now,
    windowStartMs: now,
    returnDueMs: due,
    guestEndedAt: due + 2 * HOUR + 12 * MINUTE,
    pickupKm: 48210,
    returnKm: 48648,
    pickupFuel: 'F',
    returnFuel: '1/2',
    includedKm: 400,
    kmOverageFeeCents: 25,
    prepaidFuelPriceCents: 8000,
    prepaidFuelBought: false,
    prepaidCleanBought: false,
    dailyRateCents: 5800,
  };
}
