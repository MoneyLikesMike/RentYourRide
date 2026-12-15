import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { bookingTripNumber } from '../bookings/merged-booking';

export function toEpochMs(value: unknown): number | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) && t > 0 ? t : null;
  }
  const n = typeof value === 'bigint' ? Number(value) : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function msToIso(value: unknown): string | null {
  const n = toEpochMs(value);
  return n == null ? null : new Date(n).toISOString();
}

const FUEL_ORDER = ['E', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'F'] as const;

export function normalizeFuelLevel(raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  const s = String(raw).trim();
  if (!s) return null;
  const upper = s.toUpperCase().replace(/\s+/g, '');
  const map: Record<string, string> = {
    E: 'E',
    EMPTY: 'E',
    '1/8': '1/8',
    '1/4': '1/4',
    '3/8': '3/8',
    '1/2': '1/2',
    HALF: '1/2',
    '5/8': '5/8',
    '3/4': '3/4',
    '7/8': '7/8',
    F: 'F',
    FULL: 'F',
  };
  return map[upper] ?? s;
}

export function fuelDifferenceLabel(from: unknown, to: unknown): string | null {
  const a = normalizeFuelLevel(from);
  const b = normalizeFuelLevel(to);
  if (!a || !b) return null;
  const ia = FUEL_ORDER.indexOf(a as (typeof FUEL_ORDER)[number]);
  const ib = FUEL_ORDER.indexOf(b as (typeof FUEL_ORDER)[number]);
  if (ia < 0 || ib < 0) return a === b ? 'Same' : null;
  const steps = ia - ib;
  if (steps === 0) return 'Same';
  const eighths = Math.abs(steps);
  const amount =
    eighths === 1
      ? '⅛ tank'
      : eighths === 2
        ? '¼ tank'
        : eighths === 3
          ? '⅜ tank'
          : eighths === 4
            ? '½ tank'
            : eighths === 5
              ? '⅝ tank'
              : eighths === 6
                ? '¾ tank'
                : eighths === 7
                  ? '⅞ tank'
                  : '1 tank';
  return steps > 0 ? `${amount} less` : `${amount} more`;
}

export function formatKm(value: unknown): string | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `${Math.round(n).toLocaleString('en-CA')} km`;
}

export function pickReadings(
  lifecycle: Record<string, unknown>,
  phase: 'checkIn' | 'return',
): {
  guest: Record<string, unknown> | null;
  host: Record<string, unknown> | null;
  primary: Record<string, unknown> | null;
} {
  if (phase === 'checkIn') {
    const guest = asReading(lifecycle.guestCheckInReadings);
    const host = asReading(lifecycle.hostCheckInReadings ?? lifecycle.checkInReadings);
    return { guest, host, primary: guest ?? host };
  }
  const guest = asReading(lifecycle.guestReturnReadings);
  const host = asReading(lifecycle.hostReturnReadings ?? lifecycle.returnReadings);
  return { guest, host, primary: guest ?? host };
}

function asReading(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  return raw as Record<string, unknown>;
}

export function readingView(raw: Record<string, unknown> | null) {
  if (!raw) return null;
  const fuel = normalizeFuelLevel(raw.fuel ?? raw.fuelLevel);
  const km = Number(raw.odometerKm ?? raw.odometer ?? raw.km);
  return {
    fuel,
    fuelLabel: fuel,
    odometerKm: Number.isFinite(km) ? km : null,
    odometerLabel: formatKm(Number.isFinite(km) ? km : null),
    at: msToIso(raw.at),
    raw,
  };
}

