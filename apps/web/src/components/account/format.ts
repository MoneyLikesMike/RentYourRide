export function moneyAmount(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function formatMoney(value: string | number | null | undefined): string {
  return `$${moneyAmount(value).toFixed(2)}`;
}

export function formatSignedMoney(amount: string | number): string {
  const n = moneyAmount(amount);
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}$${Math.abs(n).toFixed(2)}`;
}

export function livesIn(city?: string | null, province?: string | null): string | null {
  const c = (city || '').trim();
  const p = (province || '').trim();
  if (c && p) return `Lives in ${c}, ${p}`;
  if (c) return `Lives in ${c}`;
  if (p) return `Lives in ${p}`;
  return null;
}

export function joinedYear(createdAt?: string | null): number | null {
  if (!createdAt) return null;
  const y = new Date(createdAt).getFullYear();
  return Number.isFinite(y) ? y : null;
}

export function parseYmd(iso?: string | null): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatLongDate(iso?: string | null): string {
  const d = parseYmd(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatMonthYear(iso?: string | null): string {
  const d = parseYmd(iso);
  if (!d) return (iso || '').trim();
  return d.toLocaleDateString('en-CA', { month: 'short', year: 'numeric' });
}

export function formatShortDate(iso?: string | null): string {
  const d = parseYmd(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

export function changedAgo(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Changed';
  const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
  if (days < 1) return 'Changed today';
  if (days < 30) return `Changed ${days} ${days === 1 ? 'day' : 'days'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `Changed ${months} ${months === 1 ? 'month' : 'months'} ago`;
  const years = Math.max(1, Math.floor(days / 365));
  return `Changed ${years} ${years === 1 ? 'year' : 'years'} ago`;
}

export function brandLabel(brand?: string | null): string {
  const b = (brand || 'Card').trim();
  const key = b.toLowerCase();
  if (key === 'visa') return 'Visa';
  if (key === 'mastercard') return 'Mastercard';
  if (key === 'amex' || key === 'american express') return 'Amex';
  if (key === 'discover') return 'Discover';
  return b.charAt(0).toUpperCase() + b.slice(1);
}

export function cardTitle(brand?: string | null, last4?: string | null): string {
  return `${brandLabel(brand)} •••• ${last4 || '••••'}`;
}

/** What a screen reader says for a saved card: "Visa ending 4242", "Apple Pay, Visa ending 4242". */
export function paymentMethodName(opts: { walletType?: string | null; brand?: string | null; last4?: string | null }): string {
  const last4 = opts.last4 ? String(opts.last4).replace(/\D/g, '').slice(-4) : '';
  const brand = brandLabel(opts.brand);
  const card = last4 ? `${brand} ending ${last4}` : brand;
  const wallet = String(opts.walletType || '').toLowerCase().replace(/-/g, '_');
  if (wallet === 'apple_pay' || wallet === 'applepay') return `Apple Pay, ${card}`;
  if (wallet === 'google_pay' || wallet === 'googlepay') return `Google Pay, ${card}`;
  return card;
}

export const RIDES_LOAD_FAILED = 'Couldn\u2019t load your rides';

/** `failed` means the listings call errored, which is not the same as "no rides". */
export function ridesDetail(listed: number, drafts: number, failed = false): string {
  if (failed) return RIDES_LOAD_FAILED;
  if (listed === 0 && drafts === 0) return 'No rides yet';
  const parts: string[] = [];
  if (listed > 0) parts.push(`${listed} listed`);
  if (drafts > 0) parts.push(drafts === 1 ? '1 draft' : `${drafts} drafts`);
  return parts.join(' · ');
}

/** Phones follow the app layout; 768px and up is the desktop account shell. */
export function isPhoneWidth(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 767px)').matches;
}
