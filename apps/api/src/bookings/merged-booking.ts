/**
 * A daily booking can be folded into an extension of an earlier trip (the guest's payment moves to the
 * extension). The daily booking is then cancelled, and this marker says where it went so guests,
 * hosts and admin can read "Moved to extension on RYR-xxxx" instead of a bare "Cancelled".
 *
 * Stored on the booking's lifecycle JSON. Label only: it never changes status or money.
 */

export type MergedBy =
  | { type: 'system' }
  | { type: 'admin'; userId?: string | null }
  | { type: 'backfill'; note?: string };

export interface MergedMarker {
  mergedIntoBookingId: string;
  extensionId: string | null;
  mergedAt: number | null;
  mergedBy: MergedBy | null;
}

export interface MergedView {
  bookingId: string;
  tripNumber: string;
  extensionId: string | null;
  mergedAt: number | null;
  mergedBy: MergedBy | null;
  /** "Moved to extension on RYR-6BFA" */
  note: string;
}

export function bookingTripNumber(bookingId: string): string {
  const compact = String(bookingId || '').replace(/-/g, '');
  return compact ? `RYR-${compact.slice(0, 4).toUpperCase()}` : '';
}

/** The lifecycle keys to set when `dailyBooking` is folded into `extensionId` on `targetBookingId`. */
export function mergeStamp(input: {
  targetBookingId: string;
  extensionId: string | null;
  nowMs: number;
  by?: MergedBy;
}): Record<string, unknown> {
  return {
    mergedIntoBookingId: input.targetBookingId,
    extensionId: input.extensionId,
    mergedAt: input.nowMs,
    mergedBy: input.by ?? { type: 'system' },
  };
}

function asMs(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function mergedMarkerOf(lifecycle: Record<string, unknown> | null | undefined): MergedMarker | null {
  const life = lifecycle ?? {};
  const target = typeof life.mergedIntoBookingId === 'string' ? life.mergedIntoBookingId.trim() : '';
  if (!target) return null;
  const by = life.mergedBy as MergedBy | undefined;
  return {
    mergedIntoBookingId: target,
    extensionId: typeof life.extensionId === 'string' && life.extensionId ? life.extensionId : null,
    mergedAt: asMs(life.mergedAt),
    mergedBy: by && typeof by === 'object' && typeof by.type === 'string' ? by : null,
  };
}

export function mergedViewOf(lifecycle: Record<string, unknown> | null | undefined): MergedView | null {
  const marker = mergedMarkerOf(lifecycle);
  if (!marker) return null;
  const tripNumber = bookingTripNumber(marker.mergedIntoBookingId);
  return {
    bookingId: marker.mergedIntoBookingId,
    tripNumber,
    extensionId: marker.extensionId,
    mergedAt: marker.mergedAt,
    mergedBy: marker.mergedBy,
    note: `Moved to extension on ${tripNumber}`,
  };
}

/** Admin wording for who merged it. */
export function mergedByLabel(by: MergedBy | null): string {
  if (!by) return 'Not recorded';
  if (by.type === 'admin') return 'Admin';
  if (by.type === 'backfill') return 'Added later from the extension payment';
  return 'System';
}
