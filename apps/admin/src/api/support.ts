import { apiFetch } from './http';
import type {
  AdminSupportCaseDetail,
  AdminTripReportRow,
  Paginated,
  PaginatedSupportCases,
  SupportCaseListQuery,
  TripReportListQuery,
} from './types';

function caseSearchParams(q: SupportCaseListQuery): string {
  const p = new URLSearchParams();
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  if (q.status) p.set('status', q.status);
  if (q.topic) p.set('topic', q.topic);
  return p.toString();
}

function reportSearchParams(q: TripReportListQuery): string {
  const p = new URLSearchParams();
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  if (q.handled) p.set('handled', q.handled);
  return p.toString();
}

export async function fetchSupportCases(
  q: SupportCaseListQuery,
): Promise<PaginatedSupportCases> {
  return apiFetch<PaginatedSupportCases>(`v1/admin/support-cases?${caseSearchParams(q)}`, {
    method: 'GET',
  });
}

export async function fetchSupportCase(id: string): Promise<AdminSupportCaseDetail> {
  return apiFetch<AdminSupportCaseDetail>(`v1/admin/support-cases/${id}`, { method: 'GET' });
}

export async function patchSupportCase(
  id: string,
  body: { status?: 'new' | 'in_progress' | 'handled'; adminNote?: string | null },
): Promise<AdminSupportCaseDetail> {
  return apiFetch<AdminSupportCaseDetail>(`v1/admin/support-cases/${id}`, {
    method: 'PATCH',
    json: body,
  });
}

export async function fetchTripReports(
  q: TripReportListQuery,
): Promise<Paginated<AdminTripReportRow>> {
  return apiFetch<Paginated<AdminTripReportRow>>(`v1/admin/reports?${reportSearchParams(q)}`, {
    method: 'GET',
  });
}

export async function markTripReportHandled(
  bookingId: string,
  reportId: string,
): Promise<AdminTripReportRow> {
  return apiFetch<AdminTripReportRow>(
    `v1/admin/bookings/${bookingId}/reports/${reportId}`,
    { method: 'PATCH', json: {} },
  );
}