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