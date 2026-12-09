import { apiFetch } from './http';
import type {
  AdminListingRow,
  AdminRideDetail,
  ListingListQuery,
  Paginated,
} from './types';

function toSearchParams(q: ListingListQuery): string {
  const p = new URLSearchParams();
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  p.set('order', q.order ?? 'DESC');
  if (q.query) p.set('query', q.query);
  if (q.status) p.set('status', q.status);
  if (q.city) p.set('city', q.city);
  if (q.type) p.set('type', q.type);
  if (q.instantBook) p.set('instantBook', 'true');
  if (q.smartPricing) p.set('smartPricing', 'true');
  if (q.hostId) p.set('hostId', q.hostId);
  return p.toString();
}

export async function fetchListings(
  q: ListingListQuery,
): Promise<Paginated<AdminListingRow>> {
  return apiFetch<Paginated<AdminListingRow>>(`v1/admin/rides?${toSearchParams(q)}`, {
    method: 'GET',
  });
}

export async function fetchListing(id: string): Promise<AdminRideDetail> {
  return apiFetch<AdminRideDetail>(`v1/admin/rides/${id}`, { method: 'GET' });
}

export async function showListingInSearch(id: string): Promise<AdminRideDetail> {
  return apiFetch<AdminRideDetail>(`v1/admin/rides/${id}/activate`, {
    method: 'PATCH',
    json: {},
  });
}

export async function hideListingFromSearch(id: string): Promise<AdminRideDetail> {
  return apiFetch<AdminRideDetail>(`v1/admin/rides/${id}/deactivate`, {
    method: 'PATCH',
    json: {},
  });
}
