/** Relative label for passwordChangedAt ISO string, e.g. "Changed 3 months ago". */
export function formatPasswordChangedAt(iso) {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const now = Date.now();
  const days = Math.floor((now - then.getTime()) / (1000 * 60 * 60 * 24));
  if (days < 1) return 'Changed today';
  if (days === 1) return 'Changed yesterday';
  if (days < 14) return `Changed ${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? 'Changed 1 month ago' : `Changed ${months} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? 'Changed 1 year ago' : `Changed ${years} years ago`;
}

/** "Mar 14, 1994" from YYYY-MM-DD. */
export function formatDateOfBirth(value) {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  const parts = raw.split('-').map((p) => Number(p));
  if (parts.length >= 3 && parts.every((n) => Number.isFinite(n))) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
  }
  return raw;
}

/** "Mar 2029" from licence expiry string. Date-only values stay on that calendar day. */
export function formatLicenseExpiry(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const iso = raw.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, iso[3] ? Number(iso[3]) : 1);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
  }
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
  return raw;
}

export function formatLivesIn(city, province) {
  const c = String(city || '').trim();
  const p = String(province || '').trim();
  if (c && p) return `Lives in ${c}, ${p}`;
  if (c) return `Lives in ${c}`;
  if (p) return `Lives in ${p}`;
  return null;
}

export const RIDES_LOAD_FAILED = 'Couldn\u2019t load your rides';

export function ridesListDetail(listed, drafts) {
  const l = Number(listed) || 0;
  const d = Number(drafts) || 0;
  if (l === 0 && d === 0) return 'No rides yet';
  const parts = [];
  if (l > 0) parts.push(`${l} listed`);
  if (d > 0) parts.push(d === 1 ? '1 draft' : `${d} drafts`);
  return parts.join(' · ');
}