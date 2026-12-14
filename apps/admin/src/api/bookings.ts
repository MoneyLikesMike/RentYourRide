import { apiFetch } from './http';
import type {
  AdminBookingFull,
  AdminBookingListRow,
  AdminBookingStatusTab,
  BookingListQuery,
  Paginated,
} from './types';

function toSearchParams(q: BookingListQuery): string {
  const p = new URLSearchParams();
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  if (q.status) p.set('status', q.status);
  if (q.q) p.set('q', q.q);
  if (q.from) p.set('from', q.from);
  if (q.to) p.set('to', q.to);
  if (q.city) p.set('city', q.city);
  if (q.hostId) p.set('hostId', q.hostId);
  if (q.guestId) p.set('guestId', q.guestId);
  if (q.hasReport) p.set('hasReport', 'true');
  if (q.payout) p.set('payout', q.payout);
  if (q.attention) p.set('attention', q.attention);
  if (q.sort) p.set('sort', q.sort);
  return p.toString();
}

export async function fetchBookings(
  q: BookingListQuery,
): Promise<Paginated<AdminBookingListRow>> {
  const qs = toSearchParams(q);
  return apiFetch<Paginated<AdminBookingListRow>>(`v1/admin/bookings?${qs}`, {
    method: 'GET',
  });
}

export async function fetchBookingFull(id: string): Promise<AdminBookingFull> {
  return apiFetch<AdminBookingFull>(`v1/admin/bookings/${id}/full`, {
    method: 'GET',
  });
}

export async function fetchBookingTabCount(
  tab: AdminBookingStatusTab,
): Promise<number> {
  const qs = new URLSearchParams({
    page: '1',
    take: '1',
    status: tab,
  });
  const res = await apiFetch<Paginated<AdminBookingListRow>>(
    `v1/admin/bookings?${qs}`,
    { method: 'GET' },
  );
  return res.meta.itemCount;
}

export async function refundAfterTripCharge(
  bookingId: string,
  itemType?: string,
): Promise<unknown> {
  return apiFetch(`v1/admin/bookings/${bookingId}/after-trip-charges/refund`, {
    method: 'POST',
    json: itemType ? { itemType } : {},
  });
}

export async function declineBreakdown(bookingId: string): Promise<unknown> {
  return apiFetch(`v1/admin/bookings/${bookingId}/breakdown-decline`, {
    method: 'POST',
    json: {},
  });
}

export async function refundBreakdown(
  bookingId: string,
  reason?: 'breakdown' | 'unsafe',
): Promise<unknown> {
  return apiFetch(`v1/admin/bookings/${bookingId}/breakdown-refund`, {
    method: 'POST',
    json: reason ? { reason } : {},
  });
}

export interface MergeTripRow {
  id: string;
  tripNumber: string;
  status: string;
  startMs: number | null;
  endMs: number | null;
  grandTotal: number;
}

export interface MergeCandidates {
  daily: MergeTripRow;
  eligibleDaily: boolean;
  parents: MergeTripRow[];
}

export interface MergePreview {
  ok: boolean;
  problems: string[];
  warnings: string[];
  daily: MergeTripRow;
  parent: MergeTripRow;
  plan: {
    daysAdded: number;
    parentDaysAfter: number;
    previousEndMs: number;
    newEndMs: number;
    paymentIntentId: string;
    /** What the daily's own payment already paid. */
    amountCents: number;
    /** The whole extension: the daily's payment plus any extra charge. */
    totalCents: number;
    hostShareCents: number;
    payout: { mode: 'attach' | 'schedule' | 'none'; amountCents: number; transferId?: string };
    parentStatusAfter: string;
    /** Gap days charged to the guest's saved card. Null when the daily's payment covers it all. */
    extra: {
      days: number;
      gapHours: number;
      cents: number;
      hostShareCents: number;
      serviceFeeCents: number;
      startMs: number;
      endMs: number;
    } | null;
  } | null;
}

export async function fetchMergeCandidates(bookingId: string): Promise<MergeCandidates> {
  return apiFetch(`v1/admin/bookings/${bookingId}/merge-candidates`, { method: 'GET' });
}

export async function fetchMergePreview(bookingId: string, parentId: string): Promise<MergePreview> {
  return apiFetch(
    `v1/admin/bookings/${bookingId}/merge-preview?parentId=${encodeURIComponent(parentId)}`,
    { method: 'GET' },
  );
}

export async function mergeIntoExtension(
  bookingId: string,
  parentId: string,
): Promise<{
  ok: boolean;
  parentId: string;
  parentTrip: string;
  extensionId: string;
  extraCharge: { paymentIntentId: string; amountCents: number; days: number } | null;
}> {
  return apiFetch(`v1/admin/bookings/${bookingId}/merge-into-extension`, {
    method: 'POST',
    json: { parentId },
  });
}
