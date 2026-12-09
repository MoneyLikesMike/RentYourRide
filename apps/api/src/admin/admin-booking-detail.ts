import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';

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
  const primaryIn = readingView(checkIn.primary);
  const primaryOut = readingView(ret.primary);
  const kmIn = primaryIn?.odometerKm ?? null;
  const kmOut = primaryOut?.odometerKm ?? null;
  return {
    guestCheckIn: readingView(checkIn.guest),
    hostCheckIn: readingView(checkIn.host),
    guestReturn: readingView(ret.guest),
    hostReturn: readingView(ret.host),
    /** Preferred pair for difference (guest first). */
    checkIn: primaryIn,
    return: primaryOut,
    difference: {
      fuel: {
        checkIn: primaryIn?.fuel ?? null,
        return: primaryOut?.fuel ?? null,
        label: fuelDifferenceLabel(primaryIn?.fuel, primaryOut?.fuel),
      },
      km: {
        checkIn: kmIn,
        return: kmOut,
        checkInLabel: formatKm(kmIn),
        returnLabel: formatKm(kmOut),
        delta: kmIn != null && kmOut != null ? kmOut - kmIn : null,
        deltaLabel:
          kmIn != null && kmOut != null
            ? `${kmOut - kmIn > 0 ? '+' : ''}${Math.round(kmOut - kmIn).toLocaleString('en-CA')} km`
            : null,
      },
    },
  };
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
      at: msToIso(lifecycle.hostCheckedInAt),
      label: 'Host check-in',
    },
    {
      key: 'guest_check_in',
      at: msToIso(lifecycle.guestCheckedInAt),
      label: 'Guest check-in',
    },
    {
      key: 'trip_started',
      at: msToIso(lifecycle.tripStartedAt),
      label: 'Trip started',
    },
  ];

  for (const ext of extensions) {
    events.push({
      key: `extension_${ext.id}`,
      at: ext.createdAt?.toISOString?.() ?? msToIso(ext.createdAt),
      label: `Extension (${ext.status})`,
    });
  }

  events.push(
    {
      key: 'guest_ended',
      at: msToIso(lifecycle.guestEndedAt),
      label: 'Guest ended trip',
    },
    {
      key: 'host_return',
      at: msToIso(lifecycle.hostReturnEndedAt),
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
): { brand: string; last4: string | null; paymentMethodId?: string } | null {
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
  return { brand, last4: last4 || null, paymentMethodId: id };
}

export function formatCardLabel(pm: { brand?: string | null; last4?: string | null } | null): string {
  if (!pm) return '—';
  let brand = (pm.brand || 'Card').trim() || 'Card';
  brand = brand.charAt(0).toUpperCase() + brand.slice(1);
  if (pm.last4) return `${brand} •••• ${pm.last4}`;
  return brand;
}