export function readingsPayload(lifecycle: Record<string, unknown>) {
  const checkIn = pickReadings(lifecycle, 'checkIn');
  const ret = pickReadings(lifecycle, 'return');
  const guestIn = readingView(checkIn.guest);
  const hostIn = readingView(checkIn.host);
  const guestOut = readingView(ret.guest);
  const hostOut = readingView(ret.host);
  const primaryIn = guestIn ?? hostIn;
  const primaryOut = guestOut ?? hostOut;
  const kmIn = primaryIn?.odometerKm ?? null;
  const kmOut = primaryOut?.odometerKm ?? null;
  const kmDelta = kmIn != null && kmOut != null ? kmOut - kmIn : null;
  const returnLower = kmDelta != null && kmDelta < 0;
  return {
    guestCheckIn: guestIn,
    hostCheckIn: hostIn,
    guestReturn: guestOut,
    hostReturn: hostOut,
    /** Preferred pair for difference (guest first). */
    checkIn: primaryIn,
    return: primaryOut,
    difference: {
      fuel: {
        checkIn: primaryIn?.fuel ?? null,
        return: primaryOut?.fuel ?? null,
        guestCheckIn: guestIn?.fuel ?? null,
        hostCheckIn: hostIn?.fuel ?? null,
        guestReturn: guestOut?.fuel ?? null,
        hostReturn: hostOut?.fuel ?? null,
        label: fuelDifferenceLabel(primaryIn?.fuel, primaryOut?.fuel),
      },
      km: {
        checkIn: kmIn,
        return: kmOut,
        guestCheckIn: guestIn?.odometerKm ?? null,
        hostCheckIn: hostIn?.odometerKm ?? null,
        guestReturn: guestOut?.odometerKm ?? null,
        hostReturn: hostOut?.odometerKm ?? null,
        guestCheckInLabel: guestIn?.odometerLabel ?? null,
        hostCheckInLabel: hostIn?.odometerLabel ?? null,
        guestReturnLabel: guestOut?.odometerLabel ?? null,
        hostReturnLabel: hostOut?.odometerLabel ?? null,
        checkInLabel: formatKm(kmIn),
        returnLabel: formatKm(kmOut),
        delta: kmDelta,
        deltaLabel:
          kmDelta != null
            ? `${kmDelta > 0 ? '+' : ''}${Math.round(kmDelta).toLocaleString('en-CA')} km`
            : null,
        returnLower,
        warning: returnLower ? 'Return reading is lower — check' : null,
      },
    },
  };
}

/** Car / licence step titles in shoot order (guest check-in has 10). */
export const PHOTO_STEP_TITLES = [
  'Front',
  'Driver side',
  'Rear',
  'Passenger side',
  'Front seats',
  'Back seats',
  'Fuel gauge',
  'Odometer',
  'Licence front',
  'Licence back',
] as const;

export function photoStepTitle(index: number, phase: 'checkIn' | 'checkOut'): string {
  if (phase === 'checkOut' && index >= 8) return `Extra ${index - 7}`;
  return PHOTO_STEP_TITLES[index] ?? `Photo ${index + 1}`;
}

