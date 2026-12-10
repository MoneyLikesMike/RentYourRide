import { apiFetch } from './http';

export type PayoutAccountStatus = {
  onboarded: boolean;
  detailsSubmitted: boolean;
  payoutsEnabled?: boolean;
  /** True when the connected account is Stripe Express (legacy). */
  express?: boolean;
  hasAccount?: boolean;
};

/** True when Stripe Connect onboarding is far enough along to receive payouts. */
export function isPayoutAccountReady(
  status: PayoutAccountStatus | null | undefined,
): boolean {
  if (!status) return false;
  return Boolean(
    status.onboarded || status.detailsSubmitted || status.payoutsEnabled,
  );
}

export async function payoutsAccountStatus(): Promise<PayoutAccountStatus> {
  return apiFetch<PayoutAccountStatus>('v1/payouts/account-status', {
    method: 'GET',
  });
}

export async function connectOnboardingLink(body: {
  refreshUrl: string;
  returnUrl: string;
}): Promise<{ url: string }> {
  return apiFetch<{ url: string }>('v1/payouts/connect/onboarding-link', {
    method: 'POST',
    json: body,
  });
}

export type PayoutSetupInput = {
  firstName: string;
  lastName: string;
  email: string;
  /** YYYY-MM-DD */
  dateOfBirth: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  /** Two-letter province/state code. */
  region: string;
  postalCode: string;
  country: 'CA' | 'US';
  phone: string;
  businessDescription?: string;
  currency: 'CAD' | 'USD';
  bankCountry: 'CA' | 'US';
  accountNumber: string;
  transitNumber?: string;
  institutionNumber?: string;
  routingNumber?: string;
  refreshUrl: string;
  returnUrl: string;
  /** Required for new Custom accounts (13b checkbox). */
  tosAccepted: true;
  businessType?: 'individual' | 'company';
};

export type PayoutSetupResult = {
  /** Present only when Stripe still needs something from the host. */
  url: string | null;
  detailsSubmitted: boolean;
  payoutsEnabled: boolean;
  requiresOnboarding: boolean;
  /** Legacy Express account — caller should open `url` (hosted update). */
  express?: boolean;
};

export async function submitPayoutSetup(
  body: PayoutSetupInput,
): Promise<PayoutSetupResult> {
  return apiFetch<PayoutSetupResult>('v1/payouts/connect/setup', {
    method: 'POST',
    json: body,
  });
}

export type PayoutRequirementRow = {
  key: string;
  label: string;
  status: 'needed' | 'done';
  kind: 'document' | 'sin' | 'address' | 'stripe';
  field?: string;
  detail?: string;
};

export type PayoutRequirements = {
  rows: PayoutRequirementRow[];
  updateUrl?: string | null;
  deadline?: number | null;
  pendingAmount?: number;
  currentlyDue?: string[];
  pastDue?: string[];
  express?: boolean;
  payoutsEnabled?: boolean;
  payoutsPaused?: boolean;
  bankLast4?: string | null;
};

export async function payoutRequirements(): Promise<PayoutRequirements> {
  return apiFetch<PayoutRequirements>('v1/payouts/requirements', { method: 'GET' });
}

export type PayoutsSummary = {
  pendingAmount: number;
  availableAmount?: number;
  currency: string;
  hasAccount?: boolean;
  paidThisYear?: number;
  waitingAmount?: number;
  pendingTrips?: number;
  months?: Array<{ key: string; label: string; amount: number }>;
  payouts?: Array<{
    id: string;
    amount: number;
    status: string;
    arrivalDate?: string | null;
    created?: number | string;
    date?: string;
    bankLast4?: string | null;
    guests?: string[];
    tripCount?: number;
    label?: string;
  }>;
  setupRows?: Array<{ key: string; label: string; detail: string; done: boolean }>;
  failed?: { id?: string; message?: string; amount?: number } | null;
  bank?: { last4?: string; bankName?: string; name?: string } | null;
  schedule?: string | { interval?: string; weeklyAnchor?: string } | null;
  requirementsDue?: boolean;
  earnedNet?: number;
  statements?: unknown[];
  transfers?: unknown[];
};

export async function payoutsSummary(): Promise<PayoutsSummary> {
  return apiFetch<PayoutsSummary>('v1/payouts/summary', { method: 'GET' });
}

/** True when summary has payout history or a balance worth showing on the hub. */
export function summaryHasPayoutActivity(
  summary: PayoutsSummary | null | undefined,
): boolean {
  if (!summary) return false;
  if (Array.isArray(summary.payouts) && summary.payouts.length > 0) return true;
  const amounts = [
    summary.paidThisYear,
    summary.earnedNet,
    summary.availableAmount,
    summary.pendingAmount,
    summary.waitingAmount,
  ];
  return amounts.some((value) => Number.isFinite(Number(value)) && Number(value) !== 0);
}

export async function payoutDetail(payoutId: string): Promise<unknown> {
  return apiFetch(`v1/payouts/item/${encodeURIComponent(payoutId)}`, { method: 'GET' });
}

export async function payoutStatement(year: number, month: number): Promise<unknown> {
  return apiFetch(`v1/payouts/statements/${year}/${month}`, { method: 'GET' });
}

export async function setPayoutSchedule(interval: 'daily' | 'weekly'): Promise<unknown> {
  return apiFetch('v1/payouts/schedule', { method: 'POST', json: { interval } });
}

export async function replacePayoutBank(body: Record<string, unknown>): Promise<unknown> {
  return apiFetch('v1/payouts/bank', { method: 'POST', json: body });
}

export async function savePayoutGst(gst: string): Promise<unknown> {
  return apiFetch('v1/payouts/gst', { method: 'POST', json: { gst } });
}

export async function submitPayoutDocument(
  file: File,
  side: 'front' | 'back' | 'address',
): Promise<unknown> {
  const form = new FormData();
  form.append('side', side);
  form.append('file', file);
  return apiFetch('v1/payouts/documents', { method: 'POST', body: form });
}

export async function submitPayoutSin(sin: string): Promise<unknown> {
  return apiFetch('v1/payouts/identity-number', { method: 'POST', json: { sin } });
}
