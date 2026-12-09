import { apiFetch } from './http';
import type { AdminOverviewResponse } from './types';

export async function fetchOverview(
  from: string,
  to: string,
): Promise<AdminOverviewResponse> {
  const qs = new URLSearchParams({ from, to });
  return apiFetch<AdminOverviewResponse>(`v1/admin/overview?${qs}`, {
    method: 'GET',
  });
}