/** Pull epoch ms from `/uploads/condition/<ms>-slug.jpg` when the row has no createdAt. */
export function createdAtFromUploadUrl(url: string): number | null {
  const m = String(url).match(/(?:^|\/)(\d{12,13})[-_./]/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function earliestPhotoMs(raw: unknown): number | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  let min: number | null = null;
  for (const item of raw) {
    let at: number | null = null;
    if (typeof item === 'string') {
      at = createdAtFromUploadUrl(item);
    } else if (item && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      at =
        toEpochMs(row.createdAt) ??
        toEpochMs(row.at) ??
        createdAtFromUploadUrl(
          String(row.photo ?? row.uri ?? row.url ?? ''),
        );
    }
    if (at != null && (min == null || at < min)) min = at;
  }
  return min;
}

function readingAtMs(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null;
  return toEpochMs((raw as Record<string, unknown>).at);
}

function firstMs(...values: Array<number | null | undefined>): number | null {
  for (const v of values) {
    if (v != null && Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

export function chargeKeyLabel(chargeKey: string | null | undefined): string {
  if (!chargeKey) return 'Charge';
  const raw = String(chargeKey);
  const stripped = raw.replace(/^after_trip:/i, '').replace(/_/g, ' ');
  const parts = stripped.split(/[+,:/]+/).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return 'Charge';
  const map: Record<string, string> = {
    fuel: 'Fuel',
    late: 'Late return',
    'late return': 'Late return',
    late_return: 'Late return',
    cleaning: 'Cleaning',
    clean: 'Cleaning',
    damage: 'Damage',
    km: 'Extra kilometres',
    kilometres: 'Extra kilometres',
    none: 'No charges',
    keep: 'Late cancel',
    'late cancel': 'Late cancel',
  };
  return parts
    .map((p) => {
      const key = p.toLowerCase();
      if (map[key]) return map[key];
      return p
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    })
    .join(' + ');
}

export function notifyChannelLabel(channel: string | null | undefined): string {
  const c = String(channel || '').toLowerCase();
  if (c === 'sms' || c === 'text') return 'SMS';
  if (c === 'email' || c === 'mail') return 'Email';
  if (c === 'push') return 'Push';
  if (c === 'inbox' || c === 'in_app' || c === 'in-app' || c === 'app') return 'In-app';
  if (!c) return '—';
  return c.charAt(0).toUpperCase() + c.slice(1);
}

export function notifyTemplateLabel(row: {
  event?: string | null;
  detail?: Record<string, unknown> | null;
  reason?: string | null;
}): string {
  const detail = row.detail ?? {};
  const template =
    (typeof detail.template === 'string' && detail.template) ||
    (typeof detail.templateName === 'string' && detail.templateName) ||
    (typeof detail.name === 'string' && detail.name) ||
    row.event ||
    row.reason ||
    'Notification';
  return String(template)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function moneyLabel(cents: unknown): string {
  const n = Number(cents);
  if (!Number.isFinite(n)) return '$0.00';
  return `$${(n / 100).toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildBookingTimeline(
  lifecycle: Record<string, unknown>,
  booking: BookingEntity,
  extensions: BookingExtensionEntity[] = [],
): Array<{ key: string; at: string | null; label: string }> {
  const hostCheckInMs = firstMs(
    toEpochMs(lifecycle.hostCheckedInAt),
    readingAtMs(lifecycle.hostCheckInReadings),
    earliestPhotoMs(lifecycle.hostCheckInPhotos),
  );
  const guestCheckInMs = firstMs(
    toEpochMs(lifecycle.guestCheckedInAt),
    readingAtMs(lifecycle.guestCheckInReadings),
    earliestPhotoMs(lifecycle.guestCheckInPhotos),
  );
  const tripStartedMs = firstMs(
    toEpochMs(lifecycle.tripStartedAt),
    guestCheckInMs,
  );
  const guestEndedMs = firstMs(
    toEpochMs(lifecycle.guestEndedAt),
    toEpochMs(lifecycle.guestCheckedOutAt),
    readingAtMs(lifecycle.guestReturnReadings),
    earliestPhotoMs(lifecycle.guestReturnPhotos),
  );
  const hostReturnMs = firstMs(
    toEpochMs(lifecycle.hostReturnEndedAt),
    readingAtMs(lifecycle.hostReturnReadings),
    earliestPhotoMs(lifecycle.hostReturnPhotos),
  );

  const events: Array<{ key: string; at: string | null; label: string }> = [
    { key: 'requested', at: booking.createdAt.toISOString(), label: 'Requested' },
    {
      key: 'accepted',
      at: msToIso(lifecycle.hostAcceptedAt ?? lifecycle.acceptedAt),
      label: booking.instantBooking ? 'Instant book' : 'Accepted',
    },
    {
      key: 'payment_captured',
      at: msToIso(lifecycle.paymentCapturedAt),
      label: 'Payment captured',
    },
    {
      key: 'host_agreement',
      at: msToIso(lifecycle.hostAgreementSignedAt),
      label: 'Agreement signed (host)',
    },
    {
      key: 'guest_agreement',
      at: msToIso(lifecycle.guestAgreementSignedAt),
      label: 'Agreement signed (guest)',
    },
    {
      key: 'host_check_in',
      at: msToIso(hostCheckInMs),
      label: 'Host check-in',
    },
    {
      key: 'guest_check_in',
      at: msToIso(guestCheckInMs),
      label: 'Guest check-in',
    },
    {
      key: 'trip_started',
      at: msToIso(tripStartedMs),
      label: 'Trip started',
    },
  ];

  // A merge writes two extension rows (gap days, then the folded trip). Show one timeline row.
  const seenMergeTripIds = new Set<string>();
  for (const ext of extensions) {
    const pricing = (ext.pricing ?? {}) as Record<string, unknown>;
    const notes = [
      pricing.autoExtended === true ? 'booked again while on the trip' : '',
      pricing.lateExtensionApplies === true
        ? `includes late extension fee $${Number(pricing.lateExtensionTotal || 0).toFixed(2)}`
        : '',
    ].filter(Boolean);
    const mergedTrip = String(pricing.mergedFromBookingId || pricing.gapBeforeBookingId || '');
    if (mergedTrip) {
      if (seenMergeTripIds.has(mergedTrip)) continue;
      seenMergeTripIds.add(mergedTrip);
    }
    events.push({
      key: mergedTrip ? `merge_${mergedTrip}` : `extension_${ext.id}`,
      at: ext.createdAt?.toISOString?.() ?? msToIso(ext.createdAt),
      label: mergedTrip
        ? `Trips combined (${bookingTripNumber(mergedTrip)})`
        : `Extension (${ext.status})${notes.length ? ` · ${notes.join(' · ')}` : ''}`,
    });
  }

  events.push(
    {
      key: 'guest_ended',
      at: msToIso(guestEndedMs),
      label: 'Guest ended trip',
    },
    {
      key: 'host_return',
      at: msToIso(hostReturnMs),
      label: 'Host return',
    },
    {
      key: 'trip_ended',
      at: msToIso(lifecycle.hostCheckoutTripEndedAt),
      label: 'Trip ended',
    },
  );

  const after = (lifecycle.afterTripCharges ?? null) as {
    status?: string;
    closedAt?: number;
    chargedAt?: number;
    guestCents?: number;
    decidedAt?: number;
  } | null;
  if (after) {
    const at = msToIso(after.chargedAt ?? after.closedAt ?? after.decidedAt);
    if (after.status === 'none') {
      events.push({ key: 'inspection', at, label: 'No charges' });
    } else if (after.status === 'charged' || after.status === 'partially_refunded') {
      events.push({
        key: 'inspection',
        at,
        label: `Charges sent ${moneyLabel(after.guestCents)}`,
      });
    } else if (after.status) {
      events.push({
        key: 'inspection',
        at,
        label: `Charges ${after.status}`,
      });
    }
  }

  events.push(
    {
      key: 'declined',
      at: msToIso(lifecycle.declinedAt),
      label: 'Declined',
    },
    {
      key: 'cancelled',
      at: msToIso(lifecycle.cancelledAt),
      label: 'Cancelled',
    },
    {
      key: 'no_show',
      at:
        booking.status === 'no_show'
          ? msToIso(lifecycle.noShowAt ?? lifecycle.completedAt ?? lifecycle.cancelledAt) ??
            booking.updatedAt?.toISOString?.() ??
            null
          : msToIso(lifecycle.noShowAt),
      label: 'No-show',
    },
    {
      key: 'closed',
      at: msToIso(lifecycle.completedAt ?? lifecycle.closedAt),
      label: 'Closed',
    },
    {
      key: 'payout_sent',
      at: msToIso(lifecycle.hostTransferredAt ?? lifecycle.hostPayoutSentAt),
      label: 'Payout sent',
    },
  );

  return events
    .filter((e) => e.at)
    .sort((a, b) => {
      const ta = new Date(a.at!).getTime();
      const tb = new Date(b.at!).getTime();
      return ta - tb;
    });
}

export function mapPaymentMethodSnapshot(
  raw: Record<string, unknown> | null | undefined,
): {
  brand: string;
  last4: string | null;
  paymentMethodId?: string;
  walletType?: 'apple_pay' | 'google_pay' | null;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const card =
    raw.card && typeof raw.card === 'object'
      ? (raw.card as Record<string, unknown>)
      : null;
  let brand = String(raw.brand ?? raw.cardBrand ?? card?.brand ?? '').trim();
  let last4 = String(raw.last4 ?? raw.cardLast4 ?? card?.last4 ?? '')
    .replace(/\D/g, '')
    .slice(-4);
  if (!last4 && brand) {
    const m = brand.match(/(\d{4})\s*$/);
    if (m) {
      last4 = m[1]!;
      brand = brand.replace(/[•·.\s]*\d{4}\s*$/, '').trim();
    }
  }
  const id = typeof raw.id === 'string' ? raw.id : undefined;
  if (!brand && !last4 && !id) return null;
  if (brand) brand = brand.charAt(0).toUpperCase() + brand.slice(1);
  else brand = 'Card';
  const walletRaw = String(
    raw.walletType ?? raw.wallet ?? card?.wallet ?? '',
  ).trim();
  let walletType: 'apple_pay' | 'google_pay' | null = null;
  const w = walletRaw.toLowerCase().replace(/-/g, '_');
  if (w === 'apple_pay' || w === 'applepay') walletType = 'apple_pay';
  if (w === 'google_pay' || w === 'googlepay') walletType = 'google_pay';
  return { brand, last4: last4 || null, paymentMethodId: id, walletType };
}

export function formatCardLabel(
  pm: {
    brand?: string | null;
    last4?: string | null;
    walletType?: string | null;
  } | null,
): string {
  if (!pm) return '—';
  let brand = (pm.brand || 'Card').trim() || 'Card';
  brand = brand.charAt(0).toUpperCase() + brand.slice(1);
  const last4 = pm.last4 ? String(pm.last4).replace(/\D/g, '').slice(-4) : '';
  const cardBit = last4 ? `${brand} •••• ${last4}` : brand;
  const w = String(pm.walletType || '')
    .toLowerCase()
    .replace(/-/g, '_');
  if (w === 'apple_pay' || w === 'applepay') return `Apple Pay · ${cardBit}`;
  if (w === 'google_pay' || w === 'googlepay') return `Google Pay · ${cardBit}`;
  return cardBit;
}

function shortWinnipegDate(ms: unknown): string | null {
  const n = toEpochMs(ms);
  if (n == null) return null;
  return new Date(n).toLocaleDateString('en-CA', {
    timeZone: 'America/Winnipeg',
    month: 'short',
    day: 'numeric',
  });
}

/** Which payout slice the plain label describes. */
export type HostPayoutLabelKind = 'trip' | 'charges' | 'extension' | 'late_cancel';

function payoutSliceNoun(kind: HostPayoutLabelKind | null | undefined): string {
  switch (kind) {
    case 'charges':
      return 'Charges';
    case 'extension':
      return 'Extension';
    case 'late_cancel':
      return 'Late-cancel';
    case 'trip':
    default:
      return 'Trip';
  }
}

/** Plain-language host payout for trip detail. */
export function hostPayoutPlainLabel(input: {
  status?: string | null;
  transferId?: string | null;
  transferredAt?: unknown;
  nextRetryAt?: unknown;
  supportFlaggedAt?: unknown;
  scheduledAt?: unknown;
  /** Payout held until the booked end (or the guest's return). Shown instead of "—" / "Scheduled". */
  heldUntilMs?: unknown;
  /** Trip vs after-trip charges vs extension — never say "Charges" for a trip part. */
  kind?: HostPayoutLabelKind | null;
}): string {
  const status = String(input.status ?? '').toLowerCase();
  const paidDate = shortWinnipegDate(input.transferredAt);
  const retryDate = shortWinnipegDate(input.nextRetryAt);
  const scheduledDate = shortWinnipegDate(input.scheduledAt);
  const transfer =
    typeof input.transferId === 'string' && input.transferId.trim()
      ? input.transferId.trim()
      : null;
  const noun = payoutSliceNoun(input.kind);

  if (status === 'paid' || transfer) {
    const when = paidDate ? ` ${paidDate}` : '';
    return transfer ? `Paid${when} · ${transfer}` : `Paid${when}`.trim();
  }
  const heldDate = shortWinnipegDate(input.heldUntilMs);
  if (heldDate && status !== 'paused' && status !== 'support' && !input.supportFlaggedAt) {
    return `Held until ${heldDate} (or when the guest returns the ride)`;
  }
  if (status === 'paused') {
    return `${noun} payout paused`;
  }
  if (status === 'support' || input.supportFlaggedAt) {
    return retryDate
      ? `${noun} payout failed — retrying ${retryDate}`
      : `${noun} payout failed — flagged for support`;
  }
  if (input.nextRetryAt || status === 'failed') {
    return retryDate
      ? `${noun} payout failed — retrying ${retryDate}`
      : `${noun} payout failed — retrying`;
  }
  if (status === 'scheduled' || status === 'pending') {
    // Pending with a retry clock is a failed attempt waiting to try again.
    if (retryDate) return `${noun} payout failed — retrying ${retryDate}`;
    return scheduledDate ? `Scheduled ${scheduledDate}` : 'Scheduled';
  }
  if (!status) return '—';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export type HostPayoutSlice = {
  kind: 'trip' | 'charges' | 'late_cancel' | 'extension';
  label: string;
  amountCents: number;
  status: string | null;
  statusLabel: string;
  transferId: string | null;
  sentAt: string | null;
  /** Set when status is amount_mismatch — Stripe transfer amount. */
  transferAmountCents?: number | null;
};

/**
 * Split host payout into trip / after-trip / late-cancel slices so admin never
 * conflates an after-trip transfer with trip earnings (e.g. RYR-72A8).
 */
export function hostPayoutSlices(input: {
  lifecycle: Record<string, unknown>;
  tripAmountCents: number;
  extensions?: Array<{
    id: string;
    hostPayoutStatus?: string | null;
    hostPayoutCents?: number | null;
    hostTransferId?: string | null;
    updatedAt?: Date | string | null;
    status?: string | null;
    pricing?: Record<string, unknown> | null;
  }>;
}): { slices: HostPayoutSlice[]; summaryLabel: string } {
  const life = input.lifecycle || {};
  const after = (life.afterTripCharges ?? null) as Record<string, unknown> | null;
  const afterTransfer =
    typeof after?.transferId === 'string' && after.transferId.trim()
      ? after.transferId.trim()
      : null;
  const hostTransferRaw =
    typeof life.hostTransferId === 'string' && life.hostTransferId.trim()
      ? life.hostTransferId.trim()
      : null;
  const tripTransfer =
    hostTransferRaw && hostTransferRaw !== afterTransfer ? hostTransferRaw : null;

  const parts = Array.isArray(life.hostPayoutParts)
    ? (life.hostPayoutParts as Array<Record<string, unknown>>)
    : [];
  const slices: HostPayoutSlice[] = [];

  if (parts.length) {
    for (const part of parts) {
      const partTransfer =
        typeof part.transferId === 'string' && part.transferId.trim()
          ? part.transferId.trim()
          : null;
      const transferId = partTransfer || (parts.length === 1 ? tripTransfer : null);
      const amountCents = Math.max(0, Math.round(Number(part.amountCents) || 0));
      const statusLabel = hostPayoutPlainLabel({
        kind: 'trip',
        status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
        transferId,
        transferredAt: part.sentAt ?? (transferId ? life.hostTransferredAt : null),
        scheduledAt: part.payoutPendingSince ?? life.hostPayoutScheduledAt,
        nextRetryAt: part.nextPayoutRetryAt ?? life.hostNextPayoutRetryAt,
        supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
      });
      slices.push({
        kind: 'trip',
        label: parts.length > 1 ? `Trip · part ${Number(part.n) || 1}` : 'Trip',
        amountCents: amountCents || input.tripAmountCents,
        status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
        statusLabel,
        transferId,
        sentAt: msToIso(part.sentAt) || (transferId ? msToIso(life.hostTransferredAt) : null),
      });
    }
  } else if (input.tripAmountCents > 0 || tripTransfer) {
    const statusLabel = hostPayoutPlainLabel({
      kind: 'trip',
      status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
      transferId: tripTransfer,
      transferredAt: tripTransfer ? life.hostTransferredAt ?? life.hostPayoutSentAt : null,
      scheduledAt: life.hostPayoutScheduledAt ?? life.hostPayoutPendingSince,
      nextRetryAt: life.hostNextPayoutRetryAt,
      supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
    });
    slices.push({
      kind: 'trip',
      label: 'Trip',
      amountCents: input.tripAmountCents,
      status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
      statusLabel,
      transferId: tripTransfer,
      sentAt: tripTransfer
        ? msToIso(life.hostTransferredAt ?? life.hostPayoutSentAt)
        : null,
    });
  }

  const chargesStatus = String(after?.status || '');
  const chargesCentsDirect = Number(after?.hostCents);
  const chargesItems = Array.isArray(after?.items) ? after!.items : [];
  const chargesCents =
    chargesStatus === 'none' || chargesStatus === 'refunded' || chargesStatus === 'declined'
      ? 0
      : Number.isFinite(chargesCentsDirect) && chargesCentsDirect > 0
        ? Math.round(chargesCentsDirect)
        : chargesItems.reduce(
            (sum, item) =>
              sum +
              Math.max(
                0,
                Math.round(Number((item as { hostCents?: number })?.hostCents) || 0),
              ),
            0,
          );
  if (chargesCents > 0 || afterTransfer) {
    const statusLabel = hostPayoutPlainLabel({
      kind: 'charges',
      status: afterTransfer ? 'paid' : null,
      transferId: afterTransfer,
      transferredAt: after?.transferredAt ?? after?.chargedAt,
    });
    slices.push({
      kind: 'charges',
      label: 'After-trip charges',
      amountCents: chargesCents,
      status: afterTransfer ? 'sent' : chargesStatus || null,
      statusLabel,
      transferId: afterTransfer,
      sentAt: msToIso(after?.transferredAt) || (afterTransfer ? msToIso(after?.chargedAt) : null),
    });
  }

  const late = (life.lateCancel ?? null) as Record<string, unknown> | null;
  const lateCents = Math.max(0, Math.round(Number(late?.hostCents) || 0));
  const lateTransfer =
    typeof late?.transferId === 'string' && late.transferId.trim()
      ? late.transferId.trim()
      : null;
  if (lateCents > 0) {
    slices.push({
      kind: 'late_cancel',
      label: 'Late cancel',
      amountCents: lateCents,
      status: typeof late?.hostPayoutStatus === 'string' ? late.hostPayoutStatus : null,
      statusLabel: hostPayoutPlainLabel({
        kind: 'late_cancel',
        status: typeof late?.hostPayoutStatus === 'string' ? late.hostPayoutStatus : null,
        transferId: lateTransfer,
        transferredAt: late?.transferredAt,
      }),
      transferId: lateTransfer,
      sentAt: msToIso(late?.transferredAt),
    });
  }

  for (const ext of input.extensions || []) {
    const cents = Math.max(0, Math.round(Number(ext.hostPayoutCents) || 0));
    if (!cents && !ext.hostTransferId && !ext.hostPayoutStatus) continue;
    const gap = typeof ext.pricing?.gapBeforeBookingId === 'string' && ext.pricing.gapBeforeBookingId;
    slices.push({
      kind: 'extension',
      label: gap ? 'Merge gap days' : 'Extension',
      amountCents: cents,
      status: ext.hostPayoutStatus ?? null,
      statusLabel: hostPayoutPlainLabel({
        kind: 'extension',
        status: ext.hostPayoutStatus,
        transferId: ext.hostTransferId,
        transferredAt: ext.hostTransferId ? ext.updatedAt : null,
      }),
      transferId: ext.hostTransferId ?? null,
      sentAt: ext.hostTransferId
        ? ext.updatedAt instanceof Date
          ? ext.updatedAt.toISOString()
          : ext.updatedAt
            ? String(ext.updatedAt)
            : null
        : null,
    });
  }

  const moneyBits = slices
    .filter((s) => s.amountCents > 0)
    .map((s) => `${s.label} $${(s.amountCents / 100).toFixed(2)}`);
  const summaryLabel =
    moneyBits.length > 1
      ? `${moneyBits.join(' + ')} = $${(
          slices.reduce((sum, s) => sum + Math.max(0, s.amountCents), 0) / 100
        ).toFixed(2)}`
      : moneyBits[0] || '—';

  return { slices, summaryLabel };
}

function money2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type GuestPaidChargeLine = {
  kind: 'original' | 'extension' | 'trip' | 'merged' | 'merge_gap';
  label: string;
  pricePerDay: number;
  days: number;
  rateTimesDays: number;
  tripFee: number;
  credits: number;
  total: number;
  summary: string;
};

/**
 * Guest-paid lines that always sum to grandTotal.
 * With an extension: original and extension each carry their own trip fee;
 * credits apply to the original charge only (Stripe booking PI vs extension PI).
 */
export function guestPaidSplit(
  pricing: Record<string, unknown>,
  opts?: { extensionDays?: number; creditsDollars?: number },
): {
  hasExtension: boolean;
  pricePerDay: number;
  originalDays: number;
  extensionDays: number;
  originalRateTimesDays: number;
  originalTotal: number;
  extensionTotal: number;
  grandTotal: number;
  lines: GuestPaidChargeLine[];
  linesSum: number;
} {
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const pricePerDay = num(pricing.pricePerDay);
  const tripDays = num(pricing.tripDays);
  const extensionTotalRaw = num(pricing.extensionTotal);
  const grandTotal = money2(num(pricing.grandTotal ?? pricing.guestTotal ?? pricing.total));
  const tripFeeTotal = num(pricing.tripFee ?? pricing.serviceFee);
  const credits =
    opts?.creditsDollars != null && opts.creditsDollars > 0
      ? money2(opts.creditsDollars)
      : money2(num(pricing.creditsApplied ?? pricing.travelCreditApplied ?? pricing.travelCredit));
  const extDays =
    opts?.extensionDays && opts.extensionDays > 0
      ? opts.extensionDays
      : extensionTotalRaw > 0
        ? 1
        : 0;
  const hasExtension = extDays > 0 && (extensionTotalRaw > 0 || tripDays > extDays);
  const originalDays = hasExtension ? Math.max(0, tripDays - extDays) : tripDays;
  const originalRate = money2(pricePerDay * originalDays);
  const extensionRate = hasExtension ? money2(pricePerDay * extDays) : 0;

  if (!hasExtension) {
    const tripFee = money2(tripFeeTotal);
    const total = money2(originalRate + tripFee - credits);
    // Prefer stored grandTotal when present; keep line fee so it still adds up.
    const lineTotal = grandTotal > 0 ? grandTotal : total;
    const adjustedFee = money2(lineTotal - originalRate + credits);
    const summary = [
      pricePerDay
        ? `$${pricePerDay.toFixed(2)} × ${originalDays} = $${originalRate.toFixed(2)}`
        : `$${originalRate.toFixed(2)}`,
      adjustedFee ? `trip fee $${adjustedFee.toFixed(2)}` : null,
      credits ? `credits −$${credits.toFixed(2)}` : null,
      `= $${lineTotal.toFixed(2)}`,
    ]
      .filter(Boolean)
      .join(', ');
    const line: GuestPaidChargeLine = {
      kind: 'trip',
      label: 'Trip',
      pricePerDay,
      days: originalDays,
      rateTimesDays: originalRate,
      tripFee: adjustedFee,
      credits,
      total: lineTotal,
      summary,
    };
    return {
      hasExtension: false,
      pricePerDay,
      originalDays,
      extensionDays: 0,
      originalRateTimesDays: originalRate,
      originalTotal: lineTotal,
      extensionTotal: 0,
      grandTotal: lineTotal,
      lines: [line],
      linesSum: lineTotal,
    };
  }

  // Extension charge is usually rate + its trip fee (no credits).
  const extensionTotal =
    extensionTotalRaw > 0
      ? money2(extensionTotalRaw)
      : money2(extensionRate + money2(extensionRate * 0.1));
  const extensionFee = money2(extensionTotal - extensionRate);
  const originalTotal = money2(grandTotal - extensionTotal);
  const originalFee = money2(originalTotal - originalRate + credits);

  const originalSummary = [
    `$${pricePerDay.toFixed(2)} × ${originalDays} = $${originalRate.toFixed(2)}`,
    originalFee ? `trip fee $${originalFee.toFixed(2)}` : null,
    credits ? `credits −$${credits.toFixed(2)}` : null,
    `= $${originalTotal.toFixed(2)}`,
  ]
    .filter(Boolean)
    .join(', ');
  const extensionSummary = [
    `$${pricePerDay.toFixed(2)} × ${extDays} = $${extensionRate.toFixed(2)}`,
    extensionFee ? `trip fee $${extensionFee.toFixed(2)}` : null,
    `= $${extensionTotal.toFixed(2)}`,
  ]
    .filter(Boolean)
    .join(', ');

  const lines: GuestPaidChargeLine[] = [
    {
      kind: 'original',
      label: 'Original trip',
      pricePerDay,
      days: originalDays,
      rateTimesDays: originalRate,
      tripFee: originalFee,
      credits,
      total: originalTotal,
      summary: originalSummary,
    },
    {
      kind: 'extension',
      label: 'Extension',
      pricePerDay,
      days: extDays,
      rateTimesDays: extensionRate,
      tripFee: extensionFee,
      credits: 0,
      total: extensionTotal,
      summary: extensionSummary,
    },
  ];
  const linesSum = money2(lines.reduce((s, l) => s + l.total, 0));
  return {
    hasExtension: true,
    pricePerDay,
    originalDays,
    extensionDays: extDays,
    originalRateTimesDays: originalRate,
    originalTotal,
    extensionTotal,
    grandTotal,
    lines,
    linesSum,
  };
}